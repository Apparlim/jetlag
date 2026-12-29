import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { review } from '../src/detector.js';
import { readLogins } from '../src/logins.js';
import { explain } from '../src/words.js';

test('times without a zone are read as Korea and Japan time', () => {
  const { logins } = readLogins('a,2026-03-02 09:00,Seoul\na,2026-03-02T00:00Z,tokyo,VPN,200');
  assert.equal(logins[0].time, logins[1].time);
  assert.equal(logins[0].network, 'home');
  assert.deepEqual([logins[1].place.name, logins[1].network, logins[1].radius], ['Tokyo', 'vpn', 200]);
});

test('bad lines are named, good ones still count', () => {
  const { logins, problems } = readLogins('user,time,city\n\n# note\na,yesterday,Seoul\na,2026-03-02 09:00,Paris\n,2026-03-02 09:00,Seoul\na,2026-03-02 09:00,Seoul,wifi\na,2026-03-02 09:00,Seoul,home,-4\na,2026-03-02 09:00,Busan');
  assert.equal(logins.length, 1);
  assert.deepEqual(problems.map((p) => p.slice(0, 6)), ['Line 4', 'Line 5', 'Line 6', 'Line 7', 'Line 8']);
});

test('the command line reports the sample and exits with 1', () => {
  assert.throws(() => execFileSync('node', ['cli.js', 'data/sample.csv'], { encoding: 'utf8' }), (error) => {
    assert.equal(error.status, 1);
    assert.equal(error.stdout.match(/^impossible/gm).length, 2);
    return true;
  });
});

test('quotes from a spreadsheet are fine', () => {
  const { logins, problems } = readLogins('\uFEFF"user","time","city","network"\r\n"kim, j","2026-03-02 09:00","Seoul","home"\r\nlee,2026-03-02 09:00:30,Busan,\r\n');
  assert.deepEqual(problems, []);
  assert.deepEqual(logins.map((l) => [l.user, l.place.name, l.network]), [['kim, j', 'Seoul', 'home'], ['lee', 'Busan', 'home']]);
});

test('days that do not exist are refused', () => {
  const times = ['2026-02-30 09:00', '2026-13-01 09:00', '2026-03-02 25:00', '2026-03-02', '2026-03-02 9am'];
  const { logins, problems } = readLogins(times.map((t) => `a,${t},Seoul`).join('\n'));
  assert.equal(logins.length, 0);
  assert.equal(problems.length, times.length);
  assert.equal(readLogins('a,2028-02-29 09:00,Seoul').logins.length, 1);
});

test('the sentence never says a trip was too fast and just in time at once', () => {
  const at = (time, city) => `a,2026-03-02 ${time},${city}`;
  for (let s = 0; s < 60; s += 1) {
    const { logins } = readLogins([at('09:00', 'Busan'), at(`09:33:${String(s).padStart(2, '0')}`, 'Fukuoka')].join('\n'));
    const result = review(logins)[1];
    const [, took, best] = /in (\d+) min\. At best it takes (\d+) min/.exec(explain(result));
    assert.equal(Number(took) >= Number(best), result.verdict === 'possible', `${s} s: ${explain(result)}`);
  }
});

test('a missing file gets one plain line', () => {
  assert.throws(() => execFileSync('node', ['cli.js', 'nope.csv'], { encoding: 'utf8', stdio: 'pipe' }), (error) => {
    assert.equal(error.status, 2);
    assert.equal(error.stderr, "can't read nope.csv: ENOENT\n");
    return true;
  });
});
