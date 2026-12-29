// How often does the simple 1,000 km/h rule miss a trip that nobody could make?
// This needs no login data, only the map: every Korean city paired with every Japanese one.

import { writeFileSync } from 'node:fs';
import { cities, distanceKm, fastestTrip, simpleRuleFlags } from '../src/detector.js';

const pairs = cities.filter((c) => c.country === 'KR').flatMap((a) => cities.filter((c) => c.country === 'JP').map((b) => [a, b]));
const trips = pairs.map(([a, b]) => ({ a, b, km: distanceKm(a, b), fastest: fastestTrip(a, b).minutes }));

const rows = [];
for (let minutes = 10; minutes <= 120; minutes += 10) {
  const tooFast = trips.filter((t) => minutes < t.fastest);
  rows.push({ minutes, tooFast: tooFast.length, missed: tooFast.filter((t) => !simpleRuleFlags(t.a, t.b, minutes)).length });
}
const worst = rows.reduce((a, b) => (b.missed > a.missed ? b : a));
const gaps = trips.map((t) => t.fastest - (t.km / 1000) * 60).sort((a, b) => a - b);
const result = { pairs: pairs.length, worst, medianGapMinutes: Math.round(gaps[Math.floor(gaps.length / 2)]), rows };
writeFileSync('data/compare.json', JSON.stringify(result, null, 2) + '\n');

const W = 560, H = 300, left = 34, bottom = 256, top = 78;
const step = (W - left) / rows.length, bar = 24;
const y = (n) => bottom - (n / pairs.length) * (bottom - top);
const text = (x, at, words, extra = '') => `<text x="${x}" y="${at}" ${extra}>${words}</text>`;
const column = (x, from, to, fill) => (to > from ? `<rect x="${x.toFixed(1)}" y="${y(to).toFixed(1)}" width="${bar}" height="${(y(from) - y(to)).toFixed(1)}" fill="${fill}"/>` : '');
writeFileSync('images/compare.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif" font-size="13" fill="#55636b">
<rect width="${W}" height="${H}" fill="#fbfcf7"/>
<g fill="#1e2a35">${text(8, 22, 'Trips that are too fast for anyone', 'font-size="16" font-weight="700"')}</g>
<rect x="8" y="34" width="12" height="12" fill="#2b4c8c"/>${text(26, 45, 'simple rule catches it')}
<rect x="190" y="34" width="12" height="12" fill="#c42f26"/>${text(208, 45, 'simple rule misses it')}
${rows.map((r, i) => {
    const x = left + i * step + (step - bar) / 2;
    const caught = r.tooFast - r.missed;
    return column(x, 0, caught, '#2b4c8c') + column(x, caught + (caught ? 0.7 : 0), r.tooFast, '#c42f26')
      + (r.missed ? text((x + bar / 2).toFixed(1), (y(r.tooFast) - 5).toFixed(1), r.missed, 'text-anchor="middle" fill="#1e2a35" font-weight="700"') : '')
      + text((x + bar / 2).toFixed(1), 273, r.minutes, 'text-anchor="middle"');
  }).join('\n')}
<path d="M${left} ${bottom + 0.5}H${W - 4}" stroke="#1e2a35"/>
${text(left, 292, 'minutes between the two logins. Numbers show how many it misses.')}
</svg>
`);
console.log(JSON.stringify(result));
