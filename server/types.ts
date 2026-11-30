export type SessionPhase =
  | 'lobby'
  | 'active'
  | 'locked'
  | 'revealed'
  | 'leaderboard'
  | 'ended';

export interface QuizRecord {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

export interface QuestionRecord {
  id: string;
  quizId: string;
  orderIndex: number;
  prompt: string;
  options: [string, string, string, string];
  correctOptionIndex: number; // NEVER exposed to participants before reveal
  explanation: string; // NEVER exposed to participants before reveal
}

export interface SessionRecord {
  id: string;
  quizId: string;
  joinCode: string;
  title: string;
  phase: SessionPhase;
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  createdAt: number;
  endedAt: number | null;
}

export interface TeamRecord {
  id: string;
  sessionId: string;
  name: string;
  captainName: string;
  totalScore: number;
  correctCount: number;
  answeredCount: number;
  totalResponseMs: number;
  lastDelta: number;
  prevRank: number | null;
  joinedAt: number;
}

export interface SubmissionRecord {
  id: string;
  sessionId: string;
  questionId: string;
  teamId: string;
  optionIndex: number;
  isCorrect: boolean;
  pointsAwarded: number;
  elapsedMs: number;
  submittedAt: number;
}

export interface LeaderboardEntry {
  teamId: string;
  teamName: string;
  captainName: string;
  rank: number;
  prevRank: number | null;
  rankDelta: number | null;
  totalScore: number;
  lastDelta: number;
  correctCount: number;
  answeredCount: number;
  avgResponseMs: number | null;
  isOnline: boolean;
}

export interface SanitizedActiveQuestion {
  id: string;
  index: number;
  prompt: string;
  options: [string, string, string, string];
}

export interface QuestionRevealData {
  correctOptionIndex: number;
  explanation: string;
  distribution: [number, number, number, number];
  totalResponses: number;
}

export interface ParticipantSubmissionView {
  optionIndex: number;
  optionText: string;
  submittedAt: number;
  elapsedMs: number;
  isCorrect?: boolean;
  pointsAwarded?: number;
}

export interface ParticipantRecordItem {
  questionId: string;
  questionIndex: number;
  questionPrompt: string;
  optionIndex: number;
  optionText: string;
  elapsedMs: number;
  submittedAt: number;
  status: 'sealed' | 'correct' | 'incorrect';
  pointsAwarded?: number;
}

export interface PublicSessionSnapshot {
  serverNow: number;
  session: {
    id: string;
    quizId: string;
    joinCode: string;
    title: string;
    phase: SessionPhase;
    currentQuestionIndex: number;
    totalQuestions: number;
    questionStartedAt: number | null;
    questionEndsAt: number | null;
  } | null;
  activeQuestion: SanitizedActiveQuestion | null;
  reveal: QuestionRevealData | null;
  teamCount: number;
  onlineTeamCount: number;
  answeredCount: number;
  leaderboard: LeaderboardEntry[];
  myTeam: {
    id: string;
    name: string;
    captainName: string;
    totalScore: number;
    rank: number | null;
    lastDelta: number;
    correctCount: number;
    answeredCount: number;
    recordedCount: number;
    avgResponseMs: number | null;
  } | null;
  mySubmission: ParticipantSubmissionView | null;
  myHistory: ParticipantRecordItem[];
}

export interface AdminLiveSnapshot extends PublicSessionSnapshot {
  answeredTeamIds: string[];
  adminQuestions: QuestionRecord[];
}
