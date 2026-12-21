/** Tests for the Hutton-criteria late-blight check, with made-up hourly weather (no network). */
import assert from 'node:assert/strict';
import { checkLateBlight, forecastUrl, type HourlyForecast } from '../src/services/weather/blightRisk.ts';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`  ✓ ${name}`); };

/** One day of 24 hours: minimum temperature `min`, and `humid` hours at 95 % RH (the rest at 70 %). */
function day(date: string, min: number, humid: number): HourlyForecast {
  const time: string[] = [], temperature_2m: number[] = [], relative_humidity_2m: number[] = [];
  for (let h = 0; h < 24; h++) {
    time.push(`${date}T${String(h).padStart(2, '0')}:00`);
    temperature_2m.push(h === 4 ? min : min + 6);
    relative_humidity_2m.push(h < humid ? 95 : 70);
  }
  return { time, temperature_2m, relative_humidity_2m };
}
const join = (...d: HourlyForecast[]): HourlyForecast => ({
  time: d.flatMap((x) => x.time),
  temperature_2m: d.flatMap((x) => x.temperature_2m),
  relative_humidity_2m: d.flatMap((x) => x.relative_humidity_2m),
});

test('two warm, humid days in a row: weather favours late blight', () => {
  const r = checkLateBlight(join(day('2026-07-01', 15, 8), day('2026-07-02', 12, 6), day('2026-07-03', 15, 2)));
  assert.equal(r.status, 'favours');
  assert.deepEqual(r.huttonStarts, ['2026-07-01']);
});
test('exactly 10 °C and exactly 6 humid hours count', () => {
  assert.equal(checkLateBlight(join(day('2026-07-01', 10, 6), day('2026-07-02', 10, 6))).status, 'favours');
});
test('a 9.9 °C night breaks the run', () => {
  assert.equal(checkLateBlight(join(day('2026-07-01', 15, 8), day('2026-07-02', 9.9, 8))).status, 'watch');
});
test('only 5 humid hours does not count', () => {
  assert.equal(checkLateBlight(join(day('2026-07-01', 15, 5), day('2026-07-02', 15, 5))).status, 'clear');
});
test('qualifying days must be consecutive', () => {
  const r = checkLateBlight(join(day('2026-07-01', 15, 8), day('2026-07-02', 15, 0), day('2026-07-03', 15, 8)));
  assert.equal(r.status, 'watch');
});
test('a part day at the end is ignored', () => {
  const part = day('2026-07-02', 15, 8);
  const cut = { time: part.time.slice(0, 10), temperature_2m: part.temperature_2m.slice(0, 10), relative_humidity_2m: part.relative_humidity_2m.slice(0, 10) };
  assert.equal(checkLateBlight(join(day('2026-07-01', 15, 8), cut)).status, 'watch');
});
test('missing values are skipped', () => {
  const d = day('2026-07-01', 15, 8);
  d.temperature_2m[10] = null; d.relative_humidity_2m[11] = null;
  assert.equal(checkLateBlight(join(d, day('2026-07-02', 15, 8))).status, 'favours');
});
test('the forecast request rounds the location to 2 decimals', () => {
  const u = forecastUrl(9.931234, 76.267891);
  assert.ok(u.includes('latitude=9.93') && u.includes('longitude=76.27') && !u.includes('9.9312'));
});
console.log(`All ${passed} late-blight weather tests passed.`);
