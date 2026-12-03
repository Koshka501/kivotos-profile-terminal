#!/usr/bin/env node
/**
 * S.C.H.A.L.E. OGP画像生成スクリプト（1200×630 PNG）
 * - サイトトップ用: public/ogp/site.png
 * - 結果シェア用（全生徒分）: public/ogp/students/<id>.png
 *
 * 使い方:
 *   node scripts/generate-ogp.mjs            # PNG一括生成（要 @resvg/resvg-js）
 *   node scripts/generate-ogp.mjs --svg-only # SVGのみ検証出力（依存なし動作確認用）
 *
 * フォント設定:
 *   scripts/fonts/ 内に .ttf / .otf（例: DotGothic16-Regular.ttf, NotoSansJP-Bold.ttf）を
 *   配置すると優先読み込みします。未配置の場合はOSの日本語フォントを自動使用します。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const STUDENTS_PATH = path.join(ROOT_DIR, 'src', 'data', 'students.json');
const OUT_DIR = path.join(ROOT_DIR, 'public', 'ogp');
const OUT_STUDENTS_DIR = path.join(OUT_DIR, 'students');
const FONTS_DIR = path.join(ROOT_DIR, 'scripts', 'fonts');

const WIDTH = 1200;
const HEIGHT = 630;

const WEAPON_BADGES = {
  AR: 'AR // ASSAULT RIFLE',
  SR: 'SR // SNIPER RIFLE',
  HG: 'HG // HANDGUN',
  SMG: 'SMG // SUBMACHINE GUN',
  MG: 'MG // MACHINE GUN',
  SG: 'SG // SHOTGUN',
  RL: 'RL // ROCKET LAUNCHER',
  GL: 'GL // GRENADE LAUNCHER',
  MT: 'MT // MORTAR',
  FT: 'FT // FLAMETHROWER',
  RG: 'RG // RAILGUN',
};

const FONT_STACK =
  "'DotGothic16', 'Noto Sans JP', 'Yu Gothic UI', 'Yu Gothic', 'Meiryo', 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";
const FONT_PIXEL_STACK =
  "'Silkscreen', 'DotGothic16', 'Consolas', 'Courier New', monospace";

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(str, maxChars) {
  const s = String(str ?? '');
  return s.length <= maxChars ? s : s.slice(0, maxChars - 1) + '…';
}

function wrapJapanese(str, charsPerLine, maxLines) {
  const lines = [];
  let rest = String(str ?? '').trim();
  while (rest.length > 0 && lines.length < maxLines) {
    if (rest.length <= charsPerLine || lines.length === maxLines - 1) {
      lines.push(truncateText(rest, charsPerLine));
      break;
    }
    lines.push(rest.slice(0, charsPerLine));
    rest = rest.slice(charsPerLine);
  }
  return lines;
}

function polarToCartesian(cx, cy, radius, index) {
  const rad = ((-90 + index * 60) * Math.PI) / 180;
  return [
    Number((cx + radius * Math.cos(rad)).toFixed(2)),
    Number((cy + radius * Math.sin(rad)).toFixed(2)),
  ];
}

function buildMiniRadarGroup({ cx, cy, maxR, title, labels, values, stroke, fill }) {
  const levels = [33, 66, 100];
  const grids = levels
    .map((lv) => {
      const r = (maxR * lv) / 100;
      const pts = Array.from({ length: 6 }, (_, i) => polarToCartesian(cx, cy, r, i).join(',')).join(' ');
      const col = lv === 100 ? '#38BDF8' : 'rgba(56, 189, 248, 0.28)';
      return `<polygon points="${pts}" fill="none" stroke="${col}" stroke-width="${lv === 100 ? 1.5 : 1}" />`;
    })
    .join('');

  const spokes = Array.from({ length: 6 }, (_, i) => {
    const [x, y] = polarToCartesian(cx, cy, maxR, i);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(148, 163, 184, 0.35)" stroke-width="1" />`;
  }).join('');

  const coords = values.map((v, i) => {
    const clamped = Math.max(0, Math.min(100, Number(v) || 0));
    return polarToCartesian(cx, cy, (maxR * clamped) / 100, i);
  });
  const polyPts = coords.map((p) => p.join(',')).join(' ');
  const dots = coords
    .map(
      ([x, y]) =>
        `<rect x="${(x - 3.5).toFixed(1)}" y="${(y - 3.5).toFixed(1)}" width="7" height="7" fill="${stroke}" stroke="#101B33" stroke-width="1.2" />`
    )
    .join('');

  const axisLabels = labels
    .map((lb, i) => {
      const [x, y] = polarToCartesian(cx, cy, maxR + 18, i);
      let anchor = 'middle';
      let dy = 4;
      if (i === 0) dy = -2;
      if (i === 3) dy = 11;
      if (i === 1 || i === 2) anchor = 'start';
      if (i === 4 || i === 5) anchor = 'end';
      return `<text x="${x}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}" font-family="${FONT_PIXEL_STACK}" font-size="13" font-weight="700" fill="#E2E8F0">${escapeXml(lb)}</text>`;
    })
    .join('');

  return `
    <g>
      <text x="${cx}" y="${cy - maxR - 28}" text-anchor="middle" font-family="${FONT_PIXEL_STACK}" font-size="15" font-weight="700" fill="#FFCE2B">${escapeXml(title)}</text>
      ${grids}
      ${spokes}
      <polygon points="${polyPts}" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="miter" />
      ${dots}
      ${axisLabels}
    </g>
  `;
}

/**
 * ① サイトトップ用 OGP SVG（1200×630）
 */
