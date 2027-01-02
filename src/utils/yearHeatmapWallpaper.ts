import { loadDayActivities, getTodayDateString } from './timelogStorage';
import { getTrustedNow } from './trustedTime';
import type { Activity } from '../types/timelog';

export const WALLPAPER_PREFS_KEY = 'time_lockscreen_wallpaper_v1';

export interface LockScreenWallpaperPrefs {
  autoUpdate: boolean;
  lastUpdatedAt: number | null;
  lastYear: number | null;
  lastFingerprint: string | null;
}

export interface YearHeatmapSummary {
  year: number;
  isLeapYear: boolean;
  totalDays: number;
  dayOfYear: number;
  progressPct: number;
  activeDays: number;
  totalProdMinutes: number;
  fingerprint: string;
  cells: Array<{
    date: string;
    month: number; // 0..11
    dayOfWeek: number; // 0=Sun..6=Sat
    prodMins: number;
    totalMins: number;
    isFuture: boolean;
    isToday: boolean;
  }>;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function loadWallpaperPrefs(): LockScreenWallpaperPrefs {
  if (typeof window === 'undefined') {
    return { autoUpdate: false, lastUpdatedAt: null, lastYear: null, lastFingerprint: null };
  }
  try {
    const raw = window.localStorage.getItem(WALLPAPER_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LockScreenWallpaperPrefs>;
      return {
        autoUpdate: parsed.autoUpdate === true,
        lastUpdatedAt: typeof parsed.lastUpdatedAt === 'number' ? parsed.lastUpdatedAt : null,
        lastYear: typeof parsed.lastYear === 'number' ? parsed.lastYear : null,
        lastFingerprint: typeof parsed.lastFingerprint === 'string' ? parsed.lastFingerprint : null,
      };
    }
  } catch {
    // ignore corrupt prefs
  }
  return { autoUpdate: false, lastUpdatedAt: null, lastYear: null, lastFingerprint: null };
}

export function saveWallpaperPrefs(next: LockScreenWallpaperPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WALLPAPER_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Computes the complete current calendar year (Jan 1 - Dec 31, 365 or 366 days)
 * using the exact same activity source and intensity calculation as ConsistencyHeatmap.
 */
export function buildCurrentYearHeatmap(
  overrideDate?: string,
  overrideActivities?: Activity[],
  todayStr = getTodayDateString()
): YearHeatmapSummary {
  const [todayYear] = todayStr.split('-').map(Number);
  const year = todayYear || getTrustedNow().getFullYear();
  const leap = isLeapYear(year);
  const totalDays = leap ? 366 : 365;

  const cells: YearHeatmapSummary['cells'] = [];
  let dayOfYear = 0;
  let activeDays = 0;
  let totalProdMinutes = 0;
  let hashAcc = 0;

  const d = new Date(year, 0, 1, 12, 0, 0);
  for (let i = 0; i < totalDays; i++) {
    const iso = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
    const isFuture = iso > todayStr;
    const isToday = iso === todayStr;

    let prodMins = 0;
    let totalMins = 0;
    if (!isFuture) {
      dayOfYear = i + 1;
      const dayActs =
        overrideDate && overrideActivities && iso === overrideDate
          ? overrideActivities
          : loadDayActivities(iso);
      for (let j = 0; j < dayActs.length; j++) {
        const a = dayActs[j];
        const minutes = Math.max(0, (a.endMinute || 0) - (a.startMinute || 0));
        totalMins += minutes;
        if (a.category === 'prod') prodMins += minutes;
      }
      if (prodMins > 0) activeDays++;
      totalProdMinutes += prodMins;
      hashAcc = (hashAcc * 31 + prodMins + (i + 1)) % 1000000007;
    }

    cells.push({
      date: iso,
      month: d.getMonth(),
      dayOfWeek: d.getDay(),
      prodMins,
      totalMins,
      isFuture,
      isToday,
    });
    d.setDate(d.getDate() + 1);
  }

  const progressPct = Math.min(100, Math.round((dayOfYear / totalDays) * 100));
  const fingerprint = `black-v2:${year}:${todayStr}:${activeDays}:${totalProdMinutes}:${hashAcc}`;

  return {
    year,
    isLeapYear: leap,
    totalDays,
    dayOfYear,
    progressPct,
    activeDays,
    totalProdMinutes,
    fingerprint,
    cells,
  };
}

function readThemePalette() {
  const style = getComputedStyle(document.documentElement);
  const green = (level: number, fallback: string) =>
    style.getPropertyValue(`--heatmap-${level}`).trim() || fallback;
  return {
    bg: '#000000',
    inkPrimary: '#FFFFFF',
    inkSecondary: '#D4D4D4',
    heat: ['#606060', green(1, '#C3DDD2'), green(2, '#8BBFA8'),
      green(3, '#5B9E82'), green(4, '#36795D')],
  };
}

export function intensityLevel(prodMins: number): number {
  if (prodMins <= 0) return 0;
  if (prodMins < 60) return 1;
  if (prodMins < 180) return 2;
  if (prodMins < 360) return 3;
  return 4;
}

function getTargetWallpaperDimensions(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1080, height: 2400 };
  const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
  const sw = Math.min(window.screen.width || 390, window.screen.height || 844);
  const sh = Math.max(window.screen.width || 390, window.screen.height || 844);
  const aspect = Math.max(1.75, Math.min(2.35, sh / Math.max(1, sw)));
  const width = Math.max(1080, Math.min(1440, Math.round(sw * dpr)));
  const height = Math.round(width * aspect);
  return { width, height };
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
 * The foreground image and Android refresh templates share the same safe area.
 */
interface WallpaperDrawing {
  cells: Array<[number, number, number, boolean]>;
  palette?: number[];
  layout?: number[];
}

export function renderYearHeatmapWallpaperCanvas(
  summary: YearHeatmapSummary,
  dimensions?: { width: number; height: number },
  drawing?: WallpaperDrawing
): HTMLCanvasElement {
  const { width, height } = dimensions || getTargetWallpaperDimensions();
  const palette = readThemePalette();

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Clean minimalist TIME background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  // Fit all four rows between the native clock/date and the unlock controls.
  const safeTop = Math.ceil(height * 0.37);
  const safeBottom = Math.floor(height * 0.83);
  const headerH = Math.round(width * 0.096);
  const legendH = Math.round(width * 0.055);
  const monthsPerRow = 3;
  const monthRows = 4;
  const innerW = Math.round(width * 0.89);
  const monthGapX = Math.round(width * 0.05);
  const monthBlockW = Math.floor((innerW - 2 * monthGapX) / monthsPerRow);
  const monthLabelH = Math.round(width * 0.036);
  const monthGapY = Math.round(width * 0.018);
  const cellGap = Math.round(width * 0.004);
  const availableH = safeBottom - safeTop - headerH - legendH;
  // Android's cached renderer uses square cells. Spread columns independently on shorter screens.
  const rowH = (availableH - (monthRows - 1) * monthGapY) / monthRows;
  const cellSize = Math.floor(Math.min(
    (rowH - monthLabelH - 5 * cellGap) / 6,
    (monthBlockW - 6 * cellGap) / 7
  ));
  const columnStep = (monthBlockW - cellSize) / 6;
  const monthBlockH = monthLabelH + cellSize * 6 + cellGap * 5;
  const gridH = monthRows * monthBlockH + (monthRows - 1) * monthGapY;
  const contentX = Math.round((width - innerW) / 2);
  const headerY = safeTop + Math.floor((availableH - gridH) / 2);

  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.inkPrimary;
  ctx.font = `700 ${Math.round(width * 0.055)}px "Instrument Serif", Georgia, serif`;
  ctx.textAlign = 'left';
  ctx.fillText(String(summary.year), contentX, headerY);

  ctx.fillStyle = palette.inkSecondary;
  ctx.font = `600 ${Math.round(width * 0.029)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'right';
  if (!drawing) ctx.fillText(
    `DAY ${summary.dayOfYear}/${summary.totalDays}  ·  ${summary.progressPct}%`,
    contentX + innerW,
    headerY + Math.round(width * 0.015)
  );

  // Subtle progress bar under header
  const barY = headerY + Math.round(width * 0.07);
  const barH = Math.max(4, Math.round(width * 0.006));
  drawRoundedRect(ctx, contentX, barY, innerW, barH, barH);
  ctx.fillStyle = palette.heat[0];
  ctx.fill();
  const fillW = Math.max(0, Math.round((innerW * summary.progressPct) / 100));
  if (!drawing && fillW > 0) {
    drawRoundedRect(ctx, contentX, barY, Math.max(barH, fillW), barH, barH);
    ctx.fillStyle = palette.heat[4];
    ctx.fill();
  }

  // Group cells by month
  const byMonth: YearHeatmapSummary['cells'][] = Array.from({ length: 12 }, () => []);
  for (const c of summary.cells) {
    byMonth[c.month].push(c);
  }

  // Draw 12 mini-months (3 cols x 4 rows)
  const gridStartY = headerY + headerH;
  const cellRadius = Math.max(2, Math.round(cellSize * 0.22));
  ctx.textAlign = 'left';

  for (let m = 0; m < 12; m++) {
    const col = m % monthsPerRow;
    const row = Math.floor(m / monthsPerRow);
    const mx = contentX + col * (monthBlockW + monthGapX);
    const my = gridStartY + row * (monthBlockH + monthGapY);

    ctx.fillStyle = palette.inkSecondary;
    ctx.font = `600 ${Math.round(width * 0.03)}px "Inter Tight", system-ui, sans-serif`;
    ctx.fillText(MONTH_SHORT[m], mx, my);

    const monthCells = byMonth[m];
    if (monthCells.length === 0) continue;

    const firstDow = monthCells[0].dayOfWeek;
    for (let i = 0; i < monthCells.length; i++) {
      const cell = monthCells[i];
      const slot = firstDow + i;
      const cxIdx = slot % 7;
      const cyIdx = Math.floor(slot / 7);
      const x = mx + Math.round(cxIdx * columnStep);
      const y = my + monthLabelH + cyIdx * (cellSize + cellGap);

      if (drawing) {
        drawing.cells.push([x, y, intensityLevel(cell.prodMins), cell.prodMins > 0]);
        continue;
      }
      drawRoundedRect(ctx, x, y, cellSize, cellSize, cellRadius);
      if (cell.isFuture) {
        ctx.fillStyle = palette.heat[0];
        ctx.globalAlpha = 0.45;
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = palette.heat[intensityLevel(cell.prodMins)];
        ctx.fill();
      }

      if (cell.isToday) {
        ctx.lineWidth = Math.max(1.5, Math.round(cellSize * 0.1));
        ctx.strokeStyle = palette.inkPrimary;
        ctx.stroke();
      }
    }
  }

  // Footer Legend: Active days + Less ■■■■■ More
  const legendY = gridStartY + gridH + Math.round(legendH * 0.42);
  ctx.textBaseline = 'middle';
  ctx.font = `500 ${Math.round(width * 0.026)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = palette.inkSecondary;
  ctx.textAlign = 'left';
  if (!drawing) ctx.fillText(`${summary.activeDays} active days`, contentX, legendY);

  const sqSize = Math.round(width * 0.023);
  const sqGap = Math.max(3, Math.round(sqSize * 0.25));
  const legendRightX = contentX + innerW;
  ctx.textAlign = 'right';
  ctx.fillText('More', legendRightX, legendY);
  const moreW = Math.round(ctx.measureText('More').width);
  let sx = legendRightX - moreW - Math.round(width * 0.015) - sqSize;
  for (let lvl = 4; lvl >= 0; lvl--) {
    drawRoundedRect(ctx, sx, legendY - sqSize / 2, sqSize, sqSize, 3);
    ctx.fillStyle = palette.heat[lvl];
    ctx.fill();
    sx -= sqSize + sqGap;
  }
  ctx.fillStyle = palette.inkSecondary;
  ctx.fillText('Less', sx + sqSize - Math.round(width * 0.012), legendY);

  if (drawing) {
    drawing.layout = [contentX, innerW, headerY + Math.round(width * 0.015), barY, barH, cellSize, cellRadius, legendY];
    const swatch = document.createElement('canvas');
    swatch.width = swatch.height = 1;
    const pixel = swatch.getContext('2d')!;
    drawing.palette = [...palette.heat, palette.inkPrimary, palette.inkSecondary].map(color => {
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = color;
      pixel.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
      return (a << 24) | (r << 16) | (g << 8) | b;
    });
  }

  return canvas;
}

export function canvasToPngDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/png');
}

export function downloadWallpaperPng(canvas: HTMLCanvasElement, year: number): void {
  const url = canvasToPngDataUrl(canvas);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TIME-${year}-heatmap-lockscreen.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Cache the same drawing geometry and colors for Android's closed-app scheduler. */
export function buildWallpaperSchedule(year: number): string {
  return JSON.stringify([year, year + 1].map(value => {
    const drawing: WallpaperDrawing = { cells: [] };
    const summary = buildCurrentYearHeatmap(undefined, undefined, `${value}-12-31`);
    const canvas = renderYearHeatmapWallpaperCanvas(summary, undefined, drawing);
    return { year: value, image: canvas.toDataURL('image/png').split(',')[1], ...drawing };
  }));
}
