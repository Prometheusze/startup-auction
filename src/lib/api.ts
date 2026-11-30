import type {
  AdminLiveSnapshot,
  AdminQuestion,
  ParticipantSessionInfo,
  PublicSessionSnapshot,
  QuizSummary,
} from '../types/quiz';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  }
  return data;
}

export const api = {
  // Auth
  getAdminAuthStatus: () =>
    request<{ configuredByEnv: boolean; needsSetup: boolean }>('/api/auth/admin/status'),

  setupAdminPassword: (password: string) =>
    request<{ token: string; role: 'admin' }>('/api/auth/admin/setup', {
      method: 'POST',
      body: { password },
    }),

  loginAdmin: (passcode: string) =>
    request<{ token: string; role: 'admin' }>('/api/auth/admin/login', {
      method: 'POST',
      body: { passcode },
    }),

  // Public
  getPublicLive: () => request<PublicSessionSnapshot>('/api/public/live'),

  // Participant
  joinSession: (joinCode: string, teamName: string, captainName: string) =>
    request<{
      token: string;
      team: ParticipantSessionInfo;
      snapshot: PublicSessionSnapshot;
    }>('/api/participant/join', {
      method: 'POST',
      body: { joinCode, teamName, captainName },
    }),

  getParticipantLive: (token: string) =>
    request<PublicSessionSnapshot>('/api/participant/live', { token }),

  submitAnswer: (token: string, optionIndex: number) =>
    request<{
      accepted: boolean;
      optionIndex: number;
      submittedAt: number;
      elapsedMs: number;
      snapshot: PublicSessionSnapshot;
    }>('/api/participant/answer', {
      method: 'POST',
      token,
      body: { optionIndex },
    }),

  // Admin — Quiz Bank
  listQuizzes: (token: string) =>
    request<{ quizzes: QuizSummary[] }>('/api/admin/quizzes', { token }),

  createQuiz: (token: string, title: string, description: string) =>
    request<{ quiz: QuizSummary }>('/api/admin/quizzes', {
      method: 'POST',
      token,
      body: { title, description },
    }),

  updateQuiz: (token: string, quizId: string, title: string, description: string) =>
    request<{ quiz: QuizSummary }>(`/api/admin/quizzes/${quizId}`, {
      method: 'PUT',
      token,
      body: { title, description },
    }),

  deleteQuiz: (token: string, quizId: string) =>
    request<{ ok: boolean }>(`/api/admin/quizzes/${quizId}`, {
      method: 'DELETE',
      token,
    }),

  getQuizQuestions: (token: string, quizId: string) =>
    request<{ quiz: QuizSummary; questions: AdminQuestion[] }>(
      `/api/admin/quizzes/${quizId}/questions`,
      { token },
    ),

  saveQuestion: (
    token: string,
    quizId: string,
    payload: {
      id?: string;
      prompt: string;
      options: [string, string, string, string];
      correctOptionIndex: number;
      explanation: string;
    },
  ) =>
    request<{ question: AdminQuestion; questions: AdminQuestion[] }>(
      `/api/admin/quizzes/${quizId}/questions`,
      {
        method: 'POST',
        token,
        body: payload,
      },
    ),

  deleteQuestion: (token: string, quizId: string, questionId: string) =>
    request<{ ok: boolean; questions: AdminQuestion[] }>(
      `/api/admin/quizzes/${quizId}/questions/${questionId}`,
      {
        method: 'DELETE',
        token,
      },
    ),

  reorderQuestions: (token: string, quizId: string, orderedIds: string[]) =>
    request<{ questions: AdminQuestion[] }>(
      `/api/admin/quizzes/${quizId}/questions/reorder`,
      {
        method: 'POST',
        token,
        body: { orderedIds },
      },
    ),

  // Admin — Live Stage Control
  getAdminLive: (token: string) =>
    request<AdminLiveSnapshot>('/api/admin/live', { token }),

  startSession: (token: string, quizId: string) =>
    request<AdminLiveSnapshot>('/api/admin/session/start', {
      method: 'POST',
      token,
      body: { quizId },
    }),

  releaseQuestion: (token: string, questionIndex: number) =>
    request<AdminLiveSnapshot>('/api/admin/session/release', {
      method: 'POST',
      token,
      body: { questionIndex },
    }),

  lockQuestion: (token: string) =>
    request<AdminLiveSnapshot>('/api/admin/session/lock', {
      method: 'POST',
      token,
    }),

  revealAnswer: (token: string) =>
    request<AdminLiveSnapshot>('/api/admin/session/reveal', {
      method: 'POST',
      token,
    }),

  showLeaderboard: (token: string) =>
    request<AdminLiveSnapshot>('/api/admin/session/leaderboard', {
      method: 'POST',
      token,
    }),

  returnToLobby: (token: string) =>
    request<AdminLiveSnapshot>('/api/admin/session/lobby', {
      method: 'POST',
      token,
    }),

  endSession: (token: string) =>
    request<AdminLiveSnapshot>('/api/admin/session/end', {
      method: 'POST',
      token,
    }),

  kickTeam: (token: string, teamId: string) =>
    request<AdminLiveSnapshot>(`/api/admin/session/teams/${teamId}`, {
      method: 'DELETE',
      token,
    }),
};
