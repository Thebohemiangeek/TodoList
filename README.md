# Todo List

A fast, accessible, offline-capable todo list built with **zero frameworks**: just TypeScript, the DOM and a small typed store.

**Live:** https://todolist-citronred.netlify.app

> Originally built in 2019 as a vanilla JS exercise, rebuilt in 2026. Part of the archive at [citronred.com](https://www.citronred.com/).

The point of the original was to build a todo app without a framework, and that is still the point. The 2026 version keeps it but adds what a production UI needs: a pure, tested reducer, keyed DOM updates, real accessibility and offline support. The whole app ships in **about 10 kB gzipped** (JS 5.3 kB + CSS 3.0 kB + HTML 1.8 kB).

## Features

- **Add, edit, complete, delete.** Edit inline with the pencil button or <kbd>F2</kbd>. <kbd>Enter</kbd> saves and <kbd>Esc</kbd> cancels. Saving an empty title deletes the task.
- **Reorder** by dragging the grip with a mouse, finger or pen (Pointer Events). From the keyboard, focus the grip and press <kbd>↑</kbd> <kbd>↓</kbd> <kbd>Home</kbd> <kbd>End</kbd>, or press <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> anywhere in a row.
- **Filters:** All, Active and Done. The filter is kept in the URL (`#/active`), so it can be bookmarked.
- **Mark all done** and **Clear completed**.
- **Undo** for deletes and for clear completed. A toast offers Undo and pauses its timer while hovered or focused. <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>Z</kbd> also works.
- **Persistence** in `localStorage`. The stored data is validated on load and syncs between open tabs. Lists saved by the 2019 version (`TASKS`) are migrated automatically.
- **Works offline:** a small hand-written service worker plus a web app manifest, so it can be installed.
- **Light and dark themes** that follow the system by default. A manual choice is stored and applied before first paint, so the wrong theme never flashes.
- **Accessible:** semantic HTML, every control usable from the keyboard, visible focus, 44px touch targets, and ARIA live announcements for every change ("Moved “Go to the dentist” to position 2 of 3"). It also supports `prefers-reduced-motion` and forced-colours mode, and has a skip link.
- **Safe by construction:** user text only ever reaches the page through `textContent`, and a strict Content-Security-Policy is set in `netlify.toml`. The 2019 version built its rows with `innerHTML`.

## Stack

| | |
|---|---|
| Language | TypeScript (strict, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`) |
| UI | Plain DOM APIs, keyed in-place rendering, no runtime dependencies |
| State | A pure `reducer(state, action)` with a tiny `createStore` |
| Build | Vite |
| Tests | Vitest (reducer, selectors, persistence and migration) and Playwright (end-to-end smoke tests on desktop and mobile) |
| Hosting | Netlify |

```
src/
  store.ts     state, actions, pure reducer, selectors, store
  persist.ts   localStorage load/save, validation, 2019 migration
  reorder.ts   pointer-driven drag to reorder
  main.ts      DOM rendering, events, announcements, theme, service worker
  styles.css   design tokens, light/dark, responsive layout
public/
  sw.js        offline cache
  theme.js     pre-paint theme
tests/         Vitest unit tests
e2e/           Playwright smoke tests
```

## Running locally

Requires Node 22.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests
npm run build        # type-check and production build to dist/
npm run test:e2e     # builds, serves and runs the Playwright smoke tests
```

The Playwright tests use your installed Google Chrome by default. To use Playwright's bundled Chromium instead, run `npx playwright install chromium` and set `PW_CHANNEL=` (empty).

## Keyboard shortcuts

| Key | Action |
|---|---|
| <kbd>/</kbd> | Focus the new-task field |
| <kbd>F2</kbd> | Edit the focused task |
| <kbd>Delete</kbd> | Delete the focused task |
| <kbd>↑</kbd> <kbd>↓</kbd> on the grip, or <kbd>Alt</kbd>+<kbd>↑</kbd> <kbd>↓</kbd> | Move a task |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>Z</kbd> | Undo the last delete |
| <kbd>Esc</kbd> | Cancel editing or dismiss the undo toast |

---

Built by [John Diaz · Citron Red](https://www.citronred.com/). Originally built in 2019, rebuilt in 2026.
