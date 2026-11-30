import { Check, Lock, X } from 'lucide-react';
import { OPTION_LETTERS } from '../../../shared/scoring';
import type { QuestionRevealData } from '../../types/quiz';

interface AnswerGridProps {
  options: [string, string, string, string];
  selectedIndex: number | null;
  disabled: boolean;
  submittingIndex: number | null;
  reveal: QuestionRevealData | null;
  onSelect: (index: number) => void;
}

const OPTION_STYLES = [
  {
    baseBg: 'bg-[#172554]/80 hover:bg-[#1E3A8A]/90 border-[#3B82F6]/45',
    selectedBg: 'bg-[#1D4ED8] border-[#93C5FD] ring-2 ring-[#93C5FD]/60',
    badgeBg: 'bg-[#2563EB]',
    shape: 'triangle',
  },
  {
    baseBg: 'bg-[#4C0519]/80 hover:bg-[#881337]/90 border-[#F43F5E]/45',
    selectedBg: 'bg-[#B91C1C] border-[#FCA5A5] ring-2 ring-[#FCA5A5]/60',
    badgeBg: 'bg-[#BE123C]',
    shape: 'diamond',
  },
  {
    baseBg: 'bg-[#451A03]/80 hover:bg-[#78350F]/90 border-[#F59E0B]/45',
    selectedBg: 'bg-[#B45309] border-[#FCD34D] ring-2 ring-[#FCD34D]/60',
    badgeBg: 'bg-[#D97706]',
    shape: 'circle',
  },
  {
    baseBg: 'bg-[#022C22]/80 hover:bg-[#064E3B]/90 border-[#10B981]/45',
    selectedBg: 'bg-[#047857] border-[#6EE7B7] ring-2 ring-[#6EE7B7]/60',
    badgeBg: 'bg-[#059669]',
    shape: 'square',
  },
] as const;

function OptionShape({ shape }: { shape: (typeof OPTION_STYLES)[number]['shape'] }) {
  switch (shape) {
    case 'triangle':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
          <polygon points="8,2 14,13 2,13" />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
          <polygon points="8,1 15,8 8,15 1,8" />
        </svg>
      );
    case 'circle':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
        </svg>
      );
    case 'square':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
          <rect x="2.5" y="2.5" width="11" height="11" rx="1" />
        </svg>
      );
  }
}

export function AnswerGrid({
  options,
  selectedIndex,
  disabled,
  submittingIndex,
  reveal,
  onSelect,
}: AnswerGridProps) {
  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-4">
      {options.map((text, idx) => {
        const style = OPTION_STYLES[idx];
        const isSelected = selectedIndex === idx;
        const isSubmitting = submittingIndex === idx;
        const isCorrect = reveal ? reveal.correctOptionIndex === idx : false;
        const isWrongSelected = Boolean(reveal && isSelected && !isCorrect);

        let containerClasses = '';
        if (reveal) {
          if (isCorrect) {
            containerClasses =
              'bg-[#064E3B] border-[#34D399] ring-2 ring-[#34D399]/60 text-[#F5F3EF]';
          } else if (isWrongSelected) {
            containerClasses =
              'bg-[#7F1D1D]/90 border-[#F87171] ring-2 ring-[#F87171]/50 text-[#F5F3EF]';
          } else {
            containerClasses = 'bg-[#121216]/70 border-[#272730] text-[#71717A] opacity-60';
          }
        } else if (isSelected) {
          containerClasses = `${style.selectedBg} text-[#F5F3EF]`;
        } else if (disabled) {
          containerClasses = `${style.baseBg} opacity-50 cursor-not-allowed text-[#F5F3EF]`;
        } else {
          containerClasses = `${style.baseBg} text-[#F5F3EF] cursor-pointer active:scale-[0.99]`;
        }

        const voteCount = reveal ? reveal.distribution[idx] : null;
        const votePct =
          reveal && reveal.totalResponses > 0
            ? Math.round((reveal.distribution[idx] / reveal.totalResponses) * 100)
            : 0;

        return (
          <button
            key={idx}
            type="button"
            disabled={disabled || Boolean(reveal)}
            onClick={() => onSelect(idx)}
            className={`group relative flex min-h-[84px] w-full flex-col justify-between rounded-xl border p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] ${containerClasses}`}
          >
            <div className="flex w-full items-start gap-3.5">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg text-white ${
                  reveal && isCorrect
                    ? 'bg-[#059669]'
                    : reveal && isWrongSelected
                      ? 'bg-[#DC2626]'
                      : style.badgeBg
                }`}
              >
                <span className="font-mono text-xs font-bold leading-none">
                  {OPTION_LETTERS[idx]}
                </span>
                <span className="mt-0.5 opacity-90">
                  <OptionShape shape={style.shape} />
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold leading-snug sm:text-lg">{text}</p>
              </div>

              <div className="shrink-0">
                {reveal && isCorrect && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#6EE7B7]">
                    <Check className="h-4 w-4" />
                    Correct
                  </span>
                )}
                {reveal && isWrongSelected && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FCA5A5]">
                    <X className="h-4 w-4" />
                    Selected
                  </span>
                )}
                {!reveal && isSelected && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5F3EF]">
                    <Lock className="h-3.5 w-3.5" />
                    Locked In
                  </span>
                )}
                {!reveal && isSubmitting && (
                  <span className="text-xs font-medium text-[#D4AF37]">Sending...</span>
                )}
              </div>
            </div>

            {reveal && (
              <div className="mt-3.5 w-full">
                <div className="mb-1 flex items-center justify-between text-xs font-mono tabular-nums opacity-90">
                  <span>
                    {voteCount} {voteCount === 1 ? 'team' : 'teams'}
                  </span>
                  <span>{votePct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                  <div
                    className={`h-full rounded-full ${
                      isCorrect ? 'bg-[#34D399]' : 'bg-white/50'
                    }`}
                    style={{ width: `${votePct}%` }}
                  />
                </div>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
