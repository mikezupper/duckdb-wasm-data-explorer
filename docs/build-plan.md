# Build plan — DuckDB WASM Data Explorer

This repository's git history *is* the curriculum. One commit per lesson, one
annotated tag per commit, and the diff between consecutive tags is the answer
key a student checks their work against.

Three courses on mikezupper.com are built from this single history:

| Course | Slug | Tier | Lessons | Tags |
|---|---|---|---|---|
| SQL in the Browser: DuckDB WASM from Scratch | `duckdb-wasm-engine` | free | 9 | `engine-01` … `engine-09` |
| A Reactive Dashboard with Lit and Signals | `duckdb-wasm-dashboard` | free | 11 | `ui-01` … `ui-11` |
| Testing the Untestable: Workers, WASM, and Shadow DOM | `duckdb-wasm-testing` | paid, $5 | 7 | `tests-01` … `tests-07` |

The finished app is a local-first sales analytics dashboard: DuckDB compiled
to WebAssembly holding 20,000 rows in OPFS, queried from a web worker behind a
typed Comlink contract, rendered by Lit web components subscribed to a TC39
signals store, and finished with a single-hue oklch design system.

## Rules this history follows

1. **Every tag builds.** `npm run typecheck && npm run build` clean at every
   stage, plus that lesson's Done-when performed in a real browser. No
   exceptions, not even for a docs-only stage.
2. **Stage forward on an orphan branch.** `git checkout --orphan main`, then
   build each lesson's file state, verify, `git add` **explicit paths** (never
   `-A` — later lessons' files sit untracked in the working tree), commit, then
   `git tag -a <tag> -m "<Course> lesson NN: <title>"`.
3. **The final tag byte-matches the verified final state.** A `final-snapshot`
   reference branch holds the complete app; `ui-11` restores from it and the
   diff must be **empty** before committing. `final-snapshot` is never pushed.
4. **Regenerate and commit the lockfile** at every stage that edits
   `package.json`. A student checking out any tag must be able to `npm ci`.
5. **No co-author lines on any commit.**
6. **Verify every tag and compare URL with `gh api` after pushing.** The blog's
   link checker skips external URLs, so a typoed tag fails silently in
   production.
7. **This repo carries no reference to any prior repository.** Fresh history,
   fresh README, fresh authorship. The app is introduced here for the first
   time.

## Files that evolve vs files that land once

Keeping the evolving set small is what makes the compare-link diffs readable.

**Evolving:** `index.html`, `src/index.ts`, `src/style.css`, `package.json` —
every lesson that adds a component mounts it somewhere. `src/types.ts` and
`src/db-worker.ts` evolve through Part 1 and are **finished at `engine-09`**.

**Landing once, complete:** everything in `src/state/` and `src/components/`,
plus `src/db.ts` and `src/config.ts`.

This produces a clean seam between the two free courses. Part 1 owns the entire
data layer and never touches it again; Part 2 owns state, components, and CSS.

## The scaffolding contract

Part 1 has no components — Lit does not appear until `ui-03`. To keep every
lesson visibly runnable, `index.ts` grows a deliberately plain query surface in
vanilla TypeScript: a `<textarea>`, a run button, a results `<table>`, roughly
50 lines by `engine-09`. No framework, minimal CSS, no attempt at polish.

This is not filler. It is Part 1's deliverable — a student finishes that course
holding a persistent 20,000-row SQL database in their browser and a console to
interrogate it. `ui-03` then deletes all 50 lines in one diff and replaces them
with a component architecture, which is the clearest possible statement of what
Part 2 exists to do. Lesson prose says so explicitly at both ends, so the
deletion never reads as regression.

---

## Part 1 — `duckdb-wasm-engine` (9 lessons, free)

Ends with the entire data layer finished: `db-worker.ts`, `types.ts`, `db.ts`,
and `config.ts` are byte-identical to their final state at `engine-09`.

### engine-01 — A SQL engine in a browser tab
**Write:** `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`,
`README.md`, `LICENSE`, `index.html`, `src/index.ts`, `src/style.css`
**Teaches:** Vite 7 + strict TypeScript; why `vite-plugin-wasm` and
`vite-plugin-top-level-await` are both required; `selectBundle` choosing the
`eh` bundle over `mvp`; what a 34 MB wasm payload (7.7 MB gzipped) actually
costs a first-time visitor. `DUCKDB_BUNDLES` starts here in `index.ts` and
moves to the worker next lesson.
**Done when:** the page prints the selected bundle, the DuckDB version from
`PRAGMA version`, and the instantiate time in milliseconds.
**Do not claim** that this arrangement blocks the main thread. `AsyncDuckDB`
is constructed around `bundle.mainWorker`, so the engine is already off-thread
here; the gap `engine-02` fills is a different one, stated below.

