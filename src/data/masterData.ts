import type { OrgCategoryId, RecommendedSchoolId, TacticalRole, WeaponType } from '../lib/types';

export interface ArchetypeDef {
  code: string;
  name: string;
  subtitle: string;
  description: string;
  oneLiner: string;
}

/**
 * W1（F=自由↑ / O=秩序↓）× W3（L=合理↑ / E=情状↓）× W6（C=主導↑ / S=補佐↓）の8分類
 */
export const ARCHETYPES: Record<string, ArchetypeDef> = {
  FLC: {
    code: 'FLC',
    name: '規格外の戦術開拓者',
    subtitle: '自由 × 合理 × 主導',
    description: '既存の校則や前例を軽やかに飛び越え、論理と実利で新しい勝ち筋を切り開く先導タイプ。トラブル時ほど頭が冴え渡る。',
    oneLiner: '「ルールが実情に合わないなら、こっちのやり方で結果を出して黙らせればいい」',
  },
  FLS: {
    code: 'FLS',
    name: '気ままな実務スペシャリスト',
    subtitle: '自由 × 合理 × 補佐',
    description: '肩書きや序列には興味がなく、自分の腕と合理的な判断で現場を的確に支える独立実務派。縛られない環境で真価を発揮する。',
    oneLiner: '「面倒な仕切りはお任せ。その代わり、一番効率のいい抜け道は用意しておくよ」',
  },
  FEC: {
    code: 'FEC',
    name: '破天荒なムード隊長',
    subtitle: '自由 × 情状 × 主導',
    description: '情熱とノリ、そして仲間への思い入れで周囲を巻き込むカリスマ先導型。始末書の枚数は増えがちだが、不思議と人望が集まる。',
    oneLiner: '「細かい規約はあと！ 面白そうで、誰かが笑顔になるなら今すぐ突撃しよう！」',
  },
  FES: {
    code: 'FES',
    name: '放課後の自由な相棒',
    subtitle: '自由 × 情状 × 補佐',
    description: '肩肘張らずに相手へ寄り添い、型にはまらない優しさで空気を和らげる伴走者。押し付けがましい規律より、身近な絆を大切にする。',
    oneLiner: '「真面目にやりすぎて息が詰まったら、たまには一緒に寄り道しようよ」',
  },
  OLC: {
    code: 'OLC',
    name: '鉄壁の生徒会・統括参謀',
    subtitle: '秩序 × 合理 × 主導',
    description: '規律とデータに基づき、組織全体を迷わず牽引する司令塔タイプ。予算・進行・安全管理まで抜かりなく、頼られすぎて残業しがち。',
    oneLiner: '「感情論は一旦保留。規定と優先順位に沿って、最短で事態を収束させます」',
  },
  OLS: {
    code: 'OLS',
    name: '精密な実務アナリスト',
    subtitle: '秩序 × 合理 × 補佐',
    description: '手順と正確さを重んじ、後方から緻密な検証と調整で小隊の土台を固める堅実派。派手さは控えめでも、いないと作戦が回らない。',
    oneLiner: '「事前確認とバックアップは完了済みです。予定通り進めて問題ありません」',
  },
  OEC: {
    code: 'OEC',
    name: '包容力ある風紀のまとめ役',
    subtitle: '秩序 × 情状 × 主導',
    description: 'ルールを守りつつも一人ひとりの事情に耳を傾け、誰もが居場所を感じられるように小隊を束ねる誠実なリーダー。',
    oneLiner: '「決まりは大事。でも、困っている子を置いていくような進め方はしたくないんだ」',
  },
  OES: {
    code: 'OES',
    name: '誠実な学園生活サポーター',
    subtitle: '秩序 × 情状 × 補佐',
    description: '丁寧な気配りと礼儀正しさで周囲を支え、荒れた現場にも安心感をもたらす縁の下の力持ち。細やかなフォロー能力が光る。',
    oneLiner: '「目立つ役割は他の子に任せて、私はみんなが安心して動ける準備を整えますね」',
  },
};

