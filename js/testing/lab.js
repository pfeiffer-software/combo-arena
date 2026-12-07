import { byId, connectTabs, escape, fmt, icon, switchTabs } from '../dom.js';
import { parseSequence } from '../automaton/validation.js';
import { firstDifference, readPrediction, referencePositions, Simulation } from './results.js';
import { createMillionSource, createSource, lengths, makeStressRun, millionLength } from './stress.js';

const positionsText = positions => {
  if (!positions.length) return '—';
  const head = positions.slice(0, 20).map(fmt).join(', ');
  return positions.length > 20 ? head + ' … (' + fmt(positions.length) + ' Positionen)' : head;
};
const tab = (id, label) => `<button type="button" id="tab-${id}" data-tab="${id}" role="tab" aria-controls="lab-${id}">${label}</button>`;
const protocolRule = 'aba-ohne-ueberlappung';

function stressMarkup() {
  return `<div id="lab-stress" class="lab-content stress" role="tabpanel" aria-labelledby="tab-stress" hidden>
    <div id="stress-result" class="run-result" aria-live="polite">Der Automat merkt sich nur seinen aktuellen Zustand. Generator und Auswertung führen eigene Zähler.</div>
    <progress id="stress-progress" max="1" value="0" aria-label="Fortschritt des Belastungstests" hidden></progress>
    <div class="form-pair">
      <label>Eingaben <select id="stress-length">${lengths.map(value => `<option value="${value}">${fmt(value)}</option>`).join('')}</select></label>
      <label>Generator <select id="stress-kind"><option value="random">Zufallsfolge</option><option value="alternate">Abwechselnd A und B</option><option value="repeat">Muster wiederholen</option></select></label>
    </div>
    <label id="stress-seed-wrap">Seed <input type="number" id="stress-seed" value="42" step="1" min="0" max="4294967295"></label>
    <label id="stress-pattern-wrap" hidden>Muster <input id="stress-pattern" autocomplete="off" spellcheck="false"></label>
    <div class="test-buttons"><button type="button" class="primary" id="stress-start">${icon('play')} Starten</button>
      <button type="button" id="stress-cancel" disabled>Abbrechen</button></div>
  </div>`;
}

export function labMarkup({ exercise, teacher }) {
  return `<section class="panel lab" id="lab" aria-labelledby="lab-heading">
    <div class="panel-heading lab-heading"><h2 id="lab-heading">${icon('flask', 19)} ${exercise ? 'Wortsimulation' : teacher ? 'Testlabor' : 'Automaten testen'}</h2>
      ${teacher ? '<button type="button" id="stress-million">1.000.000 Eingaben testen</button>' : ''}</div>
    ${!teacher ? '' : `<div id="lab-tabs" class="tabs" role="tablist" aria-label="Testarten">
      ${tab('manual', 'Einzeltest')}${tab('stress', 'Belastungstest')}${tab('log', 'Protokoll')}
    </div>`}
    <div id="lab-manual" class="lab-content" ${teacher ? 'role="tabpanel" aria-labelledby="tab-manual"' : ''}>
      <label for="sequence">Eingabefolge</label>
      <textarea id="sequence" rows="1" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Leer lassen für ε"></textarea>
      ${!teacher ? '' : `<details class="prediction" id="prediction">
        <summary>Eigene Erwartung</summary>
        <div class="prediction-fields">
          <label>Anzahl <input id="prediction-count" type="number" min="0" step="1" placeholder="–"></label>
          <label>Positionen ab 1 <input id="prediction-positions" inputmode="text" placeholder="Optional"></label>
        </div>
      </details>`}
      <div class="test-buttons">
        <button type="button" class="primary" id="run-all">${icon('play')} Ausführen</button>
        <button type="button" id="run-step">${icon('step')} Einzelschritt</button>
        ${teacher ? `<button type="button" id="run-auto" title="Automatisch animiert ausführen oder pausieren">${icon('play')} Auto</button>` : ''}
        <button type="button" class="icon-btn" id="reset-test" title="Test zurücksetzen" aria-label="Test zurücksetzen">${icon('reset')}</button>
      </div>
      <p class="error" id="lab-error" role="alert" hidden></p>
      <div id="run-result" class="run-result" aria-live="polite"></div>
      ${exercise ? '' : `<details id="position-pages" class="prediction" hidden><summary>Alle Auslösepositionen</summary>
        <div class="run-result" id="position-page"></div>
        <div class="test-buttons"><button type="button" id="page-back">Zurück</button><button type="button" id="page-next">Weiter</button></div>
      </details>`}
      ${!teacher ? '' : `<div class="lab-actions">
        <label class="checkbox"><input type="checkbox" id="reference"> Referenz anzeigen</label>
        <button id="save-test" type="button">${icon('plus', 15)} Speichern</button>
      </div>`}
    </div>
    ${teacher ? stressMarkup() : ''}
    ${!teacher ? '' : `<div id="lab-log" class="lab-content" role="tabpanel" aria-labelledby="tab-log" hidden>
      <div id="test-log"></div>
    </div>`}
  </section>`;
}

