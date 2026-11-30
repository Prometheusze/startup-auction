import {
  BookOpen,
  CheckSquare,
  Clock,
  RefreshCw,
  Scale,
  ShieldCheck,
  Square,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  BASE_CORRECT_POINTS,
  calculateSpeedScore,
  MAX_POINTS_PER_QUESTION,
  MAX_SPEED_BONUS_POINTS,
  QUESTION_DURATION_SECONDS,
} from '../../shared/scoring';
import { USER_ASSETS } from '../types/quiz';

const SCORING_EXAMPLES = [
  { label: 'Instantaneous', elapsedSec: 0, correct: true },
  { label: 'Very Fast', elapsedSec: 5, correct: true },
  { label: 'Quick Read', elapsedSec: 12.5, correct: true },
  { label: 'Mid-Round', elapsedSec: 25, correct: true },
  { label: 'Late Lock', elapsedSec: 40, correct: true },
  { label: 'Buzzer Beater', elapsedSec: 49.5, correct: true },
  { label: 'Incorrect Option', elapsedSec: 4, correct: false },
  { label: 'No Submission', elapsedSec: 50, correct: false },
];

const HOST_CHECKLIST = [
  'Verify all questions in the deck have 4 distinct options and the correct answer key marked.',
  'Open /leaderboard on the main projector or stage screen before sharing the join code.',
  'Launch the live session in /admin and share the 6-character join code with competing teams.',
  'Confirm all expected teams appear in the Competing Teams Roster before releasing Question 1.',
  'Announce the 50-second rule and speed bonus curve before clicking Release Question 1.',
  'Wait for the 50-second timer to lock (or click Lock Early once all teams have answered) before clicking Reveal Answer.',
  'Switch to Show Leaderboard after key rounds so teams can see podium rank movement.',
];

