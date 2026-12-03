import { ALL_SCALES, SCALE_META } from '../data/scales';
import { calculateHexacoFactors, clampScore } from './scoring';
import type {
  AxisMatchDetail,
  CautionStudentMatch,
  ComplementStudentMatch,
  ScaleId,
  ScaleScores,
  SimilarStudentMatch,
  StudentProfile,
} from './types';

/**
 * 被検者スコアのキャリブレーション用オフセット（初期値は全尺度 0）
 * 運用後の実データ分布に応じて微調整可能。
 */
export const MATCHING_SCALE_OFFSETS: ScaleScores = {
  H1: 0, H2: 0, H3: 0,
  E1: 0, E2: 0, E3: 0,
  X1: 0, X2: 0, X3: 0,
  A1: 0, A2: 0, A3: 0,
  C1: 0, C2: 0, C3: 0,
  O1: 0, O2: 0, O3: 0,
  W1: 0, W2: 0, W3: 0, W4: 0, W5: 0, W6: 0,
};

const USER_THEORETICAL_MEAN = 50.0;
const USER_THEORETICAL_SD = 16.0;
const ZERO_NORM_EPS = 1e-6;

const COMPLEMENT_TARGET_SCALES: ScaleId[] = [
  'C1', 'C2', 'C3', 'E1', 'E2', 'A1', 'A3', 'X2',
  'W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'O2', 'O3',
];

export type ZVector = Record<ScaleId, number>;

export interface StudentZCache {
  means: Record<ScaleId, number>;
  sds: Record<ScaleId, number>;
  zByStudentId: Map<string, ZVector>;
  normByStudentId: Map<string, number>;
}

const statsCache = new WeakMap<StudentProfile[], StudentZCache>();

