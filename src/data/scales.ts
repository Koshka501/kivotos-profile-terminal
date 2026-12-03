import type { HexacoFactorId, HexacoSubscaleId, ScaleId, WorldviewScaleId } from '../lib/types';

export interface ScaleMeta {
  id: ScaleId;
  name: string;
  shortName: string;
  layer: 'hexaco' | 'worldview';
  factor?: HexacoFactorId;
  lowLabel: string;
  highLabel: string;
}

export const HEXACO_FACTORS: {
  id: HexacoFactorId;
  name: string;
  shortLabel: string;
  subscales: [HexacoSubscaleId, HexacoSubscaleId, HexacoSubscaleId];
}[] = [
  { id: 'H', name: '正直・謙虚さ', shortLabel: 'H 正直・謙虚', subscales: ['H1', 'H2', 'H3'] },
  { id: 'E', name: '情動性', shortLabel: 'E 情動性', subscales: ['E1', 'E2', 'E3'] },
  { id: 'X', name: '外向性', shortLabel: 'X 外向性', subscales: ['X1', 'X2', 'X3'] },
  { id: 'A', name: '協調性', shortLabel: 'A 協調性', subscales: ['A1', 'A2', 'A3'] },
  { id: 'C', name: '誠実性', shortLabel: 'C 誠実性', subscales: ['C1', 'C2', 'C3'] },
  { id: 'O', name: '開放性', shortLabel: 'O 開放性', subscales: ['O1', 'O2', 'O3'] },
];

export const HEXACO_SUBSCALES: HexacoSubscaleId[] = [
  'H1', 'H2', 'H3',
  'E1', 'E2', 'E3',
  'X1', 'X2', 'X3',
  'A1', 'A2', 'A3',
  'C1', 'C2', 'C3',
  'O1', 'O2', 'O3',
];

export const WORLDVIEW_SCALES: WorldviewScaleId[] = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'];

export const ALL_SCALES: ScaleId[] = [...HEXACO_SUBSCALES, ...WORLDVIEW_SCALES];

export const SCALE_META: Record<ScaleId, ScaleMeta> = {
  H1: { id: 'H1', name: '誠実さ', shortName: '誠実さ', layer: 'hexaco', factor: 'H', lowLabel: '策士・演出寄り', highLabel: '実直・裏表なし' },
  H2: { id: 'H2', name: '公正さ', shortName: '公正さ', layer: 'hexaco', factor: 'H', lowLabel: '要領・抜け道寄り', highLabel: '清廉・ルール重視' },
  H3: { id: 'H3', name: '謙虚さ', shortName: '謙虚さ', layer: 'hexaco', factor: 'H', lowLabel: '自負・誇示寄り', highLabel: '控えめ・等身大' },

  E1: { id: 'E1', name: '恐怖心', shortName: '恐怖心', layer: 'hexaco', factor: 'E', lowLabel: '胆力・スリル耐性', highLabel: '危険警戒・安全志向' },
  E2: { id: 'E2', name: '不安傾向', shortName: '不安傾向', layer: 'hexaco', factor: 'E', lowLabel: '泰然・動じない', highLabel: '気がかり・緊張型' },
  E3: { id: 'E3', name: '感傷', shortName: '感傷', layer: 'hexaco', factor: 'E', lowLabel: 'ドライ・客観視', highLabel: '共感・情にもろい' },

  X1: { id: 'X1', name: '感情表現', shortName: '感情表現', layer: 'hexaco', factor: 'X', lowLabel: '寡黙・内に秘める', highLabel: '率直・盛り上げ役' },
  X2: { id: 'X2', name: '社交性', shortName: '社交性', layer: 'hexaco', factor: 'X', lowLabel: '距離を保つ', highLabel: '打ち解けやすい' },
  X3: { id: 'X3', name: '活発さ', shortName: '活発さ', layer: 'hexaco', factor: 'X', lowLabel: '省エネ・静養型', highLabel: '快活・高エネルギー' },

  A1: { id: 'A1', name: '忍耐強さ', shortName: '忍耐強さ', layer: 'hexaco', factor: 'A', lowLabel: '短気・即時反応', highLabel: '温厚・気が長い' },
  A2: { id: 'A2', name: '優しさ', shortName: '優しさ', layer: 'hexaco', factor: 'A', lowLabel: '辛口・厳格評価', highLabel: '寛容・長所重視' },
  A3: { id: 'A3', name: '柔軟性', shortName: '柔軟性', layer: 'hexaco', factor: 'A', lowLabel: 'こだわり・頑固', highLabel: '順応・助言受容' },

  C1: { id: 'C1', name: '組織性', shortName: '組織性', layer: 'hexaco', factor: 'C', lowLabel: '雑然・マイペース', highLabel: '整頓・規律好み' },
  C2: { id: 'C2', name: '勤勉さ', shortName: '勤勉さ', layer: 'hexaco', factor: 'C', lowLabel: '最低限・省力', highLabel: '努力家・即着手' },
  C3: { id: 'C3', name: '慎重さ', shortName: '慎重さ', layer: 'hexaco', factor: 'C', lowLabel: '直感・即断即決', highLabel: '念入り・計画派' },

  O1: { id: 'O1', name: '審美眼', shortName: '審美眼', layer: 'hexaco', factor: 'O', lowLabel: '実利・無頓着', highLabel: '芸術・教養志向' },
  O2: { id: 'O2', name: '探究心', shortName: '探究心', layer: 'hexaco', factor: 'O', lowLabel: '実用・簡潔好み', highLabel: '科学・未知探究' },
  O3: { id: 'O3', name: '破天荒さ', shortName: '破天荒さ', layer: 'hexaco', factor: 'O', lowLabel: '常識・優等生志向', highLabel: '独創・規格外' },

  W1: { id: 'W1', name: '自由・反抗 ↔ 秩序・遵法', shortName: 'W1 自由/反抗', layer: 'worldview', lowLabel: '秩序・遵法', highLabel: '自由・反抗' },
  W2: { id: 'W2', name: '革新・独創 ↔ 伝統・踏襲', shortName: 'W2 革新/独創', layer: 'worldview', lowLabel: '伝統・踏襲', highLabel: '革新・独創' },
  W3: { id: 'W3', name: '合理・論理 ↔ 情状・共感', shortName: 'W3 合理/論理', layer: 'worldview', lowLabel: '情状・共感', highLabel: '合理・論理' },
  W4: { id: 'W4', name: '連帯・協調 ↔ 孤高・単独', shortName: 'W4 連帯/協調', layer: 'worldview', lowLabel: '孤高・単独', highLabel: '連帯・協調' },
  W5: { id: 'W5', name: '勇気・突破 ↔ 慎重・回避', shortName: 'W5 勇気/突破', layer: 'worldview', lowLabel: '慎重・回避', highLabel: '勇気・突破' },
  W6: { id: 'W6', name: '主導・統率 ↔ 補佐・随伴', shortName: 'W6 主導/統率', layer: 'worldview', lowLabel: '補佐・随伴', highLabel: '主導・統率' },
};

export const WORLDVIEW_RADAR_LABELS: Record<WorldviewScaleId, string> = {
  W1: 'W1 自由・反抗',
  W2: 'W2 革新・独創',
  W3: 'W3 合理・論理',
  W4: 'W4 連帯・協調',
  W5: 'W5 勇気・突破',
  W6: 'W6 主導・統率',
};
