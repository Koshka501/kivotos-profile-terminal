import { ALL_SCALES, SCALE_META } from '../data/scales';
import { calculateHexacoFactors, clampScore } from './scoring';
import type { AxisMatchDetail, ScaleScores, SquadComparisonResult } from './types';

const CODE_PREFIX = 'KVT1-';
const CODE_VERSION = 1;
const USER_Z_MEAN = 50.0;
const USER_Z_SD = 16.0;

/**
 * 簡易CRC-8チェックサム（多項式 0x07）
 */
function crc8(bytes: Uint8Array): number {
  let crc = 0x00;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x80) !== 0 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const b64 = padded + '='.repeat(padLen);

  if (typeof atob === 'function') {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

/**
 * 24尺度（0〜100）を短い識別コード（KVT1-...）へエンコードする。
 */
export function encodeProfileCode(scores: ScaleScores): string {
  const payload = new Uint8Array(22);
  payload[0] = CODE_VERSION;

  let bitPos = 0;
  for (const scale of ALL_SCALES) {
    const val = clampScore(scores[scale]);
    for (let b = 6; b >= 0; b--) {
      const bit = (val >> b) & 1;
      const byteIdx = 1 + Math.floor(bitPos / 8);
      const bitInByte = 7 - (bitPos % 8);
      if (bit) {
        payload[byteIdx] |= 1 << bitInByte;
      }
      bitPos++;
    }
  }

  const full = new Uint8Array(23);
  full.set(payload, 0);
  full[22] = crc8(payload);

  const raw = bytesToBase64Url(full);
  return `${CODE_PREFIX}${raw}`;
}

/**
 * 識別コードを検証し、24尺度スコアへデコードする。
 */
export function decodeProfileCode(rawInput: string): ScaleScores {
  const cleaned = rawInput.trim().replace(/\s+/g, '');
  if (!cleaned.startsWith(CODE_PREFIX)) {
    throw new Error(`識別コードは「${CODE_PREFIX}」から始まる形式で入力してください。`);
  }

  const body = cleaned.slice(CODE_PREFIX.length);
  let bytes: Uint8Array;
  try {
    bytes = base64UrlToBytes(body);
  } catch {
    throw new Error('識別コードの文字形式が正しくありません。');
  }

  if (bytes.length !== 23) {
    throw new Error('識別コードの長さが規定と一致しません。末尾までコピーされているか確認してください。');
  }

  const payload = bytes.slice(0, 22);
  const checksum = bytes[22];
  if (crc8(payload) !== checksum) {
    throw new Error('識別コードの整合性チェックに失敗しました。入力ミスがないか確認してください。');
  }

  if (payload[0] !== CODE_VERSION) {
    throw new Error(`未対応の識別コードバージョン（v${payload[0]}）です。`);
  }

  const scores = {} as ScaleScores;
  let bitPos = 0;
  for (const scale of ALL_SCALES) {
    let val = 0;
    for (let b = 6; b >= 0; b--) {
      const byteIdx = 1 + Math.floor(bitPos / 8);
      const bitInByte = 7 - (bitPos % 8);
      const bit = (payload[byteIdx] >> bitInByte) & 1;
      val = (val << 1) | bit;
      bitPos++;
    }
    if (val > 100) {
      throw new Error(`識別コード内の尺度値（${scale}=${val}）が範囲外です。`);
    }
    scores[scale] = val;
  }

  return scores;
}

/**
 * 理論基準（平均50.0 / SD 16.0）のZスコア同士のコサイン類似度から
 * 小隊連携率（0〜100%）を算出する。ゼロベクトル時はZ距離で安全にフォールバック。
 */
export function computeSquadSynergyRate(scoresA: ScaleScores, scoresB: ScaleScores): number {
  const zA = ALL_SCALES.map((s) => (scoresA[s] - USER_Z_MEAN) / USER_Z_SD);
  const zB = ALL_SCALES.map((s) => (scoresB[s] - USER_Z_MEAN) / USER_Z_SD);

  const normA = Math.hypot(...zA);
  const normB = Math.hypot(...zB);

  if (normA < 1e-6 || normB < 1e-6) {
    // 片方または双方が全問中立（50点）の場合はZ空間ユークリッド距離から滑らかに算出
    let sumSq = 0;
    for (let i = 0; i < zA.length; i++) {
      const d = zA[i] - zB[i];
      sumSq += d * d;
    }
    const rmsDist = Math.sqrt(sumSq / zA.length);
    // 完全一致(0)→100%、平均乖離2.0SD→約50%
    return clampScore(100 - rmsDist * 25);
  }

  let dot = 0;
  for (let i = 0; i < zA.length; i++) {
    dot += zA[i] * zB[i];
  }
  const cos = Math.max(-1, Math.min(1, dot / (normA * normB)));
  return clampScore(Math.round(((cos + 1) / 2) * 100));
}

/**
 * 2名分の識別コードから小隊照合（連携率・指揮バランス・共鳴軸/対照軸トップ3）を算出する。
 */
export function compareSquadMembers(codeA: string, codeB: string): SquadComparisonResult {
  const scoresA = decodeProfileCode(codeA);
  const scoresB = decodeProfileCode(codeB);
  const hexacoA = calculateHexacoFactors(scoresA);
  const hexacoB = calculateHexacoFactors(scoresB);

  const diffs: AxisMatchDetail[] = ALL_SCALES.map((scale) => ({
    scale,
    label: SCALE_META[scale].shortName,
    userScore: scoresA[scale],
    targetScore: scoresB[scale],
    diff: Math.abs(scoresA[scale] - scoresB[scale]),
  }));

  const resonanceTop3 = [...diffs].sort((a, b) => a.diff - b.diff).slice(0, 3);
  const contrastTop3 = [...diffs].sort((a, b) => b.diff - a.diff).slice(0, 3);

  const synergyRate = computeSquadSynergyRate(scoresA, scoresB);

  let commandLabel: string;
  let commandDetail: string;
  if (scoresA.W6 >= 65 && scoresB.W6 >= 65) {
    commandLabel = '双頭コマンド型（主導権の事前合意推奨）';
    commandDetail =
      '両名とも高い統率波形を持っています。作戦フェーズごとに担当指揮を分担すると高い推進力を発揮します。';
  } else if (scoresA.W6 <= 42 && scoresB.W6 <= 42) {
    commandLabel = '並列サポート型（合議・実務安定）';
    commandDetail =
      '両名とも補佐・随伴寄りです。衝突が少なく穏やかに動けますが、緊急時の最終決定役だけ先に決めておくと万全です。';
  } else if (scoresA.W6 - scoresB.W6 >= 15) {
    commandLabel = '生徒A主導 × 生徒B補佐（王道バディ）';
    commandDetail =
      '生徒Aが方針を提示し、生徒Bが柔軟に支える理想的な指揮ラインが形成されています。';
  } else if (scoresB.W6 - scoresA.W6 >= 15) {
    commandLabel = '生徒B主導 × 生徒A補佐（王道バディ）';
    commandDetail =
      '生徒Bが小隊を牽引し、生徒Aが細部を固める安定した指揮バランスです。';
  } else {
    commandLabel = '状況交代バランス型';
    commandDetail =
      '主導・補佐の傾きが近く、得意分野に応じて自然に先頭を入れ替えられる柔軟なペアです。';
  }

  const tacticalNote =
    synergyRate >= 75
      ? '合同火力演習でも即座に連携が噛み合う高適合ペアです。共鳴軸を起点にテンポよく主導権を握れます。'
      : synergyRate >= 55
        ? '互いの違いを役割分担へ活かせる実用的な小隊編成です。対照軸のギャップを事前に共有しておくと安定します。'
        : '行動波形が大きく異なる異色コンビです。普段は噛み合いにくい反面、想定外のトラブルでは互いの死角を補う切り札になります。';

  return {
    codeA: codeA.trim(),
    codeB: codeB.trim(),
    scoresA,
    scoresB,
    hexacoA,
    hexacoB,
    synergyRate,
    commandBalance: {
      label: commandLabel,
      detail: commandDetail,
      w6A: scoresA.W6,
      w6B: scoresB.W6,
    },
    resonanceTop3,
    contrastTop3,
    tacticalNote,
  };
}
