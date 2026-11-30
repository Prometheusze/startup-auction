import crypto from 'crypto';
import { calculateSpeedScore, QUESTION_DURATION_MS } from '../shared/scoring.ts';
import * as storage from './db.ts';
import type {
  AdminLiveSnapshot,
  LeaderboardEntry,
  ParticipantRecordItem,
  ParticipantSubmissionView,
  PublicSessionSnapshot,
  QuestionRecord,
  QuestionRevealData,
  SessionRecord,
  SubmissionRecord,
  TeamRecord,
} from './types.ts';

type BroadcastCallback = () => void;

class QuizEngine {
  private lockTimer: NodeJS.Timeout | null = null;
  private onStateChange: BroadcastCallback | null = null;
  private onlineTeamLookup: () => Set<string> = () => new Set();

  setBroadcaster(cb: BroadcastCallback, onlineTeamLookup: () => Set<string>): void {
    this.onStateChange = cb;
    this.onlineTeamLookup = onlineTeamLookup;
    this.reconcileActiveTimerOnBoot().catch((err) => {
      console.error('Failed to reconcile active session timer on boot:', err);
    });
  }

  private notifyChange(): void {
    if (this.onStateChange) {
      this.onStateChange();
    }
  }

  syncAfterQuizMutation(): void {
    const active = storage.getActiveSession();
    if (!active || active.phase !== 'active') {
      this.clearLockTimer();
    }
    this.notifyChange();
  }

  private clearLockTimer(): void {
    if (this.lockTimer) {
      clearTimeout(this.lockTimer);
      this.lockTimer = null;
    }
  }

  private scheduleAutoLock(sessionId: string, endsAt: number): void {
    this.clearLockTimer();
    const delay = Math.max(0, endsAt - Date.now());
    this.lockTimer = setTimeout(async () => {
      try {
        const current = await storage.getSessionById(sessionId);
        if (current && current.phase === 'active') {
          await storage.updateSessionState(sessionId, { phase: 'locked' });
          this.notifyChange();
        }
      } catch (err) {
        console.error('Auto-lock timer failed:', err);
      } finally {
        this.lockTimer = null;
      }
    }, delay);
  }

  private async reconcileActiveTimerOnBoot(): Promise<void> {
    const active = await storage.getActiveSession();
    if (!active || active.phase !== 'active' || !active.questionEndsAt) return;
    if (Date.now() >= active.questionEndsAt) {
      await storage.updateSessionState(active.id, { phase: 'locked' });
    } else {
      this.scheduleAutoLock(active.id, active.questionEndsAt);
    }
  }

