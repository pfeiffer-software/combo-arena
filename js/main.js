import { byId, escape, icon } from './dom.js';
import { compile } from './automaton/engine.js';
import { editorMarkup, mountEditor } from './automaton/editor.js';
import { blank, gameAlphabet, makeHistory, sameRules, setAlphabet } from './automaton/model.js';
import { diagnoses, preset, presetNames } from './automaton/presets.js';
import { parseAlphabet } from './automaton/validation.js';
import { gameMarkup, mountGame } from './game/game.js';
import { labMarkup, mountLab } from './testing/lab.js';
import { mountMillionShortcut } from './testing/million-dialog.js';
import { Simulation } from './testing/results.js';
import { localWorkspace } from './storage.js';

const params = new URLSearchParams(location.search);
const modes = { entwicklung: 'Entwicklermodus', demo: 'Demonstration', uebung: 'Übungsmodus', lehrkraft: 'Lehrkraftmodus', reserve: 'Reserve' };
const requested = params.get('modus');
const mode = Object.hasOwn(modes, requested) ? requested : 'entwicklung';
const demo = mode === 'demo', exercise = mode === 'uebung', teacher = mode === 'lehrkraft';
const reserve = mode === 'reserve';
const validPreset = name => Object.hasOwn(presetNames, name);
const prepared = teacher && validPreset(params.get('ansicht')) ? params.get('ansicht') : null;
const temporary = !!prepared;
const tabKey = 'combo-arena:unterrichtsentwurf';
const modeKey = 'combo-arena:letzter-modus';
const validDraft = id => typeof id === 'string' && /^[a-f0-9]{24}$/.test(id);
const validLevel = value => /^[123]$/.test(value ?? '') ? Number(value) : 0;

function readTabDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(tabKey));
    if (validDraft(saved?.id)) return { id: saved.id, level: validLevel(saved.level) };
  } catch { /* URLs remain usable without session storage. */ }
  return null;
}

function rememberTabDraft(context) {
  try {
    if (context) sessionStorage.setItem(tabKey, JSON.stringify(context));
    else sessionStorage.removeItem(tabKey);
  } catch { /* The current URL still identifies its draft. */ }
}

function updateAddress() {
  window.history.replaceState(null, '', '?' + params + location.hash);
}

function markTabMode() {
  try {
    const previous = sessionStorage.getItem(modeKey);
    sessionStorage.setItem(modeKey, mode);
    return previous;
  } catch { return null; }
}

if (mode === 'entwicklung' && params.get('leer') === '1') {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  params.set('modus', mode);
  params.set('entwurf', id);
  params.delete('leer');
  updateAddress();
}
const explicitDraft = params.get('entwurf');
const context = validDraft(explicitDraft) ? { id: explicitDraft, level: validLevel(params.get('hilfe')) }
  : mode === 'entwicklung' ? null : readTabDraft();
if (!reserve && context && !validDraft(explicitDraft)) {
  params.set('entwurf', context.id);
  if (context.level) params.set('hilfe', context.level);
  updateAddress();
}
if (!reserve) rememberTabDraft(context);
const previousMode = reserve ? null : markTabMode();
const adoptStudent = teacher && !params.has('ansicht') && previousMode === 'entwicklung';
if (adoptStudent) {
  params.set('ansicht', 'schueler');
  updateAddress();
}
const presentation = teacher && params.get('ansicht') === 'schueler';
if (!reserve) window.addEventListener('pageshow', event => {
  if (event.persisted) { rememberTabDraft(context); markTabMode(); }
});
const draft = mode === 'entwicklung' ? context?.id : null;
const level = mode === 'entwicklung' ? validLevel(params.get('hilfe')) : 0;
const studentWorkspace = id => id ? 'entwicklung:entwurf:' + id : 'entwicklung';
const workspace = presentation ? 'lehrkraft:schueler:' + (context?.id ?? 'standard')
  : mode === 'entwicklung' ? studentWorkspace(draft) : mode;
