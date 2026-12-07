import { Automaton } from '../automaton/engine.js';

export const lengths = [100, 1000, 10000, 100000, 1000000];
export const millionLength = 1000000;

export function createMillionSource() {
  const random = createSource('random', 42);
  const patterns = ['AAAA', 'BBBB', 'ABA', 'ABABA', 'ABAABA', 'ABABABA', 'ABB', 'ABBA'];
  const spacing = Math.floor(millionLength / (patterns.length + 1));
  // B on either side keeps the inserted patterns from overlapping the surrounding random sequence.
  const blocks = patterns.map(pattern => 'BB' + pattern + 'BB');
  return index => {
    const symbol = random();
    return blocks[Math.floor(index / spacing) - 1]?.[index % spacing] ?? symbol;
  };
}

export function createSource(kind, seed, pattern) {
  if (kind === 'alternate') return index => index % 2 ? 'B' : 'A';
  if (kind === 'repeat') {
    if (!pattern || /[^AB]/.test(pattern)) throw new Error('Gib ein nichtleeres Muster aus A und B ein.');
    return index => pattern[index % pattern.length];
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) {
    throw new Error('Der Seed muss eine ganze Zahl zwischen 0 und 4.294.967.295 sein.');
  }
  let value = seed;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value >>> 31 ? 'B' : 'A';
  };
}

export function makeStressRun(definition, source, length) {
  const machine = new Automaton(definition);
  const result = {
    length, checked: 0, processed: 0, states: definition.states.size, expected: 0,
    actual: 0, falseHits: 0, missedHits: 0, missedAfterStop: 0,
    deviations: 0, firstDifference: null, stoppedAt: null, error: '',
  };
  let older = '', previous = '';
  return {
    result,
    advance(size = 8192) {
      const limit = Math.min(result.checked + size, length);
      while (result.checked < limit) {
        const symbol = source(result.checked);
        const expected = older === 'A' && previous === 'B' && symbol === 'A';
        // Consume a matched triple in the reference, independently of the automaton.
        older = expected ? '' : previous;
        previous = expected ? '' : symbol;
        result.checked++;
        const processed = !machine.error && machine.step(symbol);
        if (processed) result.processed++;
        else if (result.stoppedAt === null) {
          result.stoppedAt = result.checked;
          result.error = machine.error;
        }
        const actual = processed && machine.accepting;
        if (expected) result.expected++;
        if (actual) result.actual++;
        if (expected !== actual) {
          result.deviations++;
          if (actual) result.falseHits++;
          else {
            result.missedHits++;
            if (!processed) result.missedAfterStop++;
          }
          result.firstDifference ??= result.checked;
        }
      }
      return result.checked === length;
    },
  };
}