export function RulebookPage() {
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  const toggleItem = (idx: number) => {
    setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Editorial Header with Ace of Spades Artwork */}
      <div className="grid grid-cols-1 items-stretch overflow-hidden rounded-2xl border border-[#272730] bg-[#121216] md:grid-cols-12">
        <div className="flex flex-col justify-center p-6 sm:p-8 md:col-span-8 lg:p-10">
          <div className="flex items-center gap-2 text-xs font-medium text-[#D4AF37]">
            <BookOpen className="h-4 w-4" />
            <span>Official Host Operations & Scoring Manual</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold text-[#F5F3EF] sm:text-4xl">
            Admin Rulebook
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#D4D4D8] sm:text-base">
            Authoritative procedures governing live quiz pacing, the 50-second server clock,
            speed-weighted scoring, tie-breaking, and anti-cheat isolation across every table.
          </p>

          <nav
            aria-label="Rulebook sections"
            className="mt-6 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#272730] pt-4 text-xs font-medium text-[#A1A1AA]"
          >
            <a href="#lifecycle" className="hover:text-[#D4AF37]">
              01. Match Lifecycle
            </a>
            <a href="#timing" className="hover:text-[#D4AF37]">
              02. 50s Clock
            </a>
            <a href="#scoring" className="hover:text-[#D4AF37]">
              03. Speed Scoring
            </a>
            <a href="#tiebreakers" className="hover:text-[#D4AF37]">
              04. Tie-Breakers
            </a>
            <a href="#integrity" className="hover:text-[#D4AF37]">
              05. Integrity & Recovery
            </a>
            <a href="#checklist" className="hover:text-[#D4AF37]">
              06. Host Checklist
            </a>
          </nav>
        </div>

        <div className="relative min-h-[220px] md:col-span-4">
          <img
            src={USER_ASSETS.aceCards}
            alt="Crimson Ace of Spades rulebook cover artwork"
            className="h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121216] via-transparent to-black/20 md:bg-gradient-to-r md:from-[#121216] md:via-transparent md:to-transparent"
          />
        </div>
      </div>

      {/* Rulebook Sections */}
      <div className="mt-10 space-y-8">
        {/* 01. Match Lifecycle */}
        <section
          id="lifecycle"
          className="rounded-xl border border-[#272730] bg-[#121216] p-6 sm:p-8"
        >
          <h2 className="font-display text-2xl font-bold text-[#F5F3EF]">
            01. Match Lifecycle & Stage Phases
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#A1A1AA]">
            Every live session follows a strict server-controlled state machine operated from the
            Admin Dashboard. Participants cannot skip ahead or trigger transitions.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                step: 'Phase 1 · Lobby',
                desc: 'Teams join using the 6-character code. Question content remains sealed on the server.',
              },
              {
                step: 'Phase 2 · Active (50s)',
                desc: 'Host releases Question N. Server opens a strict 50,000 ms submission window and broadcasts prompt + options A–D only.',
              },
              {
                step: 'Phase 3 · Locked',
                desc: 'Window closes automatically at 0.0s (or earlier via Lock Early). All subsequent answer packets are rejected.',
              },
              {
                step: 'Phase 4 · Revealed',
                desc: 'Host clicks Reveal Answer. Server broadcasts the official key, explanation, option distribution, and round point deltas.',
              },
              {
                step: 'Phase 5 · Leaderboard',
                desc: 'Projector and participant views display updated Top 3 podium and rank movements before the next draw.',
              },
              {
                step: 'Phase 6 · Ended',
                desc: 'Session closes permanently; final standings remain archived in persistent database storage.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-lg border border-[#272730] bg-[#0E0E12] p-4"
              >
                <div className="font-mono text-xs font-semibold text-[#D4AF37]">{item.step}</div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#D4D4D8]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 02. 50-Second Timing Protocol */}
        <section
          id="timing"
          className="rounded-xl border border-[#272730] bg-[#121216] p-6 sm:p-8"
        >
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <Clock className="h-5 w-5" />
            <h2 className="font-display text-2xl font-bold text-[#F5F3EF]">
              02. 50-Second Authoritative Timing Protocol
            </h2>
          </div>

          <ul className="mt-4 max-w-3xl space-y-2.5 text-sm leading-relaxed text-[#D4D4D8]">
            <li>
              • Every released question runs for exactly{' '}
              <span className="font-mono font-semibold text-[#F5F3EF]">
                {QUESTION_DURATION_SECONDS}.0 seconds
              </span>{' '}
              measured strictly by the server clock (`startedAt` to `endsAt`).
            </li>
            <li>
              • Client countdown bars automatically adjust for device clock skew using the
              server-supplied timestamp offset on every WebSocket frame.
            </li>
            <li>
              • Each team is permitted <strong>one final submission per question</strong>. Once
              locked in, answers cannot be edited or retracted.
            </li>
            <li>
              • Visual urgency shifts at <span className="font-mono text-[#FCD34D]">15.0s</span>{' '}
              (Warning) and <span className="font-mono text-[#FCA5A5]">5.0s</span> (Closing).
              Submissions arriving after `endsAt` are rejected with HTTP 409.
            </li>
          </ul>
        </section>

        {/* 03. Speed-Based Scoring Formula */}
        <section
          id="scoring"
          className="rounded-xl border border-[#272730] bg-[#121216] p-6 sm:p-8"
        >
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <Zap className="h-5 w-5" />
            <h2 className="font-display text-2xl font-bold text-[#F5F3EF]">
              03. Speed-Based Scoring Formula
            </h2>
          </div>

          <div className="mt-4 rounded-lg border border-[#D4AF37]/30 bg-[#09090B] p-4 font-mono text-xs sm:text-sm text-[#F5F3EF]">
            <div>
              Correct Answer Score = {BASE_CORRECT_POINTS} + round({MAX_SPEED_BONUS_POINTS} ×
              (Remaining Time / {QUESTION_DURATION_SECONDS}s))
            </div>
            <div className="mt-1 text-[#A1A1AA]">
              Range: {BASE_CORRECT_POINTS}–{MAX_POINTS_PER_QUESTION.toLocaleString()} pts for
              correct answers · 0 pts for incorrect or missed submissions
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#272730] text-xs text-[#A1A1AA]">
                  <th className="py-2.5 pr-4">Scenario</th>
                  <th className="py-2.5 pr-4 text-right">Elapsed Time</th>
                  <th className="py-2.5 pr-4 text-right">Outcome</th>
                  <th className="py-2.5 text-right">Points Awarded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#272730]/60">
                {SCORING_EXAMPLES.map((row) => {
                  const pts = calculateSpeedScore(row.correct, row.elapsedSec * 1000);
                  return (
                    <tr key={row.label}>
                      <td className="py-2.5 pr-4 font-medium text-[#F5F3EF]">{row.label}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#D4D4D8]">
                        {row.elapsedSec.toFixed(1)}s
                      </td>
                      <td className="py-2.5 pr-4 text-right text-xs">
                        <span className={row.correct ? 'text-[#34D399]' : 'text-[#FCA5A5]'}>
                          {row.correct ? 'Correct' : 'No Points'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold tabular-nums text-[#D4AF37]">
                        {pts.toLocaleString()} pts
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* 04 & 05: Tie-Breakers + Security & Recovery */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section
            id="tiebreakers"
            className="rounded-xl border border-[#272730] bg-[#121216] p-6 sm:p-8"
          >
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <Scale className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold text-[#F5F3EF]">
                04. Tie-Breaker Hierarchy
              </h2>
            </div>
            <p className="mt-2 text-sm text-[#A1A1AA]">
              When two or more teams hold identical total points, the server ranks them
              deterministically using this exact cascade:
            </p>
            <ol className="mt-4 space-y-2.5 text-sm text-[#D4D4D8]">
              <li>
                <strong className="text-[#F5F3EF]">1. Total Score</strong> — Higher cumulative
                points rank first.
              </li>
              <li>
                <strong className="text-[#F5F3EF]">2. Total Correct Answers</strong> — Higher
                accuracy breaks equal point totals.
              </li>
              <li>
                <strong className="text-[#F5F3EF]">3. Cumulative Response Speed</strong> — Lower
                total server-measured response milliseconds wins.
              </li>
              <li>
                <strong className="text-[#F5F3EF]">4. Registration Timestamp</strong> — Earliest
                joined team breaks any remaining dead heat.
              </li>
            </ol>
          </section>

          <section
            id="integrity"
            className="rounded-xl border border-[#272730] bg-[#121216] p-6 sm:p-8"
          >
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-display text-xl font-bold text-[#F5F3EF]">
                05. Integrity & Recovery Policy
              </h2>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#D4D4D8]">
              <li>
                <strong className="text-[#F5F3EF]">Zero Pre-Exposure:</strong> Unreleased
                questions, answer keys, and explanations are strictly isolated on the server and
                never sent to participant endpoints.
              </li>
              <li>
                <strong className="text-[#F5F3EF]">Blind Lock-In:</strong> Answering early never
                returns correctness or score delta until the host triggers Reveal Answer, preventing
                table-to-table signaling.
              </li>
              <li className="flex items-start gap-2">
                <RefreshCw className="mt-1 h-4 w-4 shrink-0 text-[#D4AF37]" />
                <span>
                  <strong className="text-[#F5F3EF]">Reconnection & Re-runs:</strong> Clients
                  automatically resync state on WebSocket reconnect or mobile wake. If a venue-wide
                  network outage disrupts a round, the host can click{' '}
                  <span className="font-mono text-xs text-[#D4AF37]">Re-run 50s</span> in the
                  Question Queue to cleanly void and replay only that question.
                </span>
              </li>
            </ul>
          </section>
        </div>

        {/* 06. Interactive Host Pre-Flight Checklist */}
        <section
          id="checklist"
          className="rounded-xl border border-[#272730] bg-[#121216] p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl font-bold text-[#F5F3EF]">
              06. Live Host Operational Checklist
            </h2>
            <span className="font-mono text-xs text-[#D4AF37] tabular-nums">
              {Object.values(checkedItems).filter(Boolean).length} / {HOST_CHECKLIST.length} ready
            </span>
          </div>

          <div className="mt-5 space-y-2.5">
            {HOST_CHECKLIST.map((item, idx) => {
              const checked = Boolean(checkedItems[idx]);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleItem(idx)}
                  className={`flex w-full items-start gap-3 rounded-lg border p-3.5 text-left text-sm transition-colors ${
                    checked
                      ? 'border-[#10B981]/40 bg-[#064E3B]/20 text-[#A1A1AA] line-through'
                      : 'border-[#272730] bg-[#0E0E12] text-[#F5F3EF] hover:border-[#D4AF37]/50'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                  ) : (
                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
                  )}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
