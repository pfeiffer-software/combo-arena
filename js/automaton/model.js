export const gameAlphabet = Object.freeze(['A', 'B']);
export const copy = model => structuredClone(model);

function removeCurves(model, matches) {
  if (!model.curves) return;
  const remaining = model.curves.filter(curve => !matches(curve));
  if (remaining.length) model.curves = remaining;
  else delete model.curves;
}

export function setCurves(model, edges, curve) {
  removeCurves(model, current => edges.some(edge => current.from === edge.from && current.symbol === edge.symbol));
  if (curve) (model.curves ??= []).push(...edges.map(({ from, symbol }) => ({ from, symbol, curve })));
}

export function sameRules(a, b) {
  const rules = model => [
    model.alphabet, model.start, model.states.map(({ id, name, accepting, note }) => [id, name, accepting, note]),
    model.transitions.map(({ from, symbol, to }) => [from, symbol, to]),
  ];
  return JSON.stringify(rules(a)) === JSON.stringify(rules(b));
}

export function blank(alphabet = gameAlphabet) {
  return {
    version: 1, alphabet: [...alphabet], start: 's0',
    states: [{ id: 's0', name: 'q0', x: 180, y: 170, accepting: false, note: '' }],
    transitions: [], nextState: 1,
  };
}

export function addState(model, position) {
  while (model.states.some(state => state.id === 's' + model.nextState || state.name === 'q' + model.nextState)) {
    model.nextState++;
  }
  const index = model.nextState++;
  const state = { id: 's' + index, name: 'q' + index, ...position, accepting: false, note: '' };
  model.states.push(state);
  return state.id;
}

export function removeState(model, id) {
  model.states = model.states.filter(state => state.id !== id);
  model.transitions = model.transitions.filter(edge => edge.from !== id && edge.to !== id);
  removeCurves(model, curve => !model.transitions.some(edge => edge.from === curve.from && edge.symbol === curve.symbol));
  if (model.start === id) model.start = null;
}

export function setTransition(model, from, symbol, to, previous = null) {
  const occupied = model.transitions.find(edge => edge !== previous && edge.from === from && edge.symbol === symbol);
  if (occupied) throw new Error('Für diesen Zustand und dieses Zeichen gibt es bereits einen Übergang.');
  if (previous) {
    if (previous.from !== from || previous.symbol !== symbol || previous.to !== to) {
      removeCurves(model, curve => curve.from === previous.from && curve.symbol === previous.symbol);
    }
    Object.assign(previous, { from, symbol, to });
  }
  else model.transitions.push({ from, symbol, to });
}

export function removeTransition(model, from, symbol) {
  model.transitions = model.transitions.filter(edge => edge.from !== from || edge.symbol !== symbol);
  removeCurves(model, curve => curve.from === from && curve.symbol === symbol);
}

export function setAlphabet(model, alphabet) {
  model.alphabet = alphabet;
  model.transitions = model.transitions.filter(edge => alphabet.includes(edge.symbol));
  removeCurves(model, curve => !alphabet.includes(curve.symbol));
}

export function makeHistory(initial, notify) {
  let current = copy(initial);
  const past = [], future = [];
  function commit(next, label) {
    if (JSON.stringify(next) === JSON.stringify(current)) return false;
    past.push(current);
    if (past.length > 100) past.shift();
    future.length = 0;
    current = copy(next);
    notify(current, label);
    return true;
  }
  return {
    get current() { return current; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    commit,
    edit(change, label) {
      const next = copy(current);
      change(next);
      return commit(next, label);
    },
    undo() {
      if (!past.length) return;
      future.push(current);
      current = past.pop();
      notify(current, 'Änderung rückgängig gemacht.');
    },
    redo() {
      if (!future.length) return;
      past.push(current);
      current = future.pop();
      notify(current, 'Änderung wiederhergestellt.');
    },
  };
}
