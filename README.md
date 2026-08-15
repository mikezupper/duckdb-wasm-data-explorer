# duckdb-wasm-data-explorer

A sales analytics dashboard with no backend. A real SQL engine —
[DuckDB](https://duckdb.org) compiled to WebAssembly — holds 20,000 rows in
private browser storage and answers every query locally, typically in under
50 ms. The interface is [Lit](https://lit.dev) web components reading a
[TC39 signals](https://github.com/tc39/proposal-signals) store. No server, no
API, no framework.

This is the companion repository for a three-part course series on
mikezupper.com. Each course builds part of this app from an empty directory,
lesson by lesson.

| Course | What it builds |
|---|---|
| **SQL in the Browser: DuckDB WASM from Scratch** | The data layer — worker, OPFS persistence, prepared statements, window functions, `PIVOT`, and a plain SQL playground to drive it |
| **A Reactive Dashboard with Lit and Signals** | The interface — signals store, debounced query runner, web components, charts, and the design system |
| **Testing the Untestable** | The test suite — real browsers, real wasm, real workers |

## What's inside

- **`src/db-worker.ts`** — DuckDB WASM in a web worker: bundle selection, an
  OPFS-backed database, prepared statements, and every analytical query the
  dashboard runs
- **`src/db.ts`** / **`src/types.ts`** — the [Comlink](https://github.com/GoogleChromeLabs/comlink)
  boundary and the one interface both sides of it implement
- **`src/state/`** — the store: signals as sources of truth, computeds for view
  data, and a debounced query runner with stale-result guarding
- **`src/components/`** — fifteen Lit components, each shipping its own styles
  in a shadow root
- **`src/style.css`** — the design system: `oklch` tokens, `light-dark()`
  theming, and one registered `--hue` property the whole palette derives from

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

The first load seeds 20,000 rows into an OPFS database file and reports how
long it took. Every load after that restores the existing data instead — the
Performance panel in the header shows which happened.

```bash
npm run typecheck  # tsc --noEmit, strict
npm run build
npm run preview
```

## How this repo teaches

Every lesson ends at an annotated git tag. Check one out to see the app
exactly as it stands at the end of that lesson, or diff two consecutive tags
to read one lesson's complete answer key:

```bash
git diff engine-04...engine-05
```

Tags run `engine-01` … `engine-09` for the data layer, `ui-01` … `ui-11` for
the dashboard, and `tests-01` … `tests-07` for the test suite. The build plan
those stages follow is in [`docs/build-plan.md`](docs/build-plan.md).

## License

MIT — see [LICENSE](LICENSE).
