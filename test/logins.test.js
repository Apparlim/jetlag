import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { clues } from '../src/clues.js';
import { review } from '../src/detector.js';
import { readLogins } from '../src/logins.js';
import { explain } from '../src/words.js';
import { world } from './helpers.js';

const read = (text) => readLogins(text, world);
const verdicts = (text) => review(read(text).logins, world.airports).map((r) => r.verdict);

test('a list without a header is user, time, city, network, radius', () => {
  const { logins } = read('a,2026-03-02 00:00,Seoul\na,2026-03-02T09:00+09:00,tokyo,VPN,200');
  assert.equal(logins[0].time, logins[1].time);
  assert.deepEqual([logins[0].network, logins[0].known], ['home', false]);
  assert.deepEqual([logins[1].place.name, logins[1].network, logins[1].radius], ['Tokyo', 'vpn', 200]);
});

test('bad lines are named, good ones still count', () => {
  const { logins, problems } = read('user,time,city,network,radius\n\n# note\na,yesterday,Seoul\na,2026-03-02 09:00,Nowhereville\n,2026-03-02 09:00,Seoul\na,2026-03-02 09:00,Seoul,wifi\na,2026-03-02 09:00,Seoul,home,-4\na,2026-03-02 09:00,\na,2026-03-02 09:00,Busan');
  assert.equal(logins.length, 1);
  assert.deepEqual(problems.map((p) => p.slice(0, 7)), ['Line 4:', 'Line 5:', 'Line 6:', 'Line 7:', 'Line 8:', 'Line 9:']);
});

test('quotes, semicolons and line breaks from a spreadsheet are fine', () => {
  const quoted = read('\uFEFF"user","time","city","network"\r\n"kim, j","2026-03-02 09:00","Seoul","home"\r\nlee,2026-03-02 09:00:30,Busan,\r\n');
  assert.deepEqual(quoted.problems, []);
  assert.deepEqual(quoted.logins.map((l) => [l.user, l.place.name, l.network]), [['kim, j', 'Seoul', 'home'], ['lee', 'Busan', 'home']]);
  assert.equal(read('user;time;city\na;2026-03-02 09:00;Paris').logins.length, 1);
  assert.equal(read('user,time,device,city\na,2026-03-02 09:00,"two\nlines ""x""",Paris').logins[0].device, 'two\nlines "x"');
});

test('days that do not exist are refused', () => {
  const times = ['2026-02-30 09:00', '2026-13-01 09:00', '2026-03-02 25:00', '2026-03-02', '2026-03-02 9am', '3/2/2026 09:00'];
  const { logins, problems } = read(times.map((t) => `a,${t},Seoul`).join('\n'));
  assert.equal(logins.length, 0);
  assert.equal(problems.length, times.length);
  assert.equal(read('a,2028-02-29 09:00,Seoul').logins.length, 1);
});

test('columns are found by name, the way Entra ID writes them', () => {
  const csv = `Date (UTC),Request ID,User,Username,IP address,Location,Status,Browser,Operating System
2026-03-02T00:00:00.1234567Z,1,Mina Kim,mina@example.com,203.0.113.10,"Seoul, Seoul-teukbyeolsi, KR",Success,Chrome 131,Windows
2026-03-02T00:10:00Z,2,Mina Kim,mina@example.com,198.51.100.7,"Tokyo, Tokyo, JP",Failure,Firefox 133,Linux
2026-03-02T00:30:00Z,3,Mina Kim,mina@example.com,198.51.100.7,"Tokyo, Tokyo, JP",Success,Firefox 133,Linux`;
  const { logins, problems, failed } = read(csv);
  assert.deepEqual([problems, failed], [[], 1]);
  assert.deepEqual([logins[0].user, logins[0].place.country, logins[0].device, logins[0].ip], ['mina@example.com', 'KR', 'Chrome 131, Windows', '203.0.113.10']);
  assert.deepEqual(verdicts(csv), ['first', 'impossible']);
});