export interface SchoolMaster {
  id: RecommendedSchoolId;
  name: string;
  shortName: string;
  accentColor: string;
  tagline: string;
  reason: string;
}

export const SCHOOLS: Record<RecommendedSchoolId, SchoolMaster> = {
  trinity: {
    id: 'trinity',
    name: 'トリニティ総合学園',
    shortName: 'トリニティ',
    accentColor: '#F59E0B',
    tagline: '礼節と教養、穏やかな秩序を重んじる伝統校',
    reason: '審美眼・公正さ・穏やかな気配りと規律意識が高く、伝統ある学園文化との親和性が顕著です。',
  },
  gehenna: {
    id: 'gehenna',
    name: 'ゲヘナ学園',
    shortName: 'ゲヘナ',
    accentColor: '#FB7185',
    tagline: '自由奔放と突破力が渦巻く規格外の大型学園',
    reason: '自由志向・破天荒さ・率直な感情表出と突破力が際立ち、型破りな気風の中で伸び伸び活躍できます。',
  },
  millennium: {
    id: 'millennium',
    name: 'ミレニアムサイエンススクール',
    shortName: 'ミレニアム',
    accentColor: '#38BDF8',
    tagline: '合理と革新、先端技術を探究する理系学園',
    reason: '革新性・論理的思考・探究心・整理能力のバランスが優秀で、検証と開発の環境に適しています。',
  },
  abydos: {
    id: 'abydos',
    name: 'アビドス高等学校',
    shortName: 'アビドス',
    accentColor: '#22D3EE',
    tagline: '少人数でも揺るがない絆と粘り強さの学園',
    reason: '仲間への連帯感・勤勉さ・誠実さと逆境への突破力が噛み合い、少数精鋭の協力体制で輝きます。',
  },
  hyakkiyako: {
    id: 'hyakkiyako',
    name: '百鬼夜行連合学院',
    shortName: '百鬼夜行',
    accentColor: '#F472B6',
    tagline: '祭りと粋、個性豊かな部活が共存する観光学園',
    reason: '美的感性・社交性・柔軟な順応力とユニークな発想が調和し、活気ある自治文化に馴染みます。',
  },
  shanhaijing: {
    id: 'shanhaijing',
    name: '山海経高級中学校',
    shortName: '山海経',
    accentColor: '#34D399',
    tagline: '古来の伝統と実利的な組織運営が息づく名門校',
    reason: '組織への忠実さ・勤勉な実務力・合理的な見極めと伝統尊重のバランスが高く評価されます。',
  },
  redwinter: {
    id: 'redwinter',
    name: 'レッドウィンター連邦学園',
    shortName: 'レッドウィンター',
    accentColor: '#F87171',
    tagline: '豪快な統率と勢い、激動の政変が日常の北方学園',
    reason: '強い主導意欲・ダイナミックな表現力・大胆な突破力が突出し、勢いのある現場で存在感を放ちます。',
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'ヴァルキューレ警察学校',
    shortName: 'ヴァルキューレ',
    accentColor: '#60A5FA',
    tagline: '規律・手順・治安維持を担う実直な公的機関校',
    reason: '公正さ・組織規律・慎重な確認姿勢とチーム連携が安定しており、保安・警備業務に適性があります。',
  },
};

export interface OrgMaster {
  id: OrgCategoryId;
  name: string;
  examples: string;
  reason: string;
}

