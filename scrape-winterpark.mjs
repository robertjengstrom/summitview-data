// Reads Winter Park's public Mountain Report page in a real browser and saves what
// the page shows: lifts, trails, the headline open counts and the snow numbers.
// The page draws this with a script from its vendor; we only read the finished page
// (no API keys or tokens of our own), the same way a visitor's browser does.
//
// Polite by design: 1 page, every 10 minutes, during daytime hours only.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const URL = 'https://www.winterparkresort.com/the-mountain/mountain-report';

const browser = await chromium.launch();
const context = await browser.newContext({
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  locale: 'en-US',
  timezoneId: 'America/Denver',
});
await mkdir('winterpark', { recursive: true });

let ok = false;
const page = await context.newPage();
try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForSelector('#root [class*="Lift_lift__"]', { timeout: 45_000 });
  await page.waitForSelector('#root [class*="TrailWidget_trail__"]', { timeout: 15_000 });
  const report = await page.evaluate(() => {
    const root = document.getElementById('root');
    const text = (el, sel) => (sel ? el.querySelector(sel) : el)?.textContent?.replace(/\s+/g, ' ').trim() || null;
    const areaOf = (el) => {
      const acc = el.closest('[class*="Accordion_accordion__"]');
      return acc ? text(acc, '[class*="Accordion_accordionName__"]') : null;
    };
    const iconClasses = (el) =>
      Array.from(el.querySelectorAll('i'))
        .flatMap((i) => Array.from(i.classList))
        .filter((c) => c.startsWith('fa-') && c !== 'fa-kit' && c !== 'fa-kit-duotone' && c !== 'fa-light');
    const lifts = Array.from(root.querySelectorAll('[class*="Lift_lift__"]')).map((el) => ({
      name: text(el, '[class*="Lift_name__"]'),
      hours: text(el, '[class*="Lift_timing__"]'),
      status: text(el, '[class*="Lift_status__"]'),
      area: areaOf(el),
      icons: iconClasses(el),
    }));
    const trails = Array.from(root.querySelectorAll('[class*="TrailWidget_trail__"]')).map((el) => ({
      name: text(el, '[class*="TrailWidget_name__"]'),
      status: text(el, '[class*="TrailWidget_status__"]'),
      area: areaOf(el),
      icons: iconClasses(el),
    }));
    return {
      updatedText: text(root, '[class*="TitleWidget_container__"] p'),
      // The whole visible report as text: headline counts and snow numbers are read from it.
      pageText: root.innerText.replace(/\s+/g, ' ').trim(),
      lifts,
      trails,
    };
  });
  if (report.lifts.length === 0) throw new Error('no lifts on page');
  await writeFile(
    'winterpark/winter-park.json',
    JSON.stringify({ resort: 'winter-park', url: URL, scrapedAt: new Date().toISOString(), ...report }) + '\n'
  );
  const open = report.lifts.filter((l) => /^open/i.test(l.status ?? '')).length;
  console.log(`winter-park: ${open}/${report.lifts.length} lifts open, ${report.trails.length} trails (${report.updatedText})`);
  ok = true;
} catch (err) {
  console.error(`winter-park: failed: ${err.message}`);
} finally {
  await page.close();
  await browser.close();
}
process.exit(ok ? 0 : 1);
