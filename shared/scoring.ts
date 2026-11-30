export const QUESTION_DURATION_SECONDS = 50;
export const QUESTION_DURATION_MS = QUESTION_DURATION_SECONDS * 1000;

export const BASE_CORRECT_POINTS = 500;
export const MAX_SPEED_BONUS_POINTS = 500;
export const MAX_POINTS_PER_QUESTION = BASE_CORRECT_POINTS + MAX_SPEED_BONUS_POINTS;

export const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function calculateSpeedScore(
  isCorrect: boolean,
  elapsedMs: number,
  durationMs: number = QUESTION_DURATION_MS,
): number {
  if (!isCorrect) return 0;
  const clampedElapsed = Math.max(0, Math.min(elapsedMs, durationMs));
  const remainingRatio = Math.max(0, (durationMs - clampedElapsed) / durationMs);
  const speedBonus = Math.round(MAX_SPEED_BONUS_POINTS * remainingRatio);
  return BASE_CORRECT_POINTS + speedBonus;
}
