import './styles.css';
import { load, safeGet, safeSet, serialize, STORAGE_KEY, parse, uid } from './persist';
import { enablePointerReorder } from './reorder';
import { counts, createStore, FILTERS, visibleTodos, type Filter, type State, type Todo } from './store';

/* ---------- element lookup ---------- */

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

const composer = $<HTMLFormElement>('composer');
const newTitle = $<HTMLInputElement>('new-title');
const list = $<HTMLUListElement>('list');
const empty = $<HTMLParagraphElement>('empty');
const count = $<HTMLParagraphElement>('count');
const clearDone = $<HTMLButtonElement>('clear-done');
const toggleAll = $<HTMLInputElement>('toggle-all');
const progressBar = $<HTMLSpanElement>('progress-bar');
const toast = $<HTMLDivElement>('toast');
const toastText = $<HTMLParagraphElement>('toast-text');
const toastUndo = $<HTMLButtonElement>('toast-undo');
const toastClose = $<HTMLButtonElement>('toast-close');
const live = $<HTMLDivElement>('live');
const themeToggle = $<HTMLButtonElement>('theme-toggle');
const filterButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-filter]')];

/* ---------- store ---------- */

const loaded = load();
const store = createStore({ todos: loaded.todos, filter: filterFromHash() ?? loaded.filter, removed: null });

/* ---------- announcements ---------- */

let announceTimer = 0;
function announce(message: string): void {
  // Clear first so an identical message is still read out again.
  live.textContent = '';
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => (live.textContent = message), 60);
}

const quote = (t: Todo | string): string => `“${typeof t === 'string' ? t : t.title}”`;
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ---------- icons (static markup only; user text always goes through textContent) ---------- */

const ICONS = {
  grip: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
};

function iconButton(className: string, icon: keyof typeof ICONS): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.innerHTML = ICONS[icon];
  return b;
}

/* ---------- list rendering (keyed, in-place) ---------- */

interface Row {
  li: HTMLLIElement;
  handle: HTMLButtonElement;
  check: HTMLInputElement;
  label: HTMLLabelElement;
  edit: HTMLButtonElement;
  del: HTMLButtonElement;
  field: HTMLInputElement | null;
}

const rows = new Map<string, Row>();
let editingId: string | null = null;

function createRow(todo: Todo): Row {
  const li = document.createElement('li');
  li.className = 'todo';
  li.dataset.id = todo.id;

  const handle = iconButton('handle', 'grip');
  handle.setAttribute('aria-describedby', 'reorder-help');
  handle.dataset.action = 'reorder';

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.className = 'check';
  check.id = `todo-${todo.id}`;
  check.dataset.action = 'toggle';

  const label = document.createElement('label');
  label.className = 'title';
  label.htmlFor = check.id;

  const edit = iconButton('icon-btn', 'edit');
  edit.dataset.action = 'edit';
  const del = iconButton('icon-btn danger', 'trash');
  del.dataset.action = 'delete';

  li.append(handle, check, label, edit, del);
  return { li, handle, check, label, edit, del, field: null };
}

function updateRow(row: Row, todo: Todo, position: number, total: number): void {
  row.li.classList.toggle('is-done', todo.done);
  row.check.checked = todo.done;
  if (row.label.textContent !== todo.title) row.label.textContent = todo.title;
  row.handle.setAttribute('aria-label', `Move ${quote(todo)}, position ${position} of ${total}`);
  row.handle.disabled = total < 2;
  row.edit.setAttribute('aria-label', `Edit ${quote(todo)}`);
  row.del.setAttribute('aria-label', `Delete ${quote(todo)}`);

  const editing = editingId === todo.id;
  row.li.classList.toggle('is-editing', editing);
  if (editing && !row.field) {
    const field = document.createElement('input');
    field.type = 'text';
    field.className = 'edit-field';
    field.value = todo.title;
    field.maxLength = 280;
    field.setAttribute('aria-label', `Edit task ${quote(todo)}`);
    field.dataset.action = 'edit-field';
    row.label.after(field);
    row.field = field;
    field.focus();
    field.select();
  } else if (!editing && row.field) {
    row.field.remove();
    row.field = null;
  }
}

function render(state: State): void {
  const active = document.activeElement as HTMLElement | null;
  const visible = visibleTodos(state);
  const ids = new Set(visible.map((t) => t.id));

  for (const [id, row] of rows) {
    if (!ids.has(id)) {
      row.li.remove();
      rows.delete(id);
    }
  }

  visible.forEach((todo, i) => {
    let row = rows.get(todo.id);
    if (!row) {
      row = createRow(todo);
      rows.set(todo.id, row);
    }
    const current = list.children[i];
    if (current !== row.li) list.insertBefore(row.li, current ?? null);
    updateRow(row, todo, i + 1, visible.length);
  });

  // Moving a node can blur it; put focus back where the user left it.
  const lost = !document.activeElement || document.activeElement === document.body;
  if (lost && active && active !== document.body && active.isConnected) active.focus({ preventScroll: true });

  const c = counts(state);
  count.textContent = `${plural(c.active, 'task')} left`;
  clearDone.hidden = c.done === 0;
  toggleAll.checked = c.total > 0 && c.active === 0;
  toggleAll.disabled = c.total === 0;
  progressBar.style.transform = `scaleX(${c.total ? c.done / c.total : 0})`;

  empty.hidden = visible.length > 0;
  empty.textContent =
    c.total === 0
      ? 'Nothing to do yet. Add your first task above.'
      : state.filter === 'active'
        ? 'All done. Nice work.'
        : 'Nothing completed yet.';

  for (const b of filterButtons) b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter));

  renderToast(state);
}

