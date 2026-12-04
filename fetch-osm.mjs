// Saves restaurants, cafés and bars in Summit County from OpenStreetMap
// (Overpass API) for SummitView. Data © OpenStreetMap contributors, ODbL.
import { mkdir, writeFile } from 'node:fs/promises';

const BBOX = '39.4,-106.2,39.66,-105.86';
const QUERY = `[out:json][timeout:60];
nwr["amenity"~"^(restaurant|cafe|bar|pub|fast_food|ice_cream)$"]["name"](${BBOX});
out center tags;`;
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

for (let attempt = 0; attempt < 2; attempt++) {
  for (const ep of ENDPOINTS) {
    try {
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'summitview-data (github.com/robertjengstrom/summitview-data)' },
        body: 'data=' + encodeURIComponent(QUERY),
      });
      const text = await res.text();
      if (!res.ok || !text.startsWith('{')) throw new Error(`HTTP ${res.status}`);
      const json = JSON.parse(text);
      if (!json.elements?.length) throw new Error('no elements');
      await mkdir('eat', { recursive: true });
      await writeFile('eat/osm-places.json', JSON.stringify({ source: ep, fetchedAt: new Date().toISOString(), license: 'ODbL, © OpenStreetMap contributors', elements: json.elements }) + '\n');
      console.log(`saved ${json.elements.length} places from ${ep}`);
      process.exit(0);
    } catch (err) {
      console.error(`${ep}: ${err.message}`);
    }
  }
  await new Promise((r) => setTimeout(r, 30_000));
}
process.exit(1);
