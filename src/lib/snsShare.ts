import type { DiagnosisResult } from './types';

const MAX_TWEET_CHARS = 100;
const HASHTAG = '#SCHALE診断';

/**
 * SNSサマリーテキスト生成（Twitter/X投稿本文を100字以内に収める）
 * 要素：行動アーキタイプ／推定仕様（武器・ロール・ポジション）／推奨編入先／性格類似生徒2人／ハッシュタグ
 * ※ 接近注意生徒（注意タグ）は含めない
 */
export function buildSnsSummaryText(result: DiagnosisResult): string {
  const sim1 = result.similarStudents[0].student.name;
  const sim2 = result.similarStudents[1].student.name;
  const spec = `${result.tactical.weapon}/${result.tactical.squadClass}/${result.tactical.role}/${result.tactical.position}`;

  const primary = [
    '【S.C.H.A.L.E.】',
    `型:${result.archetype.name}`,
    `仕様:${spec}`,
    `編入:${result.school.shortName}`,
    `類似:${sim1}/${sim2}`,
    HASHTAG,
  ].join('\n');

  if (primary.length <= MAX_TWEET_CHARS) {
    return primary;
  }

  // 長い生徒名でもハッシュタグを保持したまま必ず100字以内に収めるフォールバック
  const body = [
    'S.C.H.A.L.E.',
    result.archetype.name,
    spec,
    `編入:${result.school.shortName}`,
    `類似:${sim1}/${sim2}`,
  ].join('\n');

  const maxBodyLen = MAX_TWEET_CHARS - HASHTAG.length - 1;
  const trimmedBody =
    body.length <= maxBodyLen ? body : body.slice(0, maxBodyLen - 1) + '…';

  return `${trimmedBody}\n${HASHTAG}`;
}

export function buildXIntentUrl(summaryText: string, shareUrl?: string): string {
  const params = new URLSearchParams({ text: summaryText });
  if (shareUrl) {
    params.set('url', shareUrl);
  }
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}
