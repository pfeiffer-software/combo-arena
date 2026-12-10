import { draw } from '../automaton/diagram.js';
import { byId, fmt } from '../dom.js';
import { gameMarkup, mountGame } from '../game/game.js';
import { millionLength } from '../testing/stress.js';
import { createReserveMillionRun, createReserveSimulation, reserveModels } from './models.js';

const teams = ['A', 'B'];

function teamMarkup(team) {
  return `<section class="panel reserve-team" aria-labelledby="team-${team}">
    <div class="panel-heading"><h2 id="team-${team}">Entwicklerteam ${team}</h2></div>
    <svg id="reserve-diagram-${team}" viewBox="17 6 540 374" role="img" aria-labelledby="team-${team}"></svg>
    <div class="reserve-team-readout">
      <span>Spezialattacken <strong id="reserve-hits-${team}">0</strong></span>
      <span id="reserve-verification-${team}" class="reserve-verification" role="status" hidden></span>
    </div>
  </section>`;
}

export function mountReserve(main) {
  main.classList.add('reserve-page');
  main.innerHTML = `<div class="workspace-heading"><div>
    <h1 id="workspace-title">Reserve · Spezialattacke ABB</h1>
    <p>Zwei Entwicklerteams haben dieselbe Spezialattacke umgesetzt. Welche Lösung würdet ihr für die Weiterentwicklung wählen?</p>
  </div></div>
  ${gameMarkup(false, true)}
  <p id="reserve-error" class="error" role="alert" hidden></p>
  <div class="reserve-teams">${teams.map(teamMarkup).join('')}</div>`;

  const simulation = createReserveSimulation();
  const history = byId('game-history'), failure = byId('reserve-error');
  const sequence = document.createTextNode('');
  history.setAttribute('aria-label', 'Bisherige Eingabefolge');
  history.tabIndex = 0;
  history.replaceChildren(sequence);
  const game = mountGame({
    reserve: true,
    input(symbol) {
      game.attack(symbol);
      const { hit, disagreement } = simulation.step(symbol);
      sequence.appendData(symbol);
      history.scrollLeft = history.scrollWidth;
      if (hit) game.hit();
      if (disagreement && failure.hidden) {
        failure.textContent = 'Die Automaten liefern bei Eingabe ' + fmt(sequence.length) + ' unterschiedliche Ergebnisse oder ein Automat ist angehalten.';
        failure.hidden = false;
      }
      paint();
    },
    reset() {
      simulation.reset();
      sequence.data = '';
      failure.hidden = true;
      game.clearEffects();
      paint();
    },
  });

  function paint() {
    game.render(simulation.runs[0]);
    teams.forEach((team, index) => {
      const run = simulation.runs[index];
      draw(byId('reserve-diagram-' + team), reserveModels[index], {
        active: run.machine.current, edge: run.last, markerPrefix: 'reserve-' + team + '-',
      });
      byId('reserve-hits-' + team).textContent = fmt(run.hits);
    });
  }
  paint();

  const verification = createReserveMillionRun();
  function verify() {
    if (!verification.advance()) {
      requestAnimationFrame(verify);
      return;
    }
    verification.results.forEach(({ processed, deviations }, index) => {
      const status = byId('reserve-verification-' + teams[index]);
      const passed = processed === millionLength && deviations === 0;
      status.textContent = passed ? 'Millionentest bestanden' : 'Millionentest fehlgeschlagen';
      status.classList.toggle('error', !passed);
      status.hidden = false;
    });
  }
  requestAnimationFrame(verify);
}
