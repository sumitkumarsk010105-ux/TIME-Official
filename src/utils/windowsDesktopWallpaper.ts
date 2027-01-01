import { buildCurrentYearHeatmap, type YearHeatmapSummary } from './yearHeatmapWallpaper';

export type WallpaperAlignment =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface DesktopWallpaperConfig {
  sizePct: number; // 30..100, step 5, default 65
  alignment: WallpaperAlignment;
  marginX: number; // px (logical)
  marginY: number; // px (logical)
  autoUpdate: boolean; // default false
  startWithWindows: boolean; // default false
  lastUpdatedAt: number | null;
  lastFingerprint: string | null;
  lastYear: number | null;
  hasPreviousWallpaper: boolean;
}

export interface DisplayMetrics {
  width: number; // logical screen width
  height: number; // logical screen height
  scaleFactor: number;
  workArea: { x: number; y: number; width: number; height: number };
}

export interface HeatmapSnapshot {
  year: number;
  isLeapYear: boolean;
  totalDays: number;
  dayOfYear: number;
  progressPct: number;
  activeDays: number;
  totalProdMinutes: number;
  fingerprint: string;
  // Minimal numeric-only tuple: [month(0-11), dayOfWeek(0-6), prodMins, isFuture(0|1), isToday(0|1)]
  cells: Array<[number, number, number, 0 | 1, 0 | 1]>;
  palette: [string, string, string, string, string];
}

export interface TimeDesktopWallpaperBridge {
  getState: () => Promise<{ config: DesktopWallpaperConfig; display: DisplayMetrics }>;
  saveConfig: (partial: Partial<DesktopWallpaperConfig>) => Promise<DesktopWallpaperConfig>;
  applyWallpaper: (payload: {
    pngDataUrl: string;
    fingerprint: string;
    year: number;
    snapshot: HeatmapSnapshot;
    config?: Partial<DesktopWallpaperConfig>;
  }) => Promise<{ success: boolean; message: string; config?: DesktopWallpaperConfig }>;
  saveSnapshot: (snapshot: HeatmapSnapshot) => Promise<void>;
  restorePrevious: () => Promise<{ success: boolean; message: string; config?: DesktopWallpaperConfig }>;
  onConfigChanged: (cb: (config: DesktopWallpaperConfig) => void) => () => void;
  onRefreshRequested: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    timeDesktop?: {
      isElectron?: boolean;
      platform?: string;
      wallpaper?: TimeDesktopWallpaperBridge;
    };
  }
}

export const DEFAULT_DESKTOP_WALLPAPER_CONFIG: DesktopWallpaperConfig = {
  sizePct: 65,
  alignment: 'center',
  marginX: 48,
  marginY: 48,
  autoUpdate: false,
  startWithWindows: false,
  lastUpdatedAt: null,
  lastFingerprint: null,
  lastYear: null,
  hasPreviousWallpaper: false,
};

export const ALIGNMENT_OPTIONS: Array<{ id: WallpaperAlignment; label: string }> = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-center', label: 'Top Center' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'center-left', label: 'Center Left' },
  { id: 'center', label: 'Center' },
  { id: 'center-right', label: 'Center Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-center', label: 'Bottom Center' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

export function isWindowsElectron(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.timeDesktop?.isElectron === true &&
      window.timeDesktop?.platform === 'win32' &&
      window.timeDesktop?.wallpaper
  );
}

export function clampSizePct(val: number): number {
  const rounded = Math.round(val / 5) * 5;
  return Math.max(30, Math.min(100, Number.isFinite(rounded) ? rounded : 65));
}

export function clampMargin(val: number): number {
  return Math.max(0, Math.min(400, Math.round(Number.isFinite(val) ? val : 48)));
}

function readHeatmapPalette(): [string, string, string, string, string] {
  const style = getComputedStyle(document.documentElement);
  const g = (lvl: number, fallback: string) =>
    style.getPropertyValue(`--heatmap-${lvl}`).trim() || fallback;
  return [
    '#262626',
    g(1, '#C3DDD2'),
    g(2, '#8BBFA8'),
    g(3, '#5B9E82'),
    g(4, '#36795D'),
  ];
}

function intensityLevel(prodMins: number): number {
  if (prodMins <= 0) return 0;
  if (prodMins < 60) return 1;
  if (prodMins < 180) return 2;
  if (prodMins < 360) return 3;
  return 4;
}

export function toHeatmapSnapshot(summary: YearHeatmapSummary): HeatmapSnapshot {
  return {
    year: summary.year,
    isLeapYear: summary.isLeapYear,
    totalDays: summary.totalDays,
    dayOfYear: summary.dayOfYear,
    progressPct: summary.progressPct,
    activeDays: summary.activeDays,
    totalProdMinutes: summary.totalProdMinutes,
    fingerprint: summary.fingerprint,
    cells: summary.cells.map((c) => [
      c.month,
      c.dayOfWeek,
      Math.max(0, Math.round(c.prodMins)),
      c.isFuture ? 1 : 0,
      c.isToday ? 1 : 0,
    ]),
    palette: readHeatmapPalette(),
  };
}

