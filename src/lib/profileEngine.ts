import {
  ARCHETYPES,
  ORGANIZATIONS,
  ROLE_META,
  SCHOOLS,
  WEAPON_META,
} from '../data/masterData';
import { ALL_SCALES, SCALE_META } from '../data/scales';
import { clampScore, weightedIndex } from './scoring';
import type {
  ArchetypeResult,
  OrgCategoryId,
  OrgRecommendation,
  RiskItem,
  ScaleId,
  ScaleScores,
  RecommendedSchoolId,
  SchoolRecommendation,
  SpecialAlert,
  SquadClass,
  TacticalEstimate,
  TacticalPosition,
  TacticalRole,
  EstimatedWeaponType,
} from './types';

/**
 * 行動アーキタイプ（W1×W3×W6の8分類＋突出尺度による一言補強）
 */
export function evaluateArchetype(scores: ScaleScores): ArchetypeResult {
  const w1 = scores.W1 >= 50 ? 'F' : 'O';
  const w3 = scores.W3 >= 50 ? 'L' : 'E';
  const w6 = scores.W6 >= 50 ? 'C' : 'S';
  const code = `${w1}${w3}${w6}`;
  const def = ARCHETYPES[code] ?? ARCHETYPES.OES;

  let peakScale: ScaleId = 'W1';
  let maxDev = -1;
  for (const s of ALL_SCALES) {
    const dev = Math.abs(scores[s] - 50);
    if (dev > maxDev) {
      maxDev = dev;
      peakScale = s;
    }
  }
  const meta = SCALE_META[peakScale];
  const isHigh = scores[peakScale] >= 50;
  const peakLabel = isHigh ? meta.highLabel : meta.lowLabel;
  const peakScaleNote = `特に「${meta.shortName}」の波形が「${peakLabel}」側へ強く振れており（${scores[peakScale]}pt）、この特性が合同演習や放課後の小隊行動で固有の持ち味になっています。`;

  return {
    code: def.code,
    name: def.name,
    subtitle: def.subtitle,
    description: def.description,
    oneLiner: def.oneLiner,
    peakScaleNote,
  };
}

/**
 * 裏ギミック（特殊アラート）：
 * ヴェリタスがこっそり組み込んだ要注意DB・デバッグ用隠しイベントが、
 * 極端なスコア条件を満たした場合のみ発報する。
 */
export function evaluateSpecialAlerts(scores: ScaleScores): SpecialAlert[] {
  const alerts: SpecialAlert[] = [];

  // 1) 連邦矯正局・七囚人ライン要注意（ヴェリタス裏DB反応）
  if (scores.W1 >= 74 && scores.H2 <= 34 && (scores.C3 <= 42 || scores.O3 >= 68)) {
    alerts.push({
      id: 'correction-watch',
      code: 'DEBUG-WARN // VERITAS-DB-07',
      title: '連邦矯正局・要注意プロファイル近似アラート',
      department: 'ヴェリタス非公式パッチ // ヴァルキューレ生活安全局 参照ログ',
      message:
        '自由・反抗波形と抜け道志向がテスト上限を突破しました（七囚人級の要注意パターンに近接）。合同火力演習での備品損壊や単独逸脱に備え、始末書テンプレートの事前保存を推奨します。',
      severity: 'warn',
    });
  }

  // 2) セミナー・連邦生徒会 特別スカウト候補
  if (scores.C2 >= 76 && scores.C1 >= 66 && scores.W6 >= 66 && scores.H2 >= 58) {
    alerts.push({
      id: 'council-scout',
      code: 'HIDDEN-EVENT // SEMINAR-SCOUT',
      title: 'セミナー会計・連邦生徒会 特別スカウト候補検出',
      department: 'ミレニアム生徒会「セミナー」予算審査ログ（ユウカ確認済み）',
      message:
        '極めて高い勤勉さ・整理力・統率適性が記録されました。ゲーム開発部の部費審査ついでに閲覧したユウカより「今すぐ生徒会かセミナーの臨時書記を手伝ってほしい」との保留メッセージが届いています。',
      severity: 'notice',
    });
  }

  // 3) 技術倫理・試作暴走アラート（総力戦級ギミック扱い）
  if (scores.W2 >= 76 && scores.O2 >= 76 && scores.W1 >= 62 && scores.C3 <= 48) {
    alerts.push({
      id: 'tech-ethics',
      code: 'DEBUG-WARN // OVERCLOCK-R&D',
      title: 'エンジニア部・技術倫理セーフティ警告（試作暴走注意）',
      department: 'ヴェリタス異常値モニター // 総力戦級トラブル予防フック',
      message:
        '革新衝動と未知探究波形が安全係数を大幅に超過しています。未認可ガジェットや大出力試作品の演習持ち込み前に、必ず安全装置と消火器の位置を確認してください。',
      severity: 'warn',
    });
  }

  // 4) シャーレ休養・メンタルケア推奨
  if (scores.E2 >= 74 && (scores.C2 >= 64 || scores.A1 >= 64) && scores.X3 <= 40) {
    alerts.push({
      id: 'schale-care',
      code: 'CARE-SIGNAL // SCHALE-REST',
      title: 'シャーレ休養・放課後ケア推奨シグナル',
      department: '連邦捜査部シャーレ 監修モジュール',
      message:
        '高い責任感や我慢強さを保ったまま疲労・気がかり波形が蓄積しています。合同演習の当番を一度見直し、温かい飲み物と十分な睡眠を最優先で確保してください。',
      severity: 'care',
    });
  }

  return alerts;
}

