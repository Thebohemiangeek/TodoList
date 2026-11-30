import { describe, expect, it, vi } from 'vitest';
import {
  counts,
  createStore,
  initialState,
  MAX_TITLE_LENGTH,
  normalizeTitle,
  reducer,
  visibleTodos,
  type Action,
  type State,
  type Todo,
} from '../src/store';

const todo = (id: string, done = false): Todo => ({ id, title: `Task ${id}`, done, createdAt: 0 });
const withTodos = (...todos: Todo[]): State => ({ ...initialState, todos });
const ids = (s: State): string[] => s.todos.map((t) => t.id);
const run = (state: State, ...actions: Action[]): State => actions.reduce(reducer, state);

describe('normalizeTitle', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeTitle('  buy \n  milk\t ')).toBe('buy milk');
  });
  it('caps the length', () => {
    expect(normalizeTitle('x'.repeat(500))).toHaveLength(MAX_TITLE_LENGTH);
  });
});

describe('add', () => {
  it('appends a normalised, not-done todo', () => {
    const s = reducer(initialState, { type: 'add', id: 'a', title: '  Water  plants ', now: 42 });
    expect(s.todos).toEqual([{ id: 'a', title: 'Water plants', done: false, createdAt: 42 }]);
  });
  it('ignores blank titles and returns the same state object', () => {
    expect(reducer(initialState, { type: 'add', id: 'a', title: '   ', now: 0 })).toBe(initialState);
  });
  it('stores markup as plain text (rendering uses textContent)', () => {
    const s = reducer(initialState, { type: 'add', id: 'a', title: '<img src=x onerror=alert(1)>', now: 0 });
    expect(s.todos[0]!.title).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('edit', () => {
  it('renames a todo', () => {
    const s = reducer(withTodos(todo('a')), { type: 'edit', id: 'a', title: 'New name' });
    expect(s.todos[0]!.title).toBe('New name');
  });
  it('is a no-op when the title is unchanged', () => {
    const start = withTodos(todo('a'));
    expect(reducer(start, { type: 'edit', id: 'a', title: ' Task  a ' })).toBe(start);
  });
  it('treats an empty title as an undoable delete', () => {
    const s = reducer(withTodos(todo('a'), todo('b')), { type: 'edit', id: 'a', title: '' });
    expect(ids(s)).toEqual(['b']);
    expect(s.removed?.reason).toBe('delete');
    expect(ids(reducer(s, { type: 'undo' }))).toEqual(['a', 'b']);
  });
});

describe('toggle / toggleAll', () => {
  it('flips one todo', () => {
    const s = reducer(withTodos(todo('a'), todo('b')), { type: 'toggle', id: 'b' });
    expect(s.todos.map((t) => t.done)).toEqual([false, true]);
  });
  it('ignores unknown ids', () => {
    const start = withTodos(todo('a'));
    expect(reducer(start, { type: 'toggle', id: 'zzz' })).toBe(start);
  });
  it('sets every todo and keeps untouched objects', () => {
    const a = todo('a', true);
    const s = reducer(withTodos(a, todo('b')), { type: 'toggleAll', done: true });
    expect(s.todos.every((t) => t.done)).toBe(true);
    expect(s.todos[0]).toBe(a);
  });
  it('is a no-op when nothing would change', () => {
    const start = withTodos(todo('a', true));
    expect(reducer(start, { type: 'toggleAll', done: true })).toBe(start);
  });
});

describe('remove / clearCompleted / undo', () => {
  it('removes and restores a todo at its original position', () => {
    const start = withTodos(todo('a'), todo('b'), todo('c'));
    const removed = reducer(start, { type: 'remove', id: 'b' });
    expect(ids(removed)).toEqual(['a', 'c']);
    const restored = reducer(removed, { type: 'undo' });
    expect(ids(restored)).toEqual(['a', 'b', 'c']);
    expect(restored.removed).toBeNull();
  });

  it('clears completed todos and restores them all in place', () => {
    const start = withTodos(todo('a', true), todo('b'), todo('c', true), todo('d'));
    const cleared = reducer(start, { type: 'clearCompleted' });
    expect(ids(cleared)).toEqual(['b', 'd']);
    expect(cleared.removed?.entries).toHaveLength(2);
    expect(ids(reducer(cleared, { type: 'undo' }))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('only remembers the most recent destructive action', () => {
    const s = run(withTodos(todo('a'), todo('b')), { type: 'remove', id: 'a' }, { type: 'remove', id: 'b' }, { type: 'undo' });
    expect(ids(s)).toEqual(['b']);
  });

  it('clamps the restore position if the list shrank meanwhile', () => {
    const s = run(
      withTodos(todo('a'), todo('b'), todo('c')),
      { type: 'remove', id: 'c' },
      { type: 'replace', todos: [todo('a')] },
    );
    // replace clears undo history (e.g. a sync from another tab)
    expect(s.removed).toBeNull();
    const t = run(withTodos(todo('a'), todo('b'), todo('c')), { type: 'remove', id: 'c' });
    const shrunk: State = { ...t, todos: [todo('a')] };
    expect(ids(reducer(shrunk, { type: 'undo' }))).toEqual(['a', 'c']);
  });

  it('does not duplicate a todo that already came back', () => {
    const s = reducer(withTodos(todo('a')), { type: 'remove', id: 'a' });
    const resurrected: State = { ...s, todos: [todo('a')] };
    expect(ids(reducer(resurrected, { type: 'undo' }))).toEqual(['a']);
  });

  it('dismissUndo forgets the snapshot', () => {
    const s = run(withTodos(todo('a')), { type: 'remove', id: 'a' }, { type: 'dismissUndo' });
    expect(s.removed).toBeNull();
    expect(reducer(s, { type: 'undo' })).toBe(s);
  });

  it('clearCompleted with nothing done is a no-op', () => {
    const start = withTodos(todo('a'));
    expect(reducer(start, { type: 'clearCompleted' })).toBe(start);
  });
});

describe('move', () => {
  const start = withTodos(todo('a'), todo('b'), todo('c'), todo('d'));
  it('moves down to the target position', () => {
    expect(ids(reducer(start, { type: 'move', id: 'a', toId: 'c' }))).toEqual(['b', 'c', 'a', 'd']);
  });
  it('moves up to the target position', () => {
    expect(ids(reducer(start, { type: 'move', id: 'd', toId: 'b' }))).toEqual(['a', 'd', 'b', 'c']);
  });
  it('works across a filtered view (target is an id, not an index)', () => {
    const s = withTodos(todo('a'), todo('b', true), todo('c'), todo('d', true), todo('e'));
    const active = { ...s, filter: 'active' as const };
    // In the "active" view [a, c, e], drag e above c.
    expect(ids(reducer(active, { type: 'move', id: 'e', toId: 'c' }))).toEqual(['a', 'b', 'e', 'c', 'd']);
  });
  it('ignores self-moves and unknown ids', () => {
    expect(reducer(start, { type: 'move', id: 'a', toId: 'a' })).toBe(start);
    expect(reducer(start, { type: 'move', id: 'x', toId: 'a' })).toBe(start);
  });
});

describe('selectors', () => {
  const s = withTodos(todo('a'), todo('b', true), todo('c'));
  it('filters visible todos', () => {
    expect(visibleTodos(s).map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(visibleTodos({ ...s, filter: 'active' }).map((t) => t.id)).toEqual(['a', 'c']);
    expect(visibleTodos({ ...s, filter: 'done' }).map((t) => t.id)).toEqual(['b']);
  });
  it('counts', () => {
    expect(counts(s)).toEqual({ total: 3, active: 2, done: 1 });
  });
  it('setFilter is a no-op for the current filter', () => {
    expect(reducer(s, { type: 'setFilter', filter: 'all' })).toBe(s);
  });
});

describe('createStore', () => {
  it('notifies subscribers only when state changes', () => {
    const store = createStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.dispatch({ type: 'add', id: 'a', title: '', now: 0 });
    expect(listener).not.toHaveBeenCalled();
    store.dispatch({ type: 'add', id: 'a', title: 'Hi', now: 0 });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]![0].todos).toHaveLength(1);
    unsubscribe();
    store.dispatch({ type: 'toggle', id: 'a' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().todos[0]!.done).toBe(true);
  });
});
