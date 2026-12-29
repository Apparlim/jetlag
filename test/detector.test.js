import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airports, cities, distanceKm, fastestTrip, judge, review, simpleRuleFlags } from '../src/detector.js';
import { world } from './helpers.js';

const city = (name) => cities.find((c) => c.name === name);
const at = (user, clock, name, network = 'home') => ({ user, time: Date.parse(`2026-03-02T${clock}+09:00`), place: city(name), network });
const verdicts = (...logins) => review(logins).map((r) => r.verdict);

test('distance matches a known one', () => {
  // Published great-circle distance Gimpo to Haneda: 1,186 km by flight databases, which measure between their own points.
  const airport = (code) => airports.find((a) => a.code === code);
  assert.ok(Math.abs(distanceKm(airport('GMP'), airport('HND')) - 1186) < 20);
});

test('never slower than a real timetable', () => {
  // Shortest scheduled times found in December 2026. The detector must allow all of them.
  const real = [['Seoul', 'Tokyo', 140], ['Busan', 'Fukuoka', 60], ['Seoul', 'Busan', 60], ['Tokyo', 'Osaka', 141], ['Tokyo', 'Fukuoka', 286], ['Busan', 'Tokyo', 125]];
  for (const [a, b, minutes] of real) assert.ok(fastestTrip(city(a), city(b)).minutes < minutes, `${a} to ${b}`);
});

test('the trip is as fast one way as the other, and never negative', () => {
  for (const a of cities) for (const b of cities) {
    const there = fastestTrip(a, b).minutes;
    assert.ok(there >= 0 && Number.isFinite(there), `${a.name} to ${b.name}`);
    assert.ok(Math.abs(there - fastestTrip(b, a).minutes) < 1e-6, `${a.name} to ${b.name}`);
  }
});

test('nobody drives across the sea', () => {
  assert.equal(fastestTrip(city('Busan'), city('Fukuoka')).by, 'air');
  assert.equal(fastestTrip(city('Jeju'), city('Busan')).by, 'air');
});

test('Busan to Fukuoka in 20 minutes: the simple rule is fooled, this one is not', () => {
  assert.equal(simpleRuleFlags(city('Busan'), city('Fukuoka'), 20), false);
  assert.equal(judge(at('a', '10:00', 'Busan'), at('a', '10:20', 'Fukuoka')).verdict, 'impossible');
});

test('Seoul to Incheon in a minute is a map error, not a thief', () => {
  assert.equal(simpleRuleFlags(city('Seoul'), city('Incheon'), 1), true);
  assert.equal(judge(at('a', '10:00', 'Seoul'), at('a', '10:01', 'Incheon')).verdict, 'possible');
});

test('too fast inside one country is only doubtful', () => {
  assert.deepEqual(verdicts(at('a', '10:00', 'Tokyo'), at('a', '10:05', 'Osaka')), ['first', 'doubtful']);
});

test('a VPN gives no verdict and does not move the user', () => {
  assert.deepEqual(verdicts(at('a', '10:00', 'Seoul'), at('a', '10:05', 'Tokyo', 'vpn'), at('a', '10:10', 'Seoul')), ['first', 'unknown', 'possible']);
});

test('after an alert the real user can still log in, and the thief still cannot', () => {
  const logins = [at('a', '09:00', 'Seoul'), at('a', '09:30', 'Tokyo'), at('a', '09:35', 'Seoul'), at('a', '09:40', 'Tokyo')];
  assert.deepEqual(verdicts(...logins), ['first', 'impossible', 'possible', 'impossible']);
});

test('users are separate and order in the file does not matter', () => {
  const logins = [at('b', '09:10', 'Tokyo'), at('a', '09:30', 'Tokyo'), at('a', '09:00', 'Seoul')];
  assert.deepEqual(review(logins).map((r) => `${r.login.user} ${r.verdict}`), ['a first', 'b first', 'a impossible']);
});

test('the short cut over the world\'s airports finds the same trips as trying them all', () => {
  const list = world.airports;
  const slow = (a, b) => {
    const near = (p) => list.filter((x) => x.land === p.land).map((x) => ({ x, m: (Math.max(0, distanceKm(p, x) - 50) / 250) * 60 }));
    let best = a.land === b.land ? (Math.max(0, distanceKm(a, b) - 100) / 250) * 60 : Infinity;
    const ends = near(b);
    for (const s of near(a)) {
      if (s.m > best) continue;
      for (const e of ends) if (s.x !== e.x && s.m + e.m + 20 < best) best = Math.min(best, s.m + e.m + 20 + (distanceKm(s.x, e.x) / 1000) * 60);
    }
    return Math.ceil(best);
  };
  // spread over big and small cities, always the same ones
  for (let i = 0; i < 60; i += 1) {
    const [a, b] = [world.cities[(i * 389) % 23000], world.cities[(i * i * 71 + 13) % 23000]];
    assert.equal(fastestTrip(a, b, {}, list).minutes, slow(a, b), `${a.label} to ${b.label}`);
  }
});

test('the map of two countries and the list of the world agree', () => {
  const place = (name) => ({ ...city(name), land: world.find(name === 'Jeju' ? 'Jeju City' : name, city(name).country).place.land });
  for (const a of cities) for (const b of cities) {
    assert.equal(fastestTrip(place(a.name), place(b.name), {}, world.airports).minutes, fastestTrip(a, b).minutes, `${a.name} to ${b.name}`);
  }
});