/* ---------- undo toast ---------- */

const TOAST_MS = 8000;
let toastTimer = 0;
let toastPaused = false;

function renderToast(state: State): void {
  window.clearTimeout(toastTimer);
  if (!state.removed) {
    if (!toast.hidden && toast.contains(document.activeElement)) newTitle.focus();
    toast.hidden = true;
    return;
  }
  const { entries, reason } = state.removed;
  toastText.textContent =
    reason === 'delete' ? `Deleted ${quote(entries[0]!.todo)}` : `Cleared ${plural(entries.length, 'completed task')}`;
  toast.hidden = false;
  scheduleToastHide();
}

function scheduleToastHide(): void {
  window.clearTimeout(toastTimer);
  if (!toastPaused) toastTimer = window.setTimeout(() => store.dispatch({ type: 'dismissUndo' }), TOAST_MS);
}

for (const [type, paused] of [
  ['pointerenter', true],
  ['pointerleave', false],
  ['focusin', true],
  ['focusout', false],
] as const) {
  toast.addEventListener(type, () => {
    toastPaused = paused;
    if (paused) window.clearTimeout(toastTimer);
    else scheduleToastHide();
  });
}

function undo(): void {
  const removed = store.getState().removed;
  if (!removed) return;
  store.dispatch({ type: 'undo' });
  announce(
    removed.reason === 'delete' ? `Restored ${quote(removed.entries[0]!.todo)}` : `Restored ${plural(removed.entries.length, 'task')}`,
  );
  const first = rows.get(removed.entries[0]!.todo.id);
  (first?.check ?? newTitle).focus();
}

toastUndo.addEventListener('click', undo);
toastClose.addEventListener('click', () => store.dispatch({ type: 'dismissUndo' }));

/* ---------- actions ---------- */

function findTodo(id: string): Todo | undefined {
  return store.getState().todos.find((t) => t.id === id);
}

function remove(id: string): void {
  const todo = findTodo(id);
  if (!todo) return;
  // Move focus to a sensible neighbour before the row disappears.
  const visible = visibleTodos(store.getState());
  const i = visible.findIndex((t) => t.id === id);
  const next = visible[i + 1] ?? visible[i - 1];
  store.dispatch({ type: 'remove', id });
  announce(`Deleted ${quote(todo)}. Press Control Z or use Undo to restore.`);
  (next ? rows.get(next.id)?.check : newTitle)?.focus();
}

function moveBy(id: string, delta: number | 'first' | 'last'): void {
  const visible = visibleTodos(store.getState());
  const from = visible.findIndex((t) => t.id === id);
  if (from < 0) return;
  const to =
    delta === 'first' ? 0 : delta === 'last' ? visible.length - 1 : Math.max(0, Math.min(visible.length - 1, from + delta));
  if (to === from) return;
  store.dispatch({ type: 'move', id, toId: visible[to]!.id });
  announce(`Moved ${quote(visible[from]!)} to position ${to + 1} of ${visible.length}`);
}

function startEditing(id: string): void {
  editingId = id;
  render(store.getState());
}

function finishEditing(commit: boolean): void {
  const id = editingId;
  if (!id) return;
  const row = rows.get(id);
  const value = row?.field?.value ?? '';
  const before = findTodo(id);
  editingId = null;
  if (commit && before) {
    store.dispatch({ type: 'edit', id, title: value });
    const after = findTodo(id);
    if (!after) announce(`Deleted ${quote(before)}. Press Control Z or use Undo to restore.`);
    else if (after.title !== before.title) announce(`Renamed to ${quote(after)}`);
  }
  render(store.getState());
  const restored = rows.get(id);
  (restored ? restored.edit : newTitle).focus();
}

composer.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = newTitle.value;
  if (!title.trim()) {
    announce('Type a task first');
    return;
  }
  if (store.getState().filter === 'done') setFilter('all');
  store.dispatch({ type: 'add', id: uid(), title, now: Date.now() });
  newTitle.value = '';
  const added = store.getState().todos.at(-1);
  if (added) announce(`Added ${quote(added)}`);
});

list.addEventListener('change', (event) => {
  const el = event.target as HTMLElement;
  if (el.dataset.action !== 'toggle') return;
  const id = el.closest<HTMLElement>('.todo')?.dataset.id;
  if (!id) return;
  store.dispatch({ type: 'toggle', id });
  const todo = findTodo(id);
  if (todo) announce(`${quote(todo)} marked ${todo.done ? 'done' : 'not done'}`);
});