const storage = reserve ? null : localWorkspace(() => window.localStorage, workspace, temporary);
const main = byId('main');
const fullscreenButton = byId('workspace-fullscreen');
if (document.fullscreenEnabled) {
  function updateFullscreen() {
    const active = Boolean(document.fullscreenElement);
    const label = active ? 'Vollbild beenden' : 'Vollbild aktivieren';
    fullscreenButton.innerHTML = icon(active ? 'shrink' : 'focus');
    fullscreenButton.title = label;
    fullscreenButton.setAttribute('aria-label', label);
  }
  fullscreenButton.addEventListener('click', async () => {
    const status = byId('fullscreen-status');
    status.textContent = '';
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      status.textContent = 'Der Browser konnte den Vollbildmodus nicht wechseln.';
    }
  });
  document.addEventListener('fullscreenchange', updateFullscreen);
  updateFullscreen();
  fullscreenButton.hidden = false;
}

function modeLink(id) {
  const query = new URLSearchParams({ modus: id });
  if (context) {
    query.set('entwurf', context.id);
    if (context.level) query.set('hilfe', context.level);
  } else if (id === mode && level) query.set('hilfe', level);
  if (id === 'lehrkraft' && presentation) query.set('ansicht', 'schueler');
  return '?' + query;
}

document.title = 'Combo Arena · ' + modes[mode];
document.querySelector('.brand').href = modeLink('entwicklung');
byId('modes').innerHTML = Object.entries(modes)
  .filter(([id]) => id !== 'uebung' && (id !== 'lehrkraft' || teacher) && (id !== 'demo' || !draft) &&
    (id !== 'reserve' || reserve))
  .map(([id, title]) => `<a href="${escape(modeLink(id))}"${id === mode ? ' aria-current="page"' : ''}>${title}</a>`).join('');

function intro(title, text, controls = '') {
  return `<div class="workspace-heading"><div><h1 id="workspace-title">${title}</h1><p>${text}</p></div>${controls}</div>`;
}

if (reserve) {
  const { mountReserve } = await import('./reserve/view.js');
  mountReserve(main);
} else if (demo) {
  main.classList.add('demo-page');
  main.innerHTML = '<div class="workspace-heading"><h1 id="workspace-title">Combo Arena – Entwicklungsstand</h1></div>' + gameMarkup(true);
  const live = { processed: 0, recent: [] };
  const game = mountGame({
    demo,
    input(symbol) {
      game.attack(symbol);
      live.processed++;
      live.recent.push({ symbol });
      if (live.recent.length > 20) live.recent.shift();
      game.render(live);
    },
    reset() {
      live.processed = 0;
      live.recent.length = 0;
      game.clearEffects();
      game.render(live);
    },
  });
  game.render(live);
} else {
  startWorkspace();
}

function taskMarkup() {
  return `<details class="task">
    <summary>${icon('chevron', 15)} Auftrag im Detail</summary>
    <div class="task-copy">
      <p>Die Entwickler von Combo Arena benötigen deine Unterstützung. Die normalen Angriffe funktionieren bereits. Die Erkennung der Spezialattacke wurde jedoch noch nicht implementiert.</p>
      <p>Entwickle einen deterministischen endlichen Automaten, der folgende Anforderungen erfüllt:</p>
      <ul><li>Das Spiel verarbeitet die Eingaben A und B.</li>
        <li>Die unmittelbar aufeinanderfolgende Tastenkombination ABA löst eine Spezialattacke aus.</li>
        <li>Nach einer Spezialattacke kann ohne Unterbrechung weitergespielt werden.</li>
        <li>Die drei Eingaben sind danach verbraucht. Die Suche nach der nächsten Kombination beginnt mit der folgenden Eingabe.</li>
        <li>Der Automat soll beliebig lange, endliche Eingabefolgen verarbeiten können.</li></ul>
      <p>Das Spiel löst nach jeder Eingabe, die den Automaten in einen akzeptierenden Zustand führt, eine Spezialattacke aus.</p>
      <p>Modelliere den Automaten und überprüfe seine Funktionsfähigkeit anhand selbst gewählter Eingabefolgen.</p>
    </div>
  </details>`;
}

