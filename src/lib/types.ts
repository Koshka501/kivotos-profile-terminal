export type HexacoSubscaleId =
  | 'H1' | 'H2' | 'H3'
  | 'E1' | 'E2' | 'E3'
  | 'X1' | 'X2' | 'X3'
  | 'A1' | 'A2' | 'A3'
  | 'C1' | 'C2' | 'C3'
  | 'O1' | 'O2' | 'O3';

export type WorldviewScaleId = 'W1' | 'W2' | 'W3' | 'W4' | 'W5' | 'W6';

export type ScaleId = HexacoSubscaleId | WorldviewScaleId;

export type HexacoFactorId = 'H' | 'E' | 'X' | 'A' | 'C' | 'O';

export type ScaleScores = Record<ScaleId, number>;
export type HexacoFactorScores = Record<HexacoFactorId, number>;

export interface QuestionItem {
  id: string;
  order: number;
  page: number;
  indexInPage: number;
  scale: ScaleId;
  layer: 'hexaco' | 'worldview';
  polarity: 1 | -1;
  text: string;
  source: string;
}

export interface QuestionsDataset {
  meta: {
    version: string;
    totalQuestions: number;
    totalPages: number;
    itemsPerPage: number;
    generatedAt: string;
    sourceFile: string;
  };
  questions: QuestionItem[];
}

export type RecommendedSchoolId =
  | 'trinity'
  | 'gehenna'
  | 'millennium'
  | 'abydos'
  | 'hyakkiyako'
  | 'shanhaijing'
  | 'redwinter'
  | 'valkyrie';

export type SchoolId =
  | RecommendedSchoolId
  | 'arius'
  | 'highlander'
  | 'wildhunt'
  | 'srt';

export type OrgCategoryId =
  | 'governance'
  | 'research'
  | 'culture'
  | 'independent'
  | 'solo';

export type EstimatedWeaponType = 'AR' | 'SR' | 'HG' | 'SMG' | 'MG' | 'SG' | 'RL' | 'GL' | 'MT' | 'FT';
export type WeaponType = EstimatedWeaponType | 'RG';

export type SquadClass = 'STRIKER' | 'SPECIAL';
export type TacticalRole = 'TANK' | 'ATTACKER' | 'HEALER' | 'SUPPORTER';
export type TacticalPosition = 'FRONT' | 'MIDDLE' | 'BACK';

export interface StudentProfile {
  id: string;
  name: string;
  reading: string;
  schoolId: SchoolId;
  schoolName: string;
  club: string;
  accentColor: string;
  weapon: WeaponType;
  squadClass: SquadClass;
  role: TacticalRole;
  position: TacticalPosition;
  summary: string;
  complementStyle: string;
  frictionQuip: string;
  scores: ScaleScores;
}

export interface SpecialAlert {
  id: string;
  code: string;
  title: string;
  department: string;
  message: string;
  severity: 'warn' | 'notice' | 'care';
}

export interface ArchetypeResult {
  code: string;
  name: string;
  subtitle: string;
  description: string;
  oneLiner: string;
  peakScaleNote: string;
}

export interface SchoolRecommendation {
  id: RecommendedSchoolId;
  name: string;
  shortName: string;
  score: number;
  tagline: string;
  reason: string;
  accentColor: string;
}

export interface OrgRecommendation {
  id: OrgCategoryId;
  name: string;
  score: number;
  examples: string;
  reason: string;
}

export interface TacticalEstimate {
  weapon: EstimatedWeaponType;
  weaponLabel: string;
  weaponNote: string;
  squadClass: SquadClass;
  role: TacticalRole;
  roleLabel: string;
  position: TacticalPosition;
  specSummary: string;
}

export interface RiskItem {
  id: string;
  label: string;
  score: number;
  level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  levelLabel: string;
  comment: string;
  isMax: boolean;
}

export interface AxisMatchDetail {
  scale: ScaleId;
  label: string;
  traitLabel?: string;
  userPoleLabel?: string;
  targetPoleLabel?: string;
  userScore: number;
  targetScore: number;
  diff: number;
}

export interface SimilarStudentMatch {
  student: StudentProfile;
  similarity: number;
  cosine: number;
  topMatchedAxes: AxisMatchDetail[];
  studentHexaco: HexacoFactorScores;
  rationale: string;
}

export interface ComplementStudentMatch {
  student: StudentProfile;
  score: number;
  weaknessAxes: AxisMatchDetail[];
  rationale: string;
  estimatedSupport: string;
}

export interface CautionStudentMatch {
  student: StudentProfile;
  frictionScore: number;
  conflictType: '価値観対立' | 'ペース消耗' | '主導権衝突';
  conflictAxes: AxisMatchDetail[];
  comment: string;
}

export interface DiagnosisResult {
  scores: ScaleScores;
  hexaco: HexacoFactorScores;
  profileCode: string;
  alerts: SpecialAlert[];
  archetype: ArchetypeResult;
  school: SchoolRecommendation;
  schoolRanking: SchoolRecommendation[];
  organization: OrgRecommendation;
  tactical: TacticalEstimate;
  risks: RiskItem[];
  similarStudents: [SimilarStudentMatch, SimilarStudentMatch];
  complementStudent: ComplementStudentMatch;
  cautionStudent: CautionStudentMatch;
}

export interface SquadComparisonResult {
  codeA: string;
  codeB: string;
  scoresA: ScaleScores;
  scoresB: ScaleScores;
  hexacoA: HexacoFactorScores;
  hexacoB: HexacoFactorScores;
  synergyRate: number;
  commandBalance: {
    label: string;
    detail: string;
    w6A: number;
    w6B: number;
  };
  resonanceTop3: AxisMatchDetail[];
  contrastTop3: AxisMatchDetail[];
  tacticalNote: string;
}
