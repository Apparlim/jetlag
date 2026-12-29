import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { readLogins } from '../src/logins.js';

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
