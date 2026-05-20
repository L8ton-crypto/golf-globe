const Q = (bbox, namePart) => `[out:json][timeout:60];
( way["leisure"="golf_course"]["name"~"${namePart}",i](${bbox});
  relation["leisure"="golf_course"]["name"~"${namePart}",i](${bbox}); );
out center tags;`;

const TARGETS = [
  ['sand-hills',     '41,-103,43,-100',    'Sand Hills'],
  ['yas-links',      '24,54,25,55',        'Yas'],
  ['mission-hills',  '22,113,23,115',      'Mission Hills'],
  ['bandon-resort',  '43,-125,43.5,-124',  'Pacific|Bandon|Macdonald|Sheep'],
  ['royal-st-georges','51,1,52,2',         'Royal St'],
];

for (const [id, bbox, name] of TARGETS) {
  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'GolfGlobe/0.1 (manual lookup)',
      },
      body: new URLSearchParams({ data: Q(bbox, name) }).toString(),
    });
    if (!res.ok) {
      console.log(`\n=== ${id} === HTTP ${res.status}`);
      continue;
    }
    const data = await res.json();
    console.log(`\n=== ${id} (search "${name}") ===`);
    for (const el of data.elements || []) {
      if (!el.center) continue;
      console.log(`  ${el.tags?.name || '(no name)'} | alt="${el.tags?.alt_name || ''}" @ ${el.center.lat.toFixed(4)},${el.center.lon.toFixed(4)}`);
    }
  } catch (e) {
    console.log(`${id} ERROR: ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 2000));
}
