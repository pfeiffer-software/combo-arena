import { readModel } from './automaton/validation.js';

export function localWorkspace(getStorage, mode, temporary = false) {
  const key = 'combo-arena:v1:' + mode;
  function read(suffix) {
    if (temporary) return null;
    return getStorage().getItem(key + suffix);
  }
  function write(suffix, value) {
    if (temporary) return;
    getStorage().setItem(key + suffix, JSON.stringify(value));
  }
  return {
    loadModel(alphabet) {
      const json = read(':modell');
      return json === null ? null : readModel(json, alphabet);
    },
    saveModel(model) { write(':modell', model); },
    clearModel() { if (!temporary) getStorage().removeItem(key + ':modell'); },
    loadTests() {
      const json = read(':tests');
      if (json === null) return [];
      const rows = JSON.parse(json);
      if (!Array.isArray(rows)) throw new Error('Gespeichertes Testprotokoll ist ungültig.');
      return rows.filter(row => row && typeof row.sequence === 'string' && row.prediction &&
        (row.prediction.positions === null || Array.isArray(row.prediction.positions)));
    },
    saveTests(rows) { write(':tests', rows); },
  };
}
