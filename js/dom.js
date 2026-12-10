export const byId = id => document.getElementById(id);
export const fmt = number => new Intl.NumberFormat('de-DE').format(number);
export const escape = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

const paths = {
  graph: '<circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-5M8 13l8 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edge: '<path d="M4 17 20 7m-8 0h8v8"/>',
  focus: '<path d="M8 4H4v4m12-4h4v4m0 8v4h-4M4 16v4h4"/><circle cx="12" cy="12" r="2"/>',
  shrink: '<path d="M4 8h4V4m8 0v4h4m0 8h-4v4M8 20v-4H4"/>',
  undo: '<path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 5 5v3"/>',
  redo: '<path d="m15 5 5 5-5 5m5-5H10a5 5 0 0 0-5 5v3"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 6M4 5v6h6"/>',
  play: '<path d="M8 5l12 7-12 7z" fill="currentColor" stroke="none"/>',
  step: '<path d="m5 5 10 7-10 7z" fill="currentColor" stroke="none"/><path d="M18 5v14"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  flask: '<path d="M9 3h6m-5 0v7l-6 8a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-8V3M7 15h10"/>',
  game: '<path d="M7 7h10c3 0 4 4 5 8s-2 5-4 3l-3-3H9l-3 3c-2 2-5 1-4-3s2-8 5-8Z"/><path d="M7 10v4m-2-2h4m6-1h1m2 2h1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9H3z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v7m4-7v7"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7z" fill="currentColor" stroke="none"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h1m4 0h1m4 0h1M6 13h1m4 0h1m4 0h1M8 16h8"/>',
};

export function icon(name, size = 17) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    paths[name] + '</svg>';
}

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function switchTabs(container, key) {
  const tabs = [...container.querySelectorAll('[data-tab]')];
  for (const tab of tabs) {
    const active = tab.dataset.tab === key;
    tab.setAttribute('aria-selected', active);
    tab.tabIndex = active ? 0 : -1;
    byId(tab.getAttribute('aria-controls')).hidden = !active;
  }
}

export function connectTabs(container, initial, changed = () => {}) {
  const tabs = [...container.querySelectorAll('[data-tab]')];
  function choose(tab, focus = false) {
    switchTabs(container, tab.dataset.tab);
    if (focus) tab.focus();
    changed(tab.dataset.tab);
  }
  tabs.forEach((tab, index) => {
    tab.onclick = () => choose(tab);
    tab.onkeydown = event => {
      const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (direction === undefined && !['Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : (index + direction + tabs.length) % tabs.length;
      choose(tabs[next], true);
    };
  });
  switchTabs(container, initial);
}
