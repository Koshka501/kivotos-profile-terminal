import { WEAPON_META } from '../data/masterData';
import questionsDataset from '../data/questions.json';
import { ALL_SCALES, SCALE_META } from '../data/scales';
import { buildDiagnosisFromScores, runFullDiagnosis } from '../lib/diagnose';
import { decodeProfileCode } from '../lib/profileCode';
import {
  renderHexacoComparisonChart,
  renderRoleIconSvg,
  renderWorldviewComparisonChart,
} from '../lib/radarSvg';
import type { AnswerMap } from '../lib/scoring';
import { buildSnsSummaryText, buildXIntentUrl } from '../lib/snsShare';
import {
  clearProgress,
  loadProgress,
  saveAnswers,
  saveLastProfileCode,
} from '../lib/storage';
import type { DiagnosisResult, QuestionItem, QuestionsDataset, WeaponType } from '../lib/types';

const DATASET = questionsDataset as QuestionsDataset;
const QUESTIONS: QuestionItem[] = DATASET.questions;
const TOTAL_PAGES = DATASET.meta.totalPages;
const TOTAL_QUESTIONS = DATASET.meta.totalQuestions;

const LIKERT_CHOICES = [
  { value: 1, label: '全く当てはまらない' },
  { value: 2, label: 'あまり当てはまらない' },
  { value: 3, label: 'どちらとも言えない' },
  { value: 4, label: 'やや当てはまる' },
  { value: 5, label: '強く当てはまる' },
];

let answers: AnswerMap = {};
let currentPage = 1;
let latestResult: DiagnosisResult | null = null;
let activeSimilarIdx: 0 | 1 = 0;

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

function formatWeaponBadge(weapon: WeaponType): string {
  return WEAPON_META[weapon]?.badge ?? weapon;
}

