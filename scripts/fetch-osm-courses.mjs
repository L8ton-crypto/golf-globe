// Global OSM golf-course importer.
// Pulls every `leisure=golf_course` worldwide, chunked by region to keep each
// Overpass query under the public-server timeout. Writes the merged result
// to src/data/discovered-courses.json.
//
// Usage: node scripts/fetch-osm-courses.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, '..', 'public', 'discovered-courses.json');

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const DELAY_MS = 2500;

// Bounding boxes covering all land masses. Each is south,west,north,east.
const REGIONS = [
  ['british-isles',        '49,-11,61,2'],
  ['iberian',              '35,-10,44,5'],
  ['western-europe',       '42,-2,52,15'],
  ['central-europe',       '42,15,55,30'],
  ['eastern-europe',       '40,28,55,45'],
  ['nordic',               '55,4,72,32'],
  ['baltics',              '53,20,60,30'],
  ['russia-west',          '40,30,72,60'],
  ['russia-east',          '40,60,72,180'],
  ['turkey-caucasus',      '35,25,45,55'],
  ['middle-east',          '12,30,42,60'],
  ['gulf',                 '18,45,32,60'],
  ['india-pakistan',       '5,65,38,90'],
  ['east-asia',            '18,90,55,150'],
  ['japan',                '30,128,46,150'],
  ['se-asia',              '-11,90,30,150'],
  ['australia-east',       '-45,142,-9,155'],
  ['australia-west',       '-45,110,-9,142'],
  ['new-zealand',          '-48,165,-33,180'],
  ['pacific',              '-25,155,25,180'],
  ['hawaii',               '18,-162,23,-154'],
  ['alaska',               '50,-170,72,-130'],
  ['canada-west',          '40,-141,72,-100'],
  ['canada-east',          '40,-100,72,-50'],
  ['us-pacific',           '32,-125,49,-115'],
  ['us-mountain',          '31,-115,49,-100'],
  ['us-midwest',           '31,-100,49,-83'],
  ['us-northeast',         '36,-83,49,-66'],
  ['us-southeast',         '24,-87,36,-75'],
  ['us-deep-south',        '24,-95,36,-83'],
  ['mexico-central',       '7,-118,33,-77'],
  ['caribbean',            '10,-85,28,-60'],
  ['south-america-north',  '-15,-82,13,-34'],
  ['south-america-south',  '-56,-78,-15,-34'],
  ['north-africa',         '15,-20,38,40'],
  ['west-africa',          '-10,-20,15,15'],
  ['central-africa',       '-15,8,5,35'],
  ['east-africa',          '-15,28,15,52'],
  ['southern-africa',      '-35,15,-15,42'],
];

function buildQuery(bbox) {
  return `[out:json][timeout:90];
( way["leisure"="golf_course"](${bbox});
  relation["leisure"="golf_course"](${bbox}); );
out center tags;`;
}

async function queryRegion(name, bbox, attempt = 1) {
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'User-Agent': 'GolfGlobe/0.1 (global importer)',
    },
    body: new URLSearchParams({ data: buildQuery(bbox) }).toString(),
  });
  if (!res.ok) {
    if ((res.status === 429 || res.status === 504 || res.status === 502) && attempt < 4) {
      const wait = 30000 * attempt;
      console.warn(`  [${name}] HTTP ${res.status}, sleeping ${wait / 1000}s before retry ${attempt + 1}`);
      await new Promise((r) => setTimeout(r, wait));
      return queryRegion(name, bbox, attempt + 1);
    }
    throw new Error(`Overpass returned ${res.status} for ${name}`);
  }
  const data = await res.json();
  return data.elements || [];
}

function classifyType(tags = {}) {
  // OSM doesn't have a single "course type" tag - infer crudely from natural surroundings.
  // We'll default to parkland and let the user discover via panel.
  const name = (tags.name || '').toLowerCase();
  if (name.includes('links')) return 'links';
  if (name.includes('desert')) return 'desert';
  if (name.includes('mountain')) return 'parkland';
  if (name.includes('resort')) return 'resort';
  return 'parkland';
}

function buildRow(el) {
  if (!el.center || typeof el.center.lat !== 'number') return null;
  const t = el.tags || {};
  if (!t.name) return null; // skip unnamed - too many noise polygons
  return {
    id: `osm-${el.type[0]}${el.id}`,
    name: t.name,
    lat: +el.center.lat.toFixed(5),
    lng: +el.center.lon.toFixed(5),
    type: classifyType(t),
    holes: t['golf:course'] === '9_hole' ? 9 : t['golf:course'] === '27_hole' ? 27 : 18,
    par: t['golf:par'] ? parseInt(t['golf:par'], 10) : null,
    operator: t.operator || null,
    website: t.website || null,
    addrCity: t['addr:city'] || null,
    addrCountry: t['addr:country'] || null,
    wikidata: t.wikidata || null,
  };
}

async function main() {
  const seen = new Map(); // id -> row, dedupe across overlapping boxes
  const stats = {};

  for (const [name, bbox] of REGIONS) {
    process.stdout.write(`[${name.padEnd(22)}] querying... `);
    try {
      const elements = await queryRegion(name, bbox);
      let added = 0;
      for (const el of elements) {
        const row = buildRow(el);
        if (!row) continue;
        if (!seen.has(row.id)) {
          seen.set(row.id, row);
          added++;
        }
      }
      stats[name] = added;
      console.log(`${elements.length} elements, ${added} new courses (total ${seen.size})`);
    } catch (err) {
      stats[name] = `ERROR: ${err.message}`;
      console.log(`FAILED ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, DELAY_MS));
  }

  const rows = Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
  fs.writeFileSync(OUT_FILE, JSON.stringify(rows, null, 0));
  const sizeMB = (fs.statSync(OUT_FILE).size / 1024 / 1024).toFixed(2);
  console.log(`\nWrote ${rows.length} courses to ${OUT_FILE} (${sizeMB} MB)`);

  // Per-region summary
  console.log('\nRegion totals:');
  for (const [region, count] of Object.entries(stats)) {
    console.log(`  ${region.padEnd(22)} ${count}`);
  }
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
