# duckdb-wasm-data-explorer

A sales analytics dashboard with no backend. A real SQL engine —
[DuckDB](https://duckdb.org) compiled to WebAssembly — holds 20,000 rows in
private browser storage and answers every query locally. The interface is
[Lit](https://lit.dev) web components reading a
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

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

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