### engine-02 — Move the database off the main thread
**Write:** `src/types.ts`, `src/db-worker.ts`, `src/db.ts`
**Modify:** `src/index.ts`, `package.json` (comlink)
**Teaches:** the correction to the obvious assumption — DuckDB already runs in
its own worker, so what's still on the main thread is *your* code: assembling
SQL, converting Arrow batches to JS, mapping rows, and (from `engine-03`)
generating a 20,000-row insert. That is what moves. The app ends up with two
workers, yours wrapping DuckDB's, and one typed contract in front of both.
Comlink `expose`/`wrap`; `satisfies DbWorkerApi` so the boundary can't drift;
what does and doesn't survive structured clone.
**Done when:** the same version string renders, but every DuckDB call now
crosses a Comlink boundary — `db.init()` returns its metrics as a plain object
and DevTools shows two workers on the page.

### engine-03 — A table and 20,000 rows
**Write:** `src/config.ts`
**Modify:** `src/types.ts` (`SeedMetrics`), `src/db-worker.ts`, `src/index.ts`
**Teaches:** DDL in DuckDB; one bulk `INSERT … VALUES` versus 20,000 round
trips, with an honest accounting of why this particular path interpolates and
the exact conditions under which that would be indefensible; `CHECKPOINT`;
measuring with `performance.now()`.
**Done when:** `SELECT COUNT(*)` returns 20000 and the page reports the seed
duration in milliseconds.

### engine-04 — Persistence: the reload that costs nothing
**Modify:** `src/types.ts` (`InitMetrics`, `StorageInfo`), `src/db-worker.ts`,
`src/index.ts`
**Teaches:** opening `opfs://sales-demo.duckdb` in `READ_WRITE` mode; falling
back to in-memory when OPFS is unavailable or another tab holds the file;
`existingRows` as the seed guard; `navigator.storage.estimate()`.
**Done when:** a reload reseeds nothing — the second load reports 20000
existing rows, zero rows inserted, and a non-zero OPFS usage figure.

### engine-05 — Prepared statements and the IN clause
**Modify:** `src/types.ts` (`countRows`), `src/db-worker.ts`, `src/index.ts`
**Teaches:** `conn.prepare` with bound parameters; generating the right number
of `?` placeholders for a variable-length `IN (…)`; the empty-array-means-all
convention; `lastSql` + `inlineParams` recording each query for later display.
**Done when:** a hardcoded two-item filter returns a count that is lower than
the unfiltered total and matches the same query typed by hand.

### engine-06 — Pagination that stays constant
**Modify:** `src/types.ts` (`SalesRow`, `SortColumn`, `SortDirection`),
`src/db-worker.ts`, `src/index.ts`
**Teaches:** server-side `LIMIT`/`OFFSET` holding at three queries per filter
change regardless of how many items are selected; why `ORDER BY` **cannot** be
a bound parameter and needs a whitelist map instead; normalizing Arrow's `DATE`
values — sometimes `Date`, sometimes epoch numbers, depending on the bundle.
**Done when:** the scaffold table pages forward and back, the page count equals
`ceil(rows / size)`, and sorting by amount puts the seed's extremes (5 and 45)
at the top in each direction. The scaffolding has no filter controls, so the
multi-item pagination check belongs to `ui-09`, not here.

### engine-07 — Aggregates and window functions
**Modify:** `src/types.ts` (`ChartDatum`, `DailyDatum`), `src/db-worker.ts`,
`src/index.ts`
**Teaches:** `GROUP BY` aggregation per item; then the one that surprises
people — `AVG(SUM(amount)) OVER (ORDER BY date ROWS BETWEEN 6 PRECEDING AND
CURRENT ROW)`, a window function computed over an aggregate, giving a 7-day
trailing average in a single pass with no client-side loop.
**Done when:** for any day after the seventh, `ma7` equals the mean of that
day's total and the six before it, checked by hand against the daily dump.

### engine-08 — PIVOT, and where parameters stop working
**Modify:** `src/types.ts` (`PivotResult`), `src/db-worker.ts`, `src/index.ts`
**Teaches:** DuckDB's `PIVOT … ON month IN (…) USING SUM(amount)`; why the
column list cannot come from a bound parameter (the planner needs the columns
before execution) and how to derive it safely from dates you already own rather
than from user text; casting to `DOUBLE` so sums arrive as numbers, not decimals.
**Done when:** the pivot has one row per item and one column per month in
range, and each row's cells sum to that item's total from `engine-07`.