function exerciseMarkup() {
  return `<section class="exercise-config" aria-label="Übung konfigurieren">
    <label for="exercise-task">Aufgabe</label>
    <select id="exercise-task">
      <option value="free">Freies Modellieren</option>
      <option value="single">Genau ein A</option>
      <option value="even">Eine gerade Anzahl von A</option>
    </select>
    <form id="alphabet-form">
      <label for="alphabet">Eingabealphabet</label>
      <input id="alphabet" autocomplete="off" spellcheck="false" aria-describedby="alphabet-guide">
      <button type="submit">Übernehmen</button>
      <span class="sr-only" id="alphabet-guide">Ein bis sechs verschiedene Großbuchstaben A bis Z oder Ziffern, zum Beispiel A, B.</span>
    </form>
    <p id="exercise-description" hidden></p>
  </section>`;
}

function teacherMarkup() {
  return `<section class="teacher-config" aria-label="Unterricht vorbereiten">
    <div class="teacher-tools">
      <label for="teacher-preset">Vorlage</label>
      <select id="teacher-preset"><option value="">Vorlage auswählen</option>${Object.entries(presetNames)
        .map(([id, title]) => `<option value="${id}" ${prepared === id ? 'selected' : ''}>${title}</option>`).join('')}</select>
      <button type="button" id="load-preset" ${prepared ? '' : 'disabled'}>Laden</button>
      <label class="checkbox"><input type="checkbox" id="conceal"> Automat ausblenden</label>
      <label class="checkbox"><input type="checkbox" id="diagnosis-toggle" ${prepared ? '' : 'disabled'}> Erläuterung anzeigen</label>
      <details class="lesson-links"><summary>Unterrichtslinks</summary><div>
        <a href="?modus=entwicklung&amp;leer=1">Leere Schüleraufgabe</a>
        <a href="?modus=demo">Demonstration</a>
        <a href="?modus=reserve">Reserve · Spezialattacke ABB</a>
        ${Object.entries(presetNames).map(([id, title]) => `<a href="?modus=lehrkraft&amp;ansicht=${id}">${title}</a>`).join('')}
        ${[1, 2, 3].map(hint => `<a href="?modus=entwicklung&amp;hilfe=${hint}">Schüleraufgabe mit Hilfestufe ${hint}</a>`).join('')}
      </div></details>
    </div><p id="diagnosis" hidden></p>
  </section>`;
}

function hintMarkup() {
  if (!level) return '';
  const content = {
    1: 'Überlege, welche Teile der gesuchten Tastenkombination bereits erkannt worden sein könnten.',
    2: 'Versuche, das Problem mit vier Zuständen zu lösen.',
    3: 'Das Teilmodell enthält den Startzustand, den akzeptierenden Zustand und die drei direkten Übergänge. Ergänze die übrigen Übergänge.',
  };
  return `<details class="task help"><summary>${icon('chevron', 15)} Hilfestufe ${level}</summary>
    <div class="task-copy"><p>${content[level]}</p>${level === 3 ? '<button id="load-hint" type="button">Teilmodell laden</button>' : ''}</div>
  </details>`;
}

