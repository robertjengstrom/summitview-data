// Keeps a short history of each ski area's day: the most lifts and runs open
// at any check that day, so SummitView can say "yesterday 18 of 35 lifts ran"
// before the lifts start in the morning. Reads SummitView's own lift API, which
// already merges every resort's official source. Runs after each scrape.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const API = 'https://www.summitview.app/api/lifts?region=all';
const FILE = 'history/lift-days.json';
const KEEP_DAYS = 7;

const mtDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

const res = await fetch(API, { headers: { 'User-Agent': 'summitview-data' } });
if (!res.ok) throw new Error(`${API}: HTTP ${res.status}`);
const { resorts } = await res.json();

let history = { resorts: {} };
try {
  history = JSON.parse(await readFile(FILE, 'utf8'));
} catch {}

const now = new Date();
const today = mtDate(now);
for (const r of resorts) {
  if (r.source !== 'resort-live' && r.source !== 'snapshot') continue;
  if (!r.liftsTotal) continue;
  // Only count a report that is from today (an old snapshot says nothing about today).
  const asOf = new Date(r.sourceUpdatedAt ?? r.fetchedAt);
  if (mtDate(asOf) !== today) continue;
  const days = history.resorts[r.slug] ?? [];
  let day = days.find((d) => d.date === today);
  if (!day) {
    day = { date: today, liftsOpenMax: 0, trailsOpenMax: 0 };
    days.push(day);
  }
  day.liftsOpenMax = Math.max(day.liftsOpenMax, r.liftsOpen);
  day.trailsOpenMax = Math.max(day.trailsOpenMax, r.trailsOpen);
  day.liftsTotal = r.liftsTotal;
  day.trailsTotal = r.trailsTotal;
  day.source = r.sourceName;
  day.lastCheckedAt = now.toISOString();
  history.resorts[r.slug] = days.sort((a, b) => a.date.localeCompare(b.date)).slice(-KEEP_DAYS);
}
history.updatedAt = now.toISOString();
history.about = 'Most lifts/runs open at any check during each Mountain-time day, from summitview.app/api/lifts (checked about every 10 minutes, 6am-6pm).';

await mkdir('history', { recursive: true });
await writeFile(FILE, JSON.stringify(history, null, 1) + '\n');
console.log(`recorded ${today} for ${Object.keys(history.resorts).length} areas`);
