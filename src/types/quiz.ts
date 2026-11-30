export type SessionPhase =
  | 'lobby'
  | 'active'
  | 'locked'
  | 'revealed'
  | 'leaderboard'
  | 'ended';

export const USER_ASSETS = {
  roulette: '/assets/aistudio/image1_e50ced5a.jpg',
  godfather: '/assets/aistudio/WhatsApp_Image_2026-11-28_at_1.51.49_PM_f5bdf461.jpeg',
  aceCards: '/assets/aistudio/cartas-wallpaper-carta-coringa-arte-cart_30e9e1f7.jpg',
  fallingCards: '/assets/aistudio/WhatsApp_Image_2026-11-28_at_1.51.49_PM__1__00b724cb.jpeg',
  iedcLogo: '/assets/aistudio/image-0__2__774b302c.png',
} as const;

export interface QuizSummary {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  questionCount: number;
}

export interface AdminQuestion {
  id: string;
  quizId: string;
  orderIndex: number;
  prompt: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
  explanation: string;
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
  adminQuestions: AdminQuestion[];
}

export interface ParticipantSessionInfo {
  id: string;
  name: string;
  captainName: string;
  sessionId: string;
  joinCode: string;
}