function startWorkspace() {
  const fixedAlphabet = exercise ? null : gameAlphabet;
  const saveStatus = byId('save-status');
  const setSaveStatus = (text, good = false) => {
    saveStatus.innerHTML = (good ? icon('check', 15) : '') + '<span>' + escape(text) + '</span>';
    saveStatus.title = text;
  };
  const headline = exercise ? 'Übungsmodus' : teacher ? 'Lehrkraftmodus' : 'Entwicklerstudio';
  const subtitle = exercise ? 'Modelliere einen DEA und prüfe, welche Wörter er akzeptiert.'
    : presentation ? 'Schülerautomat als getrennte Lehrkraftkopie vorführen und testen.'
      : teacher ? 'Automaten vorbereiten, vorführen und gemeinsam untersuchen.'
        : 'Entwickle einen Automaten für die Kombination ABA. Jede erkannte Kombination verbraucht ihre drei Eingaben.';
  main.innerHTML = intro(headline, subtitle, '<p class="workspace-status" id="activity" role="status" hidden></p>') +
    (exercise ? exerciseMarkup() : teacher ? teacherMarkup() : taskMarkup() + hintMarkup()) +
    `<div class="workspace ${exercise ? 'exercise-workspace' : ''}">${editorMarkup({ files: teacher || exercise, exercise })}
      <div class="side" id="side">${exercise ? '' : gameMarkup()}${labMarkup({ exercise, teacher })}</div>
    </div>`;

  function report(message = '', bad = false) {
    const activity = byId('activity');
    activity.textContent = message;
    activity.hidden = !message;
    activity.classList.toggle('error', bad);
  }
  let model = prepared ? preset(prepared) : blank();
  let initialRows = [];
  try {
    if (adoptStudent) {
      const student = localWorkspace(() => window.localStorage, studentWorkspace(context?.id));
      model = student.loadModel(gameAlphabet) ?? blank();
      storage.saveModel(model);
      report('Aktueller Schülerentwurf als Lehrkraftkopie geöffnet.');
    } else if (!prepared) model = storage.loadModel(fixedAlphabet) ?? model;
    initialRows = teacher ? storage.loadTests().map(row => adoptStudent ? { ...row, stale: true } : row) : [];
    if (adoptStudent && initialRows.length) storage.saveTests(initialRows);
    setSaveStatus(temporary ? 'Temporärer Entwurf' : draft ? 'Lokaler Unterrichtsentwurf' : 'Lokaler Entwurf', !temporary);
  } catch (error) {
    setSaveStatus('Speicher prüfen');
    report('Lokale Daten konnten nicht gelesen werden. ' + error.message, true);
  }
  let definition = compile(model), live = new Simulation(definition, null, !exercise);
  let displayed = live;
  let source = 'live', concealed = false, game, lab, editor;
  const history = makeHistory(model, (next, message) => {
    const changed = !sameRules(model, next);
    model = next;
    if (changed) {
      definition = compile(next);
      lab.modelChanged();
      clearLive();
      paint(live);
      if (exercise) byId('alphabet').value = next.alphabet.join(', ');
    }
    editor.update();
    try {
      storage.saveModel(next);
      setSaveStatus(temporary ? 'Temporärer Entwurf' : 'Lokal gespeichert', !temporary);
      report(message + (changed ? ' Simulation zurückgesetzt.' : ''));
    } catch { setSaveStatus('Speichern fehlgeschlagen'); report(message + ' Lokales Speichern ist fehlgeschlagen.', true); }
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted || temporary) return;
    try {
      const current = storage.loadModel(fixedAlphabet) ?? blank();
      const layout = model => JSON.stringify([model.nextState, model.states.map(({ x, y }) => [x, y]), model.curves ?? []]);
      if (!sameRules(current, history.current) || layout(current) !== layout(history.current)) location.reload();
    } catch { /* Storage failures are reported through the workspace status. */ }
  });

  function paint(run, last = null, animate = false) {
    if (animate && last?.hit) game?.hit();
    displayed = run;
    game?.render(run, concealed);
    editor.highlight(run.machine.current, run.last);
  }
  function clearLive() {
    source = 'live';
    live = new Simulation(definition, null, !exercise);
    game?.clearEffects();
  }
  function restart() {
    lab.detach();
    clearLive();
    paint(live);
    report('Simulation zurückgesetzt.');
  }
  editor = mountEditor(history, {
    fixedAlphabet, report, restart,
    clearSaved() {
      try {
        storage.clearModel();
        setSaveStatus(temporary ? 'Temporärer Entwurf' : 'Lokaler Entwurf', !temporary);
        report('Der gespeicherte Entwurf wurde gelöscht.');
      } catch { report('Der gespeicherte Entwurf konnte nicht gelöscht werden.', true); }
    },
  });
  if (!exercise) {
    game = mountGame({
      reset: restart,
      input(symbol) {
        if (source !== 'live') { lab.detach(); clearLive(); }
        game.attack(symbol);
        const last = live.step(symbol);
        if (last?.hit) game.hit();
        paint(live);
        report();
      },
    });
  }
  lab = mountLab({
    exercise, teacher, definition: () => definition, initialRows, report,
    persist(rows) {
      try { storage.saveTests(rows); }
      catch { report('Das Testprotokoll konnte nicht lokal gespeichert werden.', true); }
    },
    onStart(run) {
      game?.clearEffects();
      report();
      if (run) { source = 'test'; paint(run); }
      else { clearLive(); paint(live); }
    },
    onInput(symbol) { game?.attack(symbol); },
    onFrame: paint,
  });
  paint(live);

  if (mode === 'entwicklung') mountMillionShortcut(() => history.current, lab.pauseBatch);
  if (level === 3) byId('load-hint').onclick = () => {
    if (confirm('Den aktuellen Entwurf durch das Teilmodell ersetzen?')) editor.replace(preset('teilmodell'), 'Teilmodell geladen.');
  };
  if (exercise) mountExercise(history, report);
  if (teacher) mountTeacher(editor, () => {
    concealed = byId('conceal').checked;
    editor.conceal(concealed);
    lab.conceal(concealed);
    game.render(displayed, concealed);
    report();
  });
}

