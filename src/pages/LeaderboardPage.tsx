import { Radio, Trophy, Users } from 'lucide-react';
import { StandingsDisplay } from '../components/leaderboard/StandingsDisplay';
import { CountdownTimer } from '../components/quiz/CountdownTimer';
import { DistributionChart } from '../components/quiz/DistributionChart';
import { useLiveSession } from '../contexts/SessionContext';
import { USER_ASSETS } from '../types/quiz';

const PHASE_COPY: Record<string, string> = {
  lobby: 'Lobby Open — Teams Joining',
  active: 'Question In Progress',
  locked: 'Window Locked — Awaiting Reveal',
  revealed: 'Answer Revealed',
  leaderboard: 'Official Standings',
  ended: 'Final Standings',
};

export function LeaderboardPage() {
  const { publicSnapshot, participantTeam, socketStatus, clockOffsetMs } = useLiveSession();
  const session = publicSnapshot?.session ?? null;

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      {/* Projector-Ready Broadcast Header with Falling Cards Backdrop */}
      <section className="relative overflow-hidden border-b border-[#272730]">
        <img
          src={USER_ASSETS.fallingCards}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#09090B]/80 via-[#09090B]/88 to-[#09090B]"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#D4AF37]">
                <Trophy className="h-3.5 w-3.5" />
                <span>Live Leaderboard</span>
                <span aria-hidden="true" className="text-[#52525B]">·</span>
                <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                  <Radio
                    className={`h-3.5 w-3.5 ${
                      socketStatus === 'connected' ? 'text-[#34D399]' : 'text-[#F59E0B]'
                    }`}
                  />
                  {socketStatus === 'connected' ? 'Synced Real-Time' : 'Reconnecting'}
                </span>
              </div>

              <h1 className="mt-2 font-display text-3xl font-bold text-[#F5F3EF] sm:text-4xl">
                {session ? session.title : 'Tournament Standings'}
              </h1>

              {session && (
                <p className="mt-1.5 text-sm text-[#D4D4D8]">
                  {PHASE_COPY[session.phase] ?? session.phase}
                  {session.currentQuestionIndex >= 0 && (
                    <span className="font-mono text-[#A1A1AA] tabular-nums">
                      {' '}
                      · Question {session.currentQuestionIndex + 1} of {session.totalQuestions}
                    </span>
                  )}
                </p>
              )}
            </div>

            {session && (
              <div className="flex flex-wrap items-center gap-6 rounded-xl border border-[#D4AF37]/30 bg-[#121216]/90 px-5 py-3.5">
                <div>
                  <div className="text-xs text-[#A1A1AA]">Join Code</div>
                  <div className="mt-0.5 font-mono text-2xl font-bold tracking-widest text-[#D4AF37] tabular-nums">
                    {session.joinCode}
                  </div>
                </div>
                <div className="h-9 w-px bg-[#272730]" aria-hidden="true" />
                <div>
                  <div className="flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                    <Users className="h-3.5 w-3.5" />
                    <span>Teams</span>
                  </div>
                  <div className="mt-0.5 font-mono text-2xl font-bold text-[#F5F3EF] tabular-nums">
                    {publicSnapshot?.teamCount ?? 0}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Broadcast Content */}
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Live Timer Strip when a question is active on the projector */}
        {session && session.phase === 'active' && publicSnapshot?.activeQuestion && (
          <div className="rounded-xl border border-[#D4AF37]/40 bg-[#121216] p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
              <span className="font-mono font-semibold text-[#D4AF37] tabular-nums">
                LIVE QUESTION {publicSnapshot.activeQuestion.index + 1} OF {session.totalQuestions}
              </span>
              <span className="font-mono tabular-nums">
                {publicSnapshot.answeredCount} / {publicSnapshot.teamCount} teams submitted
              </span>
            </div>
            <CountdownTimer
              key={`${session.currentQuestionIndex}-${session.questionEndsAt ?? 'none'}`}
              phase={session.phase}
              endsAt={session.questionEndsAt}
              clockOffsetMs={clockOffsetMs}
              compact
            />
            <p className="mt-4 font-display text-xl font-bold text-[#F5F3EF] sm:text-2xl">
              {publicSnapshot.activeQuestion.prompt}
            </p>
            <p className="mt-2 text-xs text-[#A1A1AA]">
              Standings remain frozen while submissions are open so team scores never reveal
              correctness early.
            </p>
          </div>
        )}

        {/* Answer Distribution Panel when Revealed */}
        {session &&
          session.phase === 'revealed' &&
          publicSnapshot?.activeQuestion &&
          publicSnapshot?.reveal && (
            <div className="rounded-xl border border-[#272730] bg-[#121216] p-5 sm:p-6">
              <div className="mb-4">
                <div className="font-mono text-xs font-semibold text-[#D4AF37] tabular-nums">
                  Question {publicSnapshot.activeQuestion.index + 1} Revealed
                </div>
                <h2 className="mt-1 font-display text-xl font-bold text-[#F5F3EF]">
                  {publicSnapshot.activeQuestion.prompt}
                </h2>
              </div>
              <DistributionChart
                options={publicSnapshot.activeQuestion.options}
                reveal={publicSnapshot.reveal}
              />
              {publicSnapshot.reveal.explanation && (
                <p className="mt-4 border-t border-[#272730] pt-3 text-sm text-[#D4D4D8]">
                  {publicSnapshot.reveal.explanation}
                </p>
              )}
            </div>
          )}

        {/* Podium & Full Standings Table */}
        <StandingsDisplay
          entries={publicSnapshot?.leaderboard ?? []}
          highlightTeamId={participantTeam?.id ?? null}
          showPodium
          emptyMessage={
            session
              ? `Share code ${session.joinCode} so competing teams can join via the Participant Portal.`
              : 'No quiz session has been started yet. Launch a session from the Admin Dashboard.'
          }
        />
      </div>
    </div>
  );
}