/**
 * 推奨編入先（主要8学園）
 */
export function evaluateSchools(scores: ScaleScores): {
  top: SchoolRecommendation;
  ranking: SchoolRecommendation[];
} {
  const formula: Record<RecommendedSchoolId, Partial<Record<ScaleId, number>>> = {
    trinity: { O1: 1.2, A2: 1.1, H2: 1.2, C1: 1.0, W1: -1.2, W2: -0.9, O3: -0.9 },
    gehenna: { W1: 1.4, O3: 1.2, X1: 1.0, W5: 1.0, C3: -1.0, A3: -0.9, H2: -1.0 },
    millennium: { W2: 1.3, W3: 1.3, O2: 1.4, C1: 1.0, E3: -0.6 },
    abydos: { W4: 1.4, C2: 1.2, W5: 1.1, H2: 1.0, H3: 1.1, W3: -0.8 },
    hyakkiyako: { O1: 1.2, X2: 1.2, A3: 1.1, O3: 1.0, W2: -0.8, C1: -0.8 },
    shanhaijing: { W4: 1.1, C2: 1.2, W3: 1.1, C1: 1.1, W2: -1.0, H3: -0.9 },
    redwinter: { W6: 1.4, X1: 1.2, W1: 1.1, W5: 1.1, A1: -1.0, W3: -0.9, C3: -0.9 },
    valkyrie: { H2: 1.3, C1: 1.3, C3: 1.2, W4: 1.1, W1: -1.3, O3: -1.0 },
  };

  const ranking: SchoolRecommendation[] = (Object.keys(formula) as RecommendedSchoolId[])
    .map((id) => {
      const m = SCHOOLS[id];
      return {
        id,
        name: m.name,
        shortName: m.shortName,
        score: weightedIndex(scores, formula[id]),
        tagline: m.tagline,
        reason: m.reason,
        accentColor: m.accentColor,
      };
    })
    .sort((a, b) => b.score - a.score);

  return { top: ranking[0], ranking };
}

/**
 * 推奨所属組織（5系統）
 */