### engine-09 — A query surface of your own
**Modify:** `src/types.ts` (`SqlRunResult`, `getLastSql`, `runQuery`,
`explainQuery`, `vacuum`, `checkpoint`), `src/db-worker.ts`, `src/index.ts`,
`src/style.css`
**Teaches:** errors as return values, not exceptions, so a malformed query
renders DuckDB's own parser message instead of blanking the page; a row cap for
results that would otherwise lock the tab; reading `EXPLAIN ANALYZE` output;
`getLastSql()` surfacing the SQL behind every query the app has run.
**Done when:** `SELEC * FROM sales` renders DuckDB's error verbatim, a valid
query returns rows with a timing, and `EXPLAIN ANALYZE` prints a plan tree.
**Invariant:** `src/db-worker.ts`, `src/db.ts`, and `src/config.ts` match
`final-snapshot` exactly and are never edited again. `src/types.ts` matches
except for `DateRange` and `QueryResult`, which are state shapes the store
assembles rather than anything the worker returns — they land in `ui-01`,
where they are first used. Verify all four with `git diff final-snapshot --`
before tagging.

---

## Part 2 — `duckdb-wasm-dashboard` (11 lessons, free)

Opens by assuming Part 1's engine and replacing its interface.

### ui-01 — The store is a module
**Write:** `src/state/explorer.ts`, `src/state/bootstrap.ts`
**Modify:** `package.json` (`@lit-labs/signals`), `src/index.ts`
**Teaches:** TC39 Signals via `@lit-labs/signals`; signals as sources of truth
and computeds as derived view data; exported action functions as the only
mutation points, which is what lets "a filter changed, so go back to page 1"
live in exactly one place instead of every call site.
**Done when:** the scaffolding still works, now reading and writing the store.

### ui-02 — A debounced, race-free query runner
**Write:** `src/state/query-runner.ts`
**Modify:** `src/index.ts`
**Teaches:** the one thing signals don't do declaratively — a debounced async
reaction. `Signal.subtle.Watcher`, the `queueMicrotask` re-arm (notifications
fire synchronously inside the mutation), a 150 ms debounce that collapses
slider drags, and a monotonic request id giving switchMap semantics so a slow
query can never overwrite a fast one that started later.
**Done when:** dragging a date input fires one query after the drag ends, not
one per input event, and the console shows no out-of-order results under a
deliberately slowed worker.

### ui-03 — First components, and the scaffolding dies
**Write:** `src/components/shared-styles.ts`, `src/components/db-status.ts`
**Modify:** `package.json` (`lit`, `@lit/task`), `index.html`, `src/index.ts`,
`src/style.css`
**Teaches:** `@customElement` self-registration at import time so the page
paints before data exists; `@lit/task` driving the DuckDB bootstrap through
pending/complete/error states; design tokens inheriting through shadow
boundaries while global selectors do not. The ~50 scaffold lines are deleted
in this diff.
**Done when:** the shell paints immediately and `db-status` moves through
seeding → ready while the seed runs.

### ui-04 — Stat cards and sparklines
**Write:** `src/components/stat-card.ts`, `src/components/page-size-select.ts`
**Modify:** `index.html`, `src/index.ts`, `src/style.css`
**Teaches:** one element parameterized by a `metric` attribute instead of three
near-identical components; `SignalWatcher` subscribing simply by reading a
signal in `render()`; skeleton states driven by a computed.
**Done when:** three cards show live figures with per-day sparklines, and show
skeletons before the first result lands.

### ui-05 — Filters on platform primitives
**Write:** `src/components/multi-select-dropdown.ts`, `src/components/info-tip.ts`
**Modify:** `index.html`, `src/index.ts`, `src/style.css`
**Teaches:** the Popover API giving light dismiss, Escape, and top-layer
stacking for free — deleting the open/close state, the document click listener,
and the z-index entirely; CSS anchor positioning with a `@beforetoggle`
measurement fallback; `@starting-style` for entry animation; the "All Items"
checkbox as a tri-state parent over the individual boxes.
**Done when:** the dropdown opens and closes by click, outside click, and
Escape, and selecting two items drops Total Records to roughly a quarter of
20,000.
**Verified gap — do not claim otherwise:** the invoker carries `popovertarget`
but never sets `aria-expanded`, so a screen reader is not told the panel
expanded. The platform does not do this for you. This is the lesson's
**challenge**, not something the shipped code already solves.

### ui-06 — The dual-handle slider and a reset that appears
**Write:** `src/components/date-range-slider.ts`
**Modify:** `index.html`, `src/index.ts`, `src/style.css`
**Teaches:** two overlaid range inputs behaving as one control; `fieldset` and
`legend` plus `aria-valuetext` so the thumbs announce dates rather than
numbers; deriving thumb positions from the store in `willUpdate` so an external
reset moves them; a reset button revealed purely by `:has([data-active])`.
**Done when:** both thumbs work, and the reset control appears only while a
filter is actually active.

