// Could the person who logged in there be the person who is logging in here?
//
// The usual rule divides distance by time. This one asks for the fastest trip
// a person could make, and only complains when a login beats it.

import { CITY_ROWS, AIRPORT_ROWS } from './places.js';

export const cities = CITY_ROWS.map(([name, local, country, lat, lon, land]) => ({ name, local, country, lat, lon, land }));
export const airports = AIRPORT_ROWS.map(([code, lat, lon, land]) => ({ code, lat, lon, land }));

// Every number is a little kinder than real life, so a traveller is never called impossible.
export const limits = {
  // Straight line, door to door. Tokyo to Osaka is 400 km and the fastest train needs 2 h 21 min, about 170 km/h.
  groundKmh: 250,
  // Airliners cruise around 900. The rest is for a strong tailwind towards Japan.
  flightKmh: 1000,
  // Taxiing, climbing and landing. Tsushima to Fukuoka is timetabled at 30 min, we allow 28.
  flightExtraMin: 20,
  // How far off an IP location may be before we stop trusting the distance.
  radiusKm: 50,
};

// What most tutorials use, kept here to compare with.
export const SIMPLE_RULE_KMH = 1000;

const UNPLACEABLE = new Set(['vpn', 'hosting', 'tor']);

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const groundMinutes = (km) => (Math.max(0, km) / limits.groundKmh) * 60;
const flightMinutes = (km) => limits.flightExtraMin + (km / limits.flightKmh) * 60;

/** Minutes until the person could be at each airport, by plane from any airport on the land they started on. */
export function airportArrivals(from, radius = limits.radiusKm) {
  const starts = airports
    .filter((a) => a.land === from.land)
    .map((a) => ({ airport: a, minutes: groundMinutes(distanceKm(from, a) - radius) }));
  return airports.map((airport) => {
    const flights = starts
      .filter((s) => s.airport !== airport)
      .map((s) => ({ via: s.airport, minutes: s.minutes + flightMinutes(distanceKm(s.airport, airport)) }));
    const best = flights.reduce((a, b) => (b.minutes < a.minutes ? b : a), { minutes: Infinity });
    return { airport, ...best };
  });
}

/**
 * Airports worth trying from here, with the minutes it takes to reach them.
 *
 * Going on to a farther airport only pays if it saves more air time than it costs on the ground,
 * and flying is four times as fast. That puts a limit on how far is worth looking, which
 * matters when the list holds every airport in the world.
 */
function nearbyAirports(place, radius, list) {
  const reachable = list.filter((a) => a.land === place.land).map((airport) => ({ airport, km: distanceKm(place, airport) }));
  const nearest = Math.min(...reachable.map((r) => r.km));
  const ratio = limits.flightKmh / limits.groundKmh;
  const farthest = (ratio * (radius + Math.max(0, nearest - radius)) + nearest) / (ratio - 1);
  return reachable.filter((r) => r.km <= farthest).map((r) => ({ ...r, minutes: groundMinutes(r.km - radius) }));
}

/** The fastest trip we can't rule out, in whole minutes so that every place shows the same number. */
export function fastestTrip(from, to, radii = {}, list = airports) {
  const fromRadius = radii.from ?? limits.radiusKm;
  const toRadius = radii.to ?? limits.radiusKm;
  let best = { minutes: Infinity };
  if (from.land === to.land) {
    best = { minutes: groundMinutes(distanceKm(from, to) - fromRadius - toRadius), by: 'land' };
  }
  const arrivals = nearbyAirports(to, toRadius, list);
  for (const start of nearbyAirports(from, fromRadius, list)) {
    for (const end of arrivals) {
      const minutes = start.minutes + flightMinutes(distanceKm(start.airport, end.airport)) + end.minutes;
      if (start.airport !== end.airport && minutes < best.minutes) {
        best = { minutes, by: 'air', via: [start.airport.code, end.airport.code] };
      }
    }
  }
  return { ...best, minutes: Math.ceil(best.minutes) };
}

export function simpleRuleFlags(from, to, minutes) {
  const km = distanceKm(from, to);
  return km > 0 && km > (SIMPLE_RULE_KMH * Math.max(0, minutes)) / 60;
}

/**
 * Compare a login with the last one we trust.
 *
 *   possible    they could have made the trip
 *   doubtful    too fast, but both ends are in one country, where IP locations are often wrong
 *   impossible  too fast, and in another country
 *   unknown     the connection hides where the person is, so distance means nothing
 */
export function judge(previous, login, trip = fastestTrip(previous.place, login.place, { from: previous.radius, to: login.radius })) {
  const minutes = (login.time - previous.time) / 60000;
  const facts = {
    minutes,
    trip,
    km: distanceKm(previous.place, login.place),
    simpleRule: simpleRuleFlags(previous.place, login.place, minutes),
  };
  if (UNPLACEABLE.has(login.network) || UNPLACEABLE.has(previous.network)) return { verdict: 'unknown', ...facts };
  if (minutes >= trip.minutes) return { verdict: 'possible', ...facts };
  return { verdict: previous.place.country === login.place.country ? 'doubtful' : 'impossible', ...facts };
}

/** Go through successful logins, oldest first, one trail per user. */
export function review(logins, list = airports) {
  const trusted = new Map();
  // Most people log in from the same few places, so each pair is worked out once.
  const trips = new Map();
  const trip = (a, b) => {
    const key = [a.place.lat, a.place.lon, a.radius, b.place.lat, b.place.lon, b.radius].join();
    if (!trips.has(key)) trips.set(key, fastestTrip(a.place, b.place, { from: a.radius, to: b.radius }, list));
    return trips.get(key);
  };
  return [...logins]
    .sort((a, b) => a.time - b.time)
    .map((login) => {
      const previous = trusted.get(login.user);
      const result = previous ? judge(previous, login, trip(previous, login)) : { verdict: UNPLACEABLE.has(login.network) ? 'unknown' : 'first' };
      // An alert must not become the new starting point. If it did, the real user's
      // next login would look impossible too, and the thief's one after that wouldn't.
      if (result.verdict === 'possible' || result.verdict === 'first') trusted.set(login.user, login);
      return { login, previous, ...result };
    });
}
