import { FILTERS, MAX_TITLE_LENGTH, type Filter, type Todo } from './store';

export const STORAGE_KEY = 'todolist:v2';
/** Key used by the original 2019 version; migrated on first load. */
export const LEGACY_KEY = 'TASKS';

interface Persisted {
  version: 2;
  todos: Todo[];
  filter: Filter;
}

export interface Loaded {
  todos: Todo[];
  filter: Filter;
}

/** The same three starter tasks the 2019 version shipped with. */
export const SEED_TITLES = ['Go to the dentist', 'Do the gardening', 'Renew library account'] as const;

let counter = 0;
export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `t${Date.now().toString(36)}${(counter++).toString(36)}`;
}

function isTodo(v: unknown): v is Todo {
  if (!v || typeof v !== 'object') return false;
  const t = v as Record<string, unknown>;
  return (
    typeof t.id === 'string' &&
    typeof t.title === 'string' &&
    t.title.trim().length > 0 &&
    t.title.length <= MAX_TITLE_LENGTH &&
    typeof t.done === 'boolean' &&
    typeof t.createdAt === 'number'
  );
}

/** Parse and validate persisted JSON. Never throws; returns null if unusable. */
export function parse(raw: string | null): Loaded | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<Persisted> | null;
    if (!data || data.version !== 2 || !Array.isArray(data.todos)) return null;
    const seen = new Set<string>();
    const todos: Todo[] = [];
    for (const t of data.todos) {
      if (!isTodo(t) || seen.has(t.id)) continue;
      seen.add(t.id);
      todos.push({ id: t.id, title: t.title, done: t.done, createdAt: t.createdAt });
    }
    const filter = FILTERS.includes(data.filter as Filter) ? (data.filter as Filter) : 'all';
    return { todos, filter };
  } catch {
    return null;
  }
}

/** Migrate the 2019 `[{ task, isComplete }]` format. */
export function parseLegacy(raw: string | null, now = Date.now()): Todo[] | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return null;
    return data.flatMap((item: unknown, i): Todo[] => {
      if (!item || typeof item !== 'object') return [];
      const { task, isComplete } = item as { task?: unknown; isComplete?: unknown };
      if (typeof task !== 'string' || !task.trim()) return [];
      return [{ id: uid(), title: task.trim().slice(0, MAX_TITLE_LENGTH), done: isComplete === true, createdAt: now + i }];
    });
  } catch {
    return null;
  }
}

export function seed(now = Date.now()): Todo[] {
  return SEED_TITLES.map((title, i) => ({ id: uid(), title, done: i === 1, createdAt: now + i }));
}

export function serialize(todos: readonly Todo[], filter: Filter): string {
  const data: Persisted = { version: 2, todos: [...todos], filter };
  return JSON.stringify(data);
}

/** Storage can throw (private mode, quota, blocked site data), so degrade to in-memory. */
export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* in-memory only */
  }
}

export function load(): Loaded {
  const current = parse(safeGet(STORAGE_KEY));
  if (current) return current;
  const legacy = parseLegacy(safeGet(LEGACY_KEY));
  if (legacy) return { todos: legacy, filter: 'all' };
  return { todos: seed(), filter: 'all' };
}
