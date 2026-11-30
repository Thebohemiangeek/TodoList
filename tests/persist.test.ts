// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { LEGACY_KEY, load, parse, parseLegacy, SEED_TITLES, serialize, STORAGE_KEY } from '../src/persist';

describe('parse', () => {
  it('round-trips serialised state', () => {
    const todos = [{ id: 'a', title: 'One', done: true, createdAt: 1 }];
    expect(parse(serialize(todos, 'done'))).toEqual({ todos, filter: 'done' });
  });

  it('rejects garbage without throwing', () => {
    for (const raw of [null, '', '{', 'null', '[]', '{"version":1,"todos":[]}']) expect(parse(raw)).toBeNull();
  });

  it('drops invalid and duplicate todos and unknown filters', () => {
    const raw = JSON.stringify({
      version: 2,
      filter: 'bogus',
      todos: [
        { id: 'a', title: 'ok', done: false, createdAt: 1 },
        { id: 'a', title: 'dupe', done: false, createdAt: 2 },
        { id: 'b', title: '', done: false, createdAt: 3 },
        { id: 'c', title: 'no done flag', createdAt: 4 },
        'nope',
      ],
    });
    expect(parse(raw)).toEqual({ todos: [{ id: 'a', title: 'ok', done: false, createdAt: 1 }], filter: 'all' });
  });
});

describe('parseLegacy (2019 format)', () => {
  it('migrates { task, isComplete } items', () => {
    const raw = JSON.stringify([{ task: 'Go to Dentist', isComplete: false }, { task: 'Do Gardening', isComplete: true }, { task: '  ' }]);
    const todos = parseLegacy(raw, 100)!;
    expect(todos.map((t) => [t.title, t.done, t.createdAt])).toEqual([
      ['Go to Dentist', false, 100],
      ['Do Gardening', true, 101],
    ]);
    expect(new Set(todos.map((t) => t.id)).size).toBe(2);
  });
});

describe('load', () => {
  beforeEach(() => localStorage.clear());

  it('seeds the original three starter tasks on first visit', () => {
    expect(load().todos.map((t) => t.title)).toEqual([...SEED_TITLES]);
  });

  it('prefers current data over legacy data', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([{ task: 'old', isComplete: false }]));
    localStorage.setItem(STORAGE_KEY, serialize([{ id: 'n', title: 'new', done: false, createdAt: 0 }], 'all'));
    expect(load().todos.map((t) => t.title)).toEqual(['new']);
  });

  it('falls back to legacy data', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([{ task: 'old', isComplete: true }]));
    expect(load().todos.map((t) => [t.title, t.done])).toEqual([['old', true]]);
  });
});
