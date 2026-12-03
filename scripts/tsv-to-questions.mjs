#!/usr/bin/env node
/**
 * TSV（ブルアカ設問選定_108問_学園生活訳.tsv）をパースし、
 * 固定シードのインターリーブ配置（12問×9ページ＝108問）で
 * src/data/questions.json を生成するビルドスクリプト。
 *
 * 使い方:
 *   node scripts/tsv-to-questions.mjs [入力TSVパス] [出力JSONパス]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DEFAULT_INPUT = path.join(ROOT_DIR, 'data-source', 'ブルアカ設問選定_108問_学園生活訳.tsv');
const DEFAULT_OUTPUT = path.join(ROOT_DIR, 'src', 'data', 'questions.json');

const HEXACO_SCALES = [
  'H1', 'H2', 'H3',
  'E1', 'E2', 'E3',
  'X1', 'X2', 'X3',
  'A1', 'A2', 'A3',
  'C1', 'C2', 'C3',
  'O1', 'O2', 'O3',
];
const WORLDVIEW_SCALES = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'];
const ALL_SCALES = [...HEXACO_SCALES, ...WORLDVIEW_SCALES];

const TOTAL_PAGES = 9;
const ITEMS_PER_PAGE = 12; // 1ページあたり HEXACO 8問 + W 4問 = 12問

/**
 * 決定論的疑似乱数（Mulberry32）
 */
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng(array, rng) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * ダブルクォートを適切に扱うTSVパーサ
 */
function parseTsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === '\t') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseTsv(content) {
  const cleaned = content.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('TSVファイルにヘッダーまたはデータ行がありません。');
  }

  const headers = parseTsvLine(lines[0]);
  const requiredHeaders = ['出典', '信頼性', '極性', '原文', 'ラベル', '担当尺度', '世界観訳', '採用可否'];
  for (const h of requiredHeaders) {
    if (!headers.includes(h)) {
      throw new Error(`必須列「${h}」がTSVヘッダーに見つかりません。`);
    }
  }

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseTsvLine(lines[i]);
    const record = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] ?? '';
    });
    record._line = i + 1;
    rows.push(record);
  }
  return rows;
}

/**
 * 108問を 9ページ×12問（各ページ: HEXACO 8問 + W 4問、同一尺度重複なし、極性バランス均等）
 * に固定シードでインターリーブ配置する。
 */
