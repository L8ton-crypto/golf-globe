// Reads scripts/coord-report.json and writes safe corrections into
// src/data/courses.ts. Skips rows that fail any safety check:
//   - status != "OFF"
//   - overlap == 0 (name didn't match what OSM has)
//   - distM > 8000 (too far - probably wrong polygon)
//   - target coord collides with another patchable row (resort multi-course)
//
// Usage: node scripts/apply-coord-patches.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_FILE = path.join(__dirname, 'coord-report.json');
const COURSES_FILE = path.join(__dirname, '..', 'src', 'data', 'courses.ts');

const MAX_DIST_M = 8000;

const report = JSON.parse(fs.readFileSync(REPORT_FILE, 'utf8'));

// First pass: collect candidates
const candidates = report.filter(
  (r) =>
    r.status === 'OFF' &&
    r.overlap >= 1 &&
    r.distM <= MAX_DIST_M &&
    r.matchedName &&
    typeof r.newLat === 'number' &&
    typeof r.newLng === 'number'
);

// Second pass: drop rows whose target lat,lng collides with another candidate's target.
// (Resort relations like Bandon return the same centroid for every course on site.)
const targetCounts = new Map();
for (const c of candidates) {
  const key = `${c.newLat.toFixed(4)},${c.newLng.toFixed(4)}`;
  targetCounts.set(key, (targetCounts.get(key) || 0) + 1);
}

const safe = candidates.filter((c) => {
  const key = `${c.newLat.toFixed(4)},${c.newLng.toFixed(4)}`;
  return targetCounts.get(key) === 1;
});

const skipped = report.filter((r) => !safe.includes(r));

console.log(`Total in report: ${report.length}`);
console.log(`Patchable now:   ${safe.length}`);
console.log(`Skipped:         ${skipped.length}`);
console.log();
console.log('--- Skipped rows (need manual review) ---');
for (const r of skipped) {
  if (r.status === 'OK') continue;
  let reason = r.status;
  if (r.status === 'OFF' && r.overlap === 0) reason = 'no name overlap';
  if (r.status === 'OFF' && r.distM > MAX_DIST_M) reason = `too far (${r.distM}m)`;
  if (r.status === 'OFF' && safe.indexOf(r) === -1 && r.overlap >= 1 && r.distM <= MAX_DIST_M) {
    reason = 'target collision (multi-course resort)';
  }
  if (r.status === 'CLOSE_NO_NAME') reason = 'close but no name overlap';
  console.log(`  ${r.id.padEnd(28)} ${reason}`);
}

// Apply patches
let src = fs.readFileSync(COURSES_FILE, 'utf8');
let applied = 0;
for (const c of safe) {
  // Match "id: '<id>'", then anything (non-greedy), then the lat/lng lines, all in one block.
  const blockRe = new RegExp(
    `(id:\\s*'${c.id.replace(/[-\\^$*+?.()|[\\]{}]/g, '\\$&')}',[^]*?lat:\\s*)-?[\\d.]+(,\\s*\\r?\\n\\s*lng:\\s*)-?[\\d.]+`,
    'm'
  );
  const before = src;
  src = src.replace(blockRe, (full, p1, p2) => `${p1}${c.newLat.toFixed(4)}${p2}${c.newLng.toFixed(4)}`);
  if (src !== before) {
    applied++;
    console.log(`  patched ${c.id}: ${c.lat},${c.lng} → ${c.newLat.toFixed(4)},${c.newLng.toFixed(4)}`);
  } else {
    console.warn(`  WARN: failed to find block for ${c.id}`);
  }
}

fs.writeFileSync(COURSES_FILE, src);
console.log(`\nApplied ${applied} patches to ${COURSES_FILE}`);
