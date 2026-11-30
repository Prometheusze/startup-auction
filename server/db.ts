import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { getSupabaseAdmin, markSupabaseHealthy, runSupabaseSync } from './supabase.ts';
import type {
  QuestionRecord,
  QuizRecord,
  SessionPhase,
  SessionRecord,
  SubmissionRecord,
  TeamRecord,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'quiz.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    order_index INTEGER NOT NULL,
    prompt TEXT NOT NULL,
    options_json TEXT NOT NULL,
    correct_option_index INTEGER NOT NULL,
    explanation TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_questions_quiz_order
    ON questions(quiz_id, order_index);

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    quiz_id TEXT NOT NULL,
    join_code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    phase TEXT NOT NULL,
    current_question_index INTEGER NOT NULL DEFAULT -1,
    question_started_at INTEGER,
    question_ends_at INTEGER,
    created_at INTEGER NOT NULL,
    ended_at INTEGER,
    FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS teams (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    name TEXT NOT NULL,
    captain_name TEXT NOT NULL DEFAULT '',
    total_score INTEGER NOT NULL DEFAULT 0,
    correct_count INTEGER NOT NULL DEFAULT 0,
    answered_count INTEGER NOT NULL DEFAULT 0,
    total_response_ms INTEGER NOT NULL DEFAULT 0,
    last_delta INTEGER NOT NULL DEFAULT 0,
    prev_rank INTEGER,
    joined_at INTEGER NOT NULL,
    UNIQUE(session_id, name),
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    team_id TEXT NOT NULL,
    option_index INTEGER NOT NULL,
    is_correct INTEGER NOT NULL,
    points_awarded INTEGER NOT NULL,
    elapsed_ms INTEGER NOT NULL,
    submitted_at INTEGER NOT NULL,
    UNIQUE(session_id, question_id, team_id),
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
  );
`);

export interface AdminCredentialRow {
  password_hash: string;
  salt: string;
  created_at: number;
}

export function getStoredAdminCredential(): AdminCredentialRow | null {
  const row = db
    .prepare('SELECT password_hash, salt, created_at FROM admin_credentials WHERE id = 1')
    .get() as AdminCredentialRow | undefined;
  return row ?? null;
}

export function claimAdminCredentialOnce(passwordHash: string, salt: string): boolean {
  const createdAt = Date.now();
  const result = db
    .prepare(
      'INSERT OR IGNORE INTO admin_credentials (id, password_hash, salt, created_at) VALUES (1, ?, ?, ?)',
    )
    .run(passwordHash, salt, createdAt);
  if (result.changes === 1) {
    runSupabaseSync('claimAdminCredentialOnce', (sb) =>
      sb.from('admin_credentials').upsert({
        id: 1,
        password_hash: passwordHash,
        salt,
        created_at: createdAt,
      }),
    );
    return true;
  }
  return false;
}

export function listQuizzes(): Array<QuizRecord & { questionCount: number }> {
  const rows = db
    .prepare(`
      SELECT q.id, q.title, q.description, q.created_at, q.updated_at,
             COUNT(qu.id) AS question_count
      FROM quizzes q
      LEFT JOIN questions qu ON qu.quiz_id = q.id
      GROUP BY q.id
      ORDER BY q.updated_at DESC
    `)
    .all() as Array<{
    id: string;
    title: string;
    description: string;
    created_at: number;
    updated_at: number;
    question_count: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    questionCount: r.question_count,
  }));
}

export function getQuizById(quizId: string): QuizRecord | null {
  const r = db
    .prepare('SELECT id, title, description, created_at, updated_at FROM quizzes WHERE id = ?')
    .get(quizId) as
    | { id: string; title: string; description: string; created_at: number; updated_at: number }
    | undefined;
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function createQuiz(id: string, title: string, description: string): QuizRecord {
  const now = Date.now();
  db.prepare(
    'INSERT INTO quizzes (id, title, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
  ).run(id, title, description, now, now);
  runSupabaseSync('createQuiz', (sb) =>
    sb.from('quizzes').upsert({ id, title, description, created_at: now, updated_at: now }),
  );
  return { id, title, description, createdAt: now, updatedAt: now };
}

export function updateQuizMeta(quizId: string, title: string, description: string): QuizRecord | null {
  const now = Date.now();
  const res = db
    .prepare('UPDATE quizzes SET title = ?, description = ?, updated_at = ? WHERE id = ?')
    .run(title, description, now, quizId);
  if (res.changes === 0) return null;
  runSupabaseSync('updateQuizMeta', (sb) =>
    sb.from('quizzes').update({ title, description, updated_at: now }).eq('id', quizId),
  );
  return getQuizById(quizId);
}

export function deleteQuiz(quizId: string): boolean {
  const res = db.prepare('DELETE FROM quizzes WHERE id = ?').run(quizId);
  if (res.changes > 0) {
    runSupabaseSync('deleteQuiz', (sb) => sb.from('quizzes').delete().eq('id', quizId));
    return true;
  }
  return false;
}

export function listQuestionsForQuiz(quizId: string): QuestionRecord[] {
  const rows = db
    .prepare(`
      SELECT id, quiz_id, order_index, prompt, options_json, correct_option_index, explanation
      FROM questions
      WHERE quiz_id = ?
      ORDER BY order_index ASC
    `)
    .all(quizId) as Array<{
    id: string;
    quiz_id: string;
    order_index: number;
    prompt: string;
    options_json: string;
    correct_option_index: number;
    explanation: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    quizId: r.quiz_id,
    orderIndex: r.order_index,
    prompt: r.prompt,
    options: JSON.parse(r.options_json) as [string, string, string, string],
    correctOptionIndex: r.correct_option_index,
    explanation: r.explanation,
  }));
}

export function saveQuestion(question: Omit<QuestionRecord, 'orderIndex'> & { orderIndex?: number }): QuestionRecord {
  const existing = db
    .prepare('SELECT id, order_index FROM questions WHERE id = ? AND quiz_id = ?')
    .get(question.id, question.quizId) as { id: string; order_index: number } | undefined;

  let orderIndex = question.orderIndex;
  if (existing) {
    orderIndex = orderIndex ?? existing.order_index;
    db.prepare(`
      UPDATE questions
      SET order_index = ?, prompt = ?, options_json = ?, correct_option_index = ?, explanation = ?
      WHERE id = ? AND quiz_id = ?
    `).run(
      orderIndex,
      question.prompt,
      JSON.stringify(question.options),
      question.correctOptionIndex,
      question.explanation,
      question.id,
      question.quizId,
    );
  } else {
    if (orderIndex === undefined) {
      const maxRow = db
        .prepare('SELECT COALESCE(MAX(order_index), -1) AS max_idx FROM questions WHERE quiz_id = ?')
        .get(question.quizId) as { max_idx: number };
      orderIndex = maxRow.max_idx + 1;
    }
    db.prepare(`
      INSERT INTO questions (id, quiz_id, order_index, prompt, options_json, correct_option_index, explanation)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      question.id,
      question.quizId,
      orderIndex,
      question.prompt,
      JSON.stringify(question.options),
      question.correctOptionIndex,
      question.explanation,
    );
  }

  const updatedAt = Date.now();
  db.prepare('UPDATE quizzes SET updated_at = ? WHERE id = ?').run(updatedAt, question.quizId);

  const saved: QuestionRecord = {
    id: question.id,
    quizId: question.quizId,
    orderIndex,
    prompt: question.prompt,
    options: question.options,
    correctOptionIndex: question.correctOptionIndex,
    explanation: question.explanation,
  };

  runSupabaseSync('saveQuestion', (sb) =>
    sb.from('questions').upsert({
      id: saved.id,
      quiz_id: saved.quizId,
      order_index: saved.orderIndex,
      prompt: saved.prompt,
      options_json: JSON.stringify(saved.options),
      correct_option_index: saved.correctOptionIndex,
      explanation: saved.explanation,
    }),
  );
  runSupabaseSync('touchQuiz', (sb) =>
    sb.from('quizzes').update({ updated_at: updatedAt }).eq('id', saved.quizId),
  );

  return saved;
}

