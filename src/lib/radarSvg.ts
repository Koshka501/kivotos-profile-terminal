import { HEXACO_FACTORS, WORLDVIEW_RADAR_LABELS, WORLDVIEW_SCALES } from '../data/scales';
import type { HexacoFactorScores, ScaleScores, TacticalRole } from './types';

export interface RadarSeries {
  label: string;
  values: [number, number, number, number, number, number];
  stroke: string;
  fill: string;
  dashed?: boolean;
}

export interface RadarChartOptions {
  title: string;
  code: string;
  axes: [string, string, string, string, string, string];
  primary: RadarSeries;
  secondary?: RadarSeries;
}

function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleIndex: number
): [number, number] {
  const angleRad = ((-90 + angleIndex * 60) * Math.PI) / 180;
  return [
    Number((cx + radius * Math.cos(angleRad)).toFixed(2)),
    Number((cy + radius * Math.sin(angleRad)).toFixed(2)),
  ];
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 軽量インラインSVGによる重ね六角レーダーチャート（HEX-6 / VEC-6）
 * ディープネイビー上で高視認性：被検者＝シアン塗り、相手＝イエロー／ピンク破線
 */
export function renderHexRadarSvg(options: RadarChartOptions): string {
  const width = 340;
  const height = 286;
  const cx = 170;
  const cy = 148;
  const maxR = 92;

  const levels = [20, 40, 60, 80, 100];
  const gridPolygons = levels
    .map((lv) => {
      const r = (maxR * lv) / 100;
      const pts = Array.from({ length: 6 }, (_, i) => polarToCartesian(cx, cy, r, i).join(',')).join(' ');
      const stroke = lv === 100 ? '#38BDF8' : 'rgba(56, 189, 248, 0.28)';
      const sw = lv === 100 ? '1.4' : '0.9';
      return `<polygon points="${pts}" fill="none" stroke="${stroke}" stroke-width="${sw}" />`;
    })
    .join('');

  const axisLines = Array.from({ length: 6 }, (_, i) => {
    const [x, y] = polarToCartesian(cx, cy, maxR, i);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(148, 163, 184, 0.35)" stroke-width="0.9" />`;
  }).join('');

  const labelNodes = options.axes
    .map((label, i) => {
      const labelR = maxR + 22;
      const [x, y] = polarToCartesian(cx, cy, labelR, i);
      let anchor = 'middle';
      let dx = 0;
      let dy = 4;
      if (i === 0) dy = -4;
      if (i === 3) dy = 11;
      if (i === 1 || i === 2) {
        anchor = 'start';
        dx = 4;
      }
      if (i === 4 || i === 5) {
        anchor = 'end';
        dx = -4;
      }
      return `<text x="${(x + dx).toFixed(1)}" y="${(y + dy).toFixed(1)}" text-anchor="${anchor}" font-size="11" font-weight="700" fill="#F8FAFC">${escapeXml(label)}</text>`;
    })
    .join('');

  const renderPolygon = (series: RadarSeries) => {
    const coords = series.values.map((v, i) => {
      const clamped = Math.max(0, Math.min(100, v));
      return polarToCartesian(cx, cy, (maxR * clamped) / 100, i);
    });
    const pts = coords.map((p) => p.join(',')).join(' ');
    const dash = series.dashed ? ' stroke-dasharray="5 3"' : '';
    const markers = coords
      .map(
        ([x, y]) =>
          `<rect x="${(x - 3).toFixed(2)}" y="${(y - 3).toFixed(2)}" width="6" height="6" fill="${series.stroke}" stroke="#101B33" stroke-width="1.2" />`
      )
      .join('');
    return `
      <polygon points="${pts}" fill="${series.fill}" stroke="${series.stroke}" stroke-width="2.2"${dash} stroke-linejoin="miter" />
      ${markers}
    `;
  };

  const secondaryLayer = options.secondary ? renderPolygon(options.secondary) : '';
  const primaryLayer = renderPolygon(options.primary);

  const legendItems = [
    `<span class="radar-legend-item"><i style="background:${options.primary.stroke}"></i>${escapeXml(options.primary.label)}</span>`,
    options.secondary
      ? `<span class="radar-legend-item"><i class="dashed" style="border-color:${options.secondary.stroke};background:${options.secondary.fill}"></i>${escapeXml(options.secondary.label)}</span>`
      : '',
  ].join('');

  return `
    <div class="radar-card">
      <div class="radar-card-head">
        <span class="radar-title"><span class="pixel-tag">${escapeXml(options.code)}</span> ${escapeXml(options.title)}</span>
        <div class="radar-legend">${legendItems}</div>
      </div>
      <svg viewBox="0 0 ${width} ${height}" class="radar-svg" role="img" aria-label="${escapeXml(options.code)} ${escapeXml(options.title)}">
        ${gridPolygons}
        ${axisLines}
        <text x="${cx + 4}" y="${cy - maxR * 0.5 + 3}" font-size="9" font-weight="700" fill="#94A3B8">50</text>
        <text x="${cx + 4}" y="${cy - maxR + 10}" font-size="9" font-weight="700" fill="#94A3B8">100</text>
        ${secondaryLayer}
        ${primaryLayer}
        ${labelNodes}
      </svg>
    </div>
  `;
}

/**
 * 基礎気質6軸チャート：表UIでは現実の心理モデル名を出さず「HEX-6」として表記
 */
export function renderHexacoComparisonChart(
  primaryLabel: string,
  primaryHex: HexacoFactorScores,
  secondaryLabel: string,
  secondaryHex: HexacoFactorScores,
  secondaryColor = '#FFCE2B'
): string {
  return renderHexRadarSvg({
    code: 'HEX-6',
    title: '基礎気質プロファイル',
    axes: [
      HEXACO_FACTORS[0].shortLabel,
      HEXACO_FACTORS[1].shortLabel,
      HEXACO_FACTORS[2].shortLabel,
      HEXACO_FACTORS[3].shortLabel,
      HEXACO_FACTORS[4].shortLabel,
      HEXACO_FACTORS[5].shortLabel,
    ],
    primary: {
      label: primaryLabel,
      values: [primaryHex.H, primaryHex.E, primaryHex.X, primaryHex.A, primaryHex.C, primaryHex.O],
      stroke: '#38BDF8',
      fill: 'rgba(56, 189, 248, 0.25)',
    },
    secondary: {
      label: secondaryLabel,
      values: [
        secondaryHex.H,
        secondaryHex.E,
        secondaryHex.X,
        secondaryHex.A,
        secondaryHex.C,
        secondaryHex.O,
      ],
      stroke: secondaryColor,
      fill: 'rgba(255, 206, 43, 0.14)',
      dashed: true,
    },
  });
}

/**
 * 学園行動6軸チャート：「VEC-6」として表記
 */
export function renderWorldviewComparisonChart(
  primaryLabel: string,
  primaryScores: ScaleScores,
  secondaryLabel: string,
  secondaryScores: ScaleScores,
  secondaryColor = '#FB7185'
): string {
  return renderHexRadarSvg({
    code: 'VEC-6',
    title: '学園行動プロファイル',
    axes: [
      WORLDVIEW_RADAR_LABELS[WORLDVIEW_SCALES[0]],
      WORLDVIEW_RADAR_LABELS[WORLDVIEW_SCALES[1]],
      WORLDVIEW_RADAR_LABELS[WORLDVIEW_SCALES[2]],
      WORLDVIEW_RADAR_LABELS[WORLDVIEW_SCALES[3]],
      WORLDVIEW_RADAR_LABELS[WORLDVIEW_SCALES[4]],
      WORLDVIEW_RADAR_LABELS[WORLDVIEW_SCALES[5]],
    ],
    primary: {
      label: primaryLabel,
      values: [
        primaryScores.W1,
        primaryScores.W2,
        primaryScores.W3,
        primaryScores.W4,
        primaryScores.W5,
        primaryScores.W6,
      ],
      stroke: '#38BDF8',
      fill: 'rgba(56, 189, 248, 0.25)',
    },
    secondary: {
      label: secondaryLabel,
      values: [
        secondaryScores.W1,
        secondaryScores.W2,
        secondaryScores.W3,
        secondaryScores.W4,
        secondaryScores.W5,
        secondaryScores.W6,
      ],
      stroke: secondaryColor,
      fill: 'rgba(251, 113, 133, 0.16)',
      dashed: true,
    },
  });
}

/**
 * ドット／角張り調ロールアイコン（盾・照準・十字・星）の軽量インラインSVG
 */
export function renderRoleIconSvg(role: TacticalRole): string {
  switch (role) {
    case 'TANK':
      return `<svg class="role-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 2h12v6h-1v2h-1v2h-2v1H9v1H7v-1H6v-1H4v-2H3V8H2V2zm2 2v4h1v2h2v1h2v-1h2V8h1V4H4z" fill="currentColor"/></svg>`;
    case 'ATTACKER':
      return `<svg class="role-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M7 1h2v3H7V1zm0 11h2v3H7v-3zM1 7h3v2H1V7zm11 0h3v2h-3V7zM4 4h8v8H4V4zm2 2v4h4V6H6zm1 1h2v2H7V7z" fill="currentColor"/></svg>`;
    case 'HEALER':
      return `<svg class="role-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M6 2h4v4h4v4h-4v4H6v-4H2V6h4V2z" fill="currentColor"/></svg>`;
    case 'SUPPORTER':
      return `<svg class="role-icon" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true"><path d="M7 1h2v4h4v2h-3v3h2v2H9v3H7v-3H4v-2h2V7H3V5h4V1z" fill="currentColor"/></svg>`;
  }
}
