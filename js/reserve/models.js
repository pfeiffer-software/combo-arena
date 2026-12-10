import { Automaton, compile } from '../automaton/engine.js';
import { Simulation } from '../testing/results.js';
import { createSource, millionLength } from '../testing/stress.js';

const alphabet = ['A', 'B'];
const stateId = index => 'q' + index;

function model(positions, table, loops, bends) {
  const states = positions.map(([x, y], index) => ({
    id: stateId(index), name: stateId(index), x, y, accepting: index === positions.length - 1,
  }));
  const transitions = table.flatMap((targets, from) => targets.map((to, column) => ({
    from: stateId(from), to: stateId(to), symbol: alphabet[column],
  })));
  const curves = [
    ...loops.map(([from, symbol, angle]) => ({ from: stateId(from), symbol, curve: { angle, size: 63 } })),
    ...bends.map(([from, symbol, offset]) => ({ from: stateId(from), symbol, curve: { offset } })),
  ];
  return { alphabet, states, transitions, curves, start: 'q0' };
}

export const reserveModels = [
  model([[112, 200], [310, 93], [494, 200], [310, 324]],
    [[1, 0], [1, 2], [1, 3], [1, 0]],
    [[0, 'B', -2], [1, 'A', -Math.PI / 2]], []),
  model([[112, 93], [112, 207], [290, 207], [394, 93], [507, 207], [403, 324]],
    [[2, 1], [2, 1], [3, 4], [3, 4], [2, 5], [2, 1]],
    [[1, 'B', Math.PI], [3, 'A', -Math.PI / 2]], [[5, 'B', -.15]]),
];

export const reserveDefinitions = reserveModels.map(compile);

export function referenceABB(sequence) {
  const positions = [];
  for (let match = sequence.indexOf('ABB'); match !== -1; match = sequence.indexOf('ABB', match + 3)) {
    positions.push(match + 3);
  }
  return positions;
}

export function createReserveSimulation(definitions = reserveDefinitions) {
  let runs;
  const reset = () => { runs = definitions.map(definition => new Simulation(definition)); };
  reset();
  return {
    get runs() { return runs; },
    reset,
    step(symbol) {
      const [a, b] = runs.map(run => run.step(symbol));
      return { hit: !!(a?.hit && b?.hit), disagreement: !a || !b || a.hit !== b.hit };
    },
  };
}

export function createReserveMillionRun() {
  const source = createSource('random', 42);
  const chunks = [];
  let sequence = '', expected, index = 0, referenceIndex = 0;
  const machines = reserveDefinitions.map(definition => new Automaton(definition));
  const results = machines.map(() => ({ processed: 0, deviations: 0 }));
  return {
    results,
    advance(size = 32768) {
      if (!expected) {
        const remaining = Math.min(size, millionLength - index);
        let chunk = '';
        for (let offset = 0; offset < remaining; offset++) chunk += source();
        chunks.push(chunk);
        index += remaining;
        if (index === millionLength) {
          sequence = chunks.join('');
          chunks.length = 0;
          expected = referenceABB(sequence);
          index = 0;
        }
        return false;
      }
      const limit = Math.min(index + size, millionLength);
      while (index < limit) {
        const symbol = sequence[index++];
        const hit = index === expected[referenceIndex];
        if (hit) referenceIndex++;
        for (const [team, machine] of machines.entries()) {
          const result = results[team];
          const processed = machine.step(symbol);
          if (processed) result.processed++;
          if (!processed || machine.accepting !== hit) result.deviations++;
        }
      }
      return index === millionLength;
    },
  };
}