function clampNum(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function vectorNorm(v: ZVector): number {
  return Math.hypot(...ALL_SCALES.map((s) => v[s]));
}

function dotProduct(a: ZVector, b: ZVector): number {
  let sum = 0;
  for (const s of ALL_SCALES) {
    sum += a[s] * b[s];
  }
  return sum;
}

function zEuclideanDistance(a: ZVector, b: ZVector): number {
  let sumSq = 0;
  for (const s of ALL_SCALES) {
    const d = a[s] - b[s];
    sumSq += d * d;
  }
  return Math.sqrt(sumSq);
}

/**
 * 安全なコサイン類似度計算（ゼロベクトル時は 0 を返し NaN を絶対に発生させない）
 */
function safeCosine(a: ZVector, normA: number, b: ZVector, normB: number): number {
  if (normA < ZERO_NORM_EPS || normB < ZERO_NORM_EPS) {
    return 0;
  }
  return clampNum(dotProduct(a, b) / (normA * normB), -1, 1);
}

/**
 * 生徒DB（students.json）から尺度ごとの平均・標準偏差・Zスコアを動的計算（配列単位でキャッシュ）
 */
export function getStudentZCache(students: StudentProfile[]): StudentZCache {
  const cached = statsCache.get(students);
  if (cached) return cached;

  const n = Math.max(1, students.length);
  const means = {} as Record<ScaleId, number>;
  const sds = {} as Record<ScaleId, number>;

  for (const scale of ALL_SCALES) {
    let sum = 0;
    for (const st of students) {
      sum += st.scores[scale];
    }
    const mean = sum / n;
    means[scale] = mean;

    let varSum = 0;
    for (const st of students) {
      const d = st.scores[scale] - mean;
      varSum += d * d;
    }
    sds[scale] = Math.max(Math.sqrt(varSum / n), 1);
  }

  const zByStudentId = new Map<string, ZVector>();
  const normByStudentId = new Map<string, number>();

  for (const st of students) {
    const z = {} as ZVector;
    for (const scale of ALL_SCALES) {
      z[scale] = (st.scores[scale] - means[scale]) / sds[scale];
    }
    zByStudentId.set(st.id, z);
    normByStudentId.set(st.id, vectorNorm(z));
  }

  const result: StudentZCache = { means, sds, zByStudentId, normByStudentId };
  statsCache.set(students, result);
  return result;
}

/**
 * 被検者スコアを理論基準（平均50.0 / SD 16.0）＋オフセット補正でZスコア化
 */
export function computeUserZVector(scores: ScaleScores): { z: ZVector; norm: number } {
  const z = {} as ZVector;
  for (const scale of ALL_SCALES) {
    const calibrated = scores[scale] + (MATCHING_SCALE_OFFSETS[scale] ?? 0);
    z[scale] = (calibrated - USER_THEORETICAL_MEAN) / USER_THEORETICAL_SD;
  }
  return { z, norm: vectorNorm(z) };
}

/**
 * Zスコアの符号に応じた日本語の方向表現を生成
 */
function describePole(scale: ScaleId, zVal: number): string {
  const meta = SCALE_META[scale];
  if (meta.layer === 'worldview') {
    return zVal >= 0 ? meta.highLabel : meta.lowLabel;
  }
  return zVal >= 0 ? `高い${meta.shortName}（${meta.highLabel}）` : `控えめな${meta.shortName}（${meta.lowLabel}）`;
}

function describeCompactTrait(scale: ScaleId, zVal: number): string {
  const meta = SCALE_META[scale];
  if (meta.layer === 'worldview') {
    return zVal >= 0 ? meta.highLabel : meta.lowLabel;
  }
  return zVal >= 0 ? `高い${meta.shortName}` : meta.lowLabel;
}

/**
 * ① 性格類似生徒（上位2名）：
 * 24次元Zスコアのコサイン類似度で降順ソート。
 * 全問中立（||Uz|| < 1e-6）時はZ空間ユークリッド距離最小（平均的な生徒）へフォールバック。
 */
export function matchSimilarStudents(
  userScores: ScaleScores,
  students: StudentProfile[]
): [SimilarStudentMatch, SimilarStudentMatch] {
  const cache = getStudentZCache(students);
  const { z: uZ, norm: uNorm } = computeUserZVector(userScores);
  const isZeroUser = uNorm < ZERO_NORM_EPS;

  const ranked = students
    .map((student) => {
      const sZ = cache.zByStudentId.get(student.id)!;
      const sNorm = cache.normByStudentId.get(student.id)!;
      const cos = isZeroUser ? 0 : safeCosine(uZ, uNorm, sZ, sNorm);
      const zDist = zEuclideanDistance(uZ, sZ);

      // コサイン類似度(-1..+1)を0..100%へ線形マッピング。ゼロベクトル時はZ距離から滑らかに算出
      const similarity = isZeroUser
        ? clampScore(100 - (zDist / Math.sqrt(ALL_SCALES.length)) * 28)
        : clampScore(Math.round(((cos + 1) / 2) * 100));

      // 方向一致寄与度 Uz[j] * Sz[s][j] の上位3軸を抽出（ゼロベクトル時はZ距離最小の3軸）
      const axisCandidates = ALL_SCALES.map((scale) => {
        const contrib = isZeroUser ? -Math.abs(sZ[scale]) : uZ[scale] * sZ[scale];
        return {
          scale,
          contrib,
          detail: {
            scale,
            label: SCALE_META[scale].shortName,
            traitLabel: isZeroUser
              ? `標準圏の${SCALE_META[scale].shortName}`
              : describeCompactTrait(scale, uZ[scale]),
            userScore: userScores[scale],
            targetScore: student.scores[scale],
            diff: Math.abs(userScores[scale] - student.scores[scale]),
          } satisfies AxisMatchDetail,
        };
      }).sort((a, b) => b.contrib - a.contrib);

      const topMatchedAxes = axisCandidates.slice(0, 3).map((x) => x.detail);
      const traitList = topMatchedAxes.map((x) => `「${x.traitLabel ?? x.label}」`).join('・');
      const rationale = isZeroUser
        ? `全体的にバランスの取れた中庸なプロファイル波形を示しており、${traitList}の均整が最も近い相手です。`
        : `${traitList}の方向性が強く一致しています。判断のテンポや価値基準が噛み合いやすく、初対面の合同小隊でも息を合わせやすい相手です。`;

      return {
        student,
        similarity,
        cosine: cos,
        zDist,
        topMatchedAxes,
        studentHexaco: calculateHexacoFactors(student.scores),
        rationale,
      };
    })
    .sort((a, b) => {
      if (isZeroUser) return a.zDist - b.zDist;
      if (b.cosine !== a.cosine) return b.cosine - a.cosine;
      return a.zDist - b.zDist;
    });

  return [
    {
      student: ranked[0].student,
      similarity: ranked[0].similarity,
      cosine: ranked[0].cosine,
      topMatchedAxes: ranked[0].topMatchedAxes,
      studentHexaco: ranked[0].studentHexaco,
      rationale: ranked[0].rationale,
    },
    {
      student: ranked[1].student,
      similarity: ranked[1].similarity,
      cosine: ranked[1].cosine,
      topMatchedAxes: ranked[1].topMatchedAxes,
      studentHexaco: ranked[1].studentHexaco,
      rationale: ranked[1].rationale,
    },
  ];
}

/**
 * ② 短所補完生徒（1名・類似2名を除外）：
 * Z空間で補完ターゲットベクトル Tz を生成し、コサイン類似度 + 0.04 * stability で選出。
 */
export function matchComplementStudent(
  userScores: ScaleScores,
  students: StudentProfile[],
  excludeIds: Set<string>
): ComplementStudentMatch {
  const cache = getStudentZCache(students);
  const { z: uZ, norm: uNorm } = computeUserZVector(userScores);
  const isZeroUser = uNorm < ZERO_NORM_EPS;

  // 1) 全24尺度に 0.35 * Uz[j] を設定
  const tZ = {} as ZVector;
  for (const scale of ALL_SCALES) {
    tZ[scale] = 0.35 * uZ[scale];
  }

  // 2) 補完対象16尺度のうち |Uz[j]| 最大の上位4尺度のみ -1.35 * Uz[j] へ反転重み付け
  const top4BiasScales = [...COMPLEMENT_TARGET_SCALES]
    .sort((a, b) => Math.abs(uZ[b]) - Math.abs(uZ[a]))
    .slice(0, 4);

  for (const scale of top4BiasScales) {
    tZ[scale] = -1.35 * uZ[scale];
  }
  const tNorm = vectorNorm(tZ);

  const pool = students.filter((s) => !excludeIds.has(s.id));
  const candidates = (pool.length > 0 ? pool : students)
    .map((student) => {
      const sZ = cache.zByStudentId.get(student.id)!;
      const sNorm = cache.normByStudentId.get(student.id)!;

      const stability = clampNum((sZ.A2 + sZ.H2 + sZ.W4) / 3, -1.5, 1.0);
      const cosTarget = isZeroUser ? 0 : safeCosine(tZ, tNorm, sZ, sNorm);
      const compScore = cosTarget + 0.04 * stability;

      // 上位4尺度のうち -Uz[j] * Sz[s][j] 最大の1〜2軸を補完根拠として抽出
      const matchedPairs = top4BiasScales
        .map((scale) => {
          const flipStrength = isZeroUser ? sZ[scale] : -uZ[scale] * sZ[scale];
          return {
            scale,
            flipStrength,
            detail: {
              scale,
              label: SCALE_META[scale].shortName,
              userPoleLabel: describePole(scale, uZ[scale]),
              targetPoleLabel: describePole(scale, sZ[scale]),
              userScore: userScores[scale],
              targetScore: student.scores[scale],
              diff: Math.abs(student.scores[scale] - userScores[scale]),
            } satisfies AxisMatchDetail,
          };
        })
        .sort((a, b) => b.flipStrength - a.flipStrength);

      const weaknessAxes = matchedPairs.slice(0, 2).map((x) => x.detail);
      const primaryAxis = weaknessAxes[0];
      const rationale = isZeroUser
        ? `全体バランスが中庸なあなたに対し、協調・公正・連帯の安定感で小隊の土台を頼もしく支えてくれる補完パートナーです。`
        : `あなたの偏りが出やすい「${primaryAxis.label}（${primaryAxis.userPoleLabel}）」を、相手の強み「${primaryAxis.targetPoleLabel}」が反対側から噛み合って補強してくれる相性です。`;

      return {
        student,
        compScore,
        score: clampScore(Math.round(((clampNum(compScore, -1, 1) + 1) / 2) * 100)),
        weaknessAxes,
        rationale,
        estimatedSupport: student.complementStyle,
      };
    })
    .sort((a, b) => b.compScore - a.compScore);

  const best = candidates[0];
  return {
    student: best.student,
    score: best.score,
    weaknessAxes: best.weaknessAxes,
    rationale: best.rationale,
    estimatedSupport: best.estimatedSupport,
  };
}

/**
 * ③ 接近注意生徒（1名・類似2名＋補完1名を除外）：
 * antiCos(0.55) + 価値観対立(0.20) + ペース消耗(0.15) + 主導権衝突(0.10) の総合摩擦スコア最大を選出。
 */
export function matchCautionStudent(
  userScores: ScaleScores,
  students: StudentProfile[],
  excludeIds: Set<string>
): CautionStudentMatch {
  const cache = getStudentZCache(students);
  const { z: uZ, norm: uNorm } = computeUserZVector(userScores);
  const isZeroUser = uNorm < ZERO_NORM_EPS;

  const pace = (v: ZVector): number => (v.C1 + v.C3 - v.W1 - v.O3) / 4;
  const userPace = pace(uZ);

  const pool = students.filter((s) => !excludeIds.has(s.id));
  const candidates = (pool.length > 0 ? pool : students)
    .map((student) => {
      const sZ = cache.zByStudentId.get(student.id)!;
      const sNorm = cache.normByStudentId.get(student.id)!;

      const sim = isZeroUser ? 0 : safeCosine(uZ, uNorm, sZ, sNorm);
      const antiCos = -sim;

      // ① 価値観対立（W1・W3・H2の逆極）
      const fVal = -(uZ.W1 * sZ.W1 + uZ.W3 * sZ.W3 + uZ.H2 * sZ.H2) / 3;

      // ② ペース・振り回され消耗（秩序慎重 vs 破天荒反抗）
      const targetPace = pace(sZ);
      const fPace = -(userPace * targetPace);

      // ③ 主導権衝突（双方W6高 & 相手A3低）
      const fLead =
        clampNum(uZ.W6, 0, 3) *
        clampNum(sZ.W6, 0, 3) *
        (1 + 0.5 * clampNum(-sZ.A3, 0, 2));

      const termVal = 0.20 * Math.tanh(fVal / 2.0);
      const termPace = 0.15 * Math.tanh(fPace / 1.5);
      const termLead = 0.10 * Math.tanh(fLead / 2.0);
      const fricScore = 0.55 * antiCos + termVal + termPace + termLead;

      // 最大寄与項目から衝突方向ラベルと最大衝突軸1〜2本を抽出
      const modeList: {
        type: CautionStudentMatch['conflictType'];
        contrib: number;
        axes: ScaleId[];
        intro: string;
      }[] = [
        {
          type: '価値観対立',
          contrib: termVal,
          axes: ['W1', 'W3', 'H2'],
          intro: 'ルール観や判断基準（合理 vs 情状・公正さ）が真逆の極へ振れており、作戦会議のたびに方針が真っ二つに割れがちです。',
        },
        {
          type: 'ペース消耗',
          contrib: termPace,
          axes: ['C1', 'C3', 'W1', 'O3'],
          intro: '計画・整理重視のペースと破天荒なノリのギャップが凄まじく、振り回されて始末書と胃薬を抱える苦労人ポジションになりやすい組み合わせです。',
        },
        {
          type: '主導権衝突',
          contrib: termLead,
          axes: ['W6', 'A3'],
          intro: '互いに譲らない統率気質と強いこだわりが正面衝突し、合同演習の号令をどちらが出すかで賑やかな主導権争いに発展しがちです。',
        },
      ];

      const topMode = modeList.sort((a, b) => b.contrib - a.contrib)[0];

      // モード対象軸から衝突寄与が大きい上位2軸を選出
      const rankedAxes = topMode.axes
        .map((scale) => {
          const score =
            topMode.type === '主導権衝突'
              ? scale === 'W6'
                ? Math.min(uZ.W6, sZ.W6)
                : -sZ.A3
              : -(uZ[scale] * sZ[scale]);
          return {
            scale,
            score,
            detail: {
              scale,
              label: SCALE_META[scale].shortName,
              userScore: userScores[scale],
              targetScore: student.scores[scale],
              diff: Math.abs(userScores[scale] - student.scores[scale]),
            } satisfies AxisMatchDetail,
          };
        })
        .sort((a, b) => b.score - a.score);

      const conflictAxes = rankedAxes.slice(0, 2).map((x) => x.detail);

      return {
        student,
        fricScore,
        frictionScore: clampScore(Math.round(((clampNum(fricScore, -1, 1) + 1) / 2) * 100)),
        conflictType: topMode.type,
        conflictAxes,
        comment: `${topMode.intro} ${student.frictionQuip}`,
      };
    })
    .sort((a, b) => {
      if (b.fricScore !== a.fricScore) return b.fricScore - a.fricScore;
      // ゼロベクトル時のタイブレーク：平均から最も遠い極端な生徒
      const normA = cache.normByStudentId.get(a.student.id)!;
      const normB = cache.normByStudentId.get(b.student.id)!;
      return normB - normA;
    });

  const worst = candidates[0];
  return {
    student: worst.student,
    frictionScore: worst.frictionScore,
    conflictType: worst.conflictType,
    conflictAxes: worst.conflictAxes,
    comment: worst.comment,
  };
}
