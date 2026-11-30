/**
 * A tiny, framework-free state container.
 *
 * Everything that changes the todo list goes through `reducer`, a pure
 * function that is unit-tested in isolation. `createStore` wraps it with
 * subscriptions; side effects (persistence, DOM, announcements) live outside.
 */

export interface Todo {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
  readonly createdAt: number;
}

export type Filter = 'all' | 'active' | 'done';

export const FILTERS: readonly Filter[] = ['all', 'active', 'done'];

/** Snapshot of items removed by the last destructive action, for undo. */
export interface Removed {
  readonly entries: ReadonlyArray<{ readonly todo: Todo; readonly index: number }>;
  readonly reason: 'delete' | 'clear';
}

export interface State {
  readonly todos: readonly Todo[];
  readonly filter: Filter;
  readonly removed: Removed | null;
}

export type Action =
  | { type: 'add'; id: string; title: string; now: number }
  | { type: 'edit'; id: string; title: string }
  | { type: 'toggle'; id: string }
  | { type: 'toggleAll'; done: boolean }
  | { type: 'remove'; id: string }
  | { type: 'clearCompleted' }
  | { type: 'undo' }
  | { type: 'dismissUndo' }
  | { type: 'move'; id: string; toId: string }
  | { type: 'setFilter'; filter: Filter }
  | { type: 'replace'; todos: readonly Todo[] };

export const MAX_TITLE_LENGTH = 280;

export const initialState: State = { todos: [], filter: 'all', removed: null };

/** Collapse whitespace and enforce the length limit. Returns '' for blank input. */
export function normalizeTitle(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH);
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'add': {
      const title = normalizeTitle(action.title);
      if (!title) return state;
      const todo: Todo = { id: action.id, title, done: false, createdAt: action.now };
      return { ...state, todos: [...state.todos, todo] };
    }

    case 'edit': {
      const title = normalizeTitle(action.title);
      // Saving an empty title is treated as a delete (and is therefore undoable).
      if (!title) return reducer(state, { type: 'remove', id: action.id });
      return mapTodo(state, action.id, (t) => (t.title === title ? t : { ...t, title }));
    }

    case 'toggle':
      return mapTodo(state, action.id, (t) => ({ ...t, done: !t.done }));

    case 'toggleAll': {
      if (state.todos.every((t) => t.done === action.done)) return state;
      return {
        ...state,
        todos: state.todos.map((t) => (t.done === action.done ? t : { ...t, done: action.done })),
      };
    }

    case 'remove': {
      const index = state.todos.findIndex((t) => t.id === action.id);
      const todo = state.todos[index];
      if (!todo) return state;
      return {
        ...state,
        todos: state.todos.filter((t) => t.id !== action.id),
        removed: { entries: [{ todo, index }], reason: 'delete' },
      };
    }

    case 'clearCompleted': {
      const entries = state.todos.flatMap((todo, index) => (todo.done ? [{ todo, index }] : []));
      if (entries.length === 0) return state;
      return { ...state, todos: state.todos.filter((t) => !t.done), removed: { entries, reason: 'clear' } };
    }

    case 'undo': {
      if (!state.removed) return state;
      const todos = [...state.todos];
      // Entries are stored in ascending original index, so re-inserting in order
      // restores every item to exactly where it was.
      for (const { todo, index } of state.removed.entries) {
        if (todos.some((t) => t.id === todo.id)) continue;
        todos.splice(Math.min(index, todos.length), 0, todo);
      }
      return { ...state, todos, removed: null };
    }

    case 'dismissUndo':
      return state.removed ? { ...state, removed: null } : state;

    case 'move': {
      if (action.id === action.toId) return state;
      const from = state.todos.findIndex((t) => t.id === action.id);
      const to = state.todos.findIndex((t) => t.id === action.toId);
      if (from < 0 || to < 0) return state;
      const todos = [...state.todos];
      const [moved] = todos.splice(from, 1);
      todos.splice(to, 0, moved!);
      return { ...state, todos };
    }

    case 'setFilter':
      return state.filter === action.filter ? state : { ...state, filter: action.filter };

    case 'replace':
      return { ...state, todos: action.todos, removed: null };
  }
}

function mapTodo(state: State, id: string, fn: (t: Todo) => Todo): State {
  let changed = false;
  const todos = state.todos.map((t) => {
    if (t.id !== id) return t;
    const next = fn(t);
    if (next !== t) changed = true;
    return next;
  });
  return changed ? { ...state, todos } : state;
}

/* ---------- selectors ---------- */

export function visibleTodos(state: State): readonly Todo[] {
  switch (state.filter) {
    case 'active':
      return state.todos.filter((t) => !t.done);
    case 'done':
      return state.todos.filter((t) => t.done);
    default:
      return state.todos;
  }
}

export function counts(state: State): { total: number; active: number; done: number } {
  const done = state.todos.reduce((n, t) => n + (t.done ? 1 : 0), 0);
  return { total: state.todos.length, active: state.todos.length - done, done };
}

/* ---------- store ---------- */

export type Listener = (state: State, prev: State, action: Action) => void;

export interface Store {
  getState(): State;
  dispatch(action: Action): void;
  subscribe(listener: Listener): () => void;
}

export function createStore(preloaded: State = initialState): Store {
  let state = preloaded;
  const listeners = new Set<Listener>();
  return {
    getState: () => state,
    dispatch(action) {
      const prev = state;
      state = reducer(state, action);
      if (state !== prev) for (const l of listeners) l(state, prev, action);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
