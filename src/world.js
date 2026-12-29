// Every city with 15,000 people or more, and every airport with scheduled flights.
// Turns "Seoul, Seoul-teukbyeolsi, KR" from a log into a place on the map.

import { distanceKm } from './detector.js';

const STATES = 'AL Alabama,AK Alaska,AZ Arizona,AR Arkansas,CA California,CO Colorado,CT Connecticut,DE Delaware,DC District of Columbia,FL Florida,GA Georgia,HI Hawaii,ID Idaho,IL Illinois,IN Indiana,IA Iowa,KS Kansas,KY Kentucky,LA Louisiana,ME Maine,MD Maryland,MA Massachusetts,MI Michigan,MN Minnesota,MS Mississippi,MO Missouri,MT Montana,NE Nebraska,NV Nevada,NH New Hampshire,NJ New Jersey,NM New Mexico,NY New York,NC North Carolina,ND North Dakota,OH Ohio,OK Oklahoma,OR Oregon,PA Pennsylvania,RI Rhode Island,SC South Carolina,SD South Dakota,TN Tennessee,TX Texas,UT Utah,VT Vermont,VA Virginia,WA Washington,WV West Virginia,WI Wisconsin,WY Wyoming';

// "São Paulo", "Sao Paulo" and "SAO-PAULO" are one city
export const plain = (text) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const rows = (text) => text.trim().split('\n').map((line) => line.split('|'));

export function makeWorld(cityText, airportText) {
  const airports = rows(airportText).map(([code, lat, lon, land]) => ({ code, lat: +lat, lon: +lon, land }));
  const cities = rows(cityText).map(([name, country, state, lat, lon, land]) => ({
    name, country, state, lat: +lat, lon: +lon, land, label: state ? `${name}, ${state}` : name,
  }));

  const byName = new Map();
  const add = (key, city) => byName.set(key, [...(byName.get(key) ?? []), city]);
  for (const city of cities) {
    const key = plain(city.name);
    add(key, city);
    if (key.endsWith(' city')) add(key.slice(0, -5), city); // people write New York, not New York City
  }

  const countries = new Map();
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  for (const code of new Set(cities.map((c) => c.country))) {
    countries.set(code.toLowerCase(), code);
    try { countries.set(plain(names.of(code)), code); } catch { /* a code this browser doesn't know */ }
  }
  for (const [name, code] of [['usa', 'US'], ['uk', 'GB'], ['korea', 'KR'], ['korea republic of', 'KR'], ['republic of korea', 'KR']]) countries.set(name, code);
  const states = new Map(STATES.split(',').flatMap((s) => [[s.slice(0, 2).toLowerCase(), s.slice(0, 2)], [plain(s.slice(3)), s.slice(0, 2)]]));

  return {
    cities,
    airports,
    countryCode: (text = '') => countries.get(plain(text)),

    /** The biggest city that fits. `others` counts the ones it could also have been. */
    find(name, country = '', state = '') {
      let fits = byName.get(plain(name)) ?? [];
      const code = countries.get(plain(country));
      if (country && !code) return { problem: `"${country}" is not a country I know` };
      if (code) fits = fits.filter((c) => c.country === code);
      const inState = states.get(plain(state));
      if (inState && fits.some((c) => c.state === inState)) fits = fits.filter((c) => c.state === inState);
      if (!fits.length) return { problem: `no city called "${name}"${code ? ` in ${code}` : ''} with more than 15,000 people` };
      return { place: fits[0], others: fits.length - 1 };
    },

    /** For logs that come with coordinates. */
    at(lat, lon, name) {
      const point = { lat, lon };
      let near = cities[0], best = Infinity;
      for (const city of cities) {
        // a cheap test first, there are 23,000 of them
        if (Math.abs(city.lat - lat) * 111 > best) continue;
        const km = distanceKm(point, city);
        if (km < best) [near, best] = [city, km];
      }
      return { ...near, ...(name ? { name, label: near.state ? `${name}, ${near.state}` : name } : {}), lat, lon };
    },
  };
}
