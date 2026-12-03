import type { AnswerMap } from './scoring';

const STORAGE_ANSWERS_KEY = 'kvt_profile_answers_v1';
const STORAGE_PAGE_KEY = 'kvt_profile_page_v1';
const STORAGE_LAST_CODE_KEY = 'kvt_profile_last_code_v1';

export interface SavedProgress {
  answers: AnswerMap;
  currentPage: number;
  answeredCount: number;
  lastCode: string | null;
}

export function loadProgress(): SavedProgress {
  if (typeof window === 'undefined') {
    return { answers: {}, currentPage: 1, answeredCount: 0, lastCode: null };
  }
  try {
    const rawAnswers = window.localStorage.getItem(STORAGE_ANSWERS_KEY);
    const parsed = rawAnswers ? (JSON.parse(rawAnswers) as AnswerMap) : {};
    const answers: AnswerMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && v >= 1 && v <= 5) {
        answers[k] = v;
      }
    }
    const rawPage = Number(window.localStorage.getItem(STORAGE_PAGE_KEY) || '1');
    const currentPage = Number.isFinite(rawPage) && rawPage >= 1 && rawPage <= 9 ? rawPage : 1;
    const lastCode = window.localStorage.getItem(STORAGE_LAST_CODE_KEY);

    return {
      answers,
      currentPage,
      answeredCount: Object.keys(answers).length,
      lastCode: lastCode && lastCode.startsWith('KVT1-') ? lastCode : null,
    };
  } catch {
    return { answers: {}, currentPage: 1, answeredCount: 0, lastCode: null };
  }
}

export function saveAnswers(answers: AnswerMap, currentPage: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_ANSWERS_KEY, JSON.stringify(answers));
    window.localStorage.setItem(STORAGE_PAGE_KEY, String(currentPage));
  } catch {
    // ストレージ容量超過やプライベートモード制限時は無視してセッション続行
  }
}

export function saveLastProfileCode(code: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_LAST_CODE_KEY, code);
  } catch {
    // ignore
  }
}

export function getLastProfileCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const code = window.localStorage.getItem(STORAGE_LAST_CODE_KEY);
    return code && code.startsWith('KVT1-') ? code : null;
  } catch {
    return null;
  }
}

export function clearProgress(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_ANSWERS_KEY);
    window.localStorage.removeItem(STORAGE_PAGE_KEY);
    window.localStorage.removeItem(STORAGE_LAST_CODE_KEY);
  } catch {
    // ignore
  }
}
