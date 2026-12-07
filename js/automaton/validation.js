import { limitStoredCurves, openStatePosition, validCurve } from './geometry.js';

export function validAlphabet(alphabet) {
  return Array.isArray(alphabet) && alphabet.length >= 1 && alphabet.length <= 6 &&
    alphabet.every(symbol => typeof symbol === 'string' && /^[A-Z0-9]$/.test(symbol)) &&
    new Set(alphabet).size === alphabet.length;
}

export function parseAlphabet(input) {
  const alphabet = Array.from(input.toUpperCase().replace(/[\s,]/g, ''));
  if (!validAlphabet(alphabet)) throw new Error('Verwende 1 bis 6 verschiedene Großbuchstaben A–Z oder Ziffern 0–9.');
  return alphabet;
}

export function validate(model) {
  const errors = [], missing = [];
  const states = new Map(model.states.map(state => [state.id, state.name]));
  const symbols = new Set(model.alphabet);
  const seen = new Map();
  let defined = 0;
  if (!states.has(model.start)) missing.push('Ein Startzustand fehlt.');
  for (const edge of model.transitions) {
    const { from, symbol, to } = edge;
    if (!states.has(from) || !states.has(to)) errors.push('Ein Übergang verweist auf einen nicht vorhandenen Zustand.');
    if (!symbols.has(symbol)) errors.push('Ungültiges Eingabezeichen im Übergang: ' + symbol);
    if (!seen.has(from)) seen.set(from, new Map());
    const row = seen.get(from);
    if (row.has(symbol)) {
      errors.push('Mehrdeutiger Übergang für ' + (states.get(from) ?? from) + ' bei ' + symbol + '.');
      row.set(symbol, false);
    } else row.set(symbol, states.has(to));
  }
  for (const state of model.states) {
    const absent = model.alphabet.filter(symbol => !seen.get(state.id)?.get(symbol));
    defined += model.alphabet.length - absent.length;
    if (absent.length) missing.push(state.name + ' · Übergänge für ' + absent.join(', ') + ' fehlen.');
  }
  return { errors, missing, defined, required: model.states.length * model.alphabet.length, complete: !errors.length && !missing.length };
}

export function parseSequence(input, alphabet) {
  const cleaned = input.replace(/\s/g, '');
  const allowed = new Set(alphabet);
  let position = 0;
  for (const symbol of cleaned) {
    position++;
    if (!allowed.has(symbol)) {
      throw new Error('Ungültiges Zeichen „' + symbol + '“ an Position ' + position + '. Erlaubt: ' + alphabet.join(', ') + '.');
    }
  }
  return cleaned;
}

export function readModel(json, requiredAlphabet = null) {
  let data;
  try { data = JSON.parse(json); }
  catch { throw new Error('Die Datei enthält kein gültiges JSON.'); }
  if (!data || data.version !== 1 || !validAlphabet(data.alphabet) ||
      !Array.isArray(data.states) || !Array.isArray(data.transitions)) {
    throw new Error('Die Datei verwendet kein gültiges Combo-Arena-Format (Version 1).');
  }
  if (requiredAlphabet && (data.alphabet.length !== requiredAlphabet.length ||
    !requiredAlphabet.every(symbol => data.alphabet.includes(symbol)))) {
    throw new Error('Dieser Modus benötigt das Alphabet ' + requiredAlphabet.join(', ') + '.');
  }
  const ids = new Set(), names = new Set();
  const states = [];
  for (const state of data.states) {
    if (!state || typeof state.id !== 'string' || !state.id.trim() || state.id.length > 100 || ids.has(state.id) ||
        typeof state.name !== 'string' || !state.name.trim() || state.name.length > 24 || names.has(state.name.trim()) ||
        !Number.isFinite(state.x) || !Number.isFinite(state.y) || Math.abs(state.x) > 100000 || Math.abs(state.y) > 100000 ||
        typeof state.accepting !== 'boolean' || (state.note != null && (typeof state.note !== 'string' || state.note.length > 500))) {
      throw new Error('Die Datei enthält einen ungültigen Zustand oder doppelte Zustandskennungen.');
    }
    ids.add(state.id);
    names.add(state.name.trim());
    states.push({ id: state.id, name: state.name.trim(), ...openStatePosition({ x: state.x, y: state.y }, states),
      accepting: state.accepting, note: state.note ?? '' });
  }
  if (data.start !== null && !ids.has(data.start)) throw new Error('Der Startzustand ist in der Datei nicht vorhanden.');
  const transitions = data.transitions.map(edge => {
    if (!edge || typeof edge.from !== 'string' || typeof edge.to !== 'string' || typeof edge.symbol !== 'string') {
      throw new Error('Die Datei enthält einen ungültigen Übergang.');
    }
    return { from: edge.from, to: edge.to, symbol: edge.symbol };
  });
  const nextState = Number.isSafeInteger(data.nextState) && data.nextState >= 0 && data.nextState < 1000000000
    ? data.nextState : states.length;
  const model = { version: 1, alphabet: [...(requiredAlphabet ?? data.alphabet)], states, transitions, start: data.start, nextState };
  const { errors } = validate(model);
  if (errors.length) throw new Error(errors[0]);
  if (data.curves !== undefined) {
    if (!Array.isArray(data.curves)) throw new Error('Die Datei enthält ungültige Pfeilkrümmungen.');
    const slots = new Map(transitions.map(edge => [JSON.stringify([edge.from, edge.symbol]), edge]));
    const curves = data.curves.map(entry => {
      const key = JSON.stringify([entry?.from, entry?.symbol]);
      const edge = slots.get(key);
      if (!edge || !validCurve(entry.curve, edge.from === edge.to)) {
        throw new Error('Die Datei enthält eine ungültige oder doppelte Pfeilkrümmung.');
      }
      slots.delete(key);
      const { offset, angle, size } = entry.curve;
      return { from: edge.from, symbol: edge.symbol, curve: edge.from === edge.to ? { angle, size } : { offset } };
    });
    if (curves.length) {
      model.curves = curves;
      limitStoredCurves(model);
    }
  }
  return model;
}

