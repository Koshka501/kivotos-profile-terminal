#!/usr/bin/env node
/**
 * プロジェクトの整合性・データ仕様・計算不変条件を検証するスクリプト
 * （外部依存なし・Node 18+ でそのまま実行可能）
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const questionsData = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'src', 'data', 'questions.json'), 'utf-8')
);
const studentsData = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'src', 'data', 'students.json'), 'utf-8')
);

const ALL_SCALES = [
  'H1', 'H2', 'H3', 'E1', 'E2', 'E3', 'X1', 'X2', 'X3',
  'A1', 'A2', 'A3', 'C1', 'C2', 'C3', 'O1', 'O2', 'O3',
  'W1', 'W2', 'W3', 'W4', 'W5', 'W6',
];

// 1. 設問JSON検証
assert.equal(questionsData.questions.length, 108, '設問総数は108問であること');
assert.equal(questionsData.meta.totalPages, 9, 'ページ数は9ページであること');
assert.equal(questionsData.meta.itemsPerPage, 12, '1ページ12問であること');

for (let p = 1; p <= 9; p++) {
  const pageQs = questionsData.questions.filter((q) => q.page === p);
  assert.equal(pageQs.length, 12, `ページ${p}は12問であること`);
  const uniqueScales = new Set(pageQs.map((q) => q.scale));
  assert.equal(uniqueScales.size, 12, `ページ${p}内で尺度重複がないこと`);
}

// 尺度別問数検証
for (const s of ALL_SCALES) {
  const count = questionsData.questions.filter((q) => q.scale === s).length;
  const expected = s.startsWith('W') ? 6 : 4;
  assert.equal(count, expected, `尺度${s}は${expected}問であること`);
}

// 2. ダミー生徒JSONスキーマ検証（SPECIAL=BACKルール含む）
assert.ok(studentsData.length >= 6, '代表ダミー生徒が6名以上存在すること');
for (const st of studentsData) {
  assert.ok(st.id && st.name && st.schoolId && st.weapon, `生徒 ${st.id} の必須項目が揃っていること`);
  if (st.squadClass === 'SPECIAL') {
    assert.equal(st.position, 'BACK', `SPECIAL生徒 ${st.name} のポジションは必ずBACKであること`);
  }
  for (const s of ALL_SCALES) {
    const v = st.scores[s];
    assert.ok(typeof v === 'number' && v >= 0 && v <= 100, `生徒 ${st.name} の ${s} が0〜100であること`);
  }
}

// 3. 識別コード（24×7bit + CRC8 + Base64URL）の往復＆破損検出テスト
function crc8(bytes) {
  let crc = 0x00;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x80) !== 0 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

function encode(scores) {
  const payload = new Uint8Array(22);
  payload[0] = 1;
  let bitPos = 0;
  for (const s of ALL_SCALES) {
    const val = Math.max(0, Math.min(100, Math.round(scores[s])));
    for (let b = 6; b >= 0; b--) {
      if ((val >> b) & 1) {
        payload[1 + Math.floor(bitPos / 8)] |= 1 << (7 - (bitPos % 8));
      }
      bitPos++;
    }
  }
  const full = new Uint8Array(23);
  full.set(payload, 0);
  full[22] = crc8(payload);
  return 'KVT1-' + Buffer.from(full).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decode(code) {
  const body = code.slice(5).replace(/-/g, '+').replace(/_/g, '/');
  const bytes = new Uint8Array(Buffer.from(body, 'base64'));
  assert.equal(bytes.length, 23);
  assert.equal(crc8(bytes.slice(0, 22)), bytes[22], 'CRC8一致');
  const out = {};
  let bitPos = 0;
  for (const s of ALL_SCALES) {
    let val = 0;
    for (let b = 6; b >= 0; b--) {
      const bit = (bytes[1 + Math.floor(bitPos / 8)] >> (7 - (bitPos % 8))) & 1;
      val = (val << 1) | bit;
      bitPos++;
    }
    out[s] = val;
  }
  return out;
}

for (const st of studentsData) {
  const code = encode(st.scores);
  assert.equal(code.length, 36, 'KVT1- + 31文字 = 36文字であること');
  const decoded = decode(code);
  assert.deepEqual(decoded, st.scores, `${st.name} の識別コード往復が完全一致すること`);
}

// 4. 外部画像インポート・純黒(#000000)不使用チェック
const cssText = fs.readFileSync(path.join(ROOT_DIR, 'src', 'styles', 'global.css'), 'utf-8').replace(/\/\*[\s\S]*?\*\//g, '');
assert.ok(!cssText.toLowerCase().includes('#000000'), 'CSSに純黒 #000000 が含まれないこと');
assert.ok(!cssText.toLowerCase().includes('url('), 'CSSに外部画像 url() が含まれないこと');

console.log('[OK] 設問108問（9ページ×12問・重複ゼロ）・生徒8名スキーマ・識別コード往復・UI制約の検証にすべて合格しました。');
