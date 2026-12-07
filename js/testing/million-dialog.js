import { compile } from '../automaton/engine.js';
import { copy } from '../automaton/model.js';
import { escape, fmt } from '../dom.js';
import { createMillionSource, makeStressRun, millionLength } from './stress.js';

export function mountMillionShortcut(getModel, pauseSimulation) {
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || (event.code !== 'KeyM' && event.key.toLowerCase() !== 'm') ||
      !event.ctrlKey || !event.altKey || !event.shiftKey || event.metaKey) return;
    event.preventDefault();
    if (event.repeat || document.querySelector('dialog[open]')) return;
    openMillionDialog(copy(getModel()), pauseSimulation);
  }, { capture: true });
}

function openMillionDialog(model, pauseSimulation) {
  const dialog = document.createElement('dialog');
  dialog.id = 'million-dialog';
  dialog.setAttribute('aria-labelledby', 'million-title');
  dialog.innerHTML = `<div class="dialog-heading"><h2 id="million-title">Eine Million Eingaben</h2></div>
    <div class="million-content">
      <p>Kann dein Automat eine Million Eingaben verarbeiten?</p>
      <dl class="stress-stats" id="million-summary">
        <div class="stress-states"><dt>Zustände</dt><dd>${fmt(model.states.length)}</dd></div>
        <div><dt>Eingaben für den Test</dt><dd>${fmt(millionLength)}</dd></div>
      </dl>
      <div id="million-running" hidden>
        <progress id="million-progress" max="${millionLength}" value="0" aria-label="Fortschritt des Millionentests"></progress>
        <p>Verarbeitete Eingaben <strong id="million-processed">0</strong> / ${fmt(millionLength)}</p>
      </div>
      <div id="million-result" class="run-result" role="status"></div>
    </div>
    <div class="dialog-actions">
      <button type="button" id="million-close">Schließen</button>
      <button type="button" id="million-cancel" hidden>Abbrechen</button>
      <button type="button" class="primary" id="million-start" autofocus>Millionentest starten</button>
    </div>`;
  const part = name => dialog.querySelector('#million-' + name);
  const start = part('start'), cancel = part('cancel'), close = part('close');
  const result = part('result'), running = part('running'), summary = part('summary');
  let timer = null;
  const resumeSimulation = pauseSimulation();

  function stop() {
    clearTimeout(timer);
    timer = null;
    running.hidden = true;
    start.hidden = false;
    if (document.activeElement === cancel) start.focus();
    cancel.hidden = true;
  }

  start.onclick = () => {
    if (timer !== null) return;
    const job = makeStressRun(compile(model), createMillionSource(), millionLength);
    summary.hidden = true;
    result.textContent = '';
    running.hidden = false;
    part('progress').value = 0;
    part('processed').textContent = '0';
    cancel.hidden = false;
    cancel.focus();
    start.hidden = true;
    function tick() {
      if (!dialog.open) return;
      const done = job.advance();
      part('progress').value = job.result.checked;
      part('processed').textContent = fmt(job.result.processed);
      if (!done) { timer = setTimeout(tick, 0); return; }
      stop();
      result.innerHTML = resultMarkup(job.result);
    }
    timer = setTimeout(tick, 0);
  };
  cancel.onclick = () => {
    stop();
    summary.hidden = false;
    result.textContent = 'Millionentest abgebrochen.';
  };
  close.onclick = () => dialog.close();
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    dialog.remove();
    resumeSimulation();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function resultMarkup({ states, processed, expected, actual, falseHits, missedHits, deviations, stoppedAt, error }) {
  const passed = processed === millionLength && deviations === 0;
  const heading = passed ? 'Alle 1.000.000 Eingaben wurden entsprechend der Spielregel verarbeitet.'
    : stoppedAt === null ? 'Die Spezialattacken weichen von der Spielregel ab.' : 'Der Automat konnte die Folge nicht vollständig verarbeiten.';
  return `<p class="stress-verdict verdict ${passed ? 'pass' : 'fail'}">${heading}</p>
    <dl class="stress-stats">
      <div class="stress-states"><dt>Zustände</dt><dd>${fmt(states)}</dd></div>
      <div class="stress-states"><dt>Verarbeitete Eingaben</dt><dd>${fmt(processed)}</dd></div>
      <div><dt>Erwartete Spezialattacken</dt><dd>${fmt(expected)}</dd></div>
      <div><dt>Ausgelöste Spezialattacken</dt><dd>${fmt(actual)}</dd></div>
      <div><dt>Fälschlich ausgelöst</dt><dd>${fmt(falseHits)}</dd></div>
      <div><dt>Übersehene Spezialattacken</dt><dd>${fmt(missedHits)}</dd></div>
    </dl>
    ${stoppedAt === null ? '' : `<p>Halt bei Eingabe ${fmt(stoppedAt)}. ${escape(error)}
      Die erwarteten Treffer beziehen sich auf die gesamte Folge.</p>`}
    <p class="stress-note">Das Ergebnis gilt für diese Eingabefolge.</p>`;
}