export function deleteQuestion(quizId: string, questionId: string): boolean {
  const updatedAt = Date.now();
  const tx = db.transaction(() => {
    const res = db
      .prepare('DELETE FROM questions WHERE id = ? AND quiz_id = ?')
      .run(questionId, quizId);
    if (res.changes === 0) return false;
    const remaining = db
      .prepare('SELECT id FROM questions WHERE quiz_id = ? ORDER BY order_index ASC')
      .all(quizId) as Array<{ id: string }>;
    const updateOrder = db.prepare('UPDATE questions SET order_index = ? WHERE id = ?');
    remaining.forEach((row, idx) => updateOrder.run(idx, row.id));
    db.prepare('UPDATE quizzes SET updated_at = ? WHERE id = ?').run(updatedAt, quizId);
    return true;
  });
  const deleted = tx();
  if (deleted) {
    runSupabaseSync('deleteQuestion', (sb) =>
      sb.from('questions').delete().eq('id', questionId).eq('quiz_id', quizId),
    );
    const reindexed = listQuestionsForQuiz(quizId);
    if (reindexed.length > 0) {
      runSupabaseSync('reindexQuestions', (sb) =>
        sb.from('questions').upsert(
          reindexed.map((q) => ({
            id: q.id,
            quiz_id: q.quizId,
            order_index: q.orderIndex,
            prompt: q.prompt,
            options_json: JSON.stringify(q.options),
            correct_option_index: q.correctOptionIndex,
            explanation: q.explanation,
          })),
        ),
      );
    }
  }
  return deleted;
}

