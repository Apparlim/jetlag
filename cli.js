#!/usr/bin/env node
// node cli.js logins.csv   Exits with 1 if anything was impossible, so a script can act on it.

import { readFileSync } from 'node:fs';
import { review } from './src/detector.js';
import { readLogins } from './src/logins.js';
import { clock, explain } from './src/words.js';

const file = process.argv[2];
if (!file) {
  console.error('usage: node cli.js logins.csv');
  process.exit(2);
}
let text;
try {
  text = readFileSync(file, 'utf8');
} catch (error) {
  console.error(`can't read ${file}: ${error.code}`);
  process.exit(2);
}
const { logins, problems } = readLogins(text);
problems.forEach((p) => console.error(p));
const results = review(logins);
for (const r of results) {
  if (r.verdict === 'first') continue;
  console.log(`${r.verdict.padEnd(11)} ${clock(r.login.time)}  ${r.login.user.padEnd(8)} ${explain(r)}`);
}
process.exit(problems.length ? 2 : results.some((r) => r.verdict === 'impossible') ? 1 : 0);