  private async generateJoinCode(): Promise<string> {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += alphabet[crypto.randomInt(0, alphabet.length)];
      }
      if (!(await storage.getSessionByJoinCode(code))) {
        return code;
      }
    }
    return `Q${Date.now().toString(36).toUpperCase().slice(-5)}`;
  }

  async startSession(quizId: string): Promise<{ session?: SessionRecord; error?: string }> {
    const quiz = await storage.getQuizById(quizId);
    if (!quiz) return { error: 'Quiz not found.' };
    const questions = await storage.listQuestionsForQuiz(quizId);
    if (questions.length === 0) {
      return { error: 'Add at least one question before launching a live session.' };
    }

    const existing = await storage.getActiveSession();
    if (existing) {
      this.clearLockTimer();
      await storage.updateSessionState(existing.id, { phase: 'ended', endedAt: Date.now() });
    }

    const session = await storage.insertSession({
      id: crypto.randomUUID(),
      quizId: quiz.id,
      joinCode: await this.generateJoinCode(),
      title: quiz.title,
      phase: 'lobby',
      currentQuestionIndex: -1,
      questionStartedAt: null,
      questionEndsAt: null,
      createdAt: Date.now(),
      endedAt: null,
    });

    this.notifyChange();
    return { session };
  }

  async releaseQuestion(questionIndex: number): Promise<{ session?: SessionRecord; error?: string }> {
    const session = await storage.getActiveSession();
    if (!session) return { error: 'No active session running.' };
    const questions = await storage.listQuestionsForQuiz(session.quizId);
    if (questionIndex < 0 || questionIndex >= questions.length) {
      return { error: 'Question index out of bounds.' };
    }

    const question = questions[questionIndex];

    await storage.clearSubmissionsForQuestion(session.id, question.id);
    await storage.snapshotTeamPreviousRanks(session.id);

    const startedAt = Date.now();
    const endsAt = startedAt + QUESTION_DURATION_MS;

    const updated = await storage.updateSessionState(session.id, {
      phase: 'active',
      currentQuestionIndex: questionIndex,
      questionStartedAt: startedAt,
      questionEndsAt: endsAt,
    });

    if (!updated) return { error: 'Failed to update session.' };
    this.scheduleAutoLock(updated.id, endsAt);
    this.notifyChange();
    return { session: updated };
  }

  async lockCurrentQuestion(): Promise<{ session?: SessionRecord; error?: string }> {
    const session = await storage.getActiveSession();
    if (!session) return { error: 'No active session running.' };
    if (session.phase !== 'active') {
      return { error: 'Only an active question can be locked.' };
    }
    this.clearLockTimer();
    const updated = await storage.updateSessionState(session.id, { phase: 'locked' });
    this.notifyChange();
    return { session: updated ?? undefined };
  }

  async revealCurrentAnswer(): Promise<{ session?: SessionRecord; error?: string }> {
    const session = await storage.getActiveSession();
    if (!session) return { error: 'No active session running.' };
    if (session.currentQuestionIndex < 0) {
      return { error: 'No question has been released yet.' };
    }
    if (session.phase !== 'active' && session.phase !== 'locked') {
      return { error: 'Question must be active or locked to reveal the answer.' };
    }
    this.clearLockTimer();
    const updated = await storage.updateSessionState(session.id, { phase: 'revealed' });
    this.notifyChange();
    return { session: updated ?? undefined };
  }

  async showLeaderboard(): Promise<{ session?: SessionRecord; error?: string }> {
    const session = await storage.getActiveSession();
    if (!session) return { error: 'No active session running.' };
    if (session.phase === 'active') {
      this.clearLockTimer();
    }
    const updated = await storage.updateSessionState(session.id, { phase: 'leaderboard' });
    this.notifyChange();
    return { session: updated ?? undefined };
  }

  async returnToLobby(): Promise<{ session?: SessionRecord; error?: string }> {
    const session = await storage.getActiveSession();
    if (!session) return { error: 'No active session running.' };
    this.clearLockTimer();
    const updated = await storage.updateSessionState(session.id, {
      phase: 'lobby',
      currentQuestionIndex: -1,
      questionStartedAt: null,
      questionEndsAt: null,
    });
    this.notifyChange();
    return { session: updated ?? undefined };
  }

  async endSession(): Promise<{ session?: SessionRecord; error?: string }> {
    const session = await storage.getActiveSession();
    if (!session) return { error: 'No active session running.' };
    this.clearLockTimer();
    const updated = await storage.updateSessionState(session.id, {
      phase: 'ended',
      endedAt: Date.now(),
    });
    this.notifyChange();
    return { session: updated ?? undefined };
  }

  async kickTeam(teamId: string): Promise<{ ok: boolean; error?: string }> {
    const session = await storage.getActiveSession();
    if (!session) return { ok: false, error: 'No active session running.' };
    const removed = await storage.removeTeam(session.id, teamId);
    if (!removed) return { ok: false, error: 'Team not found in active session.' };
    this.notifyChange();
    return { ok: true };
  }

  async joinSession(
    joinCode: string,
    teamName: string,
    captainName: string,
  ): Promise<{
    session?: SessionRecord;
    team?: TeamRecord;
    error?: string;
    status?: number;
  }> {
    const cleanCode = joinCode.trim().toUpperCase();
    const cleanTeam = teamName.trim().slice(0, 40);
    const cleanCaptain = captainName.trim().slice(0, 40);

    if (!cleanCode) return { error: 'Session join code is required.', status: 400 };
    if (cleanTeam.length < 2) {
      return { error: 'Team name must be at least 2 characters.', status: 400 };
    }

    const session = await storage.getSessionByJoinCode(cleanCode);
    if (!session) {
      return { error: 'No live quiz session matches that join code.', status: 404 };
    }
    if (session.phase === 'ended') {
      return { error: 'This quiz session has already ended.', status: 410 };
    }

    const existing = await storage.getTeamByNameInSession(session.id, cleanTeam);
    if (existing) {
      return {
        error: 'A team with that name has already joined this session. Choose a distinct team name.',
        status: 409,
      };
    }

    const team = await storage.createTeam(crypto.randomUUID(), session.id, cleanTeam, cleanCaptain);
    this.notifyChange();
    return { session, team };
  }

  async submitAnswer(
    sessionId: string,
    teamId: string,
    optionIndex: number,
  ): Promise<{
    accepted?: boolean;
    optionIndex?: number;
    submittedAt?: number;
    elapsedMs?: number;
    error?: string;
    status?: number;
  }> {
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) {
      return { error: 'Invalid answer option.', status: 400 };
    }

    const session = await storage.getSessionById(sessionId);
    if (!session || session.phase === 'ended') {
      return { error: 'Session is not active.', status: 410 };
    }
    if (session.phase !== 'active' || !session.questionStartedAt || !session.questionEndsAt) {
      return { error: 'Submissions are currently closed for this question.', status: 409 };
    }

    const now = Date.now();
    if (now > session.questionEndsAt) {
      this.clearLockTimer();
      await storage.updateSessionState(session.id, { phase: 'locked' });
      this.notifyChange();
      return { error: 'Time expired. Answer window is locked.', status: 409 };
    }

    const team = await storage.getTeamById(teamId);
    if (!team || team.sessionId !== session.id) {
      return { error: 'Team is not registered in this session.', status: 403 };
    }

    const questions = await storage.listQuestionsForQuiz(session.quizId);
    const question = questions[session.currentQuestionIndex];
    if (!question) {
      return { error: 'Active question not found.', status: 404 };
    }

    const elapsedMs = Math.max(0, Math.min(now - session.questionStartedAt, QUESTION_DURATION_MS));
    const isCorrect = optionIndex === question.correctOptionIndex;
    const pointsAwarded = calculateSpeedScore(isCorrect, elapsedMs, QUESTION_DURATION_MS);

    const inserted = await storage.recordSubmissionAtomically({
      id: crypto.randomUUID(),
      sessionId: session.id,
      questionId: question.id,
      teamId: team.id,
      optionIndex,
      isCorrect,
      pointsAwarded,
      elapsedMs,
      submittedAt: now,
    });

    if (!inserted) {
      return { error: 'Your team has already locked in an answer for this question.', status: 409 };
    }

    this.notifyChange();

    // CRITICAL ANTI-CHEAT: Do NOT return isCorrect or pointsAwarded while question is active!
    return {
      accepted: true,
      optionIndex,
      submittedAt: now,
      elapsedMs,
    };
  }

  private async buildLeaderboard(sessionId: string): Promise<LeaderboardEntry[]> {
    const teams = await storage.listTeamsForSession(sessionId);
    const onlineIds = this.onlineTeamLookup();

    return teams.map((team, idx) => {
      const rank = idx + 1;
      const rankDelta = team.prevRank !== null ? team.prevRank - rank : null;
      return {
        teamId: team.id,
        teamName: team.name,
        captainName: team.captainName,
        rank,
        prevRank: team.prevRank,
        rankDelta,
        totalScore: team.totalScore,
        lastDelta: team.lastDelta,
        correctCount: team.correctCount,
        answeredCount: team.answeredCount,
        avgResponseMs:
          team.answeredCount > 0 ? Math.round(team.totalResponseMs / team.answeredCount) : null,
        isOnline: onlineIds.has(team.id),
      };
    });
  }

  async getPublicSnapshot(teamId?: string): Promise<PublicSessionSnapshot> {
    const serverNow = Date.now();
    const session = (await storage.getActiveSession()) ?? (await storage.getLatestSession());

    if (!session) {
      return {
        serverNow,
        session: null,
        activeQuestion: null,
        reveal: null,
        teamCount: 0,
        onlineTeamCount: 0,
        answeredCount: 0,
        leaderboard: [],
        myTeam: null,
        mySubmission: null,
        myHistory: [],
      };
    }

    const questions = await storage.listQuestionsForQuiz(session.quizId);
    const currentQuestion: QuestionRecord | null =
      session.currentQuestionIndex >= 0 && session.currentQuestionIndex < questions.length
        ? questions[session.currentQuestionIndex]
        : null;

    const showQuestionContent =
      currentQuestion !== null &&
      (session.phase === 'active' || session.phase === 'locked' || session.phase === 'revealed');

    const activeQuestion = showQuestionContent
      ? {
          id: currentQuestion.id,
          index: session.currentQuestionIndex,
          prompt: currentQuestion.prompt,
          options: currentQuestion.options,
        }
      : null;

    const submissions = currentQuestion
      ? await storage.listSubmissionsForQuestion(session.id, currentQuestion.id)
      : [];

    let reveal: QuestionRevealData | null = null;
    if (currentQuestion && session.phase === 'revealed') {
      const dist: [number, number, number, number] = [0, 0, 0, 0];
      for (const s of submissions) {
        if (s.optionIndex >= 0 && s.optionIndex <= 3) {
          dist[s.optionIndex] += 1;
        }
      }
      reveal = {
        correctOptionIndex: currentQuestion.correctOptionIndex,
        explanation: currentQuestion.explanation,
        distribution: dist,
        totalResponses: submissions.length,
      };
    }

    const leaderboard = await this.buildLeaderboard(session.id);
    const onlineTeamCount = leaderboard.filter((t) => t.isOnline).length;

    // Prevent leaking score deltas, correctness, or rank jumps while a question is still active or unrevealed
    const isRoundSealed = session.phase === 'active' || session.phase === 'locked';
    const currentSubByTeam = new Map<string, SubmissionRecord>();
    for (const s of submissions) {
      currentSubByTeam.set(s.teamId, s);
    }

    const safeLeaderboard = isRoundSealed
      ? leaderboard
          .map((entry) => {
            const curSub = currentSubByTeam.get(entry.teamId);
            const maskedScore = Math.max(0, entry.totalScore - (curSub?.pointsAwarded ?? 0));
            const maskedCorrect = Math.max(0, entry.correctCount - (curSub?.isCorrect ? 1 : 0));
            const maskedAnswered = Math.max(0, entry.answeredCount - (curSub ? 1 : 0));
            return {
              ...entry,
              totalScore: maskedScore,
              correctCount: maskedCorrect,
              answeredCount: maskedAnswered,
              lastDelta: 0,
              rankDelta: 0,
            };
          })
          .sort((a, b) => {
            if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
            if (a.prevRank !== null && b.prevRank !== null) return a.prevRank - b.prevRank;
            return a.teamName.localeCompare(b.teamName);
          })
          .map((entry, idx) => ({
            ...entry,
            rank: idx + 1,
          }))
      : leaderboard;

    let myTeam: PublicSessionSnapshot['myTeam'] = null;
    let mySubmission: ParticipantSubmissionView | null = null;
    let myHistory: ParticipantRecordItem[] = [];

    if (teamId) {
      const teamSubs = storage.listSubmissionsForTeam(session.id, teamId);
      const questionById = new Map<string, QuestionRecord>();
      for (const q of questions) {
        questionById.set(q.id, q);
      }

      myHistory = teamSubs
        .map((sub): ParticipantRecordItem | null => {
          const q = questionById.get(sub.questionId);
          if (!q) return null;
          const isSubSealed = Boolean(
            isRoundSealed && currentQuestion && sub.questionId === currentQuestion.id,
          );
          return {
            questionId: q.id,
            questionIndex: q.orderIndex,
            questionPrompt: q.prompt,
            optionIndex: sub.optionIndex,
            optionText: q.options[sub.optionIndex] ?? '',
            elapsedMs: sub.elapsedMs,
            submittedAt: sub.submittedAt,
            status: isSubSealed ? 'sealed' : sub.isCorrect ? 'correct' : 'incorrect',
            ...(isSubSealed ? {} : { pointsAwarded: sub.pointsAwarded }),
          };
        })
        .filter((item): item is ParticipantRecordItem => item !== null)
        .sort((a, b) => a.questionIndex - b.questionIndex);

      const safeEntry = safeLeaderboard.find((t) => t.teamId === teamId);
      if (safeEntry) {
        myTeam = {
          id: safeEntry.teamId,
          name: safeEntry.teamName,
          captainName: safeEntry.captainName,
          totalScore: safeEntry.totalScore,
          rank: safeEntry.rank,
          lastDelta: safeEntry.lastDelta,
          correctCount: safeEntry.correctCount,
          answeredCount: safeEntry.answeredCount,
          recordedCount: myHistory.length,
          avgResponseMs: safeEntry.avgResponseMs,
        };
      }

      if (currentQuestion) {
        const sub = currentSubByTeam.get(teamId) ??
          storage.getTeamSubmissionForQuestion(session.id, currentQuestion.id, teamId);
        if (sub) {
          const canRevealOutcome =
            session.phase === 'revealed' ||
            session.phase === 'leaderboard' ||
            session.phase === 'ended';
          mySubmission = {
            optionIndex: sub.optionIndex,
            optionText: currentQuestion.options[sub.optionIndex] ?? '',
            submittedAt: sub.submittedAt,
            elapsedMs: sub.elapsedMs,
            ...(canRevealOutcome
              ? {
                  isCorrect: sub.isCorrect,
                  pointsAwarded: sub.pointsAwarded,
                }
              : {}),
          };
        }
      }
    }

    return {
      serverNow,
      session: {
        id: session.id,
        quizId: session.quizId,
        joinCode: session.joinCode,
        title: session.title,
        phase: session.phase,
        currentQuestionIndex: session.currentQuestionIndex,
        totalQuestions: questions.length,
        questionStartedAt: session.questionStartedAt,
        questionEndsAt: session.questionEndsAt,
      },
      activeQuestion,
      reveal,
      teamCount: leaderboard.length,
      onlineTeamCount,
      answeredCount: submissions.length,
      leaderboard: safeLeaderboard,
      myTeam,
      mySubmission,
      myHistory,
    };
  }

  async getAdminSnapshot(): Promise<AdminLiveSnapshot> {
    const base = await this.getPublicSnapshot();
    const session = (await storage.getActiveSession()) ?? (await storage.getLatestSession());
    if (!session) {
      return {
        ...base,
        answeredTeamIds: [],
        adminQuestions: [],
      };
    }
    const questions = await storage.listQuestionsForQuiz(session.quizId);
    const currentQuestion =
      session.currentQuestionIndex >= 0 && session.currentQuestionIndex < questions.length
        ? questions[session.currentQuestionIndex]
        : null;
    const submissions = currentQuestion
      ? await storage.listSubmissionsForQuestion(session.id, currentQuestion.id)
      : [];

    const fullLeaderboard = await this.buildLeaderboard(session.id);

    return {
      ...base,
      leaderboard: fullLeaderboard,
      answeredTeamIds: submissions.map((s) => s.teamId),
      adminQuestions: questions,
    };
  }
}

export const quizEngine = new QuizEngine();