### ui-07 — D3 inside a shadow root
**Write:** `src/components/chart-section.ts`, `src/components/time-series-chart.ts`,
`src/components/sql-peek.ts` (both charts import it, so it cannot land later)
**Modify:** `package.json` (`d3`, `@types/d3`), `index.html`, `src/index.ts`,
`src/style.css`
**Teaches:** querying `this.renderRoot` rather than `document`, because the SVG
now lives inside the shadow tree; `sql-peek` surfacing `getLastSql()` per panel,
so every visual is traceable to the query behind it; gating transition duration on
`prefers-reduced-motion`; click-to-cross-filter calling a store action, which
closes the loop from chart back to query.
**Done when:** clicking a bar toggles that item in the filter, both charts
animate, and neither animates with reduced motion enabled.

### ui-08 — The heatmap D3 didn't build
**Write:** `src/components/calendar-heatmap.ts`
**Modify:** `index.html`, `src/index.ts`, `src/style.css`
**Teaches:** the counter-example — a GitHub-style calendar as a plain CSS grid,
seven rows by one column per week, intensity via a `--v` custom property fed to
`color-mix()`, with no charting library involved at all.
**Done when:** heatmap cells track daily totals and the intensity scale
responds to filtering.

### ui-09 — The table: sort, paginate, pivot
**Write:** `src/components/data-table.ts`
**Modify:** `index.html`, `src/index.ts`, `src/style.css`
**Teaches:** the largest component in the app; `caption` and `scope` semantics
that make a table readable to a screen reader; `aria-live` page announcements;
a Detail/Summary toggle that changes which query the runner even issues.
**Done when:** sorting toggles direction on repeat clicks, the last page holds
the correct row count under a filter, and Summary renders the month pivot.

### ui-10 — The app explains itself
**Write:** `src/components/sql-console.ts`, `src/components/perf-panel.ts`
**Modify:** `index.html`, `src/index.ts`, `src/style.css`
**Teaches:** the Part 1 playground returning as a real component — history,
reseed recovery, verbatim error display; and a performance panel reporting
bundle choice, instantiate/open/seed timings, storage usage, and rolling
per-query round trips from the store.
**Done when:** a destructive query can be recovered from with reseed, and the
perf chip reports a round-trip time that changes as filters change.

### ui-11 — What "wow" costs, as one diff
**Write:** `src/components/hue-picker.ts`
**Modify:** `src/style.css` (final form), `index.html`, `README.md`
**Teaches:** deliberately saved for one late lesson so the student can read the
whole price of polish in a single diff — `oklch` tokens with `light-dark()` and
no duplicated dark-mode block, a registered `@property --hue` that transitions,
so one slider recolors accent, neutrals, shadows, and aurora together;
container queries where viewport widths lie; glass panels; a reduced-motion
kill switch.
**Done when:** `git diff final-snapshot -- .` is empty, and the hue slider
recolors the entire app live in both themes.

---

## Part 3 — `duckdb-wasm-testing` (7 lessons, $5)

**Deferred.** Written after payment activation (registry pull-auth gate, Stripe
keys, `RESEND_API_KEY`) so its launch can actually convert. Sketch only:

1. Why jsdom cannot test any of this — Vitest browser mode with the Playwright
   provider, and what breaks without a real browser (workers, wasm, OPFS).
2. Deterministic data — a seedable RNG in the worker, and fixtures.
3. Testing the worker contract against real DuckDB across the Comlink boundary.
4. SQL you can trust — empty ranges, single days, filters matching nothing, the
   edge cases the happy path never reaches.
5. The query runner under fake timers — debounce collapsing and stale-result
   guarding, the highest-value pure unit tests in the codebase.
6. Component tests — shadow DOM, `await el.updateComplete`, popover behavior,
   slider accessibility.
7. End to end — OPFS surviving a reload, and a full cross-filter round trip.

Note that this course **modifies application code**, not just adds test files:
determinism needs a seedable RNG, and a few components will want test hooks.

## Blog and catalog

- Two announcement posts, not three: one launching the free series once both
  free courses are live, one when the paid course lands.
- Series wiring is prose cross-links in the landing bodies. The course schema
  has no series field and none is being added for this.
- Course tags reuse existing blog vocabulary: `Web Development`,
  `Web Components`, `Analytics`. There is no DuckDB, WebAssembly, or SQL tag,
  and none is invented for a course.
- Done-when checks are objective observable outcomes, not test counts — the
  free courses ship no test suite. Part 3 is where counts become available.
