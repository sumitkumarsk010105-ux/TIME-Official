import fs from 'node:fs';
import path from 'node:path';

const AUDIT_DIR = path.resolve('c:/Circular tracker/ux-audit');
const BASE_DIR = path.join(AUDIT_DIR, 'screenshots', 'baseline');
const AFTER_DIR = path.join(AUDIT_DIR, 'screenshots', 'after');

const protectedFiles = fs.readdirSync(BASE_DIR).filter((f) => f.startsWith('protected-') && f.endsWith('.png')).sort();

const baseMetrics = JSON.parse(fs.readFileSync(path.join(AUDIT_DIR, 'metrics-baseline.json'), 'utf8'));
const afterMetrics = JSON.parse(fs.readFileSync(path.join(AUDIT_DIR, 'metrics-after.json'), 'utf8'));

console.log('=== PROTECTED MOBILE & TABLET BYTE-LEVEL DIFF ===');
let regressions = 0;
for (const file of protectedFiles) {
  const bPath = path.join(BASE_DIR, file);
  const aPath = path.join(AFTER_DIR, file);
  if (!fs.existsSync(aPath)) {
    console.log(`MISSING: ${file}`);
    regressions++;
    continue;
  }
  const bBuf = fs.readFileSync(bPath);
  const aBuf = fs.readFileSync(aPath);
  const identical = bBuf.equals(aBuf);
  console.log(`${identical ? 'PASS (100% IDENTICAL)' : 'DIFF DETECTED'} | ${file} | base=${bBuf.length}B after=${aBuf.length}B`);
  if (!identical) regressions++;
}

console.log('\n=== PROTECTED VIEWPORT METRIC DIFF ===');
for (const vp of Object.keys(baseMetrics.protected)) {
  for (const view of ['habits', 'analytics']) {
    const b = baseMetrics.protected[vp][view];
    const a = afterMetrics.protected[vp][view];
    const changed = [];
    for (const k of ['headerH', 'headerW', 'mainW', 'mainH', 'scrollW', 'scrollH', 'overflowX', 'cardCount', 'trendsSlotCount', 'trendsTrackW']) {
      if (b[k] !== a[k]) changed.push(`${k}: ${b[k]} -> ${a[k]}`);
    }
    console.log(`${changed.length === 0 ? 'PASS' : 'DIFF'} | ${vp} ${view} ${changed.join(', ')}`);
    if (changed.length > 0) regressions++;
  }
}

console.log('\n=== DESKTOP BEFORE vs AFTER METRICS ===');
for (const vp of Object.keys(baseMetrics.desktop)) {
  console.log(`\n-- ${vp} --`);
  for (const view of ['habits', 'diary', 'focus', 'analytics7d', 'analytics24h', 'analytics30d']) {
    const b = baseMetrics.desktop[vp][view];
    const a = afterMetrics.desktop[vp][view];
    if (!b || !a) continue;
    const dScroll = a.scrollH - b.scrollH;
    const dPct = b.scrollH ? ((dScroll / b.scrollH) * 100).toFixed(1) : '0.0';
    console.log(
      `  ${view.padEnd(13)} | scrollH: ${b.scrollH} -> ${a.scrollH} (${dScroll >= 0 ? '+' : ''}${dScroll}px, ${dPct}%) | hdrW: ${b.headerW}->${a.headerW} | overflowX: ${a.overflowX} | foldRatio: ${b.aboveFoldRatio}->${a.aboveFoldRatio}` +
      (view.startsWith('analytics') ? ` | blocks:${b.trendsTotalBlocks}->${a.trendsTotalBlocks} slots:${b.trendsSlotCount}->${a.trendsSlotCount} trackW:${b.trendsTrackW}->${a.trendsTrackW}` : '')
    );
  }
}

console.log(`\nTOTAL PROTECTED REGRESSIONS: ${regressions}`);
process.exit(regressions > 0 ? 1 : 0);
