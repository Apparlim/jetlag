// Read logins from CSV: user, time, city, network, radius_km. The last two are optional.

import { cities } from './detector.js';

const NETWORKS = new Set(['home', 'mobile', 'office', 'vpn', 'hosting', 'tor']);
const byName = new Map(cities.map((c) => [c.name.toLowerCase(), c]));

function readTime(text) {
  // Korea and Japan share one time zone, so a time without an offset is read as UTC+9.
  const hasZone = /(z|[+-]\d\d:?\d\d)$/i.test(text);
  return Date.parse(text.replace(' ', 'T') + (hasZone ? '' : '+09:00'));
}

export function readLogins(csv) {
  const logins = [];
  const problems = [];
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  lines.forEach((line, i) => {
    if (!line.trim() || line.startsWith('#') || /^user\s*,\s*time/i.test(line)) return;
    const [user, when = '', city = '', network = '', radius = ''] = line.split(',').map((s) => s.trim());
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
