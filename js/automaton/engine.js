export function compile(model) {
  const states = new Map(model.states.map(state => [state.id, state]));
  const alphabet = new Set(model.alphabet);
  const rows = new Map([...states.keys()].map(id => [id, new Map()]));
  for (const { from, symbol, to } of model.transitions) {
    const row = rows.get(from);
    if (!row || !states.has(to) || !alphabet.has(symbol)) continue;
    row.set(symbol, row.has(symbol) ? null : to);
  }
  return { states, alphabet, rows, start: states.has(model.start) ? model.start : null };
}

export class Automaton {
  constructor(compiled) {
    this.definition = compiled;
    this.reset();
  }

  reset() {
    this.current = this.definition.start;
    this.error = this.current === null ? 'Ein Startzustand fehlt.' : '';
  }

  get accepting() {
    return this.definition.states.get(this.current)?.accepting ?? false;
  }

  step(symbol) {
    if (this.error) return false;
    if (!this.definition.alphabet.has(symbol)) {
      this.error = 'Ungültiges Eingabezeichen „' + symbol + '“.';
      return false;
    }
    const to = this.definition.rows.get(this.current).get(symbol);
    if (to == null) {
      const name = this.definition.states.get(this.current).name;
      this.error = to === null
        ? 'Angehalten. Für ' + name + ' bei „' + symbol + '“ ist der Übergang mehrdeutig.'
        : 'Angehalten. Für ' + name + ' bei „' + symbol + '“ fehlt ein Übergang.';
      return false;
    }
    this.current = to;
    return true;
  }
}