function buildInterleavedPages(adoptedItems) {
  const rng = createRng(20261203);

  // 尺度ごとにグルーピング
  const byScale = new Map();
  for (const scale of ALL_SCALES) {
    byScale.set(scale, []);
  }
  for (const item of adoptedItems) {
    if (!byScale.has(item.scale)) {
      throw new Error(`未知の尺度「${item.scale}」が検出されました（行 ${item._line}）。`);
    }
    byScale.get(item.scale).push(item);
  }

  // 設問数の厳密検証
  for (const scale of HEXACO_SCALES) {
    const list = byScale.get(scale);
    if (list.length !== 4) {
      throw new Error(`HEXACO尺度 ${scale} の採用問数が ${list.length} 件です（期待値: 4件）。`);
    }
  }
  for (const scale of WORLDVIEW_SCALES) {
    const list = byScale.get(scale);
    if (list.length !== 6) {
      throw new Error(`行動指向尺度 ${scale} の採用問数が ${list.length} 件です（期待値: 6件）。`);
    }
  }

  // 各尺度内を極性交互（+1, -1, +1, -1...）になるように並べ替え
  for (const scale of ALL_SCALES) {
    const items = byScale.get(scale);
    const pos = shuffleWithRng(items.filter((x) => x.polarity === 1), rng);
    const neg = shuffleWithRng(items.filter((x) => x.polarity === -1), rng);
    const alternating = [];
    const maxLen = Math.max(pos.length, neg.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < pos.length) alternating.push(pos[i]);
      if (i < neg.length) alternating.push(neg[i]);
    }
    byScale.set(scale, alternating);
  }

  // ページ配列を初期化
  const pages = Array.from({ length: TOTAL_PAGES }, () => []);

  // 1) HEXACO 18尺度×4問 = 72問 → 各ページに8問ずつ（全ページで重複尺度ゼロ）
  // 18尺度を順番にラウンドロビンで 72スロット（9ページ×8問）へ割り当て
  // 18 と 9 は割り切れるため、ラウンドごとにオフセットをずらしつつ
  // 各尺度が必ず異なる4ページに入るように配置する。
  const hexacoOrder = shuffleWithRng(HEXACO_SCALES, rng);
  // 18尺度を 9ペアに分け、4ラウンドで 9ページへ均等配分
  // ラウンド r (0..3) で、各尺度 s (0..17) の r問目を page = (Math.floor(s / 2) + r * 2 + (s % 2) * 4) % 9 に配置
  // 検証: 同じ s に対して r=0,1,2,3 の (base + 2r) % 9 は gcd(2,9)=1 より必ず4つの異なるページに入る！
  // 各ページには各ラウンドで2尺度ずつ、計8問が必ず入る！
  for (let r = 0; r < 4; r++) {
    for (let s = 0; s < hexacoOrder.length; s++) {
      const scale = hexacoOrder[s];
      const item = byScale.get(scale)[r];
      const pageIdx = (Math.floor(s / 2) + r * 2 + (s % 2) * 4) % TOTAL_PAGES;
      pages[pageIdx].push(item);
    }
  }

  // 2) W1〜W6 6尺度×6問 = 36問 → 各ページに4問ずつ（全ページで重複尺度ゼロ）
  // 各尺度 s (0..5) の r問目 (0..5) を page = (s * 3 + r * 2) % 9 に配置すると、
  // 同じ s で r=0..5 は gcd(2,9)=1 なので必ず6つの異なるページに入り、
  // 各ページに入る総数も 36 / 9 = 4問ちょうどになる！
  const wOrder = shuffleWithRng(WORLDVIEW_SCALES, rng);
  for (let s = 0; s < wOrder.length; s++) {
    const scale = wOrder[s];
    const items = byScale.get(scale);
    for (let r = 0; r < 6; r++) {
      const pageIdx = (s * 3 + r * 2) % TOTAL_PAGES;
      pages[pageIdx].push(items[r]);
    }
  }

  // ページごとの整合性検証 & ページ内インターリーブ（HEXACO 2問 → W 1問 のリズム＋極性分散）
  const finalQuestions = [];
  let globalIndex = 0;

  for (let p = 0; p < TOTAL_PAGES; p++) {
    const pageItems = pages[p];
    if (pageItems.length !== ITEMS_PER_PAGE) {
      throw new Error(`ページ ${p + 1} の設問数が ${pageItems.length} 問です（期待値: ${ITEMS_PER_PAGE}）。`);
    }
    const scaleSet = new Set(pageItems.map((x) => x.scale));
    if (scaleSet.size !== ITEMS_PER_PAGE) {
      throw new Error(`ページ ${p + 1} 内で尺度が重複しています。`);
    }

    const hexItems = shuffleWithRng(pageItems.filter((x) => !x.scale.startsWith('W')), rng);
    const wItems = shuffleWithRng(pageItems.filter((x) => x.scale.startsWith('W')), rng);

    // 2問HEXACO + 1問W を4ブロックで並べる（12問）
    const orderedPage = [];
    for (let b = 0; b < 4; b++) {
      orderedPage.push(hexItems[b * 2]);
      orderedPage.push(hexItems[b * 2 + 1]);
      orderedPage.push(wItems[b]);
    }

    for (let pos = 0; pos < orderedPage.length; pos++) {
      globalIndex++;
      const raw = orderedPage[pos];
      finalQuestions.push({
        id: `Q${String(globalIndex).padStart(3, '0')}`,
        order: globalIndex,
        page: p + 1,
        indexInPage: pos + 1,
        scale: raw.scale,
        layer: raw.scale.startsWith('W') ? 'worldview' : 'hexaco',
        polarity: raw.polarity,
        text: raw.text,
        source: raw.source,
      });
    }
  }

  return finalQuestions;
}

function main() {
  const inputPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_INPUT;
  const outputPath = process.argv[3] ? path.resolve(process.argv[3]) : DEFAULT_OUTPUT;

  if (!fs.existsSync(inputPath)) {
    console.error(`[ERROR] 入力TSVが見つかりません: ${inputPath}`);
    process.exit(1);
  }

  const tsvText = fs.readFileSync(inputPath, 'utf-8');
  const rows = parseTsv(tsvText);

  const adopted = [];
  for (const row of rows) {
    if (row['採用可否'] !== '採用') continue;
    const polarity = Number(row['極性']);
    if (polarity !== 1 && polarity !== -1) {
      throw new Error(`行 ${row._line}: 極性が不正です（${row['極性']}）`);
    }
    const text = row['世界観訳'];
    if (!text) {
      throw new Error(`行 ${row._line}: 採用項目に「世界観訳」が設定されていません。`);
    }
    adopted.push({
      _line: row._line,
      source: row['出典'],
      scale: row['担当尺度'],
      polarity,
      text,
    });
  }

  if (adopted.length !== 108) {
    throw new Error(`採用問数が ${adopted.length} 問です（期待値: 108問）。`);
  }

  const questions = buildInterleavedPages(adopted);

  const output = {
    meta: {
      version: '1.0.0',
      totalQuestions: questions.length,
      totalPages: TOTAL_PAGES,
      itemsPerPage: ITEMS_PER_PAGE,
      generatedAt: new Date().toISOString(),
      sourceFile: path.basename(inputPath),
    },
    questions,
  };

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2) + '\n', 'utf-8');

  // 統計サマリー表示
  const pageStats = [];
  for (let p = 1; p <= TOTAL_PAGES; p++) {
    const items = questions.filter((q) => q.page === p);
    const pos = items.filter((q) => q.polarity === 1).length;
    const neg = items.filter((q) => q.polarity === -1).length;
    const wCount = items.filter((q) => q.layer === 'worldview').length;
    pageStats.push(`P${p}: +${pos}/-${neg} (W:${wCount})`);
  }

  console.log(`[OK] ${questions.length}問を ${outputPath} に生成しました。`);
  console.log(`[INFO] ページ別極性・W尺度分布: ${pageStats.join(' | ')}`);
}

main();