export function buildDesktopWallpaperFingerprint(
  summary: YearHeatmapSummary,
  config: Pick<DesktopWallpaperConfig, 'sizePct' | 'alignment' | 'marginX' | 'marginY'>,
  display: DisplayMetrics
): string {
  return `win-v1:${summary.fingerprint}:${config.sizePct}:${config.alignment}:${config.marginX}:${config.marginY}:${display.width}x${display.height}@${display.scaleFactor}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Pure black (#000000) landscape 6x2 yearly heatmap renderer for Windows desktop.
 * Uses physical display dimensions & taskbar-safe work area to prevent clipping or overlap.
 */
export function renderDesktopHeatmapCanvas(
  snapshot: HeatmapSnapshot,
  config: Pick<DesktopWallpaperConfig, 'sizePct' | 'alignment' | 'marginX' | 'marginY'>,
  display: DisplayMetrics,
  previewMaxWidth?: number
): HTMLCanvasElement {
  const sf = Math.max(1, display.scaleFactor || 1);
  const fullPhysW = Math.max(640, Math.round(display.width * sf));
  const fullPhysH = Math.max(360, Math.round(display.height * sf));
  const scaleOut = previewMaxWidth ? Math.min(1, previewMaxWidth / fullPhysW) : 1;

  const width = Math.round(fullPhysW * scaleOut);
  const height = Math.round(fullPhysH * scaleOut);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Pure black background (#000000)
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  // Taskbar-safe work area mapped into output pixels
  const waX = Math.round((display.workArea.x || 0) * sf * scaleOut);
  const waY = Math.round((display.workArea.y || 0) * sf * scaleOut);
  const waW = Math.max(200, Math.round((display.workArea.width || display.width) * sf * scaleOut));
  const waH = Math.max(140, Math.round((display.workArea.height || display.height) * sf * scaleOut));

  const marginX = Math.min(Math.round(waW * 0.25), Math.round(clampMargin(config.marginX) * sf * scaleOut));
  const marginY = Math.min(Math.round(waH * 0.25), Math.round(clampMargin(config.marginY) * sf * scaleOut));
  const safeW = Math.max(160, waW - marginX * 2);
  const safeH = Math.max(100, waH - marginY * 2);

  // Original 6x2 landscape heatmap geometry in normalized units (aspect ratio preserved!)
  const cols = 6;
  const rows = 2;
  const monthCols = 7;
  const monthRows = 6;
  const cellUnit = 1;
  const cellGapUnit = 0.2;
  const monthLabelUnit = 1.45;
  const monthGapXUnit = 1.6;
  const monthGapYUnit = 1.5;
  const headerUnit = 2.6;
  const legendUnit = 1.6;

  const monthWU = monthCols * cellUnit + (monthCols - 1) * cellGapUnit;
  const monthHU = monthLabelUnit + monthRows * cellUnit + (monthRows - 1) * cellGapUnit;
  const gridWU = cols * monthWU + (cols - 1) * monthGapXUnit;
  const gridHU = rows * monthHU + (rows - 1) * monthGapYUnit;
  const totalWU = gridWU;
  const totalHU = headerUnit + gridHU + legendUnit;

  // Target width = sizePct% of available desktop width, clamped so it never overflows safeH/safeW
  const targetW = waW * (clampSizePct(config.sizePct) / 100);
  const unitPx = Math.min(targetW / totalWU, safeW / totalWU, safeH / totalHU);

  const blockW = Math.round(totalWU * unitPx);
  const blockH = Math.round(totalHU * unitPx);

  // 3x3 alignment inside taskbar-safe box (with margins)
  let originX = waX + marginX;
  if (config.alignment.endsWith('center') || config.alignment === 'center') {
    originX = waX + Math.round((waW - blockW) / 2);
  } else if (config.alignment.endsWith('right')) {
    originX = waX + waW - marginX - blockW;
  }

  let originY = waY + marginY;
  if (config.alignment.startsWith('center')) {
    originY = waY + Math.round((waH - blockH) / 2);
  } else if (config.alignment.startsWith('bottom')) {
    originY = waY + waH - marginY - blockH;
  }

  // Final safety clamp inside workArea
  originX = Math.max(waX, Math.min(waX + waW - blockW, originX));
  originY = Math.max(waY, Math.min(waY + waH - blockH, originY));

  const cellSize = Math.max(2, cellUnit * unitPx);
  const cellGap = cellGapUnit * unitPx;
  const cellRadius = Math.max(1, cellSize * 0.22);
  const monthW = monthWU * unitPx;
  const monthH = monthHU * unitPx;
  const monthGapX = monthGapXUnit * unitPx;
  const monthGapY = monthGapYUnit * unitPx;
  const monthLabelH = monthLabelUnit * unitPx;
  const headerH = headerUnit * unitPx;

  // Header: Year + Day counter + Progress bar
  const titleFontPx = Math.max(10, Math.round(unitPx * 1.45));
  const metaFontPx = Math.max(8, Math.round(unitPx * 0.82));
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${titleFontPx}px "Instrument Serif", Georgia, serif`;
  ctx.fillText(String(snapshot.year), originX, originY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#D4D4D4';
  ctx.font = `600 ${metaFontPx}px "JetBrains Mono", Consolas, monospace`;
  ctx.fillText(
    `DAY ${snapshot.dayOfYear}/${snapshot.totalDays}  ·  ${snapshot.progressPct}%`,
    originX + blockW,
    originY + Math.round(unitPx * 0.42)
  );

  const barY = originY + Math.round(unitPx * 1.72);
  const barH = Math.max(2, Math.round(unitPx * 0.2));
  drawRoundedRect(ctx, originX, barY, blockW, barH, barH);
  ctx.fillStyle = '#262626';
  ctx.fill();
  const fillW = Math.round((blockW * Math.min(100, Math.max(0, snapshot.progressPct))) / 100);
  if (fillW > 0) {
    drawRoundedRect(ctx, originX, barY, Math.max(barH, fillW), barH, barH);
    ctx.fillStyle = snapshot.palette[4];
    ctx.fill();
  }

  // Group cells by month
  const byMonth: Array<HeatmapSnapshot['cells']> = Array.from({ length: 12 }, () => []);
  for (let i = 0; i < snapshot.cells.length; i++) {
    const c = snapshot.cells[i];
    byMonth[c[0]].push(c);
  }

  // 6 columns x 2 rows of months
  const gridY = originY + headerH;
  const labelFontPx = Math.max(7, Math.round(unitPx * 0.88));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  for (let m = 0; m < 12; m++) {
    const col = m % cols;
    const row = Math.floor(m / cols);
    const mx = originX + col * (monthW + monthGapX);
    const my = gridY + row * (monthH + monthGapY);

    ctx.fillStyle = '#D4D4D4';
    ctx.font = `600 ${labelFontPx}px "Inter Tight", "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(MONTH_SHORT[m], mx, my);

    const monthCells = byMonth[m];
    if (!monthCells.length) continue;
    const firstDow = monthCells[0][1];

    for (let i = 0; i < monthCells.length; i++) {
      const [, , prodMins, isFuture, isToday] = monthCells[i];
      const slot = firstDow + i;
      const cxIdx = slot % 7;
      const cyIdx = Math.floor(slot / 7);
      const x = mx + cxIdx * (cellSize + cellGap);
      const y = my + monthLabelH + cyIdx * (cellSize + cellGap);

      drawRoundedRect(ctx, x, y, cellSize, cellSize, cellRadius);
      if (isFuture) {
        ctx.fillStyle = snapshot.palette[0];
        ctx.globalAlpha = 0.42;
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = snapshot.palette[intensityLevel(prodMins)];
        ctx.fill();
      }

      if (isToday) {
        ctx.lineWidth = Math.max(1, cellSize * 0.12);
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
      }
    }
  }

  // Footer Legend: Active days + Less ■■■■■ More
  const legendY = gridY + gridHU * unitPx + Math.round(unitPx * 0.72);
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${metaFontPx}px "JetBrains Mono", Consolas, monospace`;
  ctx.fillStyle = '#B8B8B8';
  ctx.textAlign = 'left';
  ctx.fillText(`${snapshot.activeDays} active days`, originX, legendY);

  const sq = Math.max(3, Math.round(unitPx * 0.72));
  const sqGap = Math.max(1, Math.round(sq * 0.24));
  ctx.textAlign = 'right';
  const rightX = originX + blockW;
  ctx.fillText('More', rightX, legendY);
  const moreW = Math.round(ctx.measureText('More').width);
  let sx = rightX - moreW - Math.round(unitPx * 0.45) - sq;
  for (let lvl = 4; lvl >= 0; lvl--) {
    drawRoundedRect(ctx, sx, legendY - sq / 2, sq, sq, Math.max(1, sq * 0.2));
    ctx.fillStyle = snapshot.palette[lvl];
    ctx.fill();
    sx -= sq + sqGap;
  }
  ctx.fillStyle = '#B8B8B8';
  ctx.fillText('Less', sx + sq - Math.round(unitPx * 0.35), legendY);

  return canvas;
}

export function downloadDesktopWallpaperPng(canvas: HTMLCanvasElement, year: number): void {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `TIME-${year}-heatmap-desktop.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function buildCurrentDesktopSnapshot(): { summary: YearHeatmapSummary; snapshot: HeatmapSnapshot } {
  const summary = buildCurrentYearHeatmap();
  return { summary, snapshot: toHeatmapSnapshot(summary) };
}
