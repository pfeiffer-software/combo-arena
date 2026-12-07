import { addState, blank, copy, removeState, removeTransition, sameRules, setCurves, setTransition } from './model.js';
import { readModel, validate } from './validation.js';
import { diagramBounds, diagramView, draw, exportDiagram } from './diagram.js';
import { connectionPoint, dragCurve, edgeGroups, limitStoredCurves, moveStateWithin, openStatePosition, stateHasSpace, stateRadius } from './geometry.js';
import { byId, download, escape, icon } from '../dom.js';

const button = (id, symbol, label, className = '') => `<button type="button" class="${className}" id="${id}" title="${label}">${icon(symbol)}<span>${label}</span></button>`;
const tool = (id, symbol, label) => `<button type="button" class="icon-btn" id="${id}" aria-label="${label}" title="${label}">${icon(symbol)}</button>`;

export function editorMarkup({ files, exercise }) {
  return `<section class="panel editor" id="editor" aria-labelledby="editor-heading">
    <div class="panel-heading"><h2 id="editor-heading">${icon('graph', 20)} Automateneditor</h2><span class="badge" id="editor-count"></span></div>
    <div class="editor-toolbar" id="editor-toolbar">
      ${button('add-state', 'plus', 'Zustand', 'primary')} <button type="button" id="show-help">Bedienung</button>
      <div class="toolbar-end">
        ${tool('undo', 'undo', 'Rückgängig')}
        ${tool('redo', 'redo', 'Wiederherstellen')}
        ${button('clear-model', 'plus', 'Neues Projekt')}
      </div>
    </div>
    <div id="editor-body">
      <div id="diagram-wrap" class="diagram-wrap">
        <svg id="diagram" viewBox="0 0 740 410" role="group" aria-label="Zustandsdiagramm. Mit Tab auswählen und mit Eingabe bearbeiten."></svg>
        <p id="diagram-empty" class="diagram-hint">Füge einen Zustand hinzu, um zu beginnen.</p>
        <p id="edge-prompt" class="edge-prompt" hidden></p>
        <div id="graph-menu" class="graph-menu" role="group" hidden></div>
      </div>
    </div>
    <p id="hidden-diagram" class="hidden-diagram" hidden>Der Automat und seine Zustandsspur sind ausgeblendet.</p>
    <div class="editor-footer">
      <details class="validation" id="validation"><summary id="validation-summary"><span id="validation-icon" aria-hidden="true"></span><span id="validation-status" role="status"></span></summary><ul id="validation-list"></ul></details>
      ${files ? `<details class="file-menu"><summary title="Import, Export und lokaler Speicher">${icon('folder', 16)} <span>Datei</span></summary>
        <div class="file-actions">
          <button type="button" id="import-model">JSON importieren</button>
          <button type="button" id="export-model">JSON exportieren</button>
          <button type="button" id="export-diagram">Diagramm als SVG</button>
          <button type="button" id="forget-model">Gespeicherten Entwurf löschen</button>
        </div>
      </details>
      <input id="import-file" type="file" accept=".json,application/json" hidden>` : ''}
    </div>
  </section>
  <dialog id="edit-dialog">
    <form id="edit-form">
      <div class="dialog-heading"><h2 id="edit-title"></h2><button class="icon-btn" type="button" id="edit-close" aria-label="Schließen">×</button></div>
      <div id="edit-fields"></div>
      <p class="error" id="edit-error" role="alert"></p>
      <div class="dialog-actions"><button type="button" id="edit-cancel">Abbrechen</button><button class="primary" type="submit">Übernehmen</button></div>
    </form>
  </dialog>
  <dialog id="editor-help" aria-labelledby="help-title">
    <div class="dialog-heading"><h2 id="help-title">Bedienung</h2><button class="icon-btn" type="button" id="close-help" aria-label="Schließen" autofocus>×</button></div>
    <dl class="editor-help-list">
      <dt>Zustand erstellen</dt><dd>Freie Fläche doppelt anklicken oder „+ Zustand“ wählen.</dd>
      <dt>Zustand verschieben</dt><dd>Zustand ziehen.</dd>
      <dt>Zustand bearbeiten</dt><dd>Zustand doppelklicken oder doppelt antippen. Im Menü lässt er sich als akzeptierend markieren.</dd>
      <dt>Übergang erstellen</dt><dd>Plus zum Zielzustand ziehen und die Eingabe wählen.</dd>
      <dt>Schleife erstellen</dt><dd>Plus vom Zustand weg und zum selben Zustand zurückziehen.</dd>
      <dt>Übergang bearbeiten</dt><dd>Pfeil oder Beschriftung anklicken.</dd>
      <dt>Pfeil biegen</dt><dd>Pfeil oder Beschriftung ziehen.</dd>
      <dt>Rückgängig</dt><dd>Den Rückgängig-Pfeil in der Werkzeugleiste wählen.</dd>
      ${exercise ? '' : '<dt>Spiel neu starten</dt><dd>„Neustart“ in der Spielvorschau setzt die Simulation zurück.</dd>'}
      ${files ? '' : '<dt>Neuer Test</dt><dd>Gib unter „Automaten testen“ eine neue Folge ein. „Test zurücksetzen“ startet dieselbe Folge wieder am Startzustand.</dd>'}
      <dt>Neues Projekt</dt><dd>„Neues Projekt“ wählen und bestätigen. Der Editor beginnt wieder mit q0.</dd>
    </dl>
    <p class="editor-help-keyboard">Mit Tab zum Plus wechseln und Eingabe oder Leertaste drücken. Dann den Zielzustand mit Tab oder Umschalt+Tab wählen und mit Eingabe bestätigen. Escape bricht ab.</p>
    <div class="dialog-actions"><button type="button" id="diagram-center">Ansicht zentrieren</button></div>
  </dialog>`;
}

