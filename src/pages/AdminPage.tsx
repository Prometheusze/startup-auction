import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  KeyRound,
  Lock,
  LogOut,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Shield,
  Square,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { CountdownTimer } from '../components/quiz/CountdownTimer';
import { DistributionChart } from '../components/quiz/DistributionChart';
import { useLiveSession } from '../contexts/SessionContext';
import { api, ApiError } from '../lib/api';
import { OPTION_LETTERS } from '../../shared/scoring';
import {
  type AdminQuestion,
  type QuizSummary,
  USER_ASSETS,
} from '../types/quiz';

type AdminTab = 'stage' | 'bank';

export function AdminPage() {
  const {
    adminToken,
    adminSnapshot,
    clockOffsetMs,
    setAdminAuth,
    applyAdminSnapshot,
  } = useLiveSession();

  // Auth state
  const [authStatus, setAuthStatus] = useState<{
    configuredByEnv: boolean;
    needsSetup: boolean;
  } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('stage');
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<AdminQuestion[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmEndSession, setConfirmEndSession] = useState(false);
  const [launchQuizId, setLaunchQuizId] = useState<string>('');

  // Create Quiz form
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizDesc, setNewQuizDesc] = useState('');
  const [creatingQuiz, setCreatingQuiz] = useState(false);

  // Question Editor form
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [deletingQuizId, setDeletingQuizId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getAdminAuthStatus()
      .then((status) => {
        if (!cancelled) {
          setAuthStatus(status);
          setAuthLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthError('Unable to reach the server authentication endpoint.');
          setAuthLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadQuizzes = useCallback(async () => {
    if (!adminToken) return;
    try {
      const res = await api.listQuizzes(adminToken);
      setQuizzes(res.quizzes);
      setSelectedQuizId((prev) => {
        if (prev && res.quizzes.some((q) => q.id === prev)) return prev;
        return res.quizzes[0]?.id ?? null;
      });
      setLaunchQuizId((prev) => {
        if (prev && res.quizzes.some((q) => q.id === prev)) return prev;
        return res.quizzes.find((q) => q.questionCount > 0)?.id ?? res.quizzes[0]?.id ?? '';
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAdminAuth(null);
      } else {
        setActionError(err instanceof Error ? err.message : 'Failed to load quizzes.');
      }
    }
  }, [adminToken, setAdminAuth]);

  const loadSelectedQuizQuestions = useCallback(async () => {
    if (!adminToken || !selectedQuizId) {
      setQuizQuestions([]);
      return;
    }
    try {
      const res = await api.getQuizQuestions(adminToken, selectedQuizId);
      setQuizQuestions(res.questions);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load questions.');
    }
  }, [adminToken, selectedQuizId]);

  useEffect(() => {
    if (!adminToken) return;
    loadQuizzes();
    api
      .getAdminLive(adminToken)
      .then((snap) => applyAdminSnapshot(snap))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          setAdminAuth(null);
        }
      });
  }, [adminToken, loadQuizzes, applyAdminSnapshot, setAdminAuth]);

  useEffect(() => {
    loadSelectedQuizQuestions();
  }, [loadSelectedQuizQuestions]);

  // Auth handlers
  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 8) {
      setAuthError('Passcode must be at least 8 characters long.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await api.setupAdminPassword(passcode);
      setAdminAuth(res.token);
      setPasscode('');
      setConfirmPasscode('');
      setAuthStatus({ configuredByEnv: false, needsSetup: false });
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Setup failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const res = await api.loginAdmin(passcode);
      setAdminAuth(res.token);
      setPasscode('');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  // Quiz Bank handlers
  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);
    setCreatingQuiz(true);
    try {
      const res = await api.createQuiz(adminToken, newQuizTitle, newQuizDesc);
      setNewQuizTitle('');
      setNewQuizDesc('');
      await loadQuizzes();
      setSelectedQuizId(res.quiz.id);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to create quiz.');
    } finally {
      setCreatingQuiz(false);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (!adminToken) return;
    setActionError(null);
    try {
      await api.deleteQuiz(adminToken, quizId);
      setDeletingQuizId(null);
      if (selectedQuizId === quizId) {
        setSelectedQuizId(null);
        resetQuestionForm();
      }
      await loadQuizzes();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to delete quiz.');
    }
  };

  const resetQuestionForm = () => {
    setEditingQuestionId(null);
    setQPrompt('');
    setQOptions(['', '', '', '']);
    setQCorrectIndex(0);
    setQExplanation('');
  };

  const startEditQuestion = (q: AdminQuestion) => {
    setEditingQuestionId(q.id);
    setQPrompt(q.prompt);
    setQOptions([...q.options] as [string, string, string, string]);
    setQCorrectIndex(q.correctOptionIndex);
    setQExplanation(q.explanation);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !selectedQuizId) return;
    setActionError(null);
    setSavingQuestion(true);
    try {
      const res = await api.saveQuestion(adminToken, selectedQuizId, {
        id: editingQuestionId ?? undefined,
        prompt: qPrompt,
        options: qOptions,
        correctOptionIndex: qCorrectIndex,
        explanation: qExplanation,
      });
      setQuizQuestions(res.questions);
      resetQuestionForm();
      await loadQuizzes();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to save question.');
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!adminToken || !selectedQuizId) return;
    setActionError(null);
    try {
      const res = await api.deleteQuestion(adminToken, selectedQuizId, questionId);
      setQuizQuestions(res.questions);
      if (editingQuestionId === questionId) resetQuestionForm();
      await loadQuizzes();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to delete question.');
    }
  };

  const handleMoveQuestion = async (index: number, direction: -1 | 1) => {
    if (!adminToken || !selectedQuizId) return;
    const target = index + direction;
    if (target < 0 || target >= quizQuestions.length) return;
    const reordered = [...quizQuestions];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setQuizQuestions(reordered);
    try {
      const res = await api.reorderQuestions(
        adminToken,
        selectedQuizId,
        reordered.map((q) => q.id),
      );
      setQuizQuestions(res.questions);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to reorder questions.');
      loadSelectedQuizQuestions();
    }
  };

  // Live Stage Control handlers
  const runStageAction = async (fn: () => Promise<typeof adminSnapshot>) => {
    setActionError(null);
    setActionBusy(true);
    try {
      const snap = await fn();
      if (snap) applyAdminSnapshot(snap);
      setConfirmEndSession(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAdminAuth(null);
      } else {
        setActionError(err instanceof ApiError ? err.message : 'Stage command failed.');
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked in restricted frame
    }
  };

  // Unauthenticated Gate
  if (!adminToken) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
        <div className="overflow-hidden rounded-2xl border border-[#272730] bg-[#121216]">
          <div className="relative h-36 overflow-hidden border-b border-[#272730]">
            <img
              src={USER_ASSETS.roulette}
              alt="Admin Console Roulette Backdrop"
              className="h-full w-full object-cover object-center opacity-40"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121216] via-[#121216]/60 to-transparent"
            />
            <div className="absolute inset-x-0 bottom-0 p-6">
              <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF37]">
                <Shield className="h-4 w-4" />
                <span>Restricted Host Endpoint</span>
              </div>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#F5F3EF]">
                Admin Dashboard
              </h1>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            {authLoading ? (
              <p className="text-sm text-[#A1A1AA]">Checking host credentials...</p>
            ) : authStatus?.needsSetup ? (
              <form onSubmit={handleAdminSetup} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F5F3EF]">
                    First-Run Admin Setup
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                    Claim the host console by creating an admin passcode (at least 8 characters).
                    It is salted and hashed with scrypt in your database, and this setup route
                    locks permanently once claimed.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="setup-passcode"
                    className="mb-1.5 block text-xs font-medium text-[#D4D4D8]"
                  >
                    New Admin Passcode
                  </label>
                  <input
                    id="setup-passcode"
                    type="password"
                    required
                    minLength={8}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-4 py-2.5 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="confirm-passcode"
                    className="mb-1.5 block text-xs font-medium text-[#D4D4D8]"
                  >
                    Confirm Admin Passcode
                  </label>
                  <input
                    id="confirm-passcode"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-4 py-2.5 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-[#EF4444]/40 bg-[#450A0A]/50 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  {authSubmitting ? 'Securing Console...' : 'Claim Admin Passcode'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#F5F3EF]">
                    Host Sign In
                  </h2>
                  <p className="mt-1 text-xs text-[#A1A1AA]">
                    {authStatus?.configuredByEnv
                      ? 'Authenticate with the server-configured ADMIN_PASSCODE.'
                      : 'Enter your claimed Admin Passcode to unlock stage controls and private answer keys.'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="admin-passcode"
                    className="mb-1.5 block text-xs font-medium text-[#D4D4D8]"
                  >
                    Admin Passcode
                  </label>
                  <input
                    id="admin-passcode"
                    type="password"
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter passcode"
                    className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-4 py-2.5 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-[#EF4444]/40 bg-[#450A0A]/50 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  {authSubmitting ? 'Verifying...' : 'Unlock Admin Dashboard'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Authenticated Admin Workspace
  const session = adminSnapshot?.session ?? null;
  const isLiveSession = session !== null && session.phase !== 'ended';
  const stageQuestions = adminSnapshot?.adminQuestions ?? [];
  const answeredSet = new Set(adminSnapshot?.answeredTeamIds ?? []);
  const nextQuestionIndex = session ? session.currentQuestionIndex + 1 : 0;
  const hasNextQuestion = isLiveSession && nextQuestionIndex < stageQuestions.length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header Bar */}
      <div className="relative mb-6 overflow-hidden rounded-2xl border border-[#272730] bg-[#121216]">
        <img
          src={USER_ASSETS.roulette}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#121216] via-[#121216]/90 to-[#121216]/75"
        />

        <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF37]">
              <Shield className="h-3.5 w-3.5" />
              <span>Authenticated Host Console</span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#F5F3EF] sm:text-3xl">
              Admin Dashboard
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#272730] bg-[#09090B] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('stage')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'stage'
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                }`}
              >
                Live Stage Control
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bank')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'bank'
                    ? 'bg-[#D4AF37] text-[#09090B]'
                    : 'text-[#A1A1AA] hover:text-[#F5F3EF]'
                }`}
              >
                Question Bank ({quizzes.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAdminAuth(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272730] bg-[#09090B] px-3.5 py-2 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#EF4444]/50 hover:text-[#FCA5A5] whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-[#EF4444]/40 bg-[#450A0A]/50 px-4 py-3 text-sm text-[#FCA5A5]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: LIVE STAGE DIRECTOR */}
      {activeTab === 'stage' && (
        <div className="space-y-6">
          {/* Launch New Session Bar */}
          <div className="rounded-xl border border-[#272730] bg-[#121216] p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="launch-quiz-select"
                  className="mb-1.5 block text-xs font-medium text-[#A1A1AA]"
                >
                  Select Quiz Deck to Host Live
                </label>
                {quizzes.length === 0 ? (
                  <p className="text-sm text-[#D4D4D8]">
                    No quizzes authored yet. Switch to the{' '}
                    <button
                      type="button"
                      onClick={() => setActiveTab('bank')}
                      className="font-semibold text-[#D4AF37] underline"
                    >
                      Question Bank
                    </button>{' '}
                    tab to create your first quiz and add questions.
                  </p>
                ) : (
                  <select
                    id="launch-quiz-select"
                    value={launchQuizId}
                    onChange={(e) => setLaunchQuizId(e.target.value)}
                    className="w-full max-w-md rounded-lg border border-[#2E2E38] bg-[#09090B] px-3.5 py-2.5 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                  >
                    {quizzes.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title} ({q.questionCount}{' '}
                        {q.questionCount === 1 ? 'question' : 'questions'})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {quizzes.length > 0 && (
                <button
                  type="button"
                  disabled={actionBusy || !launchQuizId}
                  onClick={() =>
                    runStageAction(() => api.startSession(adminToken, launchQuizId))
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] disabled:opacity-50 whitespace-nowrap"
                >
                  <Radio className="h-4 w-4" />
                  {isLiveSession ? 'Start Fresh Session' : 'Launch Live Session'}
                </button>
              )}
            </div>
          </div>

          {isLiveSession && session ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column: Question Release Queue */}
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-xl border border-[#272730] bg-[#121216] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-display text-base font-semibold text-[#F5F3EF]">
                      Question Queue
                    </h2>
                    <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                      {stageQuestions.length} total
                    </span>
                  </div>

                  <div className="space-y-2">
                    {stageQuestions.map((q, idx) => {
                      const isCurrent = session.currentQuestionIndex === idx;
                      return (
                        <div
                          key={q.id}
                          className={`rounded-lg border p-3 transition-colors ${
                            isCurrent
                              ? 'border-[#D4AF37]/70 bg-[#D4AF37]/10'
                              : 'border-[#272730] bg-[#0E0E12]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[#D4AF37] tabular-nums">
                              Q{idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                runStageAction(() => api.releaseQuestion(adminToken, idx))
                              }
                              className="inline-flex items-center gap-1 rounded bg-[#1E1E26] px-2.5 py-1 text-xs font-semibold text-[#F5F3EF] transition-colors hover:bg-[#D4AF37] hover:text-[#09090B] disabled:opacity-50 whitespace-nowrap"
                            >
                              <Play className="h-3 w-3" />
                              {isCurrent ? 'Re-run 50s' : 'Release 50s'}
                            </button>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#D4D4D8]">
                            {q.prompt}
                          </p>
                          <div className="mt-2 text-[11px] text-[#A1A1AA]">
                            Key:{' '}
                            <span className="font-mono font-semibold text-[#34D399]">
                              {OPTION_LETTERS[q.correctOptionIndex]}
                            </span>{' '}
                            — {q.options[q.correctOptionIndex]}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Column: Live Control Deck & Team Monitor */}
              <div className="space-y-6 lg:col-span-8">
                {/* Active Session Telemetry & Controls */}
                <div className="rounded-xl border border-[#272730] bg-[#121216] p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#272730] pb-5">
                    <div>
                      <div className="text-xs text-[#A1A1AA]">Active Session</div>
                      <h2 className="mt-0.5 font-display text-2xl font-bold text-[#F5F3EF]">
                        {session.title}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                        <span>
                          Phase:{' '}
                          <strong className="uppercase text-[#D4AF37]">{session.phase}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {adminSnapshot?.onlineTeamCount ?? 0} online /{' '}
                          {adminSnapshot?.teamCount ?? 0} registered
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 rounded-lg border border-[#D4AF37]/40 bg-[#09090B] px-4 py-2.5">
                      <div>
                        <div className="text-[11px] text-[#A1A1AA]">Participant Join Code</div>
                        <div className="font-mono text-2xl font-bold tracking-widest text-[#D4AF37] tabular-nums">
                          {session.joinCode}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(session.joinCode)}
                        aria-label="Copy join code"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#272730] text-[#D4D4D8] transition-colors hover:border-[#D4AF37]/60 hover:text-[#D4AF37]"
                      >
                        {copiedCode ? (
                          <Check className="h-4 w-4 text-[#34D399]" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Active Countdown & Response Progress */}
                  {session.currentQuestionIndex >= 0 && (
                    <div className="mt-5 space-y-4">
                      <CountdownTimer
                        key={`${session.currentQuestionIndex}-${session.questionEndsAt ?? 'none'}`}
                        phase={session.phase}
                        endsAt={session.questionEndsAt}
                        clockOffsetMs={clockOffsetMs}
                        compact
                      />

                      <div className="rounded-lg border border-[#272730] bg-[#0E0E12] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                          <span className="font-mono font-semibold text-[#D4AF37] tabular-nums">
                            Question {session.currentQuestionIndex + 1} of {session.totalQuestions}
                          </span>
                          <span className="font-mono tabular-nums text-[#F5F3EF]">
                            {adminSnapshot?.answeredCount ?? 0} / {adminSnapshot?.teamCount ?? 0}{' '}
                            teams answered
                          </span>
                        </div>
                        <p className="mt-2 font-display text-lg font-semibold text-[#F5F3EF]">
                          {stageQuestions[session.currentQuestionIndex]?.prompt}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Primary Stage Controls */}
                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    {hasNextQuestion && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runStageAction(() =>
                            api.releaseQuestion(adminToken, nextQuestionIndex),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] disabled:opacity-50 whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Release Question {nextQuestionIndex + 1} (50s)
                      </button>
                    )}

                    {session.phase === 'active' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => runStageAction(() => api.lockQuestion(adminToken))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#F59E0B]/50 bg-[#451A03]/60 px-4 py-2.5 text-xs font-semibold text-[#FCD34D] transition-colors hover:bg-[#78350F]/70 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Lock Early
                      </button>
                    )}

                    {(session.phase === 'active' || session.phase === 'locked') && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => runStageAction(() => api.revealAnswer(adminToken))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/50 bg-[#064E3B]/70 px-4 py-2.5 text-xs font-semibold text-[#6EE7B7] transition-colors hover:bg-[#047857] disabled:opacity-50 whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Reveal Answer
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => runStageAction(() => api.showLeaderboard(adminToken))}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#3F3F46] bg-[#18181F] px-4 py-2.5 text-xs font-semibold text-[#F5F3EF] transition-colors hover:border-[#D4AF37]/60 hover:text-[#D4AF37] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      Show Leaderboard
                    </button>

                    {session.phase !== 'lobby' && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => runStageAction(() => api.returnToLobby(adminToken))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#272730] bg-[#121216] px-3.5 py-2.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:text-[#F5F3EF] disabled:opacity-50 whitespace-nowrap"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Lobby
                      </button>
                    )}

                    {!confirmEndSession ? (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => setConfirmEndSession(true)}
                        className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/40 px-3.5 py-2.5 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#450A0A]/50 whitespace-nowrap"
                      >
                        <Square className="h-3.5 w-3.5" />
                        End Session
                      </button>
                    ) : (
                      <div className="ml-auto flex items-center gap-2">
                        <span className="text-xs text-[#FCA5A5]">Confirm end?</span>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => runStageAction(() => api.endSession(adminToken))}
                          className="rounded-md bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C]"
                        >
                          Yes, End
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmEndSession(false)}
                          className="rounded-md border border-[#272730] px-3 py-1.5 text-xs text-[#A1A1AA] hover:text-[#F5F3EF]"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Revealed Distribution Summary */}
                  {session.phase === 'revealed' &&
                    adminSnapshot?.activeQuestion &&
                    adminSnapshot?.reveal && (
                      <div className="mt-6 border-t border-[#272730] pt-5">
                        <DistributionChart
                          options={adminSnapshot.activeQuestion.options}
                          reveal={adminSnapshot.reveal}
                        />
                      </div>
                    )}
                </div>

                {/* Live Competing Teams Table */}
                <div className="rounded-xl border border-[#272730] bg-[#121216] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-[#D4AF37]" />
                      <h3 className="font-display text-base font-semibold text-[#F5F3EF]">
                        Competing Teams Roster
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                      {adminSnapshot?.leaderboard.length ?? 0} joined
                    </span>
                  </div>

                  {!adminSnapshot || adminSnapshot.leaderboard.length === 0 ? (
                    <p className="py-6 text-center text-sm text-[#A1A1AA]">
                      Share code{' '}
                      <span className="font-mono font-bold text-[#D4AF37]">{session.joinCode}</span>{' '}
                      with teams so they can enter via the Participant Portal.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#272730] text-xs text-[#A1A1AA]">
                            <th className="py-2 pr-3">Rank</th>
                            <th className="py-2 pr-3">Team</th>
                            <th className="py-2 pr-3">Connection</th>
                            <th className="py-2 pr-3">Current Q</th>
                            <th className="py-2 pr-3 text-right">Score</th>
                            <th className="py-2 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#272730]/60">
                          {adminSnapshot.leaderboard.map((team) => {
                            const answered = answeredSet.has(team.teamId);
                            return (
                              <tr key={team.teamId}>
                                <td className="py-2.5 pr-3 font-mono font-bold text-[#D4AF37] tabular-nums">
                                  #{team.rank}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <div className="font-medium text-[#F5F3EF]">{team.teamName}</div>
                                  {team.captainName && (
                                    <div className="text-xs text-[#A1A1AA]">{team.captainName}</div>
                                  )}
                                </td>
                                <td className="py-2.5 pr-3 text-xs">
                                  <span
                                    className={
                                      team.isOnline ? 'text-[#34D399]' : 'text-[#71717A]'
                                    }
                                  >
                                    {team.isOnline ? 'Connected' : 'Offline'}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-3 text-xs">
                                  {session.currentQuestionIndex < 0 ? (
                                    <span className="text-[#71717A]">Lobby</span>
                                  ) : answered ? (
                                    <span className="font-medium text-[#34D399]">Locked In</span>
                                  ) : (
                                    <span className="text-[#F59E0B]">Waiting</span>
                                  )}
                                </td>
                                <td className="py-2.5 pr-3 text-right font-mono font-bold tabular-nums text-[#F5F3EF]">
                                  {team.totalScore.toLocaleString()}
                                </td>
                                <td className="py-2.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      runStageAction(() =>
                                        api.kickTeam(adminToken, team.teamId),
                                      )
                                    }
                                    className="text-xs text-[#A1A1AA] hover:text-[#FCA5A5]"
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#272730] bg-[#121216] px-6 py-12 text-center">
              <Radio className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]/60" />
              <h2 className="font-display text-xl font-bold text-[#F5F3EF]">
                No Live Session Running
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[#A1A1AA]">
                Select a quiz deck above and click Launch Live Session to generate a 6-character
                join code and open the lobby for teams.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: QUESTION BANK CRUD */}
      {activeTab === 'bank' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Quiz Decks */}
          <div className="space-y-4 lg:col-span-4">
            <form
              onSubmit={handleCreateQuiz}
              className="rounded-xl border border-[#272730] bg-[#121216] p-5 space-y-3"
            >
              <h2 className="font-display text-base font-semibold text-[#F5F3EF]">
                Create New Quiz Deck
              </h2>
              <div>
                <label htmlFor="quiz-title" className="mb-1 block text-xs text-[#A1A1AA]">
                  Quiz Title
                </label>
                <input
                  id="quiz-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={newQuizTitle}
                  onChange={(e) => setNewQuizTitle(e.target.value)}
                  placeholder="e.g. Startup Auction | E-Summit 2026"
                  className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-3 py-2 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="quiz-desc" className="mb-1 block text-xs text-[#A1A1AA]">
                  Description (Optional)
                </label>
                <input
                  id="quiz-desc"
                  type="text"
                  maxLength={400}
                  value={newQuizDesc}
                  onChange={(e) => setNewQuizDesc(e.target.value)}
                  placeholder="Theme or round notes"
                  className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-3 py-2 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={creatingQuiz}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {creatingQuiz ? 'Creating...' : 'Create Quiz Deck'}
              </button>
            </form>

            <div className="rounded-xl border border-[#272730] bg-[#121216] p-4">
              <h3 className="mb-3 text-xs font-semibold text-[#A1A1AA]">Saved Quiz Decks</h3>
              {quizzes.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#71717A]">
                  No quiz decks saved yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {quizzes.map((q) => {
                    const isSelected = q.id === selectedQuizId;
                    return (
                      <div
                        key={q.id}
                        className={`rounded-lg border p-3 transition-colors ${
                          isSelected
                            ? 'border-[#D4AF37]/70 bg-[#D4AF37]/10'
                            : 'border-[#272730] bg-[#0E0E12] hover:border-[#3F3F46]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedQuizId(q.id);
                              resetQuestionForm();
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="truncate text-sm font-semibold text-[#F5F3EF]">
                              {q.title}
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-[#A1A1AA] tabular-nums">
                              {q.questionCount}{' '}
                              {q.questionCount === 1 ? 'question' : 'questions'}
                            </div>
                          </button>

                          {deletingQuizId === q.id ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDeleteQuiz(q.id)}
                                className="rounded bg-[#DC2626] px-2 py-1 text-[11px] font-semibold text-white"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingQuizId(null)}
                                className="text-[11px] text-[#A1A1AA]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeletingQuizId(q.id)}
                              aria-label={`Delete ${q.title}`}
                              className="p-1 text-[#71717A] transition-colors hover:text-[#FCA5A5]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Question Authoring & List */}
          <div className="space-y-6 lg:col-span-8">
            {selectedQuizId ? (
              <>
                <form
                  onSubmit={handleSaveQuestion}
                  className="rounded-xl border border-[#272730] bg-[#121216] p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-bold text-[#F5F3EF]">
                      {editingQuestionId ? 'Edit Question' : 'Add Question'}
                    </h2>
                    {editingQuestionId && (
                      <button
                        type="button"
                        onClick={resetQuestionForm}
                        className="text-xs font-medium text-[#A1A1AA] hover:text-[#F5F3EF]"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div>
                    <label htmlFor="q-prompt" className="mb-1.5 block text-xs text-[#D4D4D8]">
                      Question Prompt
                    </label>
                    <textarea
                      id="q-prompt"
                      rows={2}
                      required
                      minLength={4}
                      maxLength={500}
                      value={qPrompt}
                      onChange={(e) => setQPrompt(e.target.value)}
                      placeholder="Write the exact question participants will see when released..."
                      className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-3.5 py-2.5 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {OPTION_LETTERS.map((letter, idx) => {
                      const isCorrect = qCorrectIndex === idx;
                      return (
                        <div
                          key={letter}
                          className={`rounded-lg border p-3 transition-colors ${
                            isCorrect
                              ? 'border-[#10B981]/60 bg-[#064E3B]/20'
                              : 'border-[#272730] bg-[#0E0E12]'
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <label
                              htmlFor={`opt-${letter}`}
                              className="font-mono text-xs font-bold text-[#D4AF37]"
                            >
                              Option {letter}
                            </label>
                            <button
                              type="button"
                              onClick={() => setQCorrectIndex(idx)}
                              className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                isCorrect
                                  ? 'bg-[#059669] text-white'
                                  : 'bg-[#1F1F27] text-[#A1A1AA] hover:text-[#F5F3EF]'
                              }`}
                            >
                              {isCorrect ? 'Correct Key' : 'Mark Correct'}
                            </button>
                          </div>
                          <input
                            id={`opt-${letter}`}
                            type="text"
                            required
                            maxLength={180}
                            value={qOptions[idx]}
                            onChange={(e) => {
                              const next = [...qOptions] as [string, string, string, string];
                              next[idx] = e.target.value;
                              setQOptions(next);
                            }}
                            placeholder={`Enter choice ${letter}`}
                            className="w-full rounded-md border border-[#2E2E38] bg-[#09090B] px-3 py-2 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label htmlFor="q-explanation" className="mb-1.5 block text-xs text-[#D4D4D8]">
                      Reveal Explanation (Optional — shown only after Reveal Answer)
                    </label>
                    <input
                      id="q-explanation"
                      type="text"
                      maxLength={500}
                      value={qExplanation}
                      onChange={(e) => setQExplanation(e.target.value)}
                      placeholder="Brief context explaining why the answer is correct"
                      className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-3.5 py-2 text-sm text-[#F5F3EF] focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingQuestion}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      {savingQuestion
                        ? 'Saving...'
                        : editingQuestionId
                          ? 'Update Question'
                          : 'Save Question to Deck'}
                    </button>
                  </div>
                </form>

                {/* Questions List */}
                <div className="rounded-xl border border-[#272730] bg-[#121216] p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-[#F5F3EF]">
                      Deck Questions ({quizQuestions.length})
                    </h3>
                    <span className="text-xs text-[#A1A1AA]">
                      Sealed on server until released live
                    </span>
                  </div>

                  {quizQuestions.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[#A1A1AA]">
                      No questions in this deck yet. Use the form above to add your first question.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {quizQuestions.map((q, idx) => (
                        <div
                          key={q.id}
                          className="rounded-lg border border-[#272730] bg-[#0E0E12] p-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="font-mono text-xs font-semibold text-[#D4AF37] tabular-nums">
                                Question {idx + 1} · 50s
                              </div>
                              <p className="mt-1 text-sm font-semibold text-[#F5F3EF]">
                                {q.prompt}
                              </p>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveQuestion(idx, -1)}
                                aria-label="Move question up"
                                className="rounded p-1.5 text-[#A1A1AA] hover:bg-[#1E1E26] hover:text-[#F5F3EF] disabled:opacity-30"
                              >
                                <ArrowUp className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === quizQuestions.length - 1}
                                onClick={() => handleMoveQuestion(idx, 1)}
                                aria-label="Move question down"
                                className="rounded p-1.5 text-[#A1A1AA] hover:bg-[#1E1E26] hover:text-[#F5F3EF] disabled:opacity-30"
                              >
                                <ArrowDown className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditQuestion(q)}
                                aria-label="Edit question"
                                className="rounded p-1.5 text-[#A1A1AA] hover:bg-[#1E1E26] hover:text-[#D4AF37]"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteQuestion(q.id)}
                                aria-label="Delete question"
                                className="rounded p-1.5 text-[#A1A1AA] hover:bg-[#1E1E26] hover:text-[#FCA5A5]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                            {q.options.map((opt, optIdx) => {
                              const isKey = optIdx === q.correctOptionIndex;
                              return (
                                <div
                                  key={optIdx}
                                  className={`rounded px-2.5 py-1.5 ${
                                    isKey
                                      ? 'bg-[#064E3B]/50 font-semibold text-[#6EE7B7]'
                                      : 'bg-[#16161D] text-[#A1A1AA]'
                                  }`}
                                >
                                  <span className="mr-1.5 font-mono font-bold">
                                    {OPTION_LETTERS[optIdx]}.
                                  </span>
                                  {opt}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-[#272730] bg-[#121216] px-6 py-14 text-center">
                <p className="text-sm text-[#A1A1AA]">
                  Create or select a quiz deck on the left to author and organize questions.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