export function mountLab({ exercise, teacher, definition, onStart, onInput, onFrame, persist, initialRows, report }) {
  const input = byId('sequence'), result = byId('run-result');
  let run = null, prediction = null, reference = null, timer = null, job = null;
  let stressTimer = null, stressJob = null, stressLauncher = null, stressShown = false, concealed = false, activeRow = null;
  let positionPage = 0;
  let rows = (initialRows ?? []).map(row => row.rule === protocolRule ? row : { ...row, stale: true });
  const referenceOn = () => teacher && byId('reference').checked;
  const stateName = id => definition().states.get(id)?.name ?? '—';

  function error(message = '') {
    byId('lab-error').textContent = message;
    byId('lab-error').hidden = !message;
  }

  function stopTimer() {
    clearTimeout(timer);
    timer = null;
    job = null;
  }

  function detach(message = '') {
    stopTimer();
    run = prediction = reference = activeRow = null;
    positionPage = 0;
    error(message);
    render();
  }

  function prepare() {
    const sequence = parseSequence(input.value, [...definition().alphabet]);
    if (teacher && byId('prediction-count').validity.badInput) throw new Error('Gib für die erwartete Anzahl eine ganze Zahl ein.');
    prediction = teacher ? readPrediction(byId('prediction-count').value, byId('prediction-positions').value, sequence.length) : null;
    run = new Simulation(definition(), sequence, !exercise);
    reference = null;
    positionPage = 0;
    error();
    onStart(run);
    return run;
  }

  function renderSequence() {
    const { processed, sequence, machine } = run;
    const recent = sequence.slice(Math.max(0, processed - 19), processed);
    const failed = Boolean(machine.error && processed < sequence.length);
    const last = processed && !failed ? recent.slice(-1) : '';
    const before = last ? recent.slice(0, -1) : recent;
    const notProcessed = sequence.slice(processed + (failed ? 1 : 0), processed + 20);
    const consumed = (processed > recent.length ? '…' : '') + before;
    return `<div class="sequence-strip" aria-label="Verarbeitet: ${processed} von ${sequence.length}">
      <span class="consumed" title="Verarbeitet">${escape(consumed)}</span>
      ${last || failed ? `<strong class="${failed ? 'blocked' : ''}" title="${failed ? 'Angehalten bei' : 'Zuletzt verarbeitet'}">${escape(failed ? sequence[processed] : last)}</strong>` : ''}
      <span class="pending" title="Noch offen">${escape(notProcessed)}${sequence.length > processed + 20 ? '…' : ''}</span>
      ${sequence.length ? '' : '<span>ε</span>'}
    </div>`;
  }

  function renderComparison() {
    const complete = run.done;
    const { count, positions } = prediction;
    let markup = '';
    if (count !== null) {
      const difference = positions ? firstDifference(positions, run.positions) : null;
      const agrees = count === run.hits && difference === null;
      markup += `<p>Eigene Erwartung <strong>${fmt(count)}</strong>${positions ? ' · Positionen ' + positionsText(positions) : ''}${complete ?
        ' · ' + (agrees ? 'stimmt überein' : 'weicht ab') : ''}</p>`;
      if (complete && difference !== null) markup += `<p>Erste Abweichung zur eigenen Erwartung bei Eingabe ${fmt(difference)}.</p>`;
    }
    if (referenceOn() && (complete || run.machine.error)) {
      reference ??= referencePositions(run.sequence);
      const difference = firstDifference(reference, run.positions);
      markup += `<p>Referenz <strong>${fmt(reference.length)}</strong> · Positionen ${positionsText(reference)}</p>
        <p class="verdict ${complete && difference === null ? 'pass' : 'fail'}">${complete && difference === null ?
          'Dieser Testfall ist bestanden.' : 'Dieser Testfall ist nicht bestanden.'}
          ${difference !== null ? 'Erste Abweichung bei Eingabe ' + fmt(difference) + '.' : ''}</p>`;
    }
    return markup;
  }

  function render() {
    if (teacher) {
      byId('run-auto').innerHTML = job === 'auto' ? icon('pause') + ' Pause' : icon('play') + ' Auto';
      byId('run-auto').disabled = job === 'batch';
      byId('save-test').disabled = !run || (!run.done && !run.machine.error);
    }
    byId('run-all').textContent = job === 'batch' ? 'Pausieren' : 'Ausführen';
    if (job !== 'batch') byId('run-all').prepend(iconNode('play'));
    byId('run-step').disabled = job !== null || Boolean(run && (run.done || run.machine.error));
    if (!run) {
      result.innerHTML = '<p class="empty-result">Bereit für eine Eingabefolge.</p>';
      paintPositionPage();
      return;
    }
    const label = exercise
      ? (run.done ? `<strong class="verdict ${run.machine.accepting ? 'pass' : 'fail'}">${run.machine.accepting ? 'Akzeptiert' : 'Nicht akzeptiert'}</strong>` : '')
      : '';
    const activeCharacter = run.machine.error ? run.sequence[run.processed] : run.last?.symbol;
    const transition = run.last ? stateName(run.last.from) + ' ' + run.last.symbol + ' → ' + stateName(run.last.to) : '—';
    const trace = concealed ? '' : `<p class="trace">Zustand <strong>${escape(stateName(run.machine.current))}</strong> · Übergang <strong>${escape(transition)}</strong></p>`;
    const failure = run.machine.error && concealed ? 'Verarbeitung angehalten.' : run.machine.error;
    result.innerHTML = `${renderSequence()}<div class="result-meta">
      <span>Verarbeitet <strong>${fmt(run.processed)}/${fmt(run.sequence.length)}</strong></span>
      ${activeCharacter ? `<span>${run.machine.error ? 'Halt bei' : 'Zeichen'} <strong>${escape(activeCharacter)}</strong></span>` : ''}
      ${label}</div>${trace}
      ${run.machine.error ? `<p class="verdict fail">${escape(failure)}</p>` : ''}
      ${!exercise ? `<p>Spezialattacken <strong>${fmt(run.hits)}</strong> · Positionen <strong>${positionsText(run.positions)}</strong></p>` : ''}
      ${teacher ? renderComparison() : ''}`;
    paintPositionPage();
  }

  function paintPositionPage() {
    if (exercise) return;
    const details = byId('position-pages');
    const actual = run?.positions ?? [];
    const expected = referenceOn() ? reference ?? [] : [];
    const length = Math.max(actual.length, expected.length, prediction?.positions?.length ?? 0);
    details.hidden = length <= 20;
    if (details.hidden) { details.open = false; return; }
    const size = 40, pages = Math.ceil(length / size);
    positionPage = Math.min(positionPage, pages - 1);
    const offset = positionPage * size;
    const line = (label, items) => '<p>' + label + ' <strong>' +
      (items.slice(offset, offset + size).map(fmt).join(', ') || '—') + '</strong></p>';
    byId('position-page').innerHTML = '<p>Seite ' + fmt(positionPage + 1) + ' von ' + fmt(pages) + '</p>' +
      line('Tatsächlich', actual) + (expected.length ? line('Referenz', expected) : '') +
      (prediction?.positions ? line('Eigene Erwartung', prediction.positions) : '');
    byId('page-back').disabled = positionPage === 0;
    byId('page-next').disabled = positionPage + 1 >= pages;
  }

  function iconNode(name) {
    const template = document.createElement('template');
    template.innerHTML = icon(name);
    return template.content.firstChild;
  }

  function snapshot() {
    return {
      sequence: run.sequence, prediction, actual: { count: run.hits, positions: [...run.positions], processed: run.processed },
      reference: referenceOn() ? [...(reference ?? referencePositions(run.sequence))] : null,
      stopped: !!run.machine.error, stale: false, rule: protocolRule,
    };
  }

  function save() {
    if (!run || (!run.done && !run.machine.error)) return;
    if (activeRow === null) {
      activeRow = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
      rows.unshift({ id: activeRow, ...snapshot() });
    } else rows = rows.map(row => row.id === activeRow ? { id: activeRow, ...snapshot() } : row);
    persist(rows);
    renderLog();
  }

  function completeFrame(last = null, animate = false) {
    if (run.done || run.machine.error) stopTimer();
    onFrame(run, last, animate);
    render();
    if ((run.done || run.machine.error) && activeRow !== null) save();
  }

  function tryManual(action) {
    try { action(); }
    catch (exception) { stopTimer(); error(exception.message); render(); }
  }

  function one() {
    if (!run) prepare();
    const next = run.sequence[run.processed];
    if (next !== undefined && !run.machine.error) onInput(next);
    const last = run.step();
    completeFrame(last, true);
  }

  function batch() {
    if (job === 'batch') { stopTimer(); render(); return; }
    const resume = run && !run.done && !run.machine.error;
    stopTimer();
    if (!resume) prepare();
    job = 'batch';
    batchTick();
  }

  function batchTick() {
    timer = null;
    for (let index = 0; index < 4096 && !run.done && !run.machine.error; index++) run.step();
    completeFrame(run.last);
    if (job === 'batch') timer = setTimeout(batchTick, 0);
  }

  function auto() {
    if (job === 'auto') { stopTimer(); render(); return; }
    if (!run || run.done || run.machine.error) prepare();
    job = 'auto';
    function tick() {
      one();
      if (job === 'auto') timer = setTimeout(tick, 680);
    }
    tick();
  }
  byId('run-all').onclick = () => tryManual(batch);
  byId('run-step').onclick = () => tryManual(one);
  byId('reset-test').onclick = () => tryManual(() => { stopTimer(); prepare(); render(); });
  input.oninput = () => {
    if (run) { detach(); onStart(null); }
    else error();
  };
  input.onkeydown = event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); tryManual(batch); }
  };

  if (!exercise) {
    byId('page-back').onclick = () => { positionPage--; paintPositionPage(); };
    byId('page-next').onclick = () => { positionPage++; paintPositionPage(); };
  }
  if (teacher) {
    byId('stress-cancel').onclick = () => stopStress('Belastungstest abgebrochen.');
    byId('stress-start').onclick = () => startStress();
    byId('stress-million').onclick = () => {
      switchTabs(byId('lab-tabs'), 'stress');
      startStress({ source: createMillionSource(), length: millionLength });
    };
    byId('stress-kind').onchange = event => {
      byId('stress-seed-wrap').hidden = event.target.value !== 'random';
      byId('stress-pattern-wrap').hidden = event.target.value !== 'repeat';
    };
    connectTabs(byId('lab-tabs'), 'manual');
    byId('run-auto').onclick = () => tryManual(auto);
    for (const id of ['prediction-count', 'prediction-positions']) byId(id).oninput = input.oninput;
    byId('reference').onchange = () => { render(); if (activeRow !== null) save(); };
    byId('save-test').onclick = () => { save(); report('Testfall im Protokoll gespeichert.'); };
    byId('test-log').onclick = event => {
      const button = event.target.closest('button[data-row]');
      if (!button) return;
      const row = rows.find(item => item.id === button.dataset.row);
      if (!row) return;
      if (button.dataset.action === 'remove') {
        rows = rows.filter(item => item !== row);
        if (row.id === activeRow) activeRow = null;
        persist(rows);
        renderLog();
        return;
      }
      detach();
      input.value = row.sequence;
      const { count, positions } = row.prediction;
      byId('prediction-count').value = count ?? '';
      byId('prediction-positions').value = positions?.join(', ') ?? '';
      byId('prediction').open = count !== null;
      byId('reference').checked = row.reference !== null;
      switchTabs(byId('lab-tabs'), 'manual');
      input.focus();
      activeRow = row.id;
      tryManual(batch);
    };
    renderLog();
  }

  function renderLog() {
    if (!teacher) return;
    byId('test-log').innerHTML = rows.length ? rows.map(row => {
      const { sequence, prediction, actual, reference, stopped, stale, id } = row;
      const expected = prediction.count === null ? '—' : fmt(prediction.count) +
        (prediction.positions ? ' · ' + positionsText(prediction.positions) : '');
      const referenceMismatch = reference && firstDifference(reference, actual.positions) !== null;
      const predictionMismatch = prediction.count !== null && (prediction.count !== actual.count ||
        (prediction.positions && firstDifference(prediction.positions, actual.positions) !== null));
      const status = stale ? 'Veraltet' : stopped || referenceMismatch ? 'Nicht bestanden'
        : reference ? 'Referenztest bestanden' : predictionMismatch ? 'Erwartung weicht ab'
          : prediction.count !== null ? 'Erwartung erfüllt' : 'Ausgeführt';
      return `<article class="log-row"><div><strong class="log-word">${escape(sequence.slice(0, 52)) || 'ε'}${sequence.length > 52 ? '…' : ''}</strong>
        <span class="badge">${status}</span></div>
        <p>Erwartung ${expected} · Ist ${fmt(actual.count)} bei ${positionsText(actual.positions)}
          ${reference ? ' · Referenz ' + fmt(reference.length) + ' bei ' + positionsText(reference) : ''}</p>
        <div class="log-actions"><button type="button" data-row="${escape(id)}" data-action="run">Erneut ausführen</button>
        <button type="button" data-row="${escape(id)}" data-action="remove">Löschen</button></div></article>`;
    }).join('') : '<p class="empty-result">Gespeicherte Testfälle erscheinen hier.</p>';
  }

  function stopStress(message) {
    clearTimeout(stressTimer);
    stressTimer = stressJob = null;
    byId('stress-progress').hidden = true;
    byId('stress-start').disabled = false;
    byId('stress-million').disabled = false;
    if (document.activeElement === byId('stress-cancel')) stressLauncher?.focus();
    byId('stress-cancel').disabled = true;
    if (message) {
      byId('stress-result').hidden = false;
      byId('stress-result').textContent = message;
    }
  }

  function teacherStressSettings() {
    const kind = byId('stress-kind').value;
    const rawSeed = byId('stress-seed').value;
    const source = createSource(kind, rawSeed === '' ? NaN : Number(rawSeed),
      kind === 'repeat' ? parseSequence(byId('stress-pattern').value, ['A', 'B']) : '');
    return { source, length: Number(byId('stress-length').value) };
  }

  function startStress(settings = null) {
    try {
      const { source, length } = settings ?? teacherStressSettings();
      stressJob = makeStressRun(definition(), source, length);
      stressShown = true;
      const progress = byId('stress-progress');
      progress.value = 0;
      progress.hidden = false;
      stressLauncher = byId(settings ? 'stress-million' : 'stress-start');
      const cancel = byId('stress-cancel');
      cancel.disabled = false;
      if (document.activeElement === stressLauncher) cancel.focus();
      byId('stress-start').disabled = true;
      byId('stress-million').disabled = true;
      byId('stress-result').hidden = false;
      byId('stress-result').textContent = 'Belastungstest läuft …';
      function tick() {
        const finished = stressJob.advance();
        const output = stressJob.result;
        progress.value = output.checked / length;
        if (!finished) { stressTimer = setTimeout(tick, 0); return; }
        const { processed, states, expected, actual, falseHits, missedHits, missedAfterStop,
          deviations, firstDifference: difference, stoppedAt } = output;
        const passed = stoppedAt === null && deviations === 0;
        stopStress();
        const verdict = passed ? (length === millionLength
          ? 'Alle 1.000.000 Eingaben wurden entsprechend der Spielregel verarbeitet.' : 'Dieser Belastungstest ist bestanden.')
          : 'Dieser Belastungstest ist nicht bestanden.';
        byId('stress-result').innerHTML = `<p class="stress-verdict verdict ${passed ? 'pass' : 'fail'}">${verdict}</p>
          <dl class="stress-stats">
            <div class="stress-states"><dt>Zustände</dt><dd>${fmt(states)}</dd></div>
            <div><dt>Verarbeitete Eingaben</dt><dd>${fmt(processed)} <small>/ ${fmt(length)}</small></dd></div>
            <div><dt>Erwartete Spezialattacken</dt><dd>${fmt(expected)}</dd></div>
            <div><dt>Ausgelöste Spezialattacken</dt><dd>${fmt(actual)}</dd></div>
            <div><dt>Fälschlich ausgelöst</dt><dd>${fmt(falseHits)}</dd></div>
            <div><dt>Übersehene Spezialattacken</dt><dd>${fmt(missedHits)}</dd></div>
          </dl>
          <p>Abweichende Auslösungen <strong>${fmt(deviations)}</strong>${difference !== null ? ' · Erste bei ' + fmt(difference) : ''}</p>
          ${stoppedAt === null ? '' : `<p>Halt bei Eingabe ${fmt(stoppedAt)}. ${concealed ? '' : escape(output.error)}
            Auf nicht verarbeitete Positionen entfallen ${fmt(missedAfterStop)} erwartete Treffer.</p>`}
          <p class="stress-note">Das Ergebnis gilt für diese Eingabefolge.</p>`;
      }
      stressTimer = setTimeout(tick, 0);
    } catch (exception) { stopStress(exception.message); }
  }

  render();
  return {
    detach,
    pauseBatch() {
      if (job !== 'batch') return () => {};
      clearTimeout(timer);
      timer = null;
      return () => { if (job === 'batch' && timer === null) timer = setTimeout(batchTick, 0); };
    },
    conceal(value) { concealed = value; render(); if (value && stressShown && !stressJob) stopStress('Starte den Belastungstest für die ausgeblendete Ansicht erneut.'); },
    modelChanged() {
      detach();
      if (stressShown) stopStress('Automat geändert. Starte einen neuen Belastungstest.');
      if (rows.some(row => !row.stale)) { rows = rows.map(row => ({ ...row, stale: true })); persist(rows); }
      renderLog();
    },
  };
}
