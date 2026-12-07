import { addState, blank } from './model.js';

const descriptions = [
  'Kein passender Anfang einer neuen Tastenkombination liegt vor.',
  'A wurde als Anfang einer neuen Tastenkombination erkannt.',
  'AB wurde als Anfang einer neuen Tastenkombination erkannt.',
  'ABA wurde erkannt und eine Spezialattacke ausgelöst. Die verwendeten Eingaben sind verbraucht.',
];

export const presetNames = {
  muster: 'Musterlösung',
  fehler1: 'Fehlermodell 1 · Wiederholte A-Eingaben',
  fehler2: 'Fehlermodell 2 · Unterbrochene Kombination',
  fehler3: 'Fehlermodell 3 · Überlappungen',
};

export const diagnoses = {
  muster: 'Die Eingaben von ABA sind in q3 verbraucht. Die nächste Suche beginnt mit der folgenden Eingabe. ABABA löst eine Spezialattacke aus.',
  fehler1: 'Bei q1 und A geht der Automat nach q0. AABA löst keine Spezialattacke aus.',
  fehler2: 'Bei q2 und B bleibt der Automat in q2. ABBA löst fälschlicherweise eine Spezialattacke aus.',
  fehler3: 'Bei q3 und B geht der Automat nach q2. ABABA löst dadurch fälschlicherweise zwei Spezialattacken aus.',
};

export function preset(kind = 'muster') {
  const model = blank();
  Object.assign(model.states[0], { x: 130, y: 156 });
  addState(model, { x: 540, y: 156 });
  addState(model, { x: 358, y: 244 });
  addState(model, { x: 475, y: 398 });
  model.states[3].accepting = true;
  if (kind === 'teilmodell') {
    model.transitions = [
      { from: 's0', symbol: 'A', to: 's1' },
      { from: 's1', symbol: 'B', to: 's2' },
      { from: 's2', symbol: 'A', to: 's3' },
    ];
    return model;
  }
  model.states.forEach((state, index) => { state.note = descriptions[index]; });
  const targets = [[1, 0], [1, 2], [3, 0], [1, 0]];
  if (kind === 'fehler1') targets[1][0] = 0;
  if (kind === 'fehler2') targets[2][1] = 2;
  if (kind === 'fehler3') targets[3][1] = 2;
  model.transitions = targets.flatMap((row, index) => row.map((target, column) => ({
    from: 's' + index, symbol: model.alphabet[column], to: 's' + target,
  })));
  return model;
}