function mountExercise(history, report) {
  const alphabet = byId('alphabet'), description = byId('exercise-description');
  alphabet.value = history.current.alphabet.join(', ');
  byId('alphabet-form').onsubmit = event => {
    event.preventDefault();
    try {
      const newAlphabet = parseAlphabet(alphabet.value);
      if (history.current.transitions.some(edge => !newAlphabet.includes(edge.symbol)) &&
          !confirm('Übergänge mit entfernten Eingabezeichen werden gelöscht. Alphabet ändern?')) return;
      history.edit(next => setAlphabet(next, newAlphabet), 'Eingabealphabet geändert.');
      alphabet.value = newAlphabet.join(', ');
    } catch (error) { report(error.message, true); }
  };
  byId('exercise-task').onchange = event => {
    const tasks = {
      single: 'Verwende das Alphabet A und B. Der Automat akzeptiert genau die Wörter, die ein einziges A enthalten.',
      even: 'Verwende das Alphabet A und B. Der Automat akzeptiert Wörter mit einer geraden Anzahl von A. Prüfe auch das leere Wort.',
    };
    const text = tasks[event.target.value];
    description.hidden = !text;
    description.textContent = text ?? '';
  };
}

function mountTeacher(editor, conceal) {
  const picker = byId('teacher-preset'), toggle = byId('diagnosis-toggle'), diagnosis = byId('diagnosis');
  let loaded = prepared;
  const showDiagnosis = () => {
    diagnosis.hidden = !(loaded && toggle.checked && !byId('conceal').checked);
    diagnosis.textContent = loaded ? diagnoses[loaded] : '';
  };
  picker.onchange = () => { byId('load-preset').disabled = !validPreset(picker.value); };
  byId('load-preset').onclick = () => {
    if (!validPreset(picker.value) || !confirm('Den aktuellen Lehrkraftentwurf durch diese Vorlage ersetzen?')) return;
    loaded = picker.value;
    toggle.checked = false;
    toggle.disabled = false;
    editor.replace(preset(loaded), presetNames[loaded] + ' geladen.');
    if (byId('conceal').checked) { byId('conceal').checked = false; conceal(); }
    showDiagnosis();
  };
  toggle.onchange = showDiagnosis;
  byId('conceal').onchange = () => { conceal(); showDiagnosis(); };
  if (params.get('verdeckt') === '1') { byId('conceal').checked = true; conceal(); showDiagnosis(); }
}