export function reorderQuestions(quizId: string, orderedIds: string[]): QuestionRecord[] {
  const updatedAt = Date.now();
  const tx = db.transaction(() => {
    const updateOrder = db.prepare('UPDATE questions SET order_index = ? WHERE id = ? AND quiz_id = ?');
    orderedIds.forEach((id, idx) => updateOrder.run(idx, id, quizId));
    db.prepare('UPDATE quizzes SET updated_at = ? WHERE id = ?').run(updatedAt, quizId);
  });
  tx();
  const questions = listQuestionsForQuiz(quizId);
  if (questions.length > 0) {
    runSupabaseSync('reorderQuestions', (sb) =>
      sb.from('questions').upsert(
        questions.map((q) => ({
          id: q.id,
          quiz_id: q.quizId,
          order_index: q.orderIndex,
          prompt: q.prompt,
          options_json: JSON.stringify(q.options),
          correct_option_index: q.correctOptionIndex,
          explanation: q.explanation,
        })),
      ),
    );
  }
  return questions;
}

function mapSessionRow(r: {
  id: string;
  quiz_id: string;
  join_code: string;
  title: string;
  phase: string;
  current_question_index: number;
  question_started_at: number | null;
  question_ends_at: number | null;
  created_at: number;
  ended_at: number | null;
}): SessionRecord {
  return {
    id: r.id,
    quizId: r.quiz_id,
    joinCode: r.join_code,
    title: r.title,
    phase: r.phase as SessionPhase,
    currentQuestionIndex: r.current_question_index,
    questionStartedAt: r.question_started_at,
    questionEndsAt: r.question_ends_at,
    createdAt: r.created_at,
    endedAt: r.ended_at,
  };
}

export function getLatestSession(): SessionRecord | null {
  const row = db
    .prepare('SELECT * FROM sessions ORDER BY created_at DESC LIMIT 1')
    .get() as Parameters<typeof mapSessionRow>[0] | undefined;
  return row ? mapSessionRow(row) : null;
}