export function evaluateOrganization(scores: ScaleScores): OrgRecommendation {
  const formula: Record<OrgCategoryId, Partial<Record<ScaleId, number>>> = {
    governance: { W1: -1.3, W6: 1.3, C1: 1.2, C2: 1.1, H2: 1.1 },
    research: { W2: 1.4, O2: 1.4, W3: 1.1, O3: 1.0, C2: 0.9 },
    culture: { O1: 1.3, X2: 1.2, X3: 1.0, A2: 1.1, W3: -1.0 },
    independent: { W5: 1.3, A3: 1.0, E1: -1.2, C3: -0.9, W4: -0.4 },
    solo: { W4: -1.5, X2: -1.3, W6: -1.1, X3: -0.9, A3: -0.8 },
  };

  const list: OrgRecommendation[] = (Object.keys(formula) as OrgCategoryId[])
    .map((id) => {
      const m = ORGANIZATIONS[id];
      return {
        id,
        name: m.name,
        score: weightedIndex(scores, formula[id]),
        examples: m.examples,
        reason: m.reason,
      };
    })
    .sort((a, b) => b.score - a.score);

  return list[0];
}

/**
 * 推定生徒仕様：区分（STRIKER/SPECIAL）・ロール4種・射程（SPECIALは必ずBACK固定）・武器10種
 */
export function evaluateTacticalSpec(scores: ScaleScores): TacticalEstimate {
  const strikerScore = weightedIndex(scores, { W5: 1.3, E1: -1.2, X3: 1.0, C3: -0.9 });
  const specialScore = weightedIndex(scores, {
    C3: 1.2,
    E1: 1.1,
    W3: 0.9,
    W2: 0.8,
    W6: 0.7,
    E3: 0.7,
  });
  const squadClass: SquadClass = strikerScore >= specialScore ? 'STRIKER' : 'SPECIAL';

  const roleScores: Record<TacticalRole, number> = {
    TANK: weightedIndex(scores, { A1: 1.2, W5: 1.1, E1: -1.1, W4: 1.0, C2: 1.0 }),
    ATTACKER: weightedIndex(scores, {
      W5: 1.3,
      X3: 1.1,
      E1: -1.1,
      W1: 0.7,
      C2: 0.7,
      A2: -0.9,
    }),
    HEALER: weightedIndex(scores, { E3: 1.3, A2: 1.3, W4: 1.1, H2: 1.0, W3: -1.1 }),
    SUPPORTER: weightedIndex(scores, {
      W6: 1.0,
      W2: 1.0,
      C1: 1.1,
      A3: 1.1,
      W3: 1.1,
    }),
  };

  if (squadClass === 'SPECIAL') {
    roleScores.TANK -= 12;
  }

  const role = (Object.entries(roleScores) as [TacticalRole, number][]).sort(
    (a, b) => b[1] - a[1]
  )[0][0];

  // 絶対ルール：SPECIALなら無条件でBACK固定
  let position: TacticalPosition;
  if (squadClass === 'SPECIAL') {
    position = 'BACK';
  } else {
    const frontScore =
      weightedIndex(scores, { W5: 1.3, E1: -1.2, C3: -1.0 }) + (role === 'TANK' ? 14 : 0);
    const balanceBonus =
      100 - (Math.abs(scores.W5 - 50) + Math.abs(scores.C3 - 50) + Math.abs(scores.E1 - 50)) / 1.5;
    const middleScore =
      weightedIndex(scores, { W4: 1.1, A3: 1.1 }) * 0.65 + clampScore(balanceBonus) * 0.35;
    const backScore = weightedIndex(scores, { C3: 1.2, E1: 1.1, W3: 1.1, O2: 1.0 });

    const posCandidates: [TacticalPosition, number][] = [
      ['FRONT', frontScore],
      ['MIDDLE', middleScore],
      ['BACK', backScore],
    ];
    position = posCandidates.sort((a, b) => b[1] - a[1])[0][0];
  }

  const overallNeutrality =
    100 -
    (ALL_SCALES.reduce((acc, s) => acc + Math.abs(scores[s] - 50), 0) / ALL_SCALES.length) * 1.4;

  const weaponScores: Record<EstimatedWeaponType, number> = {
    AR:
      weightedIndex(scores, { C1: 1.0, W4: 1.1, A3: 1.1 }) * 0.72 +
      clampScore(overallNeutrality) * 0.28,
    SR: weightedIndex(scores, { C3: 1.2, W3: 1.2, O2: 1.1, W4: -1.0, X1: -1.0, E2: -0.9 }),
    HG: weightedIndex(scores, { W6: 1.3, C1: 1.0, A3: 1.0, X2: 1.0, H1: -0.6, W3: 0.8 }),
    SMG: weightedIndex(scores, { X3: 1.2, X1: 1.1, A3: 1.1, C3: -1.0, E1: -1.0 }),
    MG: weightedIndex(scores, { C2: 1.2, A1: 1.2, W5: 1.1, E1: -1.0, W4: 1.0 }),
    SG: weightedIndex(scores, { W5: 1.3, E1: -1.3, A3: -1.1, W1: 0.7, A1: 0.7 }),
    RL: weightedIndex(scores, { O3: 1.3, W2: 1.2, W5: 1.1, X1: 1.0, C3: -1.1 }),
    GL: weightedIndex(scores, { W1: 1.3, W2: 1.1, O3: 1.2, E1: -1.0, H2: -1.1 }),
    MT:
      weightedIndex(scores, { C3: 1.2, C1: 1.1, W3: 1.1, O2: 1.1, E1: 1.0 }) +
      (squadClass === 'SPECIAL' ? 9 : -4),
    FT: weightedIndex(scores, { W1: 1.2, X3: 1.2, O3: 1.2, A1: -1.1, W3: -1.0, C3: -1.1 }),
  };

  const weapon = (Object.entries(weaponScores) as [EstimatedWeaponType, number][]).sort(
    (a, b) => b[1] - a[1]
  )[0][0];

  const wMeta = WEAPON_META[weapon];
  const rMeta = ROLE_META[role];

  return {
    weapon,
    weaponLabel: wMeta.label,
    weaponNote: wMeta.note,
    squadClass,
    role,
    roleLabel: rMeta.label,
    position,
    specSummary: `${weapon} / ${squadClass} / ${role} / ${position}`,
  };
}

