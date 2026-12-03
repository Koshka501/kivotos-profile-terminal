import { STUDENTS } from '../lib/diagnose';
import { compareSquadMembers, encodeProfileCode } from '../lib/profileCode';
import {
  renderHexacoComparisonChart,
  renderWorldviewComparisonChart,
} from '../lib/radarSvg';
import { getLastProfileCode } from '../lib/storage';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`要素 #${id} が見つかりません。`);
  return el as T;
}

function scoreToRank(score: number): 'S' | 'A' | 'B' | 'C' {
  if (score >= 80) return 'S';
  if (score >= 65) return 'A';
  if (score >= 50) return 'B';
  return 'C';
}

function initSquadApp(): void {
  const inputA = getEl<HTMLInputElement>('input-code-a');
  const inputB = getEl<HTMLInputElement>('input-code-b');
  const errBox = getEl('squad-error');
  const resultSec = getEl('squad-result-section');

  let sampleIdx = 0;

  getEl('btn-fill-my-code').addEventListener('click', () => {
    const last = getLastProfileCode();
    if (!last) {
      errBox.textContent = '直近の診断コードが見つかりません。先に「診断」タブで照合を完了してください。';
      errBox.classList.remove('hidden');
      return;
    }
    errBox.classList.add('hidden');
    inputA.value = last;
  });

  getEl('btn-fill-sample-b').addEventListener('click', () => {
    const student = STUDENTS[sampleIdx % STUDENTS.length];
    sampleIdx += 1;
    inputB.value = encodeProfileCode(student.scores);
    errBox.classList.add('hidden');
  });

  getEl('btn-compare-squad').addEventListener('click', () => {
    errBox.classList.add('hidden');
    try {
      const comp = compareSquadMembers(inputA.value, inputB.value);

      const hexSvg = renderHexacoComparisonChart(
        '生徒A',
        comp.hexacoA,
        '生徒B',
        comp.hexacoB,
        '#FFCE2B'
      );
      const wSvg = renderWorldviewComparisonChart(
        '生徒A',
        comp.scoresA,
        '生徒B',
        comp.scoresB,
        '#FB7185'
      );

      const resChips = comp.resonanceTop3
        .map(
          (ax) =>
            `<span class="axis-chip is-mint num">${escapeHtml(ax.label)}：A ${ax.userScore} / B ${ax.targetScore}（差${ax.diff}）</span>`
        )
        .join('');

      const contrastChips = comp.contrastTop3
        .map(
          (ax) =>
            `<span class="axis-chip is-warn num">${escapeHtml(ax.label)}：A ${ax.userScore} vs B ${ax.targetScore}（差${ax.diff}）</span>`
        )
        .join('');

      resultSec.innerHTML = `
        <div class="ba-card">
          <div class="section-badge is-mint"><span>SQUAD LINK REPORT</span></div>
          <h2 class="section-heading">小隊照合レポート</h2>

          <div class="result-hero-grid" style="margin-top:0;">
            <div class="info-box">
              <div class="info-box-label">小隊連携率</div>
              <div class="synergy-meter">
                <span class="synergy-number num">${comp.synergyRate}%</span>
                <span class="rank-badge">RANK ${scoreToRank(comp.synergyRate)}</span>
              </div>
              <div class="gauge-track">
                <div class="gauge-bar is-mint" style="width:${comp.synergyRate}%"></div>
              </div>
              <p class="muted" style="margin:0; font-size:0.84rem;">${escapeHtml(comp.tacticalNote)}</p>
            </div>

            <div class="info-box">
              <div class="info-box-label">指揮バランス（W6 主導・統率比較）</div>
              <div class="info-box-value" style="margin-bottom:0.35rem;">${escapeHtml(comp.commandBalance.label)}</div>
              <div class="num" style="font-size:0.84rem; color:var(--cyan-light); margin-bottom:0.35rem;">
                生徒A W6：${comp.commandBalance.w6A}pt ／ 生徒B W6：${comp.commandBalance.w6B}pt
              </div>
              <p class="muted" style="margin:0; font-size:0.84rem;">${escapeHtml(comp.commandBalance.detail)}</p>
            </div>
          </div>

          <div class="radar-grid">
            ${hexSvg}
            ${wSvg}
          </div>

          <div class="result-hero-grid">
            <div class="info-box">
              <div class="info-box-label">共鳴軸トップ3（波形が近い軸）</div>
              <div class="chip-list">${resChips}</div>
            </div>
            <div class="info-box">
              <div class="info-box-label">対照軸トップ3（違いが際立つ軸）</div>
              <div class="chip-list">${contrastChips}</div>
            </div>
          </div>
        </div>
      `;
      resultSec.classList.remove('hidden');
      resultSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '照合中にエラーが発生しました。';
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
      resultSec.classList.add('hidden');
    }
  });
}

if (typeof document !== 'undefined') {
  initSquadApp();
}