test('JSON from Entra ID, in the shape of the Microsoft Graph documentation', () => {
  const entry = (time, errorCode, city, countryOrRegion, latitude, longitude) => ({
    createdDateTime: time, userPrincipalName: 'mina@example.com', ipAddress: '203.0.113.10',
    status: { errorCode, failureReason: null }, deviceDetail: { operatingSystem: 'Windows 10', browser: 'Edge 80.0.361' },
    location: { city, state: '', countryOrRegion, geoCoordinates: { altitude: null, latitude, longitude } },
  });
  const list = [
    entry('2026-03-02T00:00:00Z', 0, 'Redmond', 'US', 47.6805, -122.1209),
    entry('2026-03-02T00:20:00Z', 50126, 'Lagos', 'NG', 6.45, 3.39),
    entry('2026-03-02T01:00:00Z', 0, 'Lagos', 'NG', 6.45, 3.39),
    entry('2026-03-02T02:00:00Z', 0, 'Redmond', 'US', null, null),
  ];
  for (const text of [JSON.stringify(list), JSON.stringify({ value: list }, null, 2)]) {
    const { logins, failed, problems } = read(text);
    assert.deepEqual([logins.length, failed, problems], [3, 1, []]);
    assert.equal(logins[0].place.label, 'Redmond, WA');
    assert.deepEqual(verdicts(text), ['first', 'impossible', 'possible']);
  }
  assert.match(read('[{"createdDateTime":').problems[0], /can't be read/);
});

test('cities are found the way people write them', () => {
  const find = (...a) => { const { place } = world.find(...a); return place && `${place.label} ${place.country}`; };
  assert.equal(find('New York'), 'New York City, NY US');
  assert.equal(find('sao paulo', 'Brazil'), 'São Paulo BR');
  assert.equal(find('Portland', 'US', 'Maine'), 'Portland, ME US');
  assert.equal(find('Portland', 'US', 'OR'), 'Portland, OR US');
  assert.equal(find('London', 'Canada'), 'London CA');
  assert.equal(find('Kathmandu', 'NP'), 'Kathmandu NP');
  assert.equal(find('Paris', 'JP'), undefined);
  assert.match(world.find('Paris', 'Atlantis').problem, /not a country/);
  assert.deepEqual(read('user,time,city\na,2026-03-02 09:00,Dublin').guesses, ['Dublin as Dublin, IE']);
  assert.deepEqual(read('user,time,city,country\na,2026-03-02 09:00,Dublin,IE').guesses, []);
});

test('the sentence never says a trip was too fast and just in time at once', () => {
  for (let s = 0; s < 60; s += 1) {
    const { logins } = read(`a,2026-03-02 09:00,Busan\na,2026-03-02 09:33:${String(s).padStart(2, '0')},Fukuoka`);
    const result = review(logins, world.airports)[1];
    const [, took, best] = /in (\d+) min\. At best it takes (\d+) min/.exec(explain(result));
    assert.equal(Number(took) >= Number(best), result.verdict === 'possible', `${s} s: ${explain(result)}`);
  }
});

test('one address behind two alerts is pointed out', () => {
  const { logins } = read(`user,time,city,country,ip,device
a,2026-03-02 09:00,Seoul,KR,1.1.1.1,Chrome
b,2026-03-02 09:00,Busan,KR,1.1.1.2,Safari
a,2026-03-02 09:20,Tokyo,JP,9.9.9.9,Curl
b,2026-03-02 09:20,Tokyo,JP,9.9.9.9,Safari`);
  const results = review(logins, world.airports);
  const about = (user) => clues(results.find((r) => r.verdict === 'impossible' && r.login.user === user), results).map((c) => c.text).join(' ');
  assert.match(about('a'), /9\.9\.9\.9 is also behind an alert for b/);
  assert.match(about('a'), /First login with Curl/);
  assert.match(about('b'), /Same browser and system as before, Safari/);
});

const run = (...args) => {
  try { return { status: 0, out: execFileSync('node', ['cli.js', ...args], { encoding: 'utf8', stdio: 'pipe' }), err: '' }; }
  catch (error) { return { status: error.status, out: error.stdout, err: error.stderr }; }
};

test('the command line', () => {
  const plain = run('data/sample.csv');
  assert.equal(plain.status, 1);
  assert.equal(plain.out.match(/^impossible/gm).length, 3);
  assert.equal(JSON.parse(run('data/sample.csv', '--json').out).length, 5);
  assert.deepEqual([run('nope.csv').status, run('nope.csv').err], [2, "can't read nope.csv: ENOENT\n"]);
  assert.equal(run().status, 2);
});