export function mountEditor(history, { fixedAlphabet, clearSaved, report, restart }) {
  const svg = byId('diagram'), dialog = byId('edit-dialog');
  const help = byId('editor-help');
  const wrap = byId('diagram-wrap'), menu = byId('graph-menu');
  let selected = null, selectedEdge = null, active = null, executed = null, gesture = null, building = null;
  let anchor = null;
  let stateTap = null;
  let view = [0, 0, 740, 410], concealed = false, action = null;

  function drawDiagram() {
    if (concealed) return;
    const model = gesture?.draft ?? history.current;
    const focused = svg.contains(document.activeElement) ? document.activeElement.dataset : null;
    svg.setAttribute('viewBox', view.join(' '));
    draw(svg, model, {
      selected, selectedEdge, active, edge: executed, interactive: true, preview: gesture?.preview,
    });
    if (focused && !gesture) focusGraph(focused);
  }

  function focusGraph({ state, from, symbol, port }) {
    const items = svg.querySelectorAll('[tabindex="0"]');
    const item = [...items].find(({ dataset }) => port ? dataset.port === port : state ? dataset.state === state
      : from && dataset.from === from && dataset.symbol === symbol);
    item?.focus({ preventScroll: true });
    return !!item;
  }

  function select(id) {
    selected = id;
    drawDiagram();
  }

  function update() {
    const model = history.current;
    if (concealed) return;
    byId('editor-count').textContent = model.states.length + (model.states.length === 1 ? ' Zustand' : ' Zustände');
    byId('diagram-empty').hidden = model.states.length > 0;
    byId('undo').disabled = !history.canUndo;
    byId('redo').disabled = !history.canRedo;
    const { errors, missing, complete, defined, required } = validate(model);
    const status = complete ? 'Formal vollständig' : errors.length ? 'Formale Fehler' : 'Automat unvollständig';
    const text = `${status} – ${defined} von ${required} ${required === 1 ? 'Übergang' : 'Übergängen'} definiert`;
    if (byId('validation-status').textContent !== text) {
      byId('validation-icon').innerHTML = complete ? icon('check', 15) : '<span class="status-point"></span>';
      byId('validation-status').textContent = text;
    }
    byId('validation').classList.toggle('valid', complete);
    byId('validation-list').innerHTML = complete ? '<li>Für jeden Zustand und jedes Zeichen ist genau ein Übergang definiert.</li>'
      : [...errors, ...missing].map(message => `<li>${escape(message)}</li>`).join('');
    if (model.curves?.length) includeCurves();
    drawDiagram();
  }

  function screenPoint(event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const p = svg.createSVGPoint();
    p.x = event.clientX; p.y = event.clientY;
    return p.matrixTransform(matrix.inverse());
  }

  const stateById = id => history.current.states.find(state => state.id === id);
  const onState = (state, point) => Math.hypot(point.x - state.x, point.y - state.y) <= stateRadius + 2;
  const groupFor = ({ from, symbol }) => edgeGroups(history.current).find(group =>
    group.from === from && group.edges.some(edge => edge.symbol === symbol));

  svg.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    const start = screenPoint(event);
    if (!start) return;
    const port = event.target.closest('[data-port]');
    const body = event.target.closest('[data-state]');
    const edge = event.target.closest('[data-symbol]');
    const id = port?.dataset.port ?? body?.dataset.state;
    hideMenu();
    if (!body || building || port) stateTap = null;
    if (!id && (!edge || building)) { if (!building) select(null); return; }
    const kind = building ? 'pick' : port ? 'connect' : body ? 'move' : 'edge';
    const state = stateById(id);
    const group = kind === 'edge' ? groupFor(edge.dataset) : null;
    if (group) selectedEdge = edge.dataset;
    gesture = { kind, id, start, state, group, pointer: event.pointerId,
      clientX: event.clientX, clientY: event.clientY, moved: false, leftSource: false };
    // Capture on the SVG itself. Drawing may replace all of its children during this gesture.
    svg.setPointerCapture(event.pointerId);
    select(id);
  });

  function moveGesture(event) {
    const p = screenPoint(event);
    if (!p) return;
    if (!gesture.moved && Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) < 6) return;
    gesture.moved = true;
    if (gesture.kind === 'connect') {
      const { state, id } = gesture;
      const port = connectionPoint(state);
      if (!onState(state, p) && Math.hypot(p.x - port.x, p.y - port.y) > 18) gesture.leftSource = true;
      let target = null;
      const { left, right, top, bottom } = svg.getBoundingClientRect();
      if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) {
        target = history.current.states.findLast(item => (item.id !== id || gesture.leftSource) && onState(item, p));
      }
      gesture.preview = { from: id, target: target?.id, point: p };
    } else if (gesture.kind === 'move') {
      gesture.draft ??= copy(history.current);
      const state = gesture.draft.states.find(item => item.id === gesture.id);
      const desired = { x: gesture.state.x + p.x - gesture.start.x, y: gesture.state.y + p.y - gesture.start.y };
      Object.assign(state, moveStateWithin(state, desired, gesture.draft.states.filter(item => item !== state), view));
    } else if (gesture.kind === 'edge' && gesture.group) {
      const { group } = gesture;
      const curve = dragCurve(group, { x: p.x - gesture.start.x, y: p.y - gesture.start.y });
      gesture.draft = null;
      if (JSON.stringify(curve) !== JSON.stringify(group.curve)) {
        gesture.draft = copy(history.current);
        setCurves(gesture.draft, group.edges, curve);
      }
    }
    drawDiagram();
  }
  svg.addEventListener('pointermove', event => {
    if (gesture?.pointer === event.pointerId) moveGesture(event);
  });

  function releaseGesture() {
    const previous = gesture;
    gesture = null;
    if (previous && svg.hasPointerCapture(previous.pointer)) svg.releasePointerCapture(previous.pointer);
    return previous;
  }
  function finishGesture(event) {
    if (gesture?.pointer !== event.pointerId) return;
    if (event.type !== 'pointerup') { stateTap = null; releaseGesture(); drawDiagram(); return; }
    moveGesture(event);
    const { kind, id, moved, draft, preview, group } = releaseGesture();
    if (kind === 'move' && draft) {
      stateTap = null;
      limitStoredCurves(draft);
      history.commit(draft, 'Zustand verschoben.');
    }
    else if (kind === 'move' && !moved) {
      const { clientX: x, clientY: y, timeStamp: time, pointerType } = event;
      if (stateTap?.id === id && stateTap.pointerType === pointerType && time - stateTap.time <= 500 &&
        Math.hypot(x - stateTap.x, y - stateTap.y) <= 16) {
        stateTap = null;
        stateMenu(id);
      } else stateTap = { id, x, y, time, pointerType };
    }
    else if (kind === 'connect' && preview?.target) chooseSymbols(id, preview.target);
    else if (kind === 'pick' && !moved) pickState(id);
    else if (kind === 'edge' && draft) history.commit(draft, 'Pfeilkrümmung geändert.');
    else if (kind === 'edge' && !moved && group) openEdgeMenu(group, screenPoint(event) ?? group.label);
    drawDiagram();
  }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(event => svg.addEventListener(event, finishGesture));

  function pickState(id) {
    const { from } = building;
    abortBuild();
    chooseSymbols(from, id);
  }

  svg.addEventListener('keydown', event => {
    if (!['Enter', ' '].includes(event.key)) return;
    const { state, from, port } = event.target.dataset;
    if (!state && !from && !port) return;
    event.preventDefault();
    if (port) beginConnection(port);
    else if (state) {
      select(state);
      if (building) pickState(state);
      else stateMenu(state);
    } else if (!building) {
      const group = groupFor(event.target.dataset);
      if (group) { openEdgeMenu(group, group.label); drawDiagram(); }
    }
  });

  svg.addEventListener('dblclick', event => {
    if (building || !menu.hidden || event.button !== 0 ||
      document.elementFromPoint(event.clientX, event.clientY) !== svg) return;
    const p = screenPoint(event);
    if (!p) return;
    addAt({ x: Math.round(p.x), y: Math.round(p.y) });
  });

  function hideMenu(restoreFocus = false) {
    const item = selectedEdge ?? { state: selected };
    const hadFocus = menu.contains(document.activeElement);
    menu.hidden = true;
    anchor = null;
    selectedEdge = null;
    if (restoreFocus && hadFocus && !focusGraph(item)) byId('add-state').focus();
  }

  function positionMenu() {
    if (!anchor || menu.hidden) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = svg.createSVGPoint();
    p.x = anchor.x; p.y = anchor.y;
    const point = p.matrixTransform(matrix);
    const { left, top } = wrap.getBoundingClientRect();
    const minY = Math.max(6, 6 - top);
    const maxY = Math.min(wrap.clientHeight, document.documentElement.clientHeight - top) - 6;
    menu.style.maxHeight = Math.max(0, maxY - minY) + 'px';
    const x = point.x - left, y = point.y - top;
    const right = x + 11 + menu.offsetWidth;
    const preferredX = right > wrap.clientWidth ? x - menu.offsetWidth - 11 : x + 11;
    menu.style.left = Math.max(6, Math.min(preferredX, wrap.clientWidth - menu.offsetWidth - 6)) + 'px';
    menu.style.top = Math.max(minY, Math.min(y - 12, maxY - menu.offsetHeight)) + 'px';
  }
  new ResizeObserver(positionMenu).observe(wrap);
  window.addEventListener('scroll', positionMenu, { passive: true });

  function showMenu(point, title, markup, compact = false) {
    anchor = point;
    menu.setAttribute('aria-label', title);
    menu.innerHTML = compact ? markup : `<div class="graph-menu-heading"><strong id="graph-menu-title">${escape(title)}</strong>
      <button type="button" id="graph-close" aria-label="Auswahl schließen">×</button></div>${markup}`;
    menu.hidden = false;
    positionMenu();
    if (!compact) byId('graph-close').onclick = dismissMenu;
    menu.querySelector('.graph-options button:not(:disabled), .graph-options input:not(:disabled)')?.focus({ preventScroll: true });
  }

  function dismissMenu() {
    hideMenu(true);
    drawDiagram();
  }

  function stateMenu(id) {
    const state = stateById(id);
    const isStart = history.current.start === id;
    showMenu(connectionPoint(state), state.name, `<div class="graph-options state-actions">
      <button type="button" id="state-start">${isStart ? 'Startmarkierung aufheben' : 'Als Startzustand markieren'}</button>
      <button type="button" id="state-accepting">${state.accepting ? 'Akzeptierenden Zustand aufheben' : 'Als akzeptierend markieren'}</button>
      <button type="button" id="state-rename">Zustand umbenennen</button>
      <button class="danger" type="button" id="state-delete">Zustand löschen</button></div>`, true);
    byId('state-start').onclick = () => {
      hideMenu(true);
      history.edit(next => { next.start = isStart ? null : id; }, 'Startmarkierung geändert.');
    };
    byId('state-accepting').onclick = () => {
      hideMenu(true);
      history.edit(next => { next.states.find(item => item.id === id).accepting = !state.accepting; }, 'Akzeptanz geändert.');
    };
    byId('state-rename').onclick = () => editState(id);
    byId('state-delete').onclick = () => deleteState(id);
  }

  function transitionTitle(from, to) {
    return stateById(from).name + ' → ' + stateById(to).name;
  }

  function writeSymbols(from, to, symbols, point, back) {
    const model = history.current;
    const conflicts = model.transitions.filter(edge => edge.from === from && symbols.includes(edge.symbol) && edge.to !== to);
    const apply = () => {
      hideMenu();
      history.edit(next => {
        for (const symbol of symbols) {
          const current = next.transitions.find(edge => edge.from === from && edge.symbol === symbol);
          if (current?.to !== to) setTransition(next, from, symbol, to, current);
        }
      }, 'Übergänge gesetzt.');
      drawDiagram();
    };
    confirmConflicts(conflicts, point, transitionTitle(from, to), apply, back);
  }

  function confirmConflicts(conflicts, point, title, apply, back, compact = false) {
    if (!conflicts.length) { apply(); return; }
    const existing = conflicts.map(edge => edge.symbol + ' → ' + stateById(edge.to).name).join(', ');
    showMenu(point, title, `<p>Vorhandene Übergänge: ${escape(existing)}</p>
      <div class="graph-options"><button type="button" id="edge-replace" class="primary">Ersetzen</button>
      <button type="button" id="edge-back">Zurück</button></div>`, compact);
    byId('edge-replace').onclick = apply;
    byId('edge-back').onclick = back;
  }

  function chooseSymbols(from, to) {
    const { alphabet } = history.current;
    const point = connectionPoint(stateById(to));
    const set = symbols => writeSymbols(from, to, symbols, point, () => chooseSymbols(from, to));
    if (alphabet.length <= 2) {
      const options = alphabet.map(symbol => [symbol]);
      if (alphabet.length === 2) options.push(alphabet);
      showMenu(point, transitionTitle(from, to), `<p>Eingabezeichen</p><div class="graph-options">
        ${options.map((symbols, index) => `<button type="button" data-choice="${index}">${escape(symbols.join(' und '))}</button>`).join('')}</div>`);
      menu.querySelectorAll('[data-choice]').forEach((button, index) => { button.onclick = () => set(options[index]); });
    } else {
      showMenu(point, transitionTitle(from, to), `<form id="graph-symbol-form"><p>Eingabezeichen</p><div class="graph-options">
        ${alphabet.map(symbol => `<label class="checkbox"><input type="checkbox" name="symbols" value="${escape(symbol)}"> ${escape(symbol)}</label>`).join('')}
        </div><button type="submit" class="primary" disabled>Übernehmen</button></form>`);
      const form = byId('graph-symbol-form');
      form.onchange = () => { form.querySelector('button').disabled = !form.querySelector('input:checked'); };
      form.onsubmit = event => { event.preventDefault(); set(new FormData(form).getAll('symbols')); };
    }
  }

  function openEdgeMenu(group, point, focusSymbol = null) {
    const { from, to, edges, manual } = group;
    const { alphabet } = history.current;
    const title = transitionTitle(from, to);
    const symbols = new Set(edges.map(edge => edge.symbol));
    selectedEdge = edges[0];
    showMenu(point, title, `<div class="graph-options edge-symbols">
      ${alphabet.map(symbol => `<button type="button" data-toggle-symbol="${escape(symbol)}" aria-pressed="${symbols.has(symbol)}"
        ${symbols.has(symbol) && symbols.size === 1 ? 'disabled' : ''}>${escape(symbol)}</button>`).join('')}</div>
      <hr class="edge-menu-separator"><div class="graph-options">
      <button class="danger" type="button" id="edge-delete">${icon('trash', 14)} Übergang entfernen</button></div>`, true);
    menu.querySelectorAll('[data-toggle-symbol]').forEach(button => {
      const { toggleSymbol: symbol } = button.dataset;
      if (symbol === focusSymbol && !button.disabled) button.focus({ preventScroll: true });
      button.onclick = () => {
        const removing = symbols.has(symbol);
        const existing = history.current.transitions.find(edge => edge.from === from && edge.symbol === symbol);
        const apply = () => {
          history.edit(next => {
            if (removing) removeTransition(next, from, symbol);
            else {
              const previous = next.transitions.find(edge => edge.from === from && edge.symbol === symbol);
              setTransition(next, from, symbol, to, previous);
              setCurves(next, [{ from, symbol }], manual);
            }
          }, 'Eingabezeichen geändert.');
          const remaining = removing ? edges.find(edge => edge.symbol !== symbol).symbol : symbol;
          openEdgeMenu(groupFor({ from, symbol: remaining }), point, symbol);
          drawDiagram();
        };
        confirmConflicts(!removing && existing ? [existing] : [], point, title, apply,
          () => openEdgeMenu(group, point, symbol), true);
      };
    });
    byId('edge-delete').onclick = () => {
      if (!confirm('Diesen Übergang mit allen zugeordneten Eingabezeichen entfernen?')) return;
      hideMenu();
      history.edit(next => {
        for (const { symbol } of edges) removeTransition(next, from, symbol);
      }, 'Übergang gelöscht.');
    };
  }

  function showPrompt() {
    const prompt = byId('edge-prompt');
    prompt.hidden = !building;
    if (!building) return;
    prompt.innerHTML = `<span role="status">Zielzustand für ${escape(stateById(building.from).name)} wählen</span>
      <button type="button" id="edge-abort">Abbrechen</button>`;
    byId('edge-abort').onclick = () => abortBuild(true);
  }

  function abortBuild(focus = false) {
    if (!building) return;
    const port = building.from;
    building = null;
    showPrompt();
    if (focus && !focusGraph({ port })) byId('add-state').focus();
  }

  function beginConnection(from) {
    cancelInteraction();
    building = { from };
    select(from);
    showPrompt();
    focusGraph({ state: from });
  }

  function cancelInteraction() {
    stateTap = null;
    releaseGesture();
    abortBuild();
    hideMenu();
    selected = null;
    drawDiagram();
  }

  function openDialog(title, fields, submit) {
    dismissMenu();
    byId('edit-title').textContent = title;
    byId('edit-fields').innerHTML = fields;
    byId('edit-error').textContent = '';
    action = submit;
    dialog.showModal();
  }
  byId('edit-form').onsubmit = event => {
    event.preventDefault();
    try { if (action(new FormData(event.currentTarget)) !== false) dialog.close(); }
    catch (error) { byId('edit-error').textContent = error.message; }
  };
  byId('edit-cancel').onclick = byId('edit-close').onclick = () => dialog.close();

  const nameField = state => `<label>Name <input name="name" value="${escape(state.name)}" maxlength="24" required autofocus></label>`;

  function deleteState(id) {
    if (!confirm('Zustand und seine verbundenen Übergänge löschen?')) return;
    hideMenu();
    selected = null;
    history.edit(next => removeState(next, id), 'Zustand gelöscht.');
  }

  function editState(id) {
    const state = stateById(id);
    if (!state) return;
    openDialog('Zustand umbenennen', nameField(state), values => {
      const name = values.get('name').trim();
      if (!name || history.current.states.some(item => item.id !== id && item.name === name)) {
        throw new Error('Gib einen eindeutigen Zustandsnamen ein.');
      }
      history.edit(next => {
        const edited = next.states.find(item => item.id === id);
        edited.name = name;
      }, 'Zustand bearbeitet.');
    });
  }

  function addAt(position) {
    cancelInteraction();
    const free = openStatePosition(position, history.current.states);
    history.edit(next => { selected = addState(next, free); }, 'Zustand hinzugefügt.');
    const [x, y, width, height] = view;
    if (free.x < x + 84 || free.y < y + 97 || free.x > x + width - 58 || free.y > y + height - 58) center();
  }

  byId('add-state').onclick = () => {
    const model = history.current, [x, y, width, height] = view;
    let position;
    for (let row = y + 100; row < y + height - 40 && !position; row += 108) {
      for (let column = x + 120; column < x + width - 40; column += 145) {
        if (stateHasSpace({ x: column, y: row }, model.states, 85)) {
          position = { x: Math.round(column), y: Math.round(row) };
          break;
        }
      }
    }
    position ??= { x: Math.round(x + width + 60), y: Math.round(y + height / 2) };
    addAt(position);
  };
  function includeCurves() {
    const [x, y, width, height] = view;
    const [left, top, neededWidth, neededHeight] = diagramBounds(history.current);
    const nextX = Math.min(x, left), nextY = Math.min(y, top);
    view = [nextX, nextY, Math.max(x + width, left + neededWidth) - nextX,
      Math.max(y + height, top + neededHeight) - nextY];
  }
  function center() { view = diagramView(history.current); drawDiagram(); positionMenu(); }
  byId('diagram-center').onclick = () => {
    help.close();
    center();
  };
  byId('show-help').onclick = () => { cancelInteraction(); help.showModal(); };
  byId('close-help').onclick = () => help.close();
  byId('undo').onclick = () => { cancelInteraction(); history.undo(); };
  byId('redo').onclick = () => { cancelInteraction(); history.redo(); };
  byId('clear-model').onclick = () => {
    if (!confirm('Neues Projekt beginnen? Der aktuelle Automat wird durch den Startzustand q0 ersetzt.')) return;
    replace(blank(history.current.alphabet), 'Neues Projekt begonnen.', true);
  };
  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && !wrap.contains(event.target)) dismissMenu();
  });
  document.addEventListener('keydown', event => {
    if (concealed || dialog.open || help.open) return;
    if (event.key === 'Escape' && (gesture || building || !menu.hidden)) {
      const port = building?.from;
      cancelInteraction();
      if (!port || !focusGraph({ port })) byId('add-state').focus();
    }
    if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && ['z', 'y'].includes(event.key.toLowerCase())) {
      const redo = event.shiftKey || event.key.toLowerCase() === 'y';
      if (redo ? history.canRedo : history.canUndo) {
        event.preventDefault();
        cancelInteraction();
        if (redo) history.redo();
        else history.undo();
      }
    }
  });
  function bindFiles(fileInput) {
    byId('export-model').onclick = () => download('combo-automat.json', JSON.stringify(history.current, null, 2), 'application/json');
    byId('export-diagram').onclick = () => download('combo-diagramm.svg', exportDiagram(history.current), 'image/svg+xml');
    byId('import-model').onclick = () => fileInput.click();
    fileInput.onchange = async event => {
      const file = event.target.files[0];
      if (!file) return;
      try {
        if (file.size > 2000000) throw new Error('Die JSON-Datei darf höchstens 2 MB groß sein.');
        const model = readModel(await file.text(), fixedAlphabet);
        if (confirm('Den aktuellen Automaten durch den importierten Automaten ersetzen?')) replace(model, 'Automat importiert.');
      } catch (error) { report(error.message, true); }
      finally { event.target.value = ''; }
    };
    byId('forget-model').onclick = () => {
      if (!confirm('Den gespeicherten Automaten löschen und mit einem leeren Entwurf beginnen?')) return;
      replace(blank(history.current.alphabet), 'Automat zurückgesetzt.');
      clearSaved();
    };
  }
  const fileInput = byId('import-file');
  if (fileInput) bindFiles(fileInput);

  function replace(model, message, reset = false) {
    cancelInteraction();
    const resetBeforeCommit = reset && sameRules(history.current, model);
    if (resetBeforeCommit) restart();
    if (!history.commit(model, message) && !resetBeforeCommit) restart();
    center();
    update();
  }

  if (history.current.states.length > 1 || history.current.curves?.length) center();
  update();
  return {
    update, replace,
    highlight(current, last) { active = current; executed = last; drawDiagram(); },
    conceal(value) {
      concealed = value;
      cancelInteraction();
      for (const id of ['editor-body', 'editor-toolbar', 'editor-count', 'validation']) byId(id).hidden = value;
      const files = byId('editor').querySelector('.file-menu');
      if (files) files.hidden = value;
      byId('hidden-diagram').hidden = !value;
      if (value) svg.replaceChildren();
      else update();
    },
  };
}