export function getActiveSession(): SessionRecord | null {
  const row = db
    .prepare("SELECT * FROM sessions WHERE phase != 'ended' ORDER BY created_at DESC LIMIT 1")
    .get() as Parameters<typeof mapSessionRow>[0] | undefined;
  return row ? mapSessionRow(row) : null;
}

export function getSessionByJoinCode(joinCode: string): SessionRecord | null {
  const row = db
    .prepare('SELECT * FROM sessions WHERE UPPER(join_code) = UPPER(?) LIMIT 1')
    .get(joinCode.trim()) as Parameters<typeof mapSessionRow>[0] | undefined;
  return row ? mapSessionRow(row) : null;
}

export function getSessionById(sessionId: string): SessionRecord | null {
  const row = db
    .prepare('SELECT * FROM sessions WHERE id = ? LIMIT 1')
    .get(sessionId) as Parameters<typeof mapSessionRow>[0] | undefined;
  return row ? mapSessionRow(row) : null;
}

export function insertSession(session: SessionRecord): SessionRecord {
  db.prepare(`
    INSERT INTO sessions (
      id, quiz_id, join_code, title, phase, current_question_index,
      question_started_at, question_ends_at, created_at, ended_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    session.id,
    session.quizId,
    session.joinCode,
    session.title,
    session.phase,
    session.currentQuestionIndex,
    session.questionStartedAt,
    session.questionEndsAt,
    session.createdAt,
    session.endedAt,
  );
  runSupabaseSync('insertSession', (sb) =>
    sb.from('sessions').upsert({
      id: session.id,
      quiz_id: session.quizId,
      join_code: session.joinCode,
      title: session.title,
      phase: session.phase,
      current_question_index: session.currentQuestionIndex,
      question_started_at: session.questionStartedAt,
      question_ends_at: session.questionEndsAt,
      created_at: session.createdAt,
      ended_at: session.endedAt,
    }),
  );
  return session;
}

export function updateSessionState(
  sessionId: string,
  fields: Partial<
    Pick<
      SessionRecord,
      'phase' | 'currentQuestionIndex' | 'questionStartedAt' | 'questionEndsAt' | 'endedAt'
    >
  >,
): SessionRecord | null {
  const current = getSessionById(sessionId);
  if (!current) return null;
  const next = { ...current, ...fields };
  db.prepare(`
    UPDATE sessions
    SET phase = ?, current_question_index = ?, question_started_at = ?, question_ends_at = ?, ended_at = ?
    WHERE id = ?
  `).run(
    next.phase,
    next.currentQuestionIndex,
    next.questionStartedAt,
    next.questionEndsAt,
    next.endedAt,
    sessionId,
  );
  runSupabaseSync('updateSessionState', (sb) =>
    sb
      .from('sessions')
      .update({
        phase: next.phase,
        current_question_index: next.currentQuestionIndex,
        question_started_at: next.questionStartedAt,
        question_ends_at: next.questionEndsAt,
        ended_at: next.endedAt,
      })
      .eq('id', sessionId),
  );
  return next;
}

function mapTeamRow(r: {
  id: string;
  session_id: string;
  name: string;
  captain_name: string;
  total_score: number;
  correct_count: number;
  answered_count: number;
  total_response_ms: number;
  last_delta: number;
  prev_rank: number | null;
  joined_at: number;
}): TeamRecord {
  return {
    id: r.id,
    sessionId: r.session_id,
    name: r.name,
    captainName: r.captain_name,
    totalScore: r.total_score,
    correctCount: r.correct_count,
    answeredCount: r.answered_count,
    totalResponseMs: r.total_response_ms,
    lastDelta: r.last_delta,
    prevRank: r.prev_rank,
    joinedAt: r.joined_at,
  };
}

export function listTeamsForSession(sessionId: string): TeamRecord[] {
  const rows = db
    .prepare(`
      SELECT * FROM teams
      WHERE session_id = ?
      ORDER BY total_score DESC, correct_count DESC, total_response_ms ASC, joined_at ASC
    `)
    .all(sessionId) as Array<Parameters<typeof mapTeamRow>[0]>;
  return rows.map(mapTeamRow);
}

export function getTeamById(teamId: string): TeamRecord | null {
  const row = db
    .prepare('SELECT * FROM teams WHERE id = ? LIMIT 1')
    .get(teamId) as Parameters<typeof mapTeamRow>[0] | undefined;
  return row ? mapTeamRow(row) : null;
}

export function getTeamByNameInSession(sessionId: string, name: string): TeamRecord | null {
  const row = db
    .prepare('SELECT * FROM teams WHERE session_id = ? AND LOWER(name) = LOWER(?) LIMIT 1')
    .get(sessionId, name.trim()) as Parameters<typeof mapTeamRow>[0] | undefined;
  return row ? mapTeamRow(row) : null;
}

export function createTeam(id: string, sessionId: string, name: string, captainName: string): TeamRecord {
  const now = Date.now();
  db.prepare(`
    INSERT INTO teams (id, session_id, name, captain_name, joined_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, sessionId, name.trim(), captainName.trim(), now);
  const team = getTeamById(id)!;
  runSupabaseSync('createTeam', (sb) =>
    sb.from('teams').upsert({
      id: team.id,
      session_id: team.sessionId,
      name: team.name,
      captain_name: team.captainName,
      total_score: team.totalScore,
      correct_count: team.correctCount,
      answered_count: team.answeredCount,
      total_response_ms: team.totalResponseMs,
      last_delta: team.lastDelta,
      prev_rank: team.prevRank,
      joined_at: team.joinedAt,
    }),
  );
  return team;
}

export function removeTeam(sessionId: string, teamId: string): boolean {
  const res = db
    .prepare('DELETE FROM teams WHERE id = ? AND session_id = ?')
    .run(teamId, sessionId);
  if (res.changes > 0) {
    runSupabaseSync('removeTeam', (sb) =>
      sb.from('teams').delete().eq('id', teamId).eq('session_id', sessionId),
    );
    return true;
  }
  return false;
}

export function snapshotTeamPreviousRanks(sessionId: string): void {
  const teams = listTeamsForSession(sessionId);
  const tx = db.transaction(() => {
    const stmt = db.prepare('UPDATE teams SET prev_rank = ?, last_delta = 0 WHERE id = ?');
    teams.forEach((team, idx) => {
      stmt.run(idx + 1, team.id);
    });
  });
  tx();
  const updatedTeams = listTeamsForSession(sessionId);
  if (updatedTeams.length > 0) {
    runSupabaseSync('snapshotTeamPreviousRanks', (sb) =>
      sb.from('teams').upsert(
        updatedTeams.map((t) => ({
          id: t.id,
          session_id: t.sessionId,
          name: t.name,
          captain_name: t.captainName,
          total_score: t.totalScore,
          correct_count: t.correctCount,
          answered_count: t.answeredCount,
          total_response_ms: t.totalResponseMs,
          last_delta: t.lastDelta,
          prev_rank: t.prevRank,
          joined_at: t.joinedAt,
        })),
      ),
    );
  }
}

export function listSubmissionsForQuestion(sessionId: string, questionId: string): SubmissionRecord[] {
  const rows = db
    .prepare(`
      SELECT id, session_id, question_id, team_id, option_index, is_correct, points_awarded, elapsed_ms, submitted_at
      FROM submissions
      WHERE session_id = ? AND question_id = ?
    `)
    .all(sessionId, questionId) as Array<{
    id: string;
    session_id: string;
    question_id: string;
    team_id: string;
    option_index: number;
    is_correct: number;
    points_awarded: number;
    elapsed_ms: number;
    submitted_at: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    sessionId: r.session_id,
    questionId: r.question_id,
    teamId: r.team_id,
    optionIndex: r.option_index,
    isCorrect: r.is_correct === 1,
    pointsAwarded: r.points_awarded,
    elapsedMs: r.elapsed_ms,
    submittedAt: r.submitted_at,
  }));
}

