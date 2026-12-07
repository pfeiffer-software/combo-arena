import { Automaton } from '../automaton/engine.js';

export class Simulation {
  constructor(definition, sequence = null, isGame = true) {
    this.machine = new Automaton(definition);
    this.sequence = sequence;
    this.isGame = isGame;
    this.inputs = 0;
    this.processed = 0;
    this.hits = 0;
    this.positions = [];
    this.recent = [];
    this.attempt = null;
    this.last = null;
  }

  get done() { return this.sequence !== null && this.processed === this.sequence.length && !this.machine.error; }

  step(symbol = this.sequence?.[this.processed]) {
    if (symbol === undefined || (this.machine.error && this.attempt !== null)) return null;
    this.inputs++;
    const from = this.machine.current;
    this.attempt = symbol;
    if (!this.machine.step(symbol)) return null;
    this.processed++;
    const hit = this.isGame && this.machine.accepting;
    if (hit) {
      this.hits++;
      if (this.sequence !== null) this.positions.push(this.processed);
    }
    this.remember(symbol, hit);
    this.last = { from, to: this.machine.current, symbol, hit };
    return this.last;
  }

  remember(symbol, hit) {
    this.recent.push({ symbol, hit });
    if (this.recent.length > 24) this.recent.shift();
  }
}

// Independent rule for test comparisons only.
export function referencePositions(sequence) {
  const hits = [];
  for (let start = sequence.indexOf('ABA'); start !== -1; start = sequence.indexOf('ABA', start + 3)) {
    hits.push(start + 3);
  }
  return hits;
}

export function firstDifference(expected, actual) {
  for (let index = 0; index < Math.max(expected.length, actual.length); index++) {
    if (expected[index] !== actual[index]) return Math.min(expected[index] ?? Infinity, actual[index] ?? Infinity);
  }
  return null;
}

export function readPrediction(count, positions, length) {
  const expected = count === '' ? null : Number(count);
  if (expected !== null && (!Number.isSafeInteger(expected) || expected < 0 || expected > length)) {
    throw new Error('Die erwartete Anzahl muss eine ganze Zahl zwischen 0 und ' + length + ' sein.');
  }
  if (!positions.trim()) return { count: expected, positions: null };
  const entries = positions.trim().split(/[\s,;]+/).map(entry => /^\d+$/.test(entry) ? Number(entry) : NaN);
  if (entries.some(position => !Number.isSafeInteger(position) || position < 1 || position > length) ||
      new Set(entries).size !== entries.length) {
    throw new Error('Gib unterschiedliche, gültige Positionen ab 1 ein.');
  }
  if (expected !== null && expected !== entries.length) throw new Error('Die Anzahl passt nicht zu den angegebenen Positionen.');
  return { count: entries.length, positions: entries.sort((a, b) => a - b) };
}
