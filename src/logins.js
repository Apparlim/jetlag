// Read logins from CSV: user, time, city, network, radius_km. The last two are optional.

import { cities } from './detector.js';

const NETWORKS = new Set(['home', 'mobile', 'office', 'vpn', 'hosting', 'tor']);
const byName = new Map(cities.map((c) => [c.name.toLowerCase(), c]));

function readTime(text) {
  // Korea and Japan share one time zone, so a time without an offset is read as UTC+9.
  const parts = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d(?::\d\d(?:\.\d+)?)?) ?(z|[+-]\d\d:?\d\d)?$/i.exec(text);
  if (!parts) return NaN;
  const [, day, clock, zone = '+09:00'] = parts;
  // JavaScript quietly turns 30 February into 2 March, so check that the day survives.
  const midnight = new Date(`${day}T00:00Z`);
  if (Number.isNaN(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day) return NaN;
  return Date.parse(`${day}T${clock}${zone}`);
}

// Spreadsheets like to put quotes around things, and a quoted value may hold a comma.
function split(line) {
  const values = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((s) => s.replace(/,$/, '').trim());
  if (!line.endsWith(',')) values.pop(); // the pattern also matches the empty end of the line
  return values.map((s) => (/^".*"$/.test(s) ? s.slice(1, -1).replaceAll('""', '"').trim() : s));
}

export function readLogins(csv) {
  const logins = [];
  const problems = [];
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (!line.trim() || line.startsWith('#') || /^"?user"?\s*,\s*"?time/i.test(line)) return;
    const [user, when = '', city = '', network = '', radius = ''] = split(line);
    const problem = (text) => problems.push(`Line ${i + 1}: ${text}`);
    const time = readTime(when);
    const place = byName.get(city.toLowerCase());
    if (!user) return problem('no user');
    if (Number.isNaN(time)) return problem(`"${when}" is not a time, use 2026-03-02 09:00`);
    if (!place) return problem(`"${city}" is not one of the ${cities.length} cities on the map`);
    if (network && !NETWORKS.has(network.toLowerCase())) return problem(`"${network}" is not a network, use ${[...NETWORKS].join(', ')}`);
    if (radius && !(Number(radius) >= 0)) return problem(`"${radius}" is not a radius in km`);
    logins.push({ user, time, place, network: network.toLowerCase() || 'home', radius: radius ? Number(radius) : undefined });
  });
  return { logins, problems };
}
