#!/usr/bin/env node
// node cli.js signins.csv          one line for each login that needs a look
// node cli.js signins.csv --all    the possible ones too
// node cli.js signins.csv --json   for other programs
//
// Exits with 1 if anything was impossible, so a script can act on it.

import { readFileSync } from 'node:fs';
import { clues } from './src/clues.js';
import { review } from './src/detector.js';
import { readLogins } from './src/logins.js';
import { explain } from './src/words.js';
import { makeWorld } from './src/world.js';

const options = process.argv.slice(2).filter((a) => a.startsWith('--'));
const [file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!file || options.some((o) => !['--all', '--json'].includes(o))) {
  console.error('usage: node cli.js signins.csv [--all] [--json]');
  process.exit(2);
}
let text;
try {
  text = readFileSync(file, 'utf8');
} catch (error) {
  console.error(`can't read ${file}: ${error.code}`);
  process.exit(2);
}

const data = (name) => readFileSync(new URL(`data/${name}`, import.meta.url), 'utf8');
const world = makeWorld(data('cities.txt'), data('airports.txt'));
const { logins, problems, guesses, failed } = readLogins(text, world);
problems.forEach((p) => console.error(p));
if (guesses.length) console.error(`Read ${guesses.join('; ')}. Add a country column to be sure.`);
if (failed) console.error(`Left out ${failed} failed logins.`);

const results = review(logins, world.airports);
const shown = results.filter((r) => r.verdict !== 'first' && (r.verdict !== 'possible' || options.includes('--all')));
if (options.includes('--json')) {
  console.log(JSON.stringify(shown.map((r) => ({
    verdict: r.verdict, user: r.login.user, time: new Date(r.login.time).toISOString(),
    from: r.previous?.place.label, to: r.login.place.label, minutes: r.minutes, fastest: r.trip?.minutes,
    reason: explain(r), clues: clues(r, results).map((c) => c.text),
  })), null, 2));
} else {
  for (const r of shown) console.log(`${r.verdict.padEnd(11)} ${r.login.when}  ${r.login.user.padEnd(8)} ${explain(r)}`);
  console.log(`${logins.length} logins, ${shown.filter((r) => r.verdict !== 'possible').length} to look at.`);
}
const impossible = results.some((r) => r.verdict === 'impossible');
process.exitCode = problems.length && !logins.length ? 2 : impossible ? 1 : 0;
