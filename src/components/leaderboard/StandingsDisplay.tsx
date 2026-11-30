import { ArrowDown, ArrowUp, Crown, Minus, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../../types/quiz';

interface StandingsDisplayProps {
  entries: LeaderboardEntry[];
  highlightTeamId?: string | null;
  showPodium?: boolean;
  emptyMessage?: string;
}

function formatAvgTime(ms: number | null): string {
  if (ms === null) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

function RankMovement({ delta }: { delta: number | null }) {
  if (delta === null || delta === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-xs text-[#71717A] tabular-nums">
        <Minus className="h-3 w-3" />0
      </span>
    );
  }
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-[#34D399] tabular-nums">
        <ArrowUp className="h-3 w-3" />+{delta}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 font-mono text-xs font-semibold text-[#F87171] tabular-nums">
      <ArrowDown className="h-3 w-3" />
      {delta}
    </span>
  );
}

export function StandingsDisplay({
  entries,
  highlightTeamId = null,
  showPodium = true,
  emptyMessage = 'No teams have joined this session yet.',
}: StandingsDisplayProps) {
  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-[#272730] bg-[#121216] px-6 py-14 text-center">
        <Trophy className="mx-auto mb-3 h-8 w-8 text-[#D4AF37]/60" />
        <p className="text-base font-medium text-[#F5F3EF]">Awaiting Competing Teams</p>
        <p className="mt-1 text-sm text-[#A1A1AA]">{emptyMessage}</p>
      </div>
    );
  }

  const top3 = entries.slice(0, 3);
  // Display order for visual podium on sm+: 2nd (left), 1st (center), 3rd (right)
  const podiumOrder =
    top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3;

  return (
    <div className="space-y-6">
      {showPodium && top3.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
          {podiumOrder.map((entry) => {
            const isFirst = entry.rank === 1;
            const isSecond = entry.rank === 2;
            const isMine = entry.teamId === highlightTeamId;

            const borderTone = isFirst
              ? 'border-[#D4AF37]/70 bg-gradient-to-b from-[#D4AF37]/14 to-[#121216]'
              : isSecond
                ? 'border-[#A1A1AA]/40 bg-[#121216]'
                : 'border-[#B45309]/50 bg-[#121216]';

            const rankLabel = isFirst ? '1st Place' : isSecond ? '2nd Place' : '3rd Place';
            const rankTextColor = isFirst
              ? 'text-[#D4AF37]'
              : isSecond
                ? 'text-[#D4D4D8]'
                : 'text-[#F59E0B]';

            return (
              <div
                key={entry.teamId}
                className={`rounded-xl border p-5 transition-transform ${borderTone} ${
                  isFirst ? 'sm:py-7' : 'sm:py-5'
                } ${isMine ? 'ring-2 ring-[#D4AF37]' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`flex items-center gap-1.5 text-xs font-semibold ${rankTextColor}`}>
                    {isFirst && <Crown className="h-4 w-4" />}
                    {rankLabel}
                  </span>
                  <RankMovement delta={entry.rankDelta} />
                </div>

                <h3 className="mt-3 truncate font-display text-xl font-bold text-[#F5F3EF]">
                  {entry.teamName}
                </h3>
                {entry.captainName && (
                  <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">
                    Captain: {entry.captainName}
                  </p>
                )}

                <div className="mt-4 flex items-baseline justify-between border-t border-[#272730] pt-3">
                  <div>
                    <div className="font-mono text-2xl font-bold text-[#F5F3EF] tabular-nums">
                      {entry.totalScore.toLocaleString()}
                    </div>
                    <div className="text-xs text-[#A1A1AA]">Total points</div>
                  </div>
                  {entry.lastDelta > 0 && (
                    <span className="font-mono text-xs font-semibold text-[#34D399] tabular-nums">
                      +{entry.lastDelta.toLocaleString()}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full tabular standings */}
      <div className="overflow-hidden rounded-xl border border-[#272730] bg-[#121216]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#272730] bg-[#18181F] text-xs font-medium text-[#A1A1AA]">
                <th className="px-4 py-3">Rank</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3 text-right">Move</th>
                <th className="px-4 py-3 text-right">Accuracy</th>
                <th className="px-4 py-3 text-right">Avg Time</th>
                <th className="px-4 py-3 text-right">Last Round</th>
                <th className="px-4 py-3 text-right">Total Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#272730]/70 text-sm">
              {entries.map((entry) => {
                const isMine = entry.teamId === highlightTeamId;
                return (
                  <tr
                    key={entry.teamId}
                    className={`transition-colors ${
                      isMine ? 'bg-[#D4AF37]/10' : 'hover:bg-[#1A1A22]'
                    }`}
                  >
                    <td className="px-4 py-3.5 font-mono font-bold tabular-nums text-[#D4AF37]">
                      #{entry.rank}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#F5F3EF]">{entry.teamName}</span>
                        {isMine && (
                          <span className="text-xs font-medium text-[#D4AF37]">(You)</span>
                        )}
                      </div>
                      {entry.captainName && (
                        <div className="text-xs text-[#A1A1AA]">{entry.captainName}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <RankMovement delta={entry.rankDelta} />
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#D4D4D8]">
                      {entry.correctCount}/{entry.answeredCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#A1A1AA]">
                      {formatAvgTime(entry.avgResponseMs)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#34D399]">
                      {entry.lastDelta > 0 ? `+${entry.lastDelta.toLocaleString()}` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-base font-bold tabular-nums text-[#F5F3EF]">
                      {entry.totalScore.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
