// Fetches Vail Resorts' public "Terrain & Lift Status" pages in a real browser
// and saves the page's own FR.TerrainStatusFeed JSON. SummitView reads these
// files because Vail's bot protection blocks plain server-side requests.
//
// Polite by design: 4 pages, every 10 minutes, during daytime hours only.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const RESORTS = {
  breckenridge: 'https://www.breckenridge.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx',
  keystone: 'https://www.keystoneresort.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx',
  vail: 'https://www.vail.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx',
  beavercreek: 'https://www.beavercreek.com/the-mountain/mountain-conditions/terrain-and-lift-status.aspx',
};

const browser = await chromium.launch();
const context = await browser.newContext({
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  locale: 'en-US',
  timezoneId: 'America/Denver',
});
await mkdir('vail', { recursive: true });

let failures = 0;
for (const [key, url] of Object.entries(RESORTS)) {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForFunction(() => window.FR && window.FR.TerrainStatusFeed && window.FR.TerrainStatusFeed.Lifts, null, { timeout: 45_000 });
    const feed = await page.evaluate(() => JSON.parse(JSON.stringify(window.FR.TerrainStatusFeed)));
    const open = feed.Lifts.filter((l) => String(l.Status).toLowerCase() === 'open' || l.Status === 1).length;
    await writeFile(`vail/${key}.json`, JSON.stringify({ resort: key, url, scrapedAt: new Date().toISOString(), feed }) + '\n');
    console.log(`${key}: ${open}/${feed.Lifts.length} lifts open`);
  } catch (err) {
    failures++;
    console.error(`${key}: failed: ${err.message}`);
  } finally {
    await page.close();
  }
}
// Snow reports (new snow, base, season total) live on a separate page as FR.snowReportData.
// They change a few times a day; the workflow sets FORCE_SNOW about once an hour.
const SNOW = {
  breckenridge: 'https://www.breckenridge.com/the-mountain/mountain-conditions/snow-and-weather-report.aspx',
  keystone: 'https://www.keystoneresort.com/the-mountain/mountain-conditions/snow-and-weather-report.aspx',
  vail: 'https://www.vail.com/the-mountain/mountain-conditions/snow-and-weather-report.aspx',
  beavercreek: 'https://www.beavercreek.com/the-mountain/mountain-conditions/snow-and-weather-report.aspx',
};
if (process.env.FORCE_SNOW) {
  for (const [key, url] of Object.entries(SNOW)) {
    const page = await context.newPage();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForFunction(() => window.FR && window.FR.snowReportData, null, { timeout: 45_000 });
      const snow = await page.evaluate(() => JSON.parse(JSON.stringify(window.FR.snowReportData)));
      await writeFile(`vail/${key}-snow.json`, JSON.stringify({ resort: key, url, scrapedAt: new Date().toISOString(), snow }) + '\n');
      console.log(`${key} snow: 24h ${snow.TwentyFourHourSnowfall?.Inches}" base ${snow.BaseDepth?.Inches}"`);
    } catch (err) {
      console.error(`${key} snow: failed: ${err.message}`);
    } finally {
      await page.close();
    }
  }
}
await browser.close();
// Exit non-zero only if everything failed, so one resort's hiccup doesn't hide the other's update.
process.exit(failures === Object.keys(RESORTS).length ? 1 : 0);
