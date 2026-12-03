import { ALL_SCALES, HEXACO_FACTORS } from '../data/scales';
import type {
  HexacoFactorScores,
  QuestionItem,
  ScaleId,
  ScaleScores,
} from './types';

export type AnswerMap = Record<string, number>;

export function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * 108問の回答（1〜5）を24尺度（0〜100）へ集計・正規化する。
 * polarity === -1 の設問は (6 - value) へ反転集計する。
 */
export function calculateScaleScores(
  questions: QuestionItem[],
  answers: AnswerMap
): ScaleScores {
  const sums: Record<string, number> = {};
  const counts: Record<string, number> = {};

  for (const scale of ALL_SCALES) {
    sums[scale] = 0;
    counts[scale] = 0;
  }

  for (const q of questions) {
    const raw = answers[q.id];
    if (typeof raw !== 'number' || raw < 1 || raw > 5) {
      throw new Error(`設問 ${q.id} の回答が未入力または範囲外です（値: ${String(raw)}）`);
    }
    const adjusted = q.polarity === -1 ? 6 - raw : raw;
    sums[q.scale] += adjusted;
    counts[q.scale] += 1;
  }

  const result = {} as ScaleScores;
  for (const scale of ALL_SCALES) {
    const count = counts[scale];
    if (count === 0) {
      result[scale] = 50;
    } else {
      const mean = sums[scale] / count; // 1.0 .. 5.0
      result[scale] = clampScore(((mean - 1) / 4) * 100);
    }
  }
  return result;
}

/**
 * 18下位尺度からHEXACO 6因子（0〜100）を算出する。
 */
export function calculateHexacoFactors(scores: ScaleScores): HexacoFactorScores {
  const factors = {} as HexacoFactorScores;
  for (const f of HEXACO_FACTORS) {
    const avg =
      (scores[f.subscales[0]] + scores[f.subscales[1]] + scores[f.subscales[2]]) / 3;
    factors[f.id] = clampScore(avg);
  }
  return factors;
}

/**
 * 50を中心とする符号付きスコア (-50 .. +50) に変換
 */
export function centered(score: number): number {
  return score - 50;
}

/**
 * 指定尺度の重み付き合成スコアを 0..100 に正規化
 */
export function weightedIndex(
  scores: ScaleScores,
  weights: Partial<Record<ScaleId, number>>
): number {
  let num = 0;
  let den = 0;
  for (const [k, w] of Object.entries(weights) as [ScaleId, number][]) {
    if (!w) continue;
    const val = w > 0 ? scores[k] : 100 - scores[k];
    num += val * Math.abs(w);
    den += Math.abs(w);
  }
  return den === 0 ? 50 : clampScore(num / den);
}
