# summitview-data

Status data for [SummitView](https://summitview.app), refreshed by GitHub Actions.

- `vail/{breckenridge,keystone,vail,beavercreek}.json` (and `-snow.json`): the `FR.TerrainStatusFeed` object from each resort's public Terrain & Lift Status page, fetched in a headless browser every 10 minutes during the day (`.github/workflows/scrape-vail.yml`). Vail's bot protection blocks plain server requests from hosting providers, so SummitView reads these files instead.

Five pages per run, daytime only.
- `winterpark/winter-park.json`: what Winter Park's public Mountain Report page shows (lifts, trails, headline open counts, snow numbers), read from the finished page in a headless browser by `scrape-winterpark.mjs` in the same workflow. The page's vendor API and its key are never called directly. Data belongs to the resorts; always check the official pages before you go.
- `eat/osm-places.json`: restaurants, cafés and bars in Summit County from OpenStreetMap (Overpass API), refreshed daily (`.github/workflows/fetch-osm.yml`). © OpenStreetMap contributors, ODbL.
- `skimap/<slug>.json`: runs (pistes) and lifts of each ski area SummitView covers, from OpenStreetMap (Overpass API: everything inside the area's `landuse=winter_sports` outline), refreshed weekly by `fetch-skimap.mjs` (`.github/workflows/fetch-skimap.yml`). SummitView draws its lift & run map from these. © OpenStreetMap contributors, ODbL.
- `history/lift-days.json`: for each ski area, the most lifts and runs open at any check on each of the last 7 days (Mountain time), recorded by `record-lift-days.mjs` from summitview.app's own `/api/lifts` on every scraper loop. SummitView uses it to say how many lifts ran yesterday when a resort hasn't posted today's plan yet.
