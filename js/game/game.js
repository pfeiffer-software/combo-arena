import { byId, escape, fmt, icon } from '../dom.js';
import { paintArena, paintFighter } from './art.js';

export function gameMarkup(demo = false, reserve = false) {
  const resetLabel = reserve ? 'Zurücksetzen' : 'Spiel neu starten';
  return `<section class="panel game ${demo ? 'game-demo' : ''}" id="game" aria-labelledby="${demo ? 'workspace-title' : 'game-heading'}">
    ${demo ? '' : `<div class="panel-heading"><h2 id="game-heading">${icon('game', 20)} Spielvorschau</h2>
      <button type="button" id="reset-game" title="${resetLabel}" aria-label="${resetLabel}">${icon('reset')} ${reserve ? resetLabel : 'Neustart'}</button>
    </div>`}
    <div class="game-content">
      <div class="stage">
        <canvas id="arena-art" width="640" height="240" aria-hidden="true"></canvas>
        <span class="fighter fighter-left"><canvas id="fighter-a" width="64" height="72" aria-hidden="true"></canvas></span>
        <span class="fighter fighter-right"><canvas id="fighter-b" width="64" height="72" aria-hidden="true"></canvas></span>
        <div class="energy" aria-hidden="true"></div>
        <div class="special" id="special" role="status" hidden>${icon('bolt', 20)} Spezialattacke!</div>
        ${demo ? '<div class="rule" id="demo-rule" hidden>Kombination <kbd>A</kbd> <kbd>B</kbd> <kbd>A</kbd></div>' : ''}
      </div>
      <div class="game-controls">
        <div class="retro-controller" role="group" aria-label="Angriffe">
          <div class="retro-inset">
            <button type="button" id="attack-a" aria-keyshortcuts="A" aria-label="A · Schlag"><span class="retro-cap">A</span></button>
            <button type="button" id="attack-b" aria-keyshortcuts="B" aria-label="B · Tritt"><span class="retro-cap">B</span></button>
          </div>
        </div>
        <div class="game-readout">
          <div class="game-stats">
            <span>Verarbeitet <strong id="game-inputs">0</strong></span>
          ${reserve ? '' : `<span id="game-hits-wrap">${icon('bolt', 15)} Spezialattacken <strong id="game-hits">0</strong></span>`}
          </div>
          <div class="game-history" id="history-wrap"><span>Verlauf</span><div id="game-history" aria-label="Erfolgreich verarbeitete Eingaben">—</div></div>
        </div>
      </div>
      <div class="game-failure" id="game-failure" hidden>
        <div role="status"><kbd id="failed-input"></kbd><span id="game-failure-message"></span></div>
        <button type="button" id="restart-game">${icon('reset', 15)} Neustart</button>
      </div>
    </div>
    ${demo ? `<div class="demo-controls">
      <label class="checkbox"><input type="checkbox" id="toggle-history" checked> Verlauf</label>
      <label class="checkbox"><input type="checkbox" id="toggle-hits" checked> Spezialzähler</label>
      <label class="checkbox"><input type="checkbox" id="toggle-rule"> Kombination</label>
      <div class="presentation-buttons">
        <button type="button" id="reset-game">${icon('reset')} Spiel neu starten</button>
        <button type="button" id="fullscreen">${icon('focus')} <span>Vollbild</span></button>
      </div>
    </div>` : ''}
  </section>`;
}

