import { ArrowRight, BookOpen, Clock, ShieldCheck, Trophy, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLiveSession } from '../contexts/SessionContext';
import { USER_ASSETS } from '../types/quiz';

const PHASE_LABELS: Record<string, string> = {
  lobby: 'Lobby Open',
  active: 'Question Live',
  locked: 'Window Locked',
  revealed: 'Answer Revealed',
  leaderboard: 'Leaderboard Broadcast',
  ended: 'Session Concluded',
};

export function HomePage() {
  const { publicSnapshot } = useLiveSession();
  const session = publicSnapshot?.session ?? null;
  const hasActiveSession = session !== null && session.phase !== 'ended';

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      {/* Hero Section with Roulette Backdrop & Godfather Editorial Split */}
      <section className="relative overflow-hidden border-b border-[#272730]">
        <img
          src={USER_ASSETS.roulette}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-28"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09090B] via-[#09090B]/88 to-[#09090B]/70"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Primary Focal Anchor */}
            <div className="flex flex-col justify-center lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#D4AF37]">
                <span>Live Competitive Quiz Platform</span>
                <span aria-hidden="true" className="text-[#52525B]">·</span>
                <span className="text-[#A1A1AA]">50-Second Timed Rounds</span>
                <span aria-hidden="true" className="text-[#52525B]">·</span>
                <span className="text-[#A1A1AA]">Server-Scored</span>
              </div>

              <h1 className="mt-4 max-w-2xl font-display text-4xl font-bold leading-[1.12] tracking-tight text-[#F5F3EF] sm:text-5xl lg:text-[3.5rem]">
                &ldquo;I&apos;m gonna make him an offer he can&apos;t refuse.&rdquo;
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#D4D4D8] sm:text-lg">
                Host synchronized multi-team quiz nights where every question runs on an
                authoritative 50-second clock, answers stay sealed until reveal, and every
                millisecond counts toward the podium.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/participant"
                  className="inline-flex items-center gap-2 rounded-md bg-[#D4AF37] px-6 py-3 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E5C158] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] whitespace-nowrap"
                >
                  Enter Participant Portal
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  to="/leaderboard"
                  className="inline-flex items-center gap-2 rounded-md border border-[#3F3F46] bg-[#121216]/90 px-5 py-3 text-sm font-medium text-[#F5F3EF] transition-colors hover:border-[#D4AF37]/60 hover:text-[#D4AF37] whitespace-nowrap"
                >
                  <Trophy className="h-4 w-4" />
                  View Live Leaderboard
                </Link>
              </div>

              {/* Real Live Session Summary Strip (strictly backed by server state) */}
              <div className="mt-10 border-t border-[#272730] pt-6">
                {hasActiveSession ? (
                  <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                    <div>
                      <div className="text-xs text-[#A1A1AA]">Active Event</div>
                      <div className="mt-1 truncate text-sm font-semibold text-[#F5F3EF]">
                        {session.title}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#A1A1AA]">Join Code</div>
                      <div className="mt-1 font-mono text-sm font-bold tracking-wider text-[#D4AF37] tabular-nums">
                        {session.joinCode}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#A1A1AA]">Stage Status</div>
                      <div className="mt-1 text-sm font-semibold text-[#34D399]">
                        {PHASE_LABELS[session.phase] ?? session.phase}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#A1A1AA]">Competing Teams</div>
                      <div className="mt-1 font-mono text-sm font-semibold text-[#F5F3EF] tabular-nums">
                        {publicSnapshot?.teamCount ?? 0} registered
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-medium text-[#F5F3EF]">
                        No live quiz session is currently open.
                      </div>
                      <p className="text-xs text-[#A1A1AA]">
                        Hosts can author questions and open a room from the Admin Console.
                      </p>
                    </div>
                    <Link
                      to="/admin"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D4AF37] hover:underline whitespace-nowrap"
                    >
                      Open Admin Console
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Godfather Signature Artwork Card */}
            <div className="lg:col-span-5">
              <div className="relative h-full min-h-[340px] overflow-hidden rounded-xl border border-[#D4AF37]/30 bg-[#121216]">
                <img
                  src={USER_ASSETS.godfather}
                  alt="The Godfather noir emblem artwork"
                  className="h-full w-full object-cover object-top"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B] via-transparent to-black/20"
                />
                <div className="absolute inset-x-0 bottom-0 p-6">
                  <div className="text-xs font-medium text-[#D4AF37]">
                    Official Tournament Table
                  </div>
                  <p className="mt-1 font-display text-lg font-semibold text-[#F5F3EF]">
                    One table. Fifty seconds per draw. Zero room for guesswork.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Competitive Mechanics */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold text-[#F5F3EF] sm:text-3xl">
            Engineered for fair, high-pressure competition
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Every round is controlled from the host deck and validated on the server so no team
            gains an unfair edge.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-[#272730] bg-[#121216] p-6">
            <Clock className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-[#F5F3EF]">
              50-Second Authoritative Clock
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
              The server opens and locks every 50-second submission window automatically. Late
              packets are rejected regardless of client device time.
            </p>
          </div>

          <div className="rounded-xl border border-[#272730] bg-[#121216] p-6">
            <Zap className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-[#F5F3EF]">
              Speed-Weighted Scoring
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
              Correct answers earn 500 base points plus up to 500 speed bonus points scaled to
              exact server-measured response latency.
            </p>
          </div>

          <div className="rounded-xl border border-[#272730] bg-[#121216] p-6">
            <ShieldCheck className="h-5 w-5 text-[#D4AF37]" />
            <h3 className="mt-4 font-display text-lg font-semibold text-[#F5F3EF]">
              Sealed Questions & Answer Keys
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
              Unreleased questions and correct answers never leave the server before the host
              triggers release and reveal.
            </p>
          </div>
        </div>
      </section>

      {/* Direct Endpoint Directory */}
      <section className="border-t border-[#272730] bg-[#0D0D11]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/participant"
              className="group rounded-xl border border-[#272730] bg-[#121216] p-5 transition-colors hover:border-[#D4AF37]/60"
            >
              <div className="text-xs font-medium text-[#D4AF37]">/participant</div>
              <div className="mt-2 font-display text-lg font-semibold text-[#F5F3EF] group-hover:text-[#D4AF37]">
                Participant Portal
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                Join with your session code, lock in answers, and track your team rank live.
              </p>
            </Link>

            <Link
              to="/admin"
              className="group rounded-xl border border-[#272730] bg-[#121216] p-5 transition-colors hover:border-[#D4AF37]/60"
            >
              <div className="text-xs font-medium text-[#D4AF37]">/admin</div>
              <div className="mt-2 font-display text-lg font-semibold text-[#F5F3EF] group-hover:text-[#D4AF37]">
                Admin Dashboard
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                Author question decks, launch sessions, release timed rounds, and reveal answers.
              </p>
            </Link>

            <Link
              to="/leaderboard"
              className="group rounded-xl border border-[#272730] bg-[#121216] p-5 transition-colors hover:border-[#D4AF37]/60"
            >
              <div className="text-xs font-medium text-[#D4AF37]">/leaderboard</div>
              <div className="mt-2 font-display text-lg font-semibold text-[#F5F3EF] group-hover:text-[#D4AF37]">
                Live Leaderboard
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                Projector-ready standings with Top 3 podium, rank deltas, and response speed.
              </p>
            </Link>

            <Link
              to="/rulebook"
              className="group rounded-xl border border-[#272730] bg-[#121216] p-5 transition-colors hover:border-[#D4AF37]/60"
            >
              <div className="flex items-center justify-between text-xs font-medium text-[#D4AF37]">
                <span>/rulebook</span>
                <BookOpen className="h-3.5 w-3.5" />
              </div>
              <div className="mt-2 font-display text-lg font-semibold text-[#F5F3EF] group-hover:text-[#D4AF37]">
                Admin Rulebook
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#A1A1AA]">
                Official scoring formula, 50-second timing protocol, tie-breaks, and host checklist.
              </p>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
