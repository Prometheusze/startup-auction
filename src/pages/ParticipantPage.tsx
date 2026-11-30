import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  LogOut,
  Radio,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { OPTION_LETTERS } from '../../shared/scoring';
import { StandingsDisplay } from '../components/leaderboard/StandingsDisplay';
import { AnswerGrid } from '../components/quiz/AnswerGrid';
import { CountdownTimer } from '../components/quiz/CountdownTimer';
import { useLiveSession } from '../contexts/SessionContext';
import { api, ApiError } from '../lib/api';
import { USER_ASSETS } from '../types/quiz';

function formatRecordedClock(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ParticipantPage() {
  const {
    participantToken,
    participantTeam,
    publicSnapshot,
    clockOffsetMs,
    setParticipantAuth,
    applyPublicSnapshot,
  } = useLiveSession();

  const [joinCode, setJoinCode] = useState('');
  const [teamName, setTeamName] = useState('');
  const [captainName, setCaptainName] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const [submittingIndex, setSubmittingIndex] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [clockExpired, setClockExpired] = useState(false);

  const session = publicSnapshot?.session ?? null;
  const activeQuestion = publicSnapshot?.activeQuestion ?? null;
  const activeQuestionId = activeQuestion?.id ?? null;
  const phase = session?.phase ?? null;
  const questionEndsAt = session?.questionEndsAt ?? null;

  // Sync fresh participant snapshot on mount / token change so navigation never shows stale state
  useEffect(() => {
    if (!participantToken) return;
    let cancelled = false;
    api
      .getParticipantLive(participantToken)
      .then((snap) => {
        if (!cancelled) {
          applyPublicSnapshot(snap);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          setParticipantAuth(null, null);
          setSessionNotice('Your team session is no longer active. Rejoin with the live session code.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [participantToken, applyPublicSnapshot, setParticipantAuth]);

  // Detect if host removed this team from the current session via live snapshot
  useEffect(() => {
    if (
      participantToken &&
      participantTeam &&
      session &&
      participantTeam.sessionId === session.id &&
      publicSnapshot &&
      publicSnapshot.myTeam === null
    ) {
      setParticipantAuth(null, null);
      setSessionNotice('Your team was removed from the active session by the host.');
    }
  }, [participantToken, participantTeam, session, publicSnapshot, setParticipantAuth]);

  // Reset per-question transient UI state whenever the question or phase changes
  useEffect(() => {
    setSubmitError(null);
    setSubmittingIndex(null);
    setClockExpired(false);
  }, [activeQuestionId, phase, questionEndsAt]);

  const handleTimerExpire = useCallback(() => {
    setClockExpired(true);
  }, []);

  // Check if participant belongs to the currently active session
  const isRegisteredInCurrentSession =
    Boolean(participantToken && participantTeam && session) &&
    participantTeam?.sessionId === session?.id;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setSessionNotice(null);
    setJoining(true);
    try {
      const res = await api.joinSession(joinCode, teamName, captainName);
      setParticipantAuth(res.token, res.team);
      applyPublicSnapshot(res.snapshot);
    } catch (err) {
      setJoinError(err instanceof ApiError ? err.message : 'Unable to join quiz session.');
    } finally {
      setJoining(false);
    }
  };

  const handleLeave = () => {
    setParticipantAuth(null, null);
    setSubmitError(null);
    setSessionNotice(null);
  };

  const handleSubmitOption = async (optionIndex: number) => {
    if (!participantToken || submittingIndex !== null || clockExpired) return;
    setSubmitError(null);
    setSubmittingIndex(optionIndex);
    try {
      const res = await api.submitAnswer(participantToken, optionIndex);
      applyPublicSnapshot(res.snapshot);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setParticipantAuth(null, null);
        setSessionNotice('Your team session ended or was removed by the host.');
        return;
      }
      setSubmitError(err instanceof ApiError ? err.message : 'Submission failed.');
      // Re-sync live snapshot so UI immediately reflects server truth (e.g. already locked or submitted)
      api
        .getParticipantLive(participantToken)
        .then((snap) => applyPublicSnapshot(snap))
        .catch(() => {});
    } finally {
      setSubmittingIndex(null);
    }
  };

  // Unauthenticated / Not Joined View
  if (!isRegisteredInCurrentSession) {
    const activeOpenSession = session && session.phase !== 'ended' ? session : null;

    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-[#272730] bg-[#121216] lg:grid-cols-12">
          {/* Visual Brand Column */}
          <div className="relative min-h-[240px] lg:col-span-5">
            <img
              src={USER_ASSETS.godfather}
              alt="Startup Auction | E-Summit 2026 Quiz Table"
              className="h-full w-full object-cover object-top"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/40 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:to-[#121216]/90"
            />
            <div className="absolute inset-x-0 bottom-0 p-6">
              <div className="text-xs font-medium text-[#D4AF37]">Participant Portal</div>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#F5F3EF]">
                Take your seat at the table.
              </h1>
            </div>
          </div>

          {/* Registration Form Column */}
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <h2 className="font-display text-2xl font-bold text-[#F5F3EF]">Join Live Quiz</h2>
            <p className="mt-1.5 text-sm text-[#A1A1AA]">
              Enter the 6-character session code displayed by your host and register your team name.
            </p>

            {sessionNotice && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#451A03]/50 px-3.5 py-2.5 text-xs text-[#FCD34D]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {activeOpenSession ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D4AF37]/30 bg-[#1A1A22] px-4 py-3 text-xs">
                <div>
                  <span className="text-[#A1A1AA]">Open session: </span>
                  <span className="font-semibold text-[#F5F3EF]">{activeOpenSession.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinCode(activeOpenSession.joinCode)}
                  className="font-mono font-bold text-[#D4AF37] underline-offset-4 hover:underline"
                >
                  Use code {activeOpenSession.joinCode}
                </button>
              </div>
            ) : (
              <div className="mt-5 rounded-lg border border-[#272730] bg-[#18181F] px-4 py-3 text-xs text-[#A1A1AA]">
                No live session is currently open. Once your host starts a session from the Admin
                Dashboard, enter their join code below.
              </div>
            )}

            <form onSubmit={handleJoin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="join-code"
                  className="mb-1.5 block text-xs font-medium text-[#D4D4D8]"
                >
                  Session Join Code
                </label>
                <input
                  id="join-code"
                  type="text"
                  required
                  maxLength={12}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. K7P9Q2"
                  className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-4 py-3 font-mono text-base font-bold uppercase tracking-widest text-[#F5F3EF] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-[#52525B] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="team-name"
                  className="mb-1.5 block text-xs font-medium text-[#D4D4D8]"
                >
                  Team Name
                </label>
                <input
                  id="team-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="Enter your team name"
                  className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-4 py-3 text-sm text-[#F5F3EF] placeholder:text-[#52525B] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="captain-name"
                  className="mb-1.5 block text-xs font-medium text-[#D4D4D8]"
                >
                  Team Captain (Optional)
                </label>
                <input
                  id="captain-name"
                  type="text"
                  maxLength={40}
                  value={captainName}
                  onChange={(e) => setCaptainName(e.target.value)}
                  placeholder="Captain or lead player"
                  className="w-full rounded-lg border border-[#2E2E38] bg-[#09090B] px-4 py-3 text-sm text-[#F5F3EF] placeholder:text-[#52525B] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              {joinError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#EF4444]/40 bg-[#450A0A]/50 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{joinError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={joining}
                className="mt-2 flex w-full items-center justify-center rounded-lg bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {joining ? 'Joining Session...' : 'Join Live Quiz'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Joined Live Stage View
  const myTeam = publicSnapshot?.myTeam ?? null;
  const mySubmission = publicSnapshot?.mySubmission ?? null;
  const myHistory = publicSnapshot?.myHistory ?? [];
  const reveal = publicSnapshot?.reveal ?? null;
  const livePhase = session!.phase;
  const isRoundSealed = livePhase === 'active' || livePhase === 'locked';

  const hasSubmittedCurrent = mySubmission !== null;
  const answerInputDisabled =
    livePhase !== 'active' || clockExpired || hasSubmittedCurrent || submittingIndex !== null;

  const totalPoints = myTeam?.totalScore ?? 0;
  const roundPointsGain = !isRoundSealed ? (myTeam?.lastDelta ?? 0) : 0;
  const recordedCount = myTeam?.recordedCount ?? myHistory.length;
  const correctCount = myTeam?.correctCount ?? 0;
  const revealedAnsweredCount = myTeam?.answeredCount ?? 0;
  const totalTeams = publicSnapshot?.teamCount ?? 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Top Team & Live Points Counter Header */}
      <section
        aria-label="Team points and session summary"
        className="mb-6 overflow-hidden rounded-2xl border border-[#272730] bg-[#121216]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272730] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
              <span className="truncate font-medium text-[#D4AF37]">{session!.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Code {session!.joinCode}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
              <span className="truncate font-display text-lg font-bold text-[#F5F3EF] sm:text-xl">
                {myTeam?.name ?? participantTeam!.name}
              </span>
              {(myTeam?.captainName || participantTeam?.captainName) && (
                <span className="truncate text-xs text-[#A1A1AA]">
                  Captain: {myTeam?.captainName || participantTeam?.captainName}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLeave}
            title="Leave quiz session"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#272730] px-3 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-[#EF4444]/50 hover:text-[#FCA5A5]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Leave</span>
          </button>
        </div>

        {/* Live Points & Metrics Strip */}
        <div className="grid grid-cols-2 divide-y divide-[#272730] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {/* Primary Points Tally */}
          <div className="bg-[#17161C] px-4 py-3.5 sm:px-5">
            <div className="text-xs font-medium text-[#A1A1AA]">Total Points</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <span className="font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
                {totalPoints.toLocaleString()}
              </span>
              <span className="font-mono text-xs font-medium text-[#A1A1AA]">pts</span>
            </div>
            <div className="mt-0.5 min-h-[16px] font-mono text-xs tabular-nums">
              {roundPointsGain > 0 ? (
                <span className="font-semibold text-[#34D399]">
                  +{roundPointsGain.toLocaleString()} pts this round
                </span>
              ) : isRoundSealed && hasSubmittedCurrent ? (
                <span className="text-[#D4AF37]/85">Current answer sealed</span>
              ) : (
                <span className="text-[#71717A]">Server-counted total</span>
              )}
            </div>
          </div>

          {/* Current Standing */}
          <div className="px-4 py-3.5 sm:px-5">
            <div className="text-xs font-medium text-[#A1A1AA]">Standing</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#F5F3EF] tabular-nums">
              {myTeam?.rank ? `#${myTeam.rank}` : '—'}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#71717A] tabular-nums">
              {totalTeams > 0 ? `of ${totalTeams} ${totalTeams === 1 ? 'team' : 'teams'}` : 'Waiting'}
            </div>
          </div>

          {/* Recorded Answers Counter */}
          <div className="px-4 py-3.5 sm:px-5">
            <div className="text-xs font-medium text-[#A1A1AA]">Recorded</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#F5F3EF] tabular-nums">
              {recordedCount}
              <span className="text-sm font-normal text-[#71717A]">
                {' '}
                / {session!.totalQuestions}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-[#71717A]">
              {recordedCount === 1 ? '1 answer saved' : `${recordedCount} answers saved`}
            </div>
          </div>

          {/* Confirmed Accuracy & Speed */}
          <div className="px-4 py-3.5 sm:px-5">
            <div className="text-xs font-medium text-[#A1A1AA]">Accuracy</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#F5F3EF] tabular-nums">
              {correctCount}
              <span className="text-sm font-normal text-[#71717A]">
                {' '}
                / {revealedAnsweredCount}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#71717A] tabular-nums">
              {myTeam?.avgResponseMs != null
                ? `Avg ${(myTeam.avgResponseMs / 1000).toFixed(2)}s`
                : 'Confirmed rounds'}
            </div>
          </div>
        </div>
      </section>

      {/* Phase 1: Lobby Waiting Room */}
      {livePhase === 'lobby' && (
        <div className="grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-[#272730] bg-[#121216] md:grid-cols-12">
          <div className="relative min-h-[240px] md:col-span-5">
            <img
              src={USER_ASSETS.aceCards}
              alt="Crimson Ace of Spades cards artwork"
              className="h-full w-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121216] via-transparent to-black/25 md:bg-gradient-to-r md:from-transparent md:to-[#121216]"
            />
          </div>

          <div className="flex flex-col justify-center p-6 sm:p-8 md:col-span-7">
            <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF37]">
              <Clock className="h-4 w-4" />
              <span>Lobby Open · Awaiting Host</span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold text-[#F5F3EF] sm:text-3xl">
              You are seated and synchronized.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
              Keep this tab open. When the host releases Question 1, your 50-second timer and four
              answer options will appear automatically, and every locked-in answer will be recorded
              live here.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#272730] pt-5">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                  <Users className="h-3.5 w-3.5 text-[#D4AF37]" />
                  <span>Teams Seated</span>
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#F5F3EF] tabular-nums">
                  {publicSnapshot?.teamCount ?? 1}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A1A1AA]">Round Format</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
                  {session!.totalQuestions} Q · 50s
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Phase 2: Active / Locked / Revealed Question Stage */}
      {(livePhase === 'active' || livePhase === 'locked' || livePhase === 'revealed') &&
        activeQuestion && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#272730] bg-[#121216] p-5 sm:p-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                <span className="font-mono font-semibold text-[#D4AF37] tabular-nums">
                  Question {activeQuestion.index + 1} of {session!.totalQuestions}
                </span>
                <span className="font-mono tabular-nums">
                  {publicSnapshot?.answeredCount ?? 0} / {publicSnapshot?.teamCount ?? 0} teams
                  locked in
                </span>
              </div>

              <CountdownTimer
                key={`${activeQuestion.id}-${questionEndsAt ?? 'none'}`}
                phase={livePhase}
                endsAt={questionEndsAt}
                clockOffsetMs={clockOffsetMs}
                onExpire={handleTimerExpire}
              />

              <h2 className="mt-6 font-display text-2xl font-bold leading-snug text-[#F5F3EF] sm:text-3xl">
                {activeQuestion.prompt}
              </h2>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 flex items-center gap-2 rounded-lg border border-[#EF4444]/40 bg-[#450A0A]/50 px-3.5 py-2.5 text-xs text-[#FCA5A5]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="mt-6">
                <AnswerGrid
                  options={activeQuestion.options}
                  selectedIndex={mySubmission?.optionIndex ?? null}
                  disabled={answerInputDisabled}
                  submittingIndex={submittingIndex}
                  reveal={reveal}
                  onSelect={handleSubmitOption}
                />
              </div>

              {/* Live "What Is Being Recorded" Panel */}
              <div className="mt-6">
                {/* Active — Submitting Right Now */}
                {submittingIndex !== null && !hasSubmittedCurrent && (
                  <div className="rounded-xl border border-[#D4AF37]/40 bg-[#1A1A22] p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
                      <Radio className="h-4 w-4 animate-pulse" />
                      <span>Recording Selection on Server...</span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#E4E4E7]">
                      Locking in{' '}
                      <span className="font-mono font-bold text-[#F5F3EF]">
                        Option {OPTION_LETTERS[submittingIndex]}
                      </span>{' '}
                      — {activeQuestion.options[submittingIndex]}
                    </p>
                  </div>
                )}

                {/* Active — Open & Waiting for Team Selection */}
                {livePhase === 'active' &&
                  !clockExpired &&
                  !hasSubmittedCurrent &&
                  submittingIndex === null && (
                    <div className="rounded-xl border border-[#272730] bg-[#16161C] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
                          <Radio className="h-4 w-4" />
                          <span>Live Recording Ready · Question {activeQuestion.index + 1}</span>
                        </div>
                        <span className="font-mono text-xs text-[#A1A1AA]">
                          Up to 1,000 pts (500 base + 500 speed)
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                        No answer recorded yet. Tap one option above — your first selection locks
                        immediately with the server clock and cannot be altered.
                      </p>
                    </div>
                  )}

                {/* Recorded & Sealed (Active or Locked before Reveal) */}
                {hasSubmittedCurrent && !reveal && (
                  <div className="rounded-xl border border-[#D4AF37]/45 bg-[#191820] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
                        <Lock className="h-4 w-4" />
                        <span>Recorded &amp; Sealed by Server</span>
                      </div>
                      <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
                        {formatRecordedClock(mySubmission.submittedAt)}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#272730] pt-3 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <div className="text-xs text-[#A1A1AA]">Recorded Answer</div>
                        <div className="mt-0.5 text-sm font-semibold text-[#F5F3EF]">
                          <span className="mr-1.5 font-mono text-[#D4AF37]">
                            Option {OPTION_LETTERS[mySubmission.optionIndex]}
                          </span>
                          <span>— {mySubmission.optionText}</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#A1A1AA]">Server Time</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-[#D4AF37] tabular-nums">
                          {(mySubmission.elapsedMs / 1000).toFixed(2)}s
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-xs text-[#A1A1AA]">
                      Your response is permanently stored. Points will be calculated and added to
                      your top score once the host reveals the answer.
                    </p>
                  </div>
                )}

                {/* Locked / Expired Without Submission */}
                {(livePhase === 'locked' || (livePhase === 'active' && clockExpired)) &&
                  !hasSubmittedCurrent && (
                    <div className="rounded-xl border border-[#272730] bg-[#18181F] p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#A1A1AA]">
                        <Lock className="h-4 w-4" />
                        <span>Window Locked · No Answer Recorded</span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#A1A1AA]">
                        The 50-second submission window has closed (+0 pts for this round). Awaiting
                        host answer reveal.
                      </p>
                    </div>
                  )}

                {/* Revealed Outcome Feedback */}
                {livePhase === 'revealed' && reveal && (
                  <div
                    className={`rounded-xl border p-4 sm:p-5 ${
                      mySubmission?.isCorrect
                        ? 'border-[#10B981]/50 bg-[#064E3B]/30'
                        : 'border-[#EF4444]/40 bg-[#450A0A]/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        {mySubmission?.isCorrect ? (
                          <CheckCircle2 className="h-5 w-5 text-[#34D399]" />
                        ) : (
                          <XCircle className="h-5 w-5 text-[#F87171]" />
                        )}
                        <span className="font-display text-lg font-bold text-[#F5F3EF]">
                          {mySubmission?.isCorrect
                            ? 'Correct Answer Recorded'
                            : mySubmission
                              ? 'Incorrect Answer Recorded'
                              : 'No Submission Recorded'}
                        </span>
                      </div>

                      <div className="font-mono text-xl font-bold tabular-nums text-[#D4AF37]">
                        +{(mySubmission?.pointsAwarded ?? 0).toLocaleString()} pts
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-white/10 pt-3 text-xs sm:grid-cols-2">
                      <div className="text-[#D4D4D8]">
                        <span className="text-[#A1A1AA]">Your recorded pick: </span>
                        {mySubmission ? (
                          <span className="font-semibold text-[#F5F3EF]">
                            Option {OPTION_LETTERS[mySubmission.optionIndex]} —{' '}
                            {mySubmission.optionText}
                          </span>
                        ) : (
                          <span className="text-[#FCA5A5]">None submitted</span>
                        )}
                      </div>
                      <div className="font-mono text-[#D4D4D8] tabular-nums sm:text-right">
                        {mySubmission
                          ? `Recorded at ${(mySubmission.elapsedMs / 1000).toFixed(2)}s · Added to top total`
                          : '0 pts added to top total'}
                      </div>
                    </div>

                    {reveal.explanation && (
                      <p className="mt-3 border-t border-white/10 pt-3 text-sm leading-relaxed text-[#E4E4E7]">
                        {reveal.explanation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      {/* Phase 3: Leaderboard / Ended Stage */}
      {(livePhase === 'leaderboard' || livePhase === 'ended') && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#D4AF37]/40 bg-[#121216] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF37]">
                  <Trophy className="h-4 w-4" />
                  <span>
                    {livePhase === 'ended' ? 'Final Tournament Results' : 'Live Standings'}
                  </span>
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#F5F3EF]">
                  {livePhase === 'ended'
                    ? 'Startup Auction | E-Summit 2026 Has Concluded'
                    : 'Standings After Latest Round'}
                </h2>
              </div>
              {livePhase === 'leaderboard' && (
                <span className="text-xs text-[#A1A1AA]">
                  Stay on this screen for the next question release.
                </span>
              )}
            </div>
          </div>

          <StandingsDisplay
            entries={publicSnapshot?.leaderboard ?? []}
            highlightTeamId={participantTeam!.id}
            showPodium
          />
        </div>
      )}

      {/* Recorded Answers Ledger (Server-Verified Log for This Team) */}
      {myHistory.length > 0 && (
        <section
          aria-label="Your recorded answers ledger"
          className="mt-6 overflow-hidden rounded-2xl border border-[#272730] bg-[#121216]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#272730] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="font-display text-base font-bold text-[#F5F3EF]">
                Recorded Answers Log
              </h3>
            </div>
            <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
              {myHistory.length} {myHistory.length === 1 ? 'entry' : 'entries'} on server
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#272730] bg-[#16161C] text-[#A1A1AA]">
                  <th className="px-4 py-2.5 font-medium">Round</th>
                  <th className="px-4 py-2.5 font-medium">Recorded Answer</th>
                  <th className="px-4 py-2.5 text-right font-medium">Speed</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#22222A]">
                {myHistory.map((item) => (
                  <tr key={item.questionId} className="hover:bg-[#17171E]">
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono font-bold text-[#D4AF37] tabular-nums">
                        Q{item.questionIndex + 1}
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3 align-top">
                      <div className="font-medium text-[#F5F3EF]">
                        <span className="mr-1 font-mono font-bold text-[#D4AF37]">
                          {OPTION_LETTERS[item.optionIndex]}
                        </span>
                        <span>— {item.optionText}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#71717A]">
                        {item.questionPrompt}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right align-top font-mono text-[#D4D4D8] tabular-nums">
                      {(item.elapsedMs / 1000).toFixed(2)}s
                    </td>
                    <td className="px-4 py-3 align-top">
                      {item.status === 'sealed' && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#FCD34D]">
                          <Lock className="h-3.5 w-3.5" />
                          Sealed
                        </span>
                      )}
                      {item.status === 'correct' && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#34D399]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct
                        </span>
                      )}
                      {item.status === 'incorrect' && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#F87171]">
                          <XCircle className="h-3.5 w-3.5" />
                          Incorrect
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right align-top font-mono font-bold tabular-nums">
                      {item.status === 'sealed' ? (
                        <span className="text-[#A1A1AA]">Pending</span>
                      ) : item.pointsAwarded && item.pointsAwarded > 0 ? (
                        <span className="text-[#34D399]">
                          +{item.pointsAwarded.toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-[#71717A]">0</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#272730] bg-[#16161C]">
                  <td colSpan={4} className="px-4 py-2.5 text-right font-medium text-[#A1A1AA]">
                    Confirmed Points Counted at Top
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-sm font-bold text-[#D4AF37] tabular-nums">
                    {totalPoints.toLocaleString()} pts
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
