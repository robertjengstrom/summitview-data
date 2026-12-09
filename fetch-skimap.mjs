// Saves the runs (pistes) and lifts of each ski area SummitView covers from
// OpenStreetMap (Overpass API), so the site can draw a map of lifts and runs.
// Data © OpenStreetMap contributors, ODbL. Refreshed weekly: the mountains don't move.
import { mkdir, writeFile } from 'node:fs/promises';

// slug (as on summitview.app), a point at the base area, and the OSM name of its winter_sports area
const AREAS = [
  { slug: 'breckenridge', lat: 39.4800, lng: -106.0670, name: 'Breckenridge' },
  { slug: 'keystone', lat: 39.6050, lng: -105.9440, name: 'Keystone' },
  { slug: 'copper-mountain', lat: 39.5010, lng: -106.1520, name: 'Copper' },
  { slug: 'arapahoe-basin', lat: 39.6420, lng: -105.8720, name: 'Arapahoe' },
  { slug: 'loveland', lat: 39.6800, lng: -105.8980, name: 'Loveland' },
  { slug: 'vail', lat: 39.6300, lng: -106.3700, name: 'Vail' },
  { slug: 'beaver-creek', lat: 39.6000, lng: -106.5200, name: 'Beaver Creek' },
  { slug: 'winter-park', lat: 39.8800, lng: -105.7700, name: 'Winter Park|Mary Jane' },
  { slug: 'eldora', lat: 39.9380, lng: -105.5830, name: 'Eldora' },
  { slug: 'steamboat', lat: 40.4570, lng: -106.8000, name: 'Steamboat' },
  { slug: 'monarch-mountain', lat: 38.5120, lng: -106.3320, name: 'Monarch' },
  { slug: 'ski-cooper', lat: 39.3600, lng: -106.3010, name: 'Cooper' },
];

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function query({ lat, lng, name }, named) {
  const filter = named ? `["name"~"${name}",i]` : '';
  return `[out:json][timeout:120];
wr["landuse"="winter_sports"]${filter}(around:3000,${lat},${lng});
map_to_area->.ski;
(
  way["piste:type"="downhill"](area.ski);
  way["aerialway"](area.ski);
);
out tags geom;`;
}

async function overpass(q) {
  let last;
  for (const ep of ENDPOINTS) {
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'summitview-data (github.com/robertjengstrom/summitview-data)' },
        body: 'data=' + encodeURIComponent(q),
        signal: AbortSignal.timeout(100_000),
      });
      const text = await res.text();
      if (!res.ok || !text.startsWith('{')) throw new Error(`HTTP ${res.status}`);
      return { ep, json: JSON.parse(text) };
    } catch (err) {
      last = err;
      console.error(`${ep}: ${err.message}`);
    }
  }
  throw last;
}

const r5 = (n) => Math.round(n * 1e5) / 1e5;
const AERIAL_SKIP = new Set(['station', 'pylon', 'goods', 'zip_line']);

function shrink(elements) {
  const runs = [];
  const lifts = [];
  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2) continue;
    const t = el.tags ?? {};
    const line = el.geometry.map((g) => [r5(g.lat), r5(g.lon)]);
    if (t.aerialway && !AERIAL_SKIP.has(t.aerialway)) {
      lifts.push({ id: el.id, name: t.name ?? null, type: t.aerialway, line });
    } else if (t['piste:type'] === 'downhill') {
      const closed = line.length > 3 && line[0][0] === line.at(-1)[0] && line[0][1] === line.at(-1)[1];
      runs.push({ id: el.id, name: t['piste:name'] ?? t.name ?? null, difficulty: t['piste:difficulty'] ?? null, area: closed || t.area === 'yes', line });
    }
  }
  return { runs, lifts };
}

async function fetchArea(area) {
  let { ep, json } = await overpass(query(area, true));
  let data = shrink(json.elements ?? []);
  if (data.lifts.length === 0) {
    ({ ep, json } = await overpass(query(area, false)));
    data = shrink(json.elements ?? []);
  }
  if (data.lifts.length === 0) throw new Error('no lifts found');
  await writeFile(
    `skimap/${area.slug}.json`,
    JSON.stringify({ slug: area.slug, source: ep, fetchedAt: new Date().toISOString(), license: 'ODbL, © OpenStreetMap contributors', ...data }) + '\n'
  );
  console.log(`${area.slug}: ${data.lifts.length} lifts, ${data.runs.length} runs`);
}

await mkdir('skimap', { recursive: true });
// The public Overpass servers are often busy: a second pass retries what failed.
let todo = AREAS;
for (let pass = 1; pass <= 2 && todo.length; pass++) {
  const failed = [];
  for (const area of todo) {
    try {
      await fetchArea(area);
    } catch (err) {
      failed.push(area);
      console.error(`${area.slug} failed (pass ${pass}): ${err.message}`);
    }
    await new Promise((r) => setTimeout(r, 5000)); // be gentle with the public Overpass servers
  }
  todo = failed;
  if (todo.length && pass === 1) await new Promise((r) => setTimeout(r, 60_000));
}
// Keep last week's file for an area that failed; fail the run only if nothing worked.
process.exit(todo.length === AREAS.length ? 1 : 0);