list.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLElement>('[data-action]');
  const id = button?.closest<HTMLElement>('.todo')?.dataset.id;
  if (!button || !id) return;
  if (button.dataset.action === 'edit') startEditing(id);
  else if (button.dataset.action === 'delete') remove(id);
});

list.addEventListener('keydown', (event) => {
  const el = event.target as HTMLElement;
  const id = el.closest<HTMLElement>('.todo')?.dataset.id;
  if (!id) return;

  if (el.dataset.action === 'edit-field') {
    if (event.key === 'Enter') {
      event.preventDefault();
      finishEditing(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finishEditing(false);
    }
    return;
  }

  const onHandle = el.dataset.action === 'reorder';
  const reorderKey = onHandle || event.altKey;
  if (reorderKey && event.key === 'ArrowUp') moveBy(id, -1);
  else if (reorderKey && event.key === 'ArrowDown') moveBy(id, 1);
  else if (onHandle && event.key === 'Home') moveBy(id, 'first');
  else if (onHandle && event.key === 'End') moveBy(id, 'last');
  else if (event.key === 'F2') startEditing(id);
  else if (event.key === 'Delete') remove(id);
  else return;
  event.preventDefault();
});

list.addEventListener('focusout', (event) => {
  const el = event.target as HTMLElement;
  if (el.dataset.action === 'edit-field' && editingId) finishEditing(true);
});

enablePointerReorder({
  list,
  handleSelector: '.handle',
  itemSelector: '.todo',
  onDrop(fromId, toId) {
    store.dispatch({ type: 'move', id: fromId, toId });
    const visible = visibleTodos(store.getState());
    const pos = visible.findIndex((t) => t.id === fromId);
    const todo = findTodo(fromId);
    if (todo) announce(`Moved ${quote(todo)} to position ${pos + 1} of ${visible.length}`);
  },
});

toggleAll.addEventListener('change', () => {
  const done = toggleAll.checked;
  store.dispatch({ type: 'toggleAll', done });
  announce(done ? 'All tasks marked done' : 'All tasks marked not done');
});

clearDone.addEventListener('click', () => {
  const n = counts(store.getState()).done;
  store.dispatch({ type: 'clearCompleted' });
  announce(`Cleared ${plural(n, 'completed task')}. Press Control Z or use Undo to restore.`);
  newTitle.focus();
});

/* ---------- filters (kept in sync with the URL hash, e.g. #/active) ---------- */

function filterFromHash(): Filter | null {
  const f = location.hash.replace(/^#\/?/, '');
  return (FILTERS as readonly string[]).includes(f) ? (f as Filter) : null;
}

function setFilter(filter: Filter): void {
  store.dispatch({ type: 'setFilter', filter });
  const hash = filter === 'all' ? '' : `#/${filter}`;
  if (location.hash !== hash) history.replaceState(null, '', hash || location.pathname + location.search);
}

for (const b of filterButtons) {
  b.addEventListener('click', () => {
    const f = b.dataset.filter as Filter;
    setFilter(f);
    const shown = visibleTodos(store.getState()).length;
    announce(`Showing ${f === 'all' ? 'all' : f} tasks: ${shown}`);
  });
}

window.addEventListener('hashchange', () => {
  const f = filterFromHash();
  store.dispatch({ type: 'setFilter', filter: f ?? 'all' });
});

/* ---------- global shortcuts ---------- */

document.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement;
  const typing = target.matches('input[type="text"], textarea, [contenteditable="true"]');
  if (event.key === '/' && !typing) {
    event.preventDefault();
    newTitle.focus();
  } else if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z' && !typing) {
    if (store.getState().removed) {
      event.preventDefault();
      undo();
    }
  } else if (event.key === 'Escape' && !toast.hidden && !typing) {
    store.dispatch({ type: 'dismissUndo' });
  }
});

/* ---------- theme ---------- */

const THEME_KEY = 'todolist:theme';
const darkQuery = matchMedia('(prefers-color-scheme: dark)');

function currentTheme(): 'light' | 'dark' {
  const t = document.documentElement.dataset.theme;
  if (t === 'light' || t === 'dark') return t;
  return darkQuery.matches ? 'dark' : 'light';
}

function syncThemeButton(): void {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  themeToggle.setAttribute('aria-label', `Switch to ${next} theme`);
  themeToggle.dataset.current = currentTheme();
}

themeToggle.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  safeSet(THEME_KEY, next);
  syncThemeButton();
  announce(`${next === 'dark' ? 'Dark' : 'Light'} theme`);
});
darkQuery.addEventListener('change', syncThemeButton);
syncThemeButton();

/* ---------- persistence + cross-tab sync ---------- */

store.subscribe((state, prev) => {
  if (state.todos !== prev.todos || state.filter !== prev.filter) safeSet(STORAGE_KEY, serialize(state.todos, state.filter));
  render(state);
});

window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  const next = parse(event.newValue ?? safeGet(STORAGE_KEY));
  if (next) store.dispatch({ type: 'replace', todos: next.todos });
});

render(store.getState());
document.documentElement.classList.add('is-ready');

/* ---------- offline ---------- */

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline support is a progressive enhancement */
    });
  });
}