export function getTeamSubmissionForQuestion(
  sessionId: string,
  questionId: string,
  teamId: string,
): SubmissionRecord | null {
  const r = db
    .prepare(`
      SELECT id, session_id, question_id, team_id, option_index, is_correct, points_awarded, elapsed_ms, submitted_at
      FROM submissions
      WHERE session_id = ? AND question_id = ? AND team_id = ?
      LIMIT 1
    `)
    .get(sessionId, questionId, teamId) as
    | {
        id: string;
        session_id: string;
        question_id: string;
        team_id: string;
        option_index: number;
        is_correct: number;
        points_awarded: number;
        elapsed_ms: number;
        submitted_at: number;
      }
    | undefined;
  if (!r) return null;
  return {
    id: r.id,
    sessionId: r.session_id,
    questionId: r.question_id,
    teamId: r.team_id,
    optionIndex: r.option_index,
    isCorrect: r.is_correct === 1,
    pointsAwarded: r.points_awarded,
    elapsedMs: r.elapsed_ms,
    submittedAt: r.submitted_at,
  };
}

export function listSubmissionsForTeam(sessionId: string, teamId: string): SubmissionRecord[] {
  const rows = db
    .prepare(`
      SELECT id, session_id, question_id, team_id, option_index, is_correct, points_awarded, elapsed_ms, submitted_at
      FROM submissions
      WHERE session_id = ? AND team_id = ?
      ORDER BY submitted_at ASC
    `)
    .all(sessionId, teamId) as Array<{
    id: string;
    session_id: string;
    question_id: string;
    team_id: string;
    option_index: number;
    is_correct: number;
    points_awarded: number;
    elapsed_ms: number;
    submitted_at: number;
  }>;

  return rows.map((r) => ({
    id: r.id,
    sessionId: r.session_id,
    questionId: r.question_id,
    teamId: r.team_id,
    optionIndex: r.option_index,
    isCorrect: r.is_correct === 1,
    pointsAwarded: r.points_awarded,
    elapsedMs: r.elapsed_ms,
    submittedAt: r.submitted_at,
  }));
}