export function mountGame({ input, reset, demo = false, reserve = false }) {
  const game = byId('game'), left = game.querySelector('.fighter-left'), right = game.querySelector('.fighter-right');
  const energy = game.querySelector('.energy'), special = byId('special');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new Map();
  const pressTimers = new Map();
  const historyList = byId('game-history');
  let historyRun = null;
  let bannerTimer = 0;
  paintArena(byId('arena-art'));
  paintFighter(byId('fighter-a'), false);
  paintFighter(byId('fighter-b'), true);

  function animate(element, frames, duration) {
    animations.get(element)?.cancel();
    if (!reduced.matches && element.animate) {
      animations.set(element, element.animate(frames, { duration, easing: 'ease-out' }));
    }
  }
  function attack(symbol) {
    const punch = symbol === 'A';
    animate(left, [
      { transform: 'translateX(0)' },
      { transform: punch ? 'translateX(25%) rotate(9deg)' : 'translateX(39%) rotate(-23deg) scaleX(1.13)' },
      { transform: 'translateX(0)' },
    ], punch ? 240 : 320);
    const button = byId(punch ? 'attack-a' : 'attack-b');
    clearTimeout(pressTimers.get(button));
    button.classList.add('is-pressed');
    pressTimers.set(button, setTimeout(() => {
      button.classList.remove('is-pressed');
      pressTimers.delete(button);
    }, 140));
  }
  function hit() {
    special.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { special.hidden = true; }, 1350);
    animate(energy, reserve ? [
      { opacity: 0, transform: 'translateX(-22%) scaleX(.24)', offset: 0 },
      { opacity: 1, transform: 'translateX(-16%) scaleX(.65)', offset: .16 },
      { opacity: 1, transform: 'translateX(19%) scaleX(1)', offset: .72 },
      { opacity: 0, transform: 'translateX(30%) scaleX(1.05)', offset: 1 },
    ] : [
      { opacity: 0, transform: 'translateX(-22%) scaleX(.24)' },
      { opacity: 1, transform: 'translateX(0) scaleX(1)' },
      { opacity: 0, transform: 'translateX(23%) scaleX(.65)' },
    ], 510);
    animate(right, [
      { transform: 'translateX(0)' }, { transform: 'translateX(21%) rotate(13deg)', filter: 'brightness(1.7)' },
      { transform: 'translateX(0)' },
    ], 440);
  }
  function clearEffects() {
    clearTimeout(bannerTimer);
    special.hidden = true;
    animations.forEach(animation => animation.cancel());
    animations.clear();
    pressTimers.forEach((timer, button) => {
      clearTimeout(timer);
      button.classList.remove('is-pressed');
    });
    pressTimers.clear();
  }
  function renderHistory() {
    if (!historyRun) return;
    const width = historyList.clientWidth;
    const limit = Math.max(1, Math.min(demo ? 20 : 10, Math.floor((width + 3) / 28)));
    const discarded = historyRun.processed > limit;
    const capacity = discarded ? Math.max(1, Math.min(limit, Math.floor((width - 11) / 28))) : limit;
    const items = historyRun.recent.slice(-capacity);
    historyList.innerHTML = items.length
      ? (discarded ? '<span class="history-older" aria-label="Ältere Eingaben">…</span>' : '') + items.map(({ symbol, hit: triggered }) =>
        `<kbd class="${triggered ? 'hit' : ''}"${triggered ? ' aria-label="' + escape(symbol) + ', Spezialattacke"' : ''}>${escape(symbol)}${triggered ? '✦' : ''}</kbd>`).join('')
      : '—';
  }
  if (!reserve) new ResizeObserver(renderHistory).observe(historyList);

  function render(run, concealed = false) {
    byId('game-inputs').textContent = fmt(run.processed);
    if (!reserve) {
      byId('game-hits').textContent = fmt(run.hits);
      historyRun = run;
      renderHistory();
    }
    const failed = run.machine.error && (run.sequence === null ? run.attempt : run.sequence[run.processed]);
    byId('game-failure').hidden = !failed;
    if (failed) {
      byId('failed-input').textContent = failed;
      byId('game-failure-message').textContent = concealed ? 'Verarbeitung angehalten.' : run.machine.error;
    }
  }
  for (const [id, symbol] of [['attack-a', 'A'], ['attack-b', 'B']]) {
    const button = byId(id);
    let touch = null;
    button.onclick = () => input(symbol);
    button.addEventListener('touchstart', event => { touch = event.touches.length === 1 ? event.changedTouches[0] : null; }, { passive: true });
    button.addEventListener('touchcancel', () => { touch = null; });
    button.addEventListener('touchend', event => {
      const end = event.changedTouches[0];
      const start = touch;
      touch = null;
      if (!start || start.identifier !== end.identifier ||
          Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 14 ||
          !button.contains(document.elementFromPoint(end.clientX, end.clientY))) return;
      // Some touch browsers suppress a compatibility click after a gesture.
      event.preventDefault();
      input(symbol);
    }, { passive: false });
  }
  byId('reset-game').onclick = reset;
  byId('restart-game').onclick = () => { reset(); byId('attack-a').focus(); };
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      document.querySelector('dialog[open]') ||
      event.target.closest?.('input, textarea, select, [contenteditable]') || game.closest('[hidden]')) return;
    const key = event.key.toUpperCase();
    if (key !== 'A' && key !== 'B') return;
    event.preventDefault();
    input(key);
  });
  if (demo) {
    for (const [checkbox, target] of [['toggle-history', 'history-wrap'], ['toggle-hits', 'game-hits-wrap'], ['toggle-rule', 'demo-rule']]) {
      byId(checkbox).onchange = event => {
        byId(target).hidden = checkbox === 'toggle-rule' ? !event.target.checked : event.target.checked === false;
      };
    }
    const fullscreen = byId('fullscreen');
    function updateFullscreen() {
      const active = document.fullscreenElement === game || document.webkitFullscreenElement === game || game.classList.contains('presentation');
      fullscreen.querySelector('span').textContent = active ? 'Vollbild beenden' : 'Vollbild';
    }
    fullscreen.onclick = async () => {
      if (game.classList.contains('presentation')) game.classList.remove('presentation');
      else if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
      else {
        try {
          if (game.requestFullscreen) await game.requestFullscreen();
          else if (game.webkitRequestFullscreen) game.webkitRequestFullscreen();
          else game.classList.add('presentation');
        } catch { game.classList.add('presentation'); }
      }
      updateFullscreen();
    };
    document.addEventListener('fullscreenchange', updateFullscreen);
    document.addEventListener('webkitfullscreenchange', updateFullscreen);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && game.classList.contains('presentation')) {
        game.classList.remove('presentation');
        updateFullscreen();
      }
    });
  }
  return { attack, hit, render, clearEffects };
}