function classifyRiskLevel(score: number): {
  level: RiskItem['level'];
  levelLabel: string;
} {
  if (score >= 75) return { level: 'CRITICAL', levelLabel: 'RANK S / 要注意' };
  if (score >= 58) return { level: 'HIGH', levelLabel: 'RANK A / 高め' };
  if (score >= 40) return { level: 'MODERATE', levelLabel: 'RANK B / 標準' };
  return { level: 'LOW', levelLabel: 'RANK C / 安定' };
}

/**
 * 学園生活リスク指標（4項目）
 */
export function evaluateRisks(scores: ScaleScores): RiskItem[] {
  const raw = [
    {
      id: 'incident',
      label: '始末書・風紀注目リスク',
      score: weightedIndex(scores, { W1: 1.3, C3: -1.2, H2: -1.2, O3: 1.1 }),
      comment:
        '自由な行動力や型破りな発想が裏目に出た際、風紀委員会や生活安全局から呼び出しを受ける確率を示します。',
    },
    {
      id: 'overwork',
      label: '過労・苦労人リスク',
      score: weightedIndex(scores, { C2: 1.3, A1: 1.1, A2: 1.1, E3: 1.0, W6: 1.0 }),
      comment:
        '頼まれごとを断れず抱え込み、放課後や休日まで部活の事務作業や周囲の尻拭いに追われやすい度合いです。',
    },
    {
      id: 'remedial',
      label: '補習授業部送りリスク',
      score: weightedIndex(scores, { C2: -1.3, C1: -1.2, O2: -1.0, C3: -1.1 }),
      comment:
        '課題の提出忘れやテスト対策の後回しにより、補習・再試験ラインへ接近しやすい傾向を示します。',
    },
    {
      id: 'isolation',
      label: '孤立・連携摩耗リスク',
      score: weightedIndex(scores, { W4: -1.3, X2: -1.2, A3: -1.1, X1: -1.0 }),
      comment:
        '単独行動への傾倒や連絡の省略により、臨時小隊内で報連相のすれ違いが起きるリスクです。',
    },
  ];

  const maxScore = Math.max(...raw.map((r) => r.score));

  return raw.map((r) => {
    const { level, levelLabel } = classifyRiskLevel(r.score);
    return {
      ...r,
      level,
      levelLabel,
      isMax: r.score === maxScore,
    };
  });
}