export function recordSubmissionAtomically(sub: SubmissionRecord): boolean {
  const tx = db.transaction(() => {
    const insertRes = db
      .prepare(`
        INSERT OR IGNORE INTO submissions (
          id, session_id, question_id, team_id, option_index,
          is_correct, points_awarded, elapsed_ms, submitted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        sub.id,
        sub.sessionId,
        sub.questionId,
        sub.teamId,
        sub.optionIndex,
        sub.isCorrect ? 1 : 0,
        sub.pointsAwarded,
        sub.elapsedMs,
        sub.submittedAt,
      );

    if (insertRes.changes === 0) return false;

    db.prepare(`
      UPDATE teams
      SET
        total_score = total_score + ?,
        correct_count = correct_count + ?,
        answered_count = answered_count + 1,
        total_response_ms = total_response_ms + ?,
        last_delta = ?
      WHERE id = ? AND session_id = ?
    `).run(
      sub.pointsAwarded,
      sub.isCorrect ? 1 : 0,
      sub.elapsedMs,
      sub.pointsAwarded,
      sub.teamId,
      sub.sessionId,
    );

    return true;
  });

  const inserted = tx();
  if (inserted) {
    runSupabaseSync('recordSubmission', (sb) =>
      sb.from('submissions').upsert({
        id: sub.id,
        session_id: sub.sessionId,
        question_id: sub.questionId,
        team_id: sub.teamId,
        option_index: sub.optionIndex,
        is_correct: sub.isCorrect,
        points_awarded: sub.pointsAwarded,
        elapsed_ms: sub.elapsedMs,
        submitted_at: sub.submittedAt,
      }),
    );
    const updatedTeam = getTeamById(sub.teamId);
    if (updatedTeam) {
      runSupabaseSync('updateTeamScore', (sb) =>
        sb
          .from('teams')
          .update({
            total_score: updatedTeam.totalScore,
            correct_count: updatedTeam.correctCount,
            answered_count: updatedTeam.answeredCount,
            total_response_ms: updatedTeam.totalResponseMs,
            last_delta: updatedTeam.lastDelta,
          })
          .eq('id', updatedTeam.id),
      );
    }
  }
  return inserted;
}

export function clearSubmissionsForQuestion(sessionId: string, questionId: string): void {
  const tx = db.transaction(() => {
    const subs = listSubmissionsForQuestion(sessionId, questionId);
    for (const s of subs) {
      db.prepare(`
        UPDATE teams
        SET
          total_score = MAX(0, total_score - ?),
          correct_count = MAX(0, correct_count - ?),
          answered_count = MAX(0, answered_count - 1),
          total_response_ms = MAX(0, total_response_ms - ?),
          last_delta = 0
        WHERE id = ? AND session_id = ?
      `).run(s.pointsAwarded, s.isCorrect ? 1 : 0, s.elapsedMs, s.teamId, sessionId);
    }
    db.prepare('DELETE FROM submissions WHERE session_id = ? AND question_id = ?').run(
      sessionId,
      questionId,
    );
  });
  tx();

  runSupabaseSync('clearSubmissions', (sb) =>
    sb.from('submissions').delete().eq('session_id', sessionId).eq('question_id', questionId),
  );
  const updatedTeams = listTeamsForSession(sessionId);
  if (updatedTeams.length > 0) {
    runSupabaseSync('syncTeamsAfterClear', (sb) =>
      sb.from('teams').upsert(
        updatedTeams.map((t) => ({
          id: t.id,
          session_id: t.sessionId,
          name: t.name,
          captain_name: t.captainName,
          total_score: t.totalScore,
          correct_count: t.correctCount,
          answered_count: t.answeredCount,
          total_response_ms: t.totalResponseMs,
          last_delta: t.lastDelta,
          prev_rank: t.prevRank,
          joined_at: t.joinedAt,
        })),
      ),
    );
  }
}

export async function hydrateFromSupabase(): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;

  try {
    const [credRes, quizzesRes, questionsRes, sessionsRes, teamsRes, subsRes] = await Promise.all([
      sb.from('admin_credentials').select('*'),
      sb.from('quizzes').select('*'),
      sb.from('questions').select('*'),
      sb.from('sessions').select('*'),
      sb.from('teams').select('*'),
      sb.from('submissions').select('*'),
    ]);

    const firstError =
      credRes.error ??
      quizzesRes.error ??
      questionsRes.error ??
      sessionsRes.error ??
      teamsRes.error ??
      subsRes.error;

    if (firstError) {
      markSupabaseHealthy(false, firstError.message);
      console.warn(
        `[Supabase] Connected, but tables are not ready yet (${firstError.message}). Run supabase/schema.sql in Supabase SQL Editor. Continuing with local SQLite.`,
      );
      return;
    }

    const tx = db.transaction(() => {
      const upsertCred = db.prepare(`
        INSERT INTO admin_credentials (id, password_hash, salt, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          password_hash = excluded.password_hash,
          salt = excluded.salt,
          created_at = excluded.created_at
      `);
      for (const r of credRes.data ?? []) {
        upsertCred.run(r.id, r.password_hash, r.salt, Number(r.created_at));
      }

      const upsertQuiz = db.prepare(`
        INSERT INTO quizzes (id, title, description, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          created_at = excluded.created_at,
          updated_at = excluded.updated_at
      `);
      for (const r of quizzesRes.data ?? []) {
        upsertQuiz.run(r.id, r.title, r.description ?? '', Number(r.created_at), Number(r.updated_at));
      }

      const upsertQuestion = db.prepare(`
        INSERT INTO questions (id, quiz_id, order_index, prompt, options_json, correct_option_index, explanation)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          quiz_id = excluded.quiz_id,
          order_index = excluded.order_index,
          prompt = excluded.prompt,
          options_json = excluded.options_json,
          correct_option_index = excluded.correct_option_index,
          explanation = excluded.explanation
      `);
      for (const r of questionsRes.data ?? []) {
        upsertQuestion.run(
          r.id,
          r.quiz_id,
          Number(r.order_index),
          r.prompt,
          r.options_json,
          Number(r.correct_option_index),
          r.explanation ?? '',
        );
      }

      const upsertSess = db.prepare(`
        INSERT INTO sessions (
          id, quiz_id, join_code, title, phase, current_question_index,
          question_started_at, question_ends_at, created_at, ended_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          quiz_id = excluded.quiz_id,
          join_code = excluded.join_code,
          title = excluded.title,
          phase = excluded.phase,
          current_question_index = excluded.current_question_index,
          question_started_at = excluded.question_started_at,
          question_ends_at = excluded.question_ends_at,
          created_at = excluded.created_at,
          ended_at = excluded.ended_at
      `);
      for (const r of sessionsRes.data ?? []) {
        upsertSess.run(
          r.id,
          r.quiz_id,
          r.join_code,
          r.title,
          r.phase,
          Number(r.current_question_index),
          r.question_started_at !== null ? Number(r.question_started_at) : null,
          r.question_ends_at !== null ? Number(r.question_ends_at) : null,
          Number(r.created_at),
          r.ended_at !== null ? Number(r.ended_at) : null,
        );
      }

      const upsertTeam = db.prepare(`
        INSERT INTO teams (
          id, session_id, name, captain_name, total_score, correct_count,
          answered_count, total_response_ms, last_delta, prev_rank, joined_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          session_id = excluded.session_id,
          name = excluded.name,
          captain_name = excluded.captain_name,
          total_score = excluded.total_score,
          correct_count = excluded.correct_count,
          answered_count = excluded.answered_count,
          total_response_ms = excluded.total_response_ms,
          last_delta = excluded.last_delta,
          prev_rank = excluded.prev_rank,
          joined_at = excluded.joined_at
      `);
      for (const r of teamsRes.data ?? []) {
        upsertTeam.run(
          r.id,
          r.session_id,
          r.name,
          r.captain_name ?? '',
          Number(r.total_score),
          Number(r.correct_count),
          Number(r.answered_count),
          Number(r.total_response_ms),
          Number(r.last_delta),
          r.prev_rank !== null ? Number(r.prev_rank) : null,
          Number(r.joined_at),
        );
      }

      const upsertSub = db.prepare(`
        INSERT INTO submissions (
          id, session_id, question_id, team_id, option_index,
          is_correct, points_awarded, elapsed_ms, submitted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          session_id = excluded.session_id,
          question_id = excluded.question_id,
          team_id = excluded.team_id,
          option_index = excluded.option_index,
          is_correct = excluded.is_correct,
          points_awarded = excluded.points_awarded,
          elapsed_ms = excluded.elapsed_ms,
          submitted_at = excluded.submitted_at
      `);
      for (const r of subsRes.data ?? []) {
        upsertSub.run(
          r.id,
          r.session_id,
          r.question_id,
          r.team_id,
          Number(r.option_index),
          r.is_correct ? 1 : 0,
          Number(r.points_awarded),
          Number(r.elapsed_ms),
          Number(r.submitted_at),
        );
      }
    });

    tx();
    markSupabaseHealthy(true);
    console.log('[Supabase] Hydrated quiz persistence via @supabase/server.');
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    markSupabaseHealthy(false, message);
    console.warn(`[Supabase] Hydration skipped (${message}). Continuing with local SQLite.`);
  }
}