function buildSiteOgpSvg(studentCount) {
  const sampleRadar = buildMiniRadarGroup({
    cx: 955,
    cy: 335,
    maxR: 130,
    title: 'HEX-6 // PROFILE',
    labels: ['H', 'E', 'X', 'A', 'C', 'O'],
    values: [78, 54, 70, 82, 86, 68],
    stroke: '#38BDF8',
    fill: 'rgba(56, 189, 248, 0.28)',
  });

  const sampleRadarOverlay = (() => {
    const vals = [64, 72, 84, 58, 60, 88];
    const pts = vals
      .map((v, i) => polarToCartesian(955, 335, (130 * v) / 100, i).join(','))
      .join(' ');
    return `<polygon points="${pts}" fill="rgba(255, 206, 43, 0.16)" stroke="#FFCE2B" stroke-width="2.5" stroke-dasharray="7 5" />`;
  })();

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <!-- 無地ディープネイビー背景 -->
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#101B33" />

  <!-- 16bit RPG二重線コマンドウィンドウ外枠 -->
  <rect x="28" y="28" width="1144" height="574" fill="#162447" stroke="#38BDF8" stroke-width="4" />
  <rect x="38" y="38" width="1124" height="554" fill="none" stroke="#F8FAFC" stroke-width="2.5" />

  <!-- 上部システムバー -->
  <rect x="38" y="38" width="1124" height="54" fill="#111D38" />
  <line x1="38" y1="92" x2="1162" y2="92" stroke="#38BDF8" stroke-width="2" />
  <rect x="64" y="56" width="16" height="16" fill="#34D399" />
  <text x="92" y="71" font-family="${FONT_PIXEL_STACK}" font-size="18" font-weight="700" fill="#38BDF8">SYSTEM BOOT // KIVOTOS JOINT EXERCISE EMULATOR</text>
  <text x="1136" y="71" text-anchor="end" font-family="${FONT_PIXEL_STACK}" font-size="16" font-weight="700" fill="#FFCE2B">GDD BUILD v1.0</text>

  <!-- 左メイン情報 -->
  <text x="74" y="196" font-family="${FONT_PIXEL_STACK}" font-size="78" font-weight="700" fill="#0284C7">S.C.H.A.L.E.</text>
  <text x="70" y="192" font-family="${FONT_PIXEL_STACK}" font-size="78" font-weight="700" fill="#F8FAFC">S.C.H.A.L.E.</text>

  <text x="72" y="232" font-family="${FONT_PIXEL_STACK}" font-size="17" font-weight="700" fill="#FFCE2B">Student Compatibility Habit &amp; Aptitude Link Emulator</text>

  <text x="72" y="294" font-family="${FONT_STACK}" font-size="34" font-weight="700" fill="#7DD3FC">生徒適性リンク・エミュレーター</text>

  <text x="72" y="346" font-family="${FONT_STACK}" font-size="22" font-weight="700" fill="#F8FAFC">キヴォトス合同演習向け・行動プロファイル照合ソフト</text>
  <text x="72" y="384" font-family="${FONT_STACK}" font-size="19" fill="#94A3B8">全108問から HEX-6（基礎気質）と VEC-6（学園行動）を解析し、</text>
  <text x="72" y="414" font-family="${FONT_STACK}" font-size="19" fill="#94A3B8">全${studentCount}名の生徒データから適性の高い小隊候補を算出します。</text>

  <!-- ステータスバッジ3連 -->
  <g transform="translate(72, 456)">
    <rect x="0" y="0" width="210" height="72" fill="#111D38" stroke="#38BDF8" stroke-width="2" />
    <text x="16" y="26" font-family="${FONT_PIXEL_STACK}" font-size="13" fill="#38BDF8">QUESTIONS</text>
    <text x="16" y="56" font-family="${FONT_STACK}" font-size="22" font-weight="700" fill="#F8FAFC">全108問 / 9STEP</text>

    <rect x="228" y="0" width="210" height="72" fill="#111D38" stroke="#34D399" stroke-width="2" />
    <text x="244" y="26" font-family="${FONT_PIXEL_STACK}" font-size="13" fill="#34D399">DATABASE</text>
    <text x="244" y="56" font-family="${FONT_STACK}" font-size="22" font-weight="700" fill="#F8FAFC">全${studentCount}名 照合</text>

    <rect x="456" y="0" width="210" height="72" fill="#111D38" stroke="#FFCE2B" stroke-width="2" />
    <text x="472" y="26" font-family="${FONT_PIXEL_STACK}" font-size="13" fill="#FFCE2B">SAVE MODE</text>
    <text x="472" y="56" font-family="${FONT_STACK}" font-size="22" font-weight="700" fill="#F8FAFC">ローカル完結</text>
  </g>

  <!-- 右側レーダーパネル -->
  <rect x="780" y="132" width="350" height="396" fill="#111D38" stroke="#38BDF8" stroke-width="2" />
  ${sampleRadar}
  ${sampleRadarOverlay}

  <!-- フッター -->
  <text x="72" y="566" font-family="${FONT_PIXEL_STACK}" font-size="16" fill="#94A3B8">https://schale-emulator.pages.dev</text>
  <text x="1130" y="566" text-anchor="end" font-family="${FONT_STACK}" font-size="15" fill="#94A3B8">ブルーアーカイブ非公式ファンメイド診断</text>
</svg>`;
}

/**
 * ② 結果シェア用（生徒別）OGP SVG（1200×630）
 */
function buildStudentOgpSvg(student) {
  const s = student.scores;
  const hex6 = [
    Math.round((s.H1 + s.H2 + s.H3) / 3),
    Math.round((s.E1 + s.E2 + s.E3) / 3),
    Math.round((s.X1 + s.X2 + s.X3) / 3),
    Math.round((s.A1 + s.A2 + s.A3) / 3),
    Math.round((s.C1 + s.C2 + s.C3) / 3),
    Math.round((s.O1 + s.O2 + s.O3) / 3),
  ];
  const vec6 = [s.W1, s.W2, s.W3, s.W4, s.W5, s.W6];

  const accent = student.accentColor || '#38BDF8';
  const classColor = student.squadClass === 'STRIKER' ? '#FB7185' : '#38BDF8';
  const weaponBadge = WEAPON_BADGES[student.weapon] || student.weapon;
  const summaryLines = wrapJapanese(student.summary, 30, 3);

  const hexRadar = buildMiniRadarGroup({
    cx: 965,
    cy: 235,
    maxR: 78,
    title: 'HEX-6 基礎気質',
    labels: ['H', 'E', 'X', 'A', 'C', 'O'],
    values: hex6,
    stroke: '#38BDF8',
    fill: 'rgba(56, 189, 248, 0.28)',
  });

  const vecRadar = buildMiniRadarGroup({
    cx: 965,
    cy: 455,
    maxR: 78,
    title: 'VEC-6 学園行動',
    labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'],
    values: vec6,
    stroke: '#FFCE2B',
    fill: 'rgba(255, 206, 43, 0.22)',
  });

  const summaryTspans = summaryLines
    .map(
      (line, idx) =>
        `<text x="74" y="${386 + idx * 32}" font-family="${FONT_STACK}" font-size="20" fill="#E2E8F0">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <!-- 無地ディープネイビー背景 -->
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#101B33" />

  <!-- 16bit RPG二重線コマンドウィンドウ -->
  <rect x="28" y="28" width="1144" height="574" fill="#162447" stroke="#38BDF8" stroke-width="4" />
  <rect x="38" y="38" width="1124" height="554" fill="none" stroke="#F8FAFC" stroke-width="2.5" />

  <!-- 上部バー -->
  <rect x="38" y="38" width="1124" height="52" fill="#111D38" />
  <line x1="38" y1="90" x2="1162" y2="90" stroke="#38BDF8" stroke-width="2" />
  <rect x="64" y="55" width="14" height="16" fill="#FFCE2B" />
  <text x="90" y="70" font-family="${FONT_PIXEL_STACK}" font-size="18" font-weight="700" fill="#FFCE2B">S.C.H.A.L.E. // MATCHED STUDENT PROFILE</text>
  <text x="1136" y="70" text-anchor="end" font-family="${FONT_STACK}" font-size="16" font-weight="700" fill="#7DD3FC">行動プロファイル波形一致</text>

  <!-- 左側アクセント縦帯 -->
  <rect x="64" y="120" width="8" height="122" fill="${escapeXml(accent)}" />

  <!-- 所属・名前 -->
  <text x="88" y="144" font-family="${FONT_STACK}" font-size="20" font-weight="700" fill="#7DD3FC">${escapeXml(student.schoolName)} ／ ${escapeXml(student.club)}</text>
  <text x="88" y="208" font-family="${FONT_STACK}" font-size="56" font-weight="700" fill="#F8FAFC">${escapeXml(student.name)}</text>
  <text x="88" y="240" font-family="${FONT_STACK}" font-size="18" fill="#94A3B8">${escapeXml(student.reading)}</text>

  <!-- 仕様バッジ行 -->
  <g transform="translate(74, 270)">
    <rect x="0" y="0" width="276" height="44" fill="#111D38" stroke="#38BDF8" stroke-width="2" />
    <text x="14" y="29" font-family="${FONT_PIXEL_STACK}" font-size="15" font-weight="700" fill="#F8FAFC">${escapeXml(weaponBadge)}</text>

    <rect x="290" y="0" width="128" height="44" fill="#111D38" stroke="${classColor}" stroke-width="2" />
    <text x="354" y="29" text-anchor="middle" font-family="${FONT_PIXEL_STACK}" font-size="16" font-weight="700" fill="${classColor}">${escapeXml(student.squadClass)}</text>

    <rect x="432" y="0" width="140" height="44" fill="#111D38" stroke="#F8FAFC" stroke-width="2" />
    <text x="502" y="29" text-anchor="middle" font-family="${FONT_PIXEL_STACK}" font-size="15" font-weight="700" fill="#FFCE2B">${escapeXml(student.role)}</text>

    <rect x="586" y="0" width="114" height="44" fill="#111D38" stroke="#34D399" stroke-width="2" />
    <text x="643" y="29" text-anchor="middle" font-family="${FONT_PIXEL_STACK}" font-size="16" font-weight="700" fill="#34D399">${escapeXml(student.position)}</text>
  </g>

  <!-- 概要テキストボックス -->
  <rect x="64" y="344" width="710" height="148" fill="#111D38" stroke="rgba(56, 189, 248, 0.5)" stroke-width="2" />
  ${summaryTspans}

  <!-- 右側：HEX-6 / VEC-6 二段レーダー -->
  <rect x="802" y="114" width="328" height="446" fill="#111D38" stroke="#38BDF8" stroke-width="2" />
  <line x1="822" y1="336" x2="1110" y2="336" stroke="rgba(56, 189, 248, 0.35)" stroke-width="1.5" stroke-dasharray="6 4" />
  ${hexRadar}
  ${vecRadar}

  <!-- フッター -->
  <rect x="64" y="514" width="710" height="46" fill="#111D38" stroke="#FFCE2B" stroke-width="2" />
  <text x="82" y="544" font-family="${FONT_STACK}" font-size="19" font-weight="700" fill="#FFCE2B">▶ S.C.H.A.L.E. 生徒適性リンク・エミュレーターで診断する</text>
</svg>`;
}

function collectFontFiles() {
  if (!fs.existsSync(FONTS_DIR)) return [];
  return fs
    .readdirSync(FONTS_DIR)
    .filter((f) => /\.(ttf|otf)$/i.test(f))
    .map((f) => path.join(FONTS_DIR, f));
}

async function main() {
  const svgOnly = process.argv.includes('--svg-only');
  const students = JSON.parse(fs.readFileSync(STUDENTS_PATH, 'utf-8'));

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(OUT_STUDENTS_DIR, { recursive: true });

  let Resvg = null;
  if (!svgOnly) {
    try {
      const mod = await import('@resvg/resvg-js');
      Resvg = mod.Resvg;
    } catch {
      console.error(
        '[ERROR] @resvg/resvg-js が見つかりません。先に `npm install` を実行してください（SVG確認のみなら `--svg-only` を付けて実行できます）。'
      );
      process.exit(1);
    }
  }

  const fontFiles = collectFontFiles();
  const renderOptions = {
    fitTo: { mode: 'width', value: WIDTH },
    font: {
      fontFiles,
      loadSystemFonts: true,
      defaultFontFamily: 'Noto Sans JP',
    },
  };

  const renderAndSave = (svgString, outBasePath) => {
    if (svgOnly) {
      fs.writeFileSync(`${outBasePath}.svg`, svgString, 'utf-8');
      return;
    }
    const resvg = new Resvg(svgString, renderOptions);
    const pngData = resvg.render();
    fs.writeFileSync(`${outBasePath}.png`, pngData.asPng());
  };

  // 1) サイトトップ用 OGP
  renderAndSave(buildSiteOgpSvg(students.length), path.join(OUT_DIR, 'site'));

  // 2) 全生徒 結果シェア用 OGP
  for (const st of students) {
    renderAndSave(buildStudentOgpSvg(st), path.join(OUT_STUDENTS_DIR, st.id));
  }

  const ext = svgOnly ? 'svg' : 'png';
  console.log(
    `[OK] OGP画像（${ext.toUpperCase()}）を計 ${students.length + 1} 枚生成しました（サイト用1枚 + 生徒用${students.length}枚）。`
  );
  if (fontFiles.length > 0) {
    console.log(`[INFO] カスタムフォント使用: ${fontFiles.map((f) => path.basename(f)).join(', ')}`);
  }
}

main();
