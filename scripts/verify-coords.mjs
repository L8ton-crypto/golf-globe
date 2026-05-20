// One-off coord verifier: for every course in src/data/courses.ts, find the
// matching `leisure=golf_course` polygon in OSM and compare centroids.
// Outputs scripts/coord-report.json with diffs > 500m flagged.
//
// Usage: node scripts/verify-coords.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COURSES_FILE = path.join(__dirname, '..', 'src', 'data', 'courses.ts');
const REPORT_FILE = path.join(__dirname, 'coord-report.json');

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const TOLERANCE_M = 500;          // we patch anything off by more than this
const NEAR_BBOX_DEG = 0.1;        // initial search box: ~11km
const WIDE_BBOX_DEG = 0.4;        // fallback box: ~45km (in case the original coord was wildly off)
const REQUEST_DELAY_MS = 1500;    // courtesy delay between Overpass requests

// --------------------------------------------------------------------------
// Parse courses out of the .ts file with a regex (keeps the script standalone)
// --------------------------------------------------------------------------
const text = fs.readFileSync(COURSES_FILE, 'utf8');
const blockRe =
  /id:\s*'([^']+)',\s*\r?\n\s*name:\s*['"]([^'"]+)['"],\s*\r?\n\s*lat:\s*(-?[\d.]+),\s*\r?\n\s*lng:\s*(-?[\d.]+),/g;

const courses = [];
let m;
while ((m = blockRe.exec(text))) {
  courses.push({
    id: m[1],
    name: m[2],
    lat: parseFloat(m[3]),
    lng: parseFloat(m[4]),
  });
}
if (courses.length === 0) {
  console.error('No courses parsed — check the regex against courses.ts.');
  process.exit(1);
}
console.log(`Parsed ${courses.length} courses from ${COURSES_FILE}\n`);

// --------------------------------------------------------------------------
// Geometry helpers
// --------------------------------------------------------------------------
function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// --------------------------------------------------------------------------
// Name normalisation for fuzzy matching
// --------------------------------------------------------------------------
const STOP = new Set([
  'the', 'golf', 'club', 'course', 'country', 'links', 'national', 'resort',
  'old', 'new', 'east', 'west', 'north', 'south',
]);

function tokens(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t.length > 2 && !STOP.has(t));
}

function nameOverlap(a, b) {
  const ta = new Set(tokens(a));
  const tb = new Set(tokens(b));
  let overlap = 0;
  for (const t of ta) if (tb.has(t)) overlap++;
  return overlap;
}

// --------------------------------------------------------------------------
// Overpass query
// --------------------------------------------------------------------------
async function queryBox(lat, lng, deg) {
  const bbox = `${lat - deg},${lng - deg},${lat + deg},${lng + deg}`;
  const query = `[out:json][timeout:25];
( way["leisure"="golf_course"](${bbox});
  relation["leisure"="golf_course"](${bbox}); );
out center tags;`;
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'GolfGlobe/0.1 (coord verifier)',
    },
    body: new URLSearchParams({ data: query }).toString(),
  });
  if (!res.ok) {
    if (res.status === 429 || res.status === 504) {
      console.warn(`  Overpass busy (${res.status}), sleeping 30s then retrying once`);
      await new Promise((r) => setTimeout(r, 30000));
      return queryBox(lat, lng, deg);
    }
    throw new Error(`Overpass returned ${res.status}`);
  }
  const data = await res.json();
  return data.elements || [];
}

// --------------------------------------------------------------------------
// Best-match selection: prefer the candidate with the most name overlap.
// Tie-broken by distance. If no overlap, fall back to the nearest.
// --------------------------------------------------------------------------
function pickMatch(course, candidates) {
  const scored = candidates
    .filter((c) => c.center && typeof c.center.lat === 'number')
    .map((c) => {
      const name = c.tags?.name || '';
      const alt = c.tags?.alt_name || '';
      const overlap = Math.max(
        nameOverlap(course.name, name),
        nameOverlap(course.name, alt)
      );
      const dist = haversineM(course.lat, course.lng, c.center.lat, c.center.lon);
      return { c, overlap, dist, name, alt };
    });

  if (scored.length === 0) return null;

  // Prefer highest overlap, then closest.
  scored.sort((a, b) => {
    if (b.overlap !== a.overlap) return b.overlap - a.overlap;
    return a.dist - b.dist;
  });
  return scored[0];
}

// --------------------------------------------------------------------------
// Main loop
// --------------------------------------------------------------------------
async function main() {
  const report = [];
  for (let i = 0; i < courses.length; i++) {
    const course = courses[i];
    process.stdout.write(`[${i + 1}/${courses.length}] ${course.id.padEnd(28)} `);
    try {
      let candidates = await queryBox(course.lat, course.lng, NEAR_BBOX_DEG);
      let widened = false;
      if (candidates.length === 0) {
        widened = true;
        await new Promise((r) => setTimeout(r, REQUEST_DELAY_MS));
        candidates = await queryBox(course.lat, course.lng, WIDE_BBOX_DEG);
      }
      const match = pickMatch(course, candidates);
      if (!match) {
        report.push({ ...course, status: 'NO_MATCH', candidates: candidates.length });
        console.log(`NO_MATCH (no golf courses found)`);
      } else if (match.dist < TOLERANCE_M && match.overlap >= 1) {
        report.push({
          ...course,
          status: 'OK',
          distM: Math.round(match.dist),
          matchedName: match.name,
          overlap: match.overlap,
        });
        console.log(`OK ${Math.round(match.dist)}m → "${match.name}"`);
      } else if (match.overlap === 0 && match.dist < 1000) {
        // Probably the right course but OSM has it under a different name.
        report.push({
          ...course,
          status: 'CLOSE_NO_NAME',
          distM: Math.round(match.dist),
          matchedName: match.name,
        });
        console.log(`CLOSE_NO_NAME ${Math.round(match.dist)}m → "${match.name}" (name didn't match)`);
      } else {
        report.push({
          ...course,
          status: 'OFF',
          distM: Math.round(match.dist),
          matchedName: match.name,
          newLat: match.c.center.lat,
          newLng: match.c.center.lon,
          overlap: match.overlap,
          widened,
        });
        console.log(
          `OFF ${Math.round(match.dist)}m → "${match.name}" @ ${match.c.center.lat.toFixed(4)},${match.c.center.lon.toFixed(4)}${widened ? ' (wide search)' : ''}`
        );
      }
    } catch (err) {
      report.push({ ...course, status: 'ERROR', error: String(err) });
      console.log(`ERROR ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, REQUEST_DELAY_MS));
  }

  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2));

  const counts = report.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});
  console.log(`\nSummary: ${JSON.stringify(counts)}`);
  console.log(`Report written to ${REPORT_FILE}`);

  const off = report.filter((r) => r.status === 'OFF');
  if (off.length) {
    console.log(`\n${off.length} courses to patch:`);
    for (const o of off) {
      console.log(`  ${o.id}  was ${o.lat},${o.lng}  →  ${o.newLat.toFixed(4)},${o.newLng.toFixed(4)}  (${o.distM}m, matched "${o.matchedName}")`);
    }
  }
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
