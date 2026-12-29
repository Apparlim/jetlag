import { readFileSync } from 'node:fs';
import { makeWorld } from '../src/world.js';

const data = (name) => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
export const world = makeWorld(data('cities.txt'), data('airports.txt'));