export const ORGANIZATIONS: Record<OrgCategoryId, OrgMaster> = {
  governance: {
    id: 'governance',
    name: '自治・風紀系',
    examples: '生徒会／セミナー／風紀委員会／正義実現委員会／生活安全局',
    reason: '秩序意識と統率力、実務をやり切る勤勉さが高く、学園運営や規律維持の中核を担えます。',
  },
  research: {
    id: 'research',
    name: '研究・開発系',
    examples: 'エンジニア部／ヴェリタス／ゲーム開発部／錬丹術研究会',
    reason: '革新的な発想力・探究心・合理的な検証力が際立ち、試作や解析の現場で成果を出せます。',
  },
  culture: {
    id: 'culture',
    name: '文化・放課後系',
    examples: '放課後スイーツ部／ティーパーティー／お祭り運営委員会／図書委員会',
    reason: '審美眼や対人交流の温かさ、共感力が豊かで、日常の彩りや学園行事を支える役割が好相性です。',
  },
  independent: {
    id: 'independent',
    name: '独立・実務系',
    examples: '対策委員会／便利屋68／C&C／忍術研究部／RABBIT小隊',
    reason: '高い胆力と状況対応力、前線での突破力を備え、臨機応変な現場任務や少数精鋭の作戦に向いています。',
  },
  solo: {
    id: 'solo',
    name: '自習または未所属',
    examples: '個人研究／自由行動／臨時ヘルプ要員',
    reason: '単独行動で集中力を発揮しやすく、自分のペースを保てる独立ポジションが最も負担なく実力を出せます。',
  },
};

export const WEAPON_META: Record<WeaponType, { badge: string; label: string; note: string }> = {
  AR: { badge: 'AR // ASSAULT RIFLE', label: 'アサルトライフル（AR）', note: '中距離での汎用性と小隊連携に優れたバランス標準装備。' },
  SR: { badge: 'SR // SNIPER RIFLE', label: 'スナイパーライフル（SR）', note: '冷静な観察眼と慎重な照準で遠距離から要点を見抜く精密装備。' },
  HG: { badge: 'HG // HANDGUN', label: 'ハンドガン（HG）', note: '機動力と指揮・対話の取り回しに優れる指揮官・連絡要員向け装備。' },
  SMG: { badge: 'SMG // SUBMACHINE GUN', label: 'サブマシンガン（SMG）', note: '軽快なフットワークと柔軟な近中距離対応でテンポを掴む機動装備。' },
  MG: { badge: 'MG // MACHINE GUN', label: 'マシンガン（MG）', note: '高い忍耐力と継続火力で前線・戦線を粘り強く支え続ける制圧装備。' },
  SG: { badge: 'SG // SHOTGUN', label: 'ショットガン（SG）', note: '迷いのない胆力と近距離の突破力で局面の扉をこじ開ける突入装備。' },
  RL: { badge: 'RL // ROCKET LAUNCHER', label: 'ロケットランチャー（RL）', note: '常識外れの着想と豪快な火力で盤面ごと塗り替える大口径装備。' },
  GL: { badge: 'GL // GRENADE LAUNCHER', label: 'グレネードランチャー（GL）', note: '自由な角度とトリッキーな発想で予想外の突破口を開く曲射装備。' },
  MT: { badge: 'MT // MORTAR', label: '迫撃砲（MT）', note: '緻密な計算と安全な後方配置から広域支援を届ける精密砲撃装備。' },
  FT: { badge: 'FT // FLAMETHROWER', label: '火炎放射器（FT）', note: '圧倒的な熱量と勢いで躊躇なく道を切り拓く近接掃討装備。' },
  RG: { badge: 'RG // RAILGUN', label: 'レールガン（RG）', note: '超電磁加速による規格外の貫通火力を備えた特殊試作装備。' },
};

export const ROLE_META: Record<TacticalRole, { label: string; color: string }> = {
  TANK: { label: 'TANK（前衛防御）', color: '#38BDF8' },
  ATTACKER: { label: 'ATTACKER（主力火力）', color: '#FB7185' },
  HEALER: { label: 'HEALER（回復・ケア）', color: '#34D399' },
  SUPPORTER: { label: 'SUPPORTER（戦術支援）', color: '#A78BFA' },
};