function switchView(target: 'briefing' | 'quiz' | 'result'): void {
  getEl('view-briefing').classList.toggle('hidden', target !== 'briefing');
  getEl('view-quiz').classList.toggle('hidden', target !== 'quiz');
  getEl('view-result').classList.toggle('hidden', target !== 'result');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function refreshBriefingResumeBox(): void {
  const progress = loadProgress();
  const resumeBox = getEl('resume-box');
  const resumeText = getEl('resume-text');
  const lastBtn = getEl('btn-show-last-result');

  if (progress.answeredCount > 0 || progress.lastCode) {
    resumeBox.classList.remove('hidden');
    resumeText.textContent =
      progress.answeredCount > 0
        ? `セーブデータあり：回答済み ${progress.answeredCount} / ${TOTAL_QUESTIONS} 問（STEP ${progress.currentPage}）`
        : '直近の照合コードが保存されています。';
    lastBtn.classList.toggle('hidden', !progress.lastCode);
  } else {
    resumeBox.classList.add('hidden');
  }
}

function updateProgressBar(): void {
  const answeredCount = Object.keys(answers).length;
  const percent = Math.round((answeredCount / TOTAL_QUESTIONS) * 100);
  getEl('progress-step-label').textContent = `STEP ${currentPage} / ${TOTAL_PAGES}`;
  getEl('progress-count-label').textContent =
    `回答済み ${answeredCount} / ${TOTAL_QUESTIONS} 問（${percent}%）`;
  getEl('progress-fill').style.width = `${percent}%`;
  getEl('progress-bar-aria').setAttribute('aria-valuenow', String(percent));

  const nextLabel = getEl('btn-next-label');
  nextLabel.textContent =
    currentPage < TOTAL_PAGES
      ? `▶ つぎのステップへ（${currentPage + 1} / ${TOTAL_PAGES}）`
      : '▶ 回答を完了してプロファイルを照合する';

  const prevBtn = getEl<HTMLButtonElement>('btn-prev-page');
  prevBtn.disabled = currentPage === 1;
  prevBtn.style.opacity = currentPage === 1 ? '0.45' : '1';
}

function renderQuizPage(): void {
  const pageQuestions = QUESTIONS.filter((q) => q.page === currentPage);
  const container = getEl('question-list');
  const errorBox = getEl('quiz-error');
  errorBox.classList.add('hidden');
  errorBox.textContent = '';

  container.innerHTML = pageQuestions
    .map((q) => {
      const selected = answers[q.id];
      const optionsHtml = LIKERT_CHOICES.map((choice) => {
        const inputId = `q-${q.id}-${choice.value}`;
        const checked = selected === choice.value ? 'checked' : '';
        return `
          <div class="likert-option">
            <input type="radio" id="${inputId}" name="q-${q.id}" value="${choice.value}" data-qid="${q.id}" ${checked} />
            <label class="likert-label" for="${inputId}">
              <span class="likert-score num">${choice.value}</span>
              <span>${choice.label}</span>
            </label>
          </div>
        `;
      }).join('');

      return `
        <article class="question-card" id="card-${q.id}">
          <div class="question-head">
            <div class="question-num num">Q${String(q.order).padStart(3, '0')}</div>
            <p class="question-text">${escapeHtml(q.text)}</p>
          </div>
          <div class="likert-grid" role="radiogroup" aria-label="設問 ${q.order}">
            ${optionsHtml}
          </div>
        </article>
      `;
    })
    .join('');

  container.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach((input) => {
    input.addEventListener('change', () => {
      const qid = input.dataset.qid;
      if (!qid) return;
      answers[qid] = Number(input.value);
      saveAnswers(answers, currentPage);
      const card = document.getElementById(`card-${qid}`);
      card?.classList.remove('is-unanswered-highlight');
      updateProgressBar();
    });
  });

  updateProgressBar();
}

function handleNextPage(): void {
  const pageQuestions = QUESTIONS.filter((q) => q.page === currentPage);
  const unanswered = pageQuestions.filter((q) => typeof answers[q.id] !== 'number');

  if (unanswered.length > 0) {
    const errorBox = getEl('quiz-error');
    errorBox.textContent = `未回答の設問が ${unanswered.length} 件あります。ハイライトされた設問を選択してください。`;
    errorBox.classList.remove('hidden');

    unanswered.forEach((q) => {
      document.getElementById(`card-${q.id}`)?.classList.add('is-unanswered-highlight');
    });

    const firstCard = document.getElementById(`card-${unanswered[0].id}`);
    firstCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (currentPage < TOTAL_PAGES) {
    currentPage += 1;
    saveAnswers(answers, currentPage);
    renderQuizPage();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } else {
    const missingGlobal = QUESTIONS.find((q) => typeof answers[q.id] !== 'number');
    if (missingGlobal) {
      currentPage = missingGlobal.page;
      renderQuizPage();
      handleNextPage();
      return;
    }
    const result = runFullDiagnosis(QUESTIONS, answers);
    saveLastProfileCode(result.profileCode);
    showResult(result);
  }
}

function renderSimilarPanel(result: DiagnosisResult, index: 0 | 1): string {
  const match = result.similarStudents[index];
  // レーダーチャートは生の0〜100スコアを描画（Zスコアは内部マッチング計算用）
  const hexSvg = renderHexacoComparisonChart(
    'あなた',
    result.hexaco,
    match.student.name,
    match.studentHexaco,
    '#FFCE2B'
  );
  const wSvg = renderWorldviewComparisonChart(
    'あなた',
    result.scores,
    match.student.name,
    match.student.scores,
    '#FB7185'
  );

  const chipsHtml = match.topMatchedAxes
    .map(
      (ax) =>
        `<span class="axis-chip num">${escapeHtml(ax.traitLabel ?? ax.label)}（あなた${ax.userScore} / 相手${ax.targetScore}）</span>`
    )
    .join('');

  return `
    <div class="info-box" style="margin-bottom: 0.85rem;">
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:baseline; gap:0.5rem;">
        <div>
          <span class="en-label">${escapeHtml(match.student.schoolName)} / ${escapeHtml(match.student.club)}</span>
          <div class="info-box-value" style="margin-top:0.2rem;">
            ${escapeHtml(match.student.name)}
            <span class="muted" style="font-family:var(--font-gothic); font-size:0.82rem; font-weight:700;">（${escapeHtml(match.student.reading)}）</span>
          </div>
          <div style="margin-top:0.3rem;">
            <span class="pixel-tag">${escapeHtml(formatWeaponBadge(match.student.weapon))}</span>
            <span class="pixel-tag">${escapeHtml(match.student.squadClass)} / ${escapeHtml(match.student.role)} / ${escapeHtml(match.student.position)}</span>
          </div>
        </div>
        <div style="font-size:1.15rem; color:var(--cta-yellow);" class="num">
          SYNC ${match.similarity}% <span class="rank-badge">RANK ${scoreToRank(match.similarity)}</span>
        </div>
      </div>
      <p style="margin: 0.5rem 0 0.45rem;">${escapeHtml(match.student.summary)}</p>
      <p class="muted" style="margin: 0;">${escapeHtml(match.rationale)}</p>
      <div class="chip-list">${chipsHtml}</div>
    </div>
    <div class="radar-grid">
      ${hexSvg}
      ${wSvg}
    </div>
  `;
}

function showResult(result: DiagnosisResult): void {
  latestResult = result;
  activeSimilarIdx = 0;

  const root = getEl('result-root');
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/result/${result.similarStudents[0].student.id}` : '';
  const snsText = buildSnsSummaryText(result);
  const xIntentUrl = buildXIntentUrl(snsText, shareUrl);

  // 1. 特殊アラート帯（該当時のみ）
  const alertsHtml =
    result.alerts.length > 0
      ? result.alerts
          .map(
            (a) => `
          <div class="hazard-banner is-${a.severity}">
            <div class="hazard-stripe"></div>
            <div class="hazard-body">
              <div class="hazard-code">${escapeHtml(a.code)}</div>
              <div class="hazard-title">${escapeHtml(a.title)}</div>
              <div class="hazard-dept">${escapeHtml(a.department)}</div>
              <p style="margin:0; font-size:0.9rem;">${escapeHtml(a.message)}</p>
            </div>
          </div>
        `
          )
          .join('')
      : '';

  const compChips = result.complementStudent.weaknessAxes
    .map(
      (ax) =>
        `<span class="axis-chip is-mint num">${escapeHtml(ax.label)}：あなた「${escapeHtml(ax.userPoleLabel ?? String(ax.userScore))}」 → 相手「${escapeHtml(ax.targetPoleLabel ?? String(ax.targetScore))}」</span>`
    )
    .join('');

  const cautionChips = result.cautionStudent.conflictAxes
    .map(
      (ax) =>
        `<span class="axis-chip is-warn num">${escapeHtml(ax.label)}：あなた${ax.userScore} vs 相手${ax.targetScore}</span>`
    )
    .join('');

  const risksHtml = result.risks
    .map(
      (r) => `
      <div class="risk-card ${r.isMax ? 'is-max' : ''}">
        <div class="risk-head">
          <span class="risk-name">${escapeHtml(r.label)}</span>
          <span class="risk-tag num">${r.isMax ? 'MAX / ' : ''}${r.levelLabel} ${r.score}%</span>
        </div>
        <div class="gauge-track">
          <div class="gauge-bar" style="width:${r.score}%"></div>
        </div>
        <p class="risk-comment">${escapeHtml(r.comment)}</p>
      </div>
    `
    )
    .join('');

  const scalesHtml = ALL_SCALES.map((scaleId) => {
    const meta = SCALE_META[scaleId];
    const val = result.scores[scaleId];
    return `
      <div>
        <div class="scale-row-top">
          <span>${escapeHtml(meta.id)} ${escapeHtml(meta.shortName)}</span>
          <span class="num">${val} / 100</span>
        </div>
        <div class="gauge-track" style="margin-bottom:0.2rem;">
          <div class="gauge-bar ${meta.layer === 'worldview' ? 'is-mint' : ''}" style="width:${val}%"></div>
        </div>
        <div class="scale-poles">
          <span>${escapeHtml(meta.lowLabel)}</span>
          <span>${escapeHtml(meta.highLabel)}</span>
        </div>
      </div>
    `;
  }).join('');

  const squadClassStyle =
    result.tactical.squadClass === 'STRIKER' ? 'badge-striker' : 'badge-special';

  root.innerHTML = `
    ${alertsHtml}

    <!-- 2. 診断結果セクション -->
    <section class="ba-card ba-card-cut">
      <div class="section-badge"><span>PROFILE ANALYSIS RESULT</span></div>
      <h2 class="section-heading">
        ${escapeHtml(result.archetype.name)}
        <span class="en-label" style="font-size:0.8rem;">TYPE // ${escapeHtml(result.archetype.code)}（${escapeHtml(result.archetype.subtitle)}）</span>
      </h2>
      <p style="margin: 0 0 0.5rem;">${escapeHtml(result.archetype.description)}</p>
      <div class="archetype-quote">${escapeHtml(result.archetype.oneLiner)}</div>
      <p class="muted" style="margin: 0;">${escapeHtml(result.archetype.peakScaleNote)}</p>

      <div class="result-hero-grid">
        <div class="info-box">
          <div class="info-box-label">推奨編入先（主要8学園）</div>
          <div class="info-box-value" style="color:${result.school.accentColor};">
            ${escapeHtml(result.school.name)}
            <span class="rank-badge">RANK ${scoreToRank(result.school.score)}</span>
          </div>
          <div class="num" style="font-size:0.8rem; color:var(--text-sub); margin:0.2rem 0;">
            AFFINITY ${result.school.score}% — ${escapeHtml(result.school.tagline)}
          </div>
          <p class="muted" style="margin:0.25rem 0 0; font-size:0.84rem;">${escapeHtml(result.school.reason)}</p>
        </div>

        <div class="info-box">
          <div class="info-box-label">推奨所属組織（5系統）</div>
          <div class="info-box-value">
            ${escapeHtml(result.organization.name)}
            <span class="rank-badge">RANK ${scoreToRank(result.organization.score)}</span>
          </div>
          <div style="font-size:0.8rem; font-weight:700; color:var(--cyan-light); margin:0.25rem 0;">
            例：${escapeHtml(result.organization.examples)}
          </div>
          <p class="muted" style="margin:0; font-size:0.84rem;">${escapeHtml(result.organization.reason)}</p>
        </div>
      </div>
    </section>

    <!-- 性格類似生徒（2人：タブ切り替え） -->
    <section class="ba-card">
      <div class="section-badge"><span>SIMILAR PROFILE // TOP 2</span></div>
      <h2 class="section-heading">性格類似生徒（2名）と行動プロファイル波形比較</h2>
      <div class="candidate-tabs" role="tablist" aria-label="性格類似生徒の切り替え">
        <button type="button" class="candidate-tab is-active" id="tab-sim-0" role="tab" aria-selected="true">
          <div class="candidate-tab-sub">▶ CANDIDATE 01</div>
          <div class="candidate-tab-name">
            <span>${escapeHtml(result.similarStudents[0].student.name)}</span>
            <span class="num">${result.similarStudents[0].similarity}%</span>
          </div>
        </button>
        <button type="button" class="candidate-tab" id="tab-sim-1" role="tab" aria-selected="false">
          <div class="candidate-tab-sub">CANDIDATE 02</div>
          <div class="candidate-tab-name">
            <span>${escapeHtml(result.similarStudents[1].student.name)}</span>
            <span class="num">${result.similarStudents[1].similarity}%</span>
          </div>
        </button>
      </div>
      <div id="similar-panel-container">
        ${renderSimilarPanel(result, 0)}
      </div>
    </section>

    <!-- 短所補完生徒（1人） -->
    <section class="ba-card">
      <div class="section-badge is-mint"><span>COMPLEMENTARY PARTNER</span></div>
      <h2 class="section-heading">短所補完生徒：${escapeHtml(result.complementStudent.student.name)}</h2>
      <div class="en-label" style="color:var(--accent-mint); margin-bottom:0.3rem;">
        ${escapeHtml(result.complementStudent.student.schoolName)} / ${escapeHtml(result.complementStudent.student.club)}
      </div>
      <div style="margin-bottom:0.45rem;">
        <span class="pixel-tag">${escapeHtml(formatWeaponBadge(result.complementStudent.student.weapon))}</span>
        <span class="pixel-tag">${escapeHtml(result.complementStudent.student.squadClass)} / ${escapeHtml(result.complementStudent.student.role)} / ${escapeHtml(result.complementStudent.student.position)}</span>
      </div>
      <p style="margin:0 0 0.45rem;">${escapeHtml(result.complementStudent.rationale)}</p>
      <div class="chip-list">${compChips}</div>
      <div class="info-box info-box-mint" style="margin-top:0.55rem;">
        <div class="info-box-label" style="color:var(--accent-mint);">推定補完手段</div>
        <p style="margin:0.2rem 0 0; font-size:0.9rem;">${escapeHtml(result.complementStudent.estimatedSupport)}</p>
      </div>
    </section>

    <!-- 接近注意生徒（1人） -->
    <section class="hazard-banner">
      <div class="hazard-stripe"></div>
      <div class="hazard-body">
        <div class="hazard-code">CAUTION MATCH // ${escapeHtml(result.cautionStudent.conflictType)}</div>
        <h2 class="section-heading" style="margin:0.25rem 0 0.35rem;">
          接近注意生徒：${escapeHtml(result.cautionStudent.student.name)}
          <span class="muted" style="font-family:var(--font-gothic); font-size:0.84rem;">（${escapeHtml(result.cautionStudent.student.schoolName)} / ${escapeHtml(result.cautionStudent.student.club)}）</span>
        </h2>
        <div style="margin-bottom:0.4rem;">
          <span class="pixel-tag">${escapeHtml(formatWeaponBadge(result.cautionStudent.student.weapon))}</span>
        </div>
        <div class="chip-list">${cautionChips}</div>
        <p style="margin:0.35rem 0 0; font-size:0.92rem;">${escapeHtml(result.cautionStudent.comment)}</p>
      </div>
    </section>

    <!-- 3. 推定生徒情報セクション -->
    <section class="ba-card">
      <div class="section-badge is-deep"><span>ESTIMATED STUDENT SPEC</span></div>
      <h2 class="section-heading">推定生徒情報・学園生活リスク・24尺度詳細</h2>

      <div class="spec-grid">
        <div class="spec-pill">
          <div class="spec-pill-label">WEAPON</div>
          <div class="spec-pill-val">${escapeHtml(result.tactical.weapon)}</div>
        </div>
        <div class="spec-pill">
          <div class="spec-pill-label">CLASS</div>
          <div class="spec-pill-val ${squadClassStyle}">${escapeHtml(result.tactical.squadClass)}</div>
        </div>
        <div class="spec-pill">
          <div class="spec-pill-label">ROLE</div>
          <div class="spec-pill-val">
            ${renderRoleIconSvg(result.tactical.role)}
            <span>${escapeHtml(result.tactical.role)}</span>
          </div>
        </div>
        <div class="spec-pill">
          <div class="spec-pill-label">POSITION</div>
          <div class="spec-pill-val">${escapeHtml(result.tactical.position)}</div>
        </div>
      </div>

      <p class="muted" style="margin: 0 0 1.05rem;">
        <strong>${escapeHtml(result.tactical.weaponLabel)}</strong>：${escapeHtml(result.tactical.weaponNote)}
      </p>

      <h3 class="pixel-text" style="margin: 0 0 0.65rem; font-size: 1rem; color: var(--cyan-light);">
        学園生活リスク指標（4項目）
      </h3>
      <div class="risk-list">${risksHtml}</div>

      <details class="scales-accordion">
        <summary>
          <span>▶ 24尺度プロファイル詳細（HEX-6 / VEC-6）を展開する</span>
          <span class="en-label">OPEN / CLOSE</span>
        </summary>
        <div class="scale-rows">${scalesHtml}</div>
        <p class="tech-footnote">
          ※ 技術注記：HEX-6（H1〜O3の18下位尺度）はパブリックドメインの IPIP-HEXACO / NEO 項目を参考に学園生活文脈へ再構成したもの、VEC-6（W1〜W6の6尺度）は本ソフト独自の創作軸です。生徒マッチング順位には24尺度のZスコア標準化＋コサイン類似度を使用し、グラフおよびゲージには生の0〜100スコアを表示しています。
        </p>
      </details>

      <div style="margin-top: 1.15rem;">
        <div class="info-box-label">被検者識別コード（小隊照合用・ローカル完結）</div>
        <div class="code-box">
          <code class="code-value" id="result-profile-code">${escapeHtml(result.profileCode)}</code>
          <button type="button" id="btn-copy-code" class="ba-btn ba-btn-cyan ba-btn-sm">
            <span>▶ コードをコピー</span>
          </button>
          <a href="/squad" class="ba-btn ba-btn-outline ba-btn-sm">
            <span>▶ 小隊照合で比較</span>
          </a>
        </div>
        <div id="code-copy-toast" class="copy-toast" aria-live="polite"></div>
      </div>
    </section>

    <!-- 4. SNSサマリー出力セクション -->
    <section class="ba-card">
      <div class="section-badge"><span>SHARE SUMMARY</span></div>
      <h2 class="section-heading">SNSサマリー出力</h2>
      <textarea id="sns-summary-text" class="sns-preview" readonly>${escapeHtml(snsText)}</textarea>
      <div class="btn-row">
        <button type="button" id="btn-copy-sns" class="ba-btn ba-btn-cyan">
          <span>▶ サマリーをコピー</span>
        </button>
        <a href="${escapeHtml(xIntentUrl)}" target="_blank" rel="noopener noreferrer" class="ba-btn ba-btn-primary">
          <span>▶ X（旧Twitter）に投稿する</span>
        </a>
        <button type="button" id="btn-retake" class="ba-btn ba-btn-outline">
          <span>▶ 最初から診断し直す</span>
        </button>
      </div>
      <div id="sns-copy-toast" class="copy-toast" style="margin-top:0.5rem;" aria-live="polite"></div>
    </section>
  `;

  const tab0 = getEl('tab-sim-0');
  const tab1 = getEl('tab-sim-1');
  const panel = getEl('similar-panel-container');

  const selectSimilar = (idx: 0 | 1) => {
    if (!latestResult) return;
    activeSimilarIdx = idx;
    tab0.classList.toggle('is-active', idx === 0);
    tab1.classList.toggle('is-active', idx === 1);
    tab0.setAttribute('aria-selected', String(idx === 0));
    tab1.setAttribute('aria-selected', String(idx === 1));
    const sub0 = tab0.querySelector('.candidate-tab-sub');
    const sub1 = tab1.querySelector('.candidate-tab-sub');
    if (sub0) sub0.textContent = idx === 0 ? '▶ CANDIDATE 01' : 'CANDIDATE 01';
    if (sub1) sub1.textContent = idx === 1 ? '▶ CANDIDATE 02' : 'CANDIDATE 02';
    panel.innerHTML = renderSimilarPanel(latestResult, idx);
  };

  tab0.addEventListener('click', () => selectSimilar(0));
  tab1.addEventListener('click', () => selectSimilar(1));

  getEl('btn-copy-code').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(result.profileCode);
      getEl('code-copy-toast').textContent = '識別コードをクリップボードにコピーしました。';
    } catch {
      getEl('code-copy-toast').textContent = '自動コピーに失敗しました。コードを手動選択してコピーしてください。';
    }
  });

  getEl('btn-copy-sns').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(snsText);
      getEl('sns-copy-toast').textContent = 'SNSサマリーテキストをコピーしました。';
    } catch {
      getEl('sns-copy-toast').textContent = '自動コピーに失敗しました。テキスト欄からコピーしてください。';
    }
  });

  getEl('btn-retake').addEventListener('click', () => {
    answers = {};
    currentPage = 1;
    clearProgress();
    refreshBriefingResumeBox();
    switchView('briefing');
  });

  switchView('result');
}

function init(): void {
  const saved = loadProgress();
  answers = saved.answers;
  currentPage = saved.currentPage;
  refreshBriefingResumeBox();

  getEl('btn-start').addEventListener('click', () => {
    answers = {};
    currentPage = 1;
    saveAnswers(answers, currentPage);
    renderQuizPage();
    switchView('quiz');
  });

  getEl('btn-resume').addEventListener('click', () => {
    const fresh = loadProgress();
    answers = fresh.answers;
    currentPage = fresh.currentPage;
    renderQuizPage();
    switchView('quiz');
  });

  getEl('btn-show-last-result').addEventListener('click', () => {
    const fresh = loadProgress();
    if (!fresh.lastCode) return;
    try {
      const scores = decodeProfileCode(fresh.lastCode);
      showResult(buildDiagnosisFromScores(scores));
    } catch {
      refreshBriefingResumeBox();
    }
  });

  getEl('btn-reset-top').addEventListener('click', () => {
    clearProgress();
    answers = {};
    currentPage = 1;
    refreshBriefingResumeBox();
  });

  getEl('btn-prev-page').addEventListener('click', () => {
    if (currentPage <= 1) return;
    currentPage -= 1;
    saveAnswers(answers, currentPage);
    renderQuizPage();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  getEl('btn-next-page').addEventListener('click', handleNextPage);

  getEl('btn-back-briefing').addEventListener('click', () => {
    refreshBriefingResumeBox();
    switchView('briefing');
  });
}

if (typeof document !== 'undefined') {
  init();
}
