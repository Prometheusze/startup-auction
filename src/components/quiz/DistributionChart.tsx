import { Check } from 'lucide-react';
import { OPTION_LETTERS } from '../../../shared/scoring';
import type { QuestionRevealData } from '../../types/quiz';

interface DistributionChartProps {
  options: [string, string, string, string];
  reveal: QuestionRevealData;
}

const BAR_COLORS = ['bg-[#2563EB]', 'bg-[#BE123C]', 'bg-[#D97706]', 'bg-[#059669]'];

export function DistributionChart({ options, reveal }: DistributionChartProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
        <span>Response Distribution</span>
        <span className="font-mono tabular-nums">
          {reveal.totalResponses} {reveal.totalResponses === 1 ? 'response' : 'responses'}
        </span>
      </div>

      <div className="space-y-2.5">
        {options.map((label, idx) => {
          const count = reveal.distribution[idx] ?? 0;
          const pct =
            reveal.totalResponses > 0 ? Math.round((count / reveal.totalResponses) * 100) : 0;
          const isCorrect = idx === reveal.correctOptionIndex;

          return (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-bold text-white ${
                      isCorrect ? 'bg-[#059669]' : BAR_COLORS[idx]
                    }`}
                  >
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span
                    className={`truncate ${
                      isCorrect ? 'font-semibold text-[#6EE7B7]' : 'text-[#D4D4D8]'
                    }`}
                  >
                    {label}
                  </span>
                  {isCorrect && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#6EE7B7]">
                      <Check className="h-3.5 w-3.5" />
                      Correct
                    </span>
                  )}
                </div>

                <span className="shrink-0 font-mono text-xs tabular-nums text-[#D4D4D8]">
                  {count} ({pct}%)
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[#1F1F27]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isCorrect ? 'bg-[#10B981]' : BAR_COLORS[idx]
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
