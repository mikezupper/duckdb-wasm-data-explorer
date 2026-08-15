// index.ts - The page. It no longer knows what a wasm bundle is: it calls
// methods on `db` and gets plain objects back, and Comlink moves the messages.
//
// This is scaffolding, on purpose. It is the shortest thing that can drive the
// database and show the answers, so the database stays the subject. The second
// course throws all of it away and builds a real interface.
import { db } from './db.js';
import { DATE_MAX, DATE_MIN, ITEMS, SEED_ROWS } from './config.js';
import type { SortColumn, SortDirection } from './types.js';

const out = document.getElementById('out')!;
out.textContent = '';

function log(line: string): void {
    out.textContent += `${line}\n`;
}

function formatBytes(bytes: number | null): string {
    if (bytes === null) return 'unknown';
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Fill a <tbody> with one <tr> per row of cells. */
function fillTable(selector: string, rows: string[][]): void {
    document.querySelector(`${selector} tbody`)!.replaceChildren(...rows.map((cells) => {
        const tr = document.createElement('tr');
        for (const value of cells) {
            const td = document.createElement('td');
            td.textContent = value;
            tr.append(td);
        }
        return tr;
    }));
}

// --- The transactions table ---------------------------------------------

const PAGE_SIZE = 10;

let page = 1;
let totalRows = 0;
let sortColumn: SortColumn = 'date';
let sortDirection: SortDirection = 'asc';

const pageInfo = document.getElementById('page-info')!;

function totalPages(): number {
    return Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
}

async function renderPage(): Promise<void> {
    // The database does the paging. Whatever the filters or the page number,
    // exactly this many rows cross the worker boundary.
    const rows = await db.queryPaginated(
        DATE_MIN, DATE_MAX, [], PAGE_SIZE, (page - 1) * PAGE_SIZE, sortColumn, sortDirection,
    );

    fillTable('#rows', rows.map(([date, item, amount]) => [date, item, amount.toString()]));

    pageInfo.textContent =
        `Page ${page} of ${totalPages().toLocaleString()} · ${totalRows.toLocaleString()} rows · sorted by ${sortColumn} ${sortDirection}`;
}

document.getElementById('prev')!.addEventListener('click', () => {
    if (page > 1) { page -= 1; void renderPage(); }
});

document.getElementById('next')!.addEventListener('click', () => {
    if (page < totalPages()) { page += 1; void renderPage(); }
});

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
    button.addEventListener('click', () => {
        const column = button.dataset.sort as SortColumn;
        // Same column toggles direction; a new column starts ascending.
        if (column === sortColumn) {
            sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            sortColumn = column;
            sortDirection = 'asc';
        }
        page = 1;
        void renderPage();
    });
}

// --- Bootstrap -----------------------------------------------------------

async function main(): Promise<void> {
    const metrics = await db.init();
    log(`Selected the ${metrics.bundle} bundle.`);
    log(`Instantiated in ${metrics.instantiateMs.toFixed(0)} ms.`);
    log(`Opened a ${metrics.persistent ? 'persistent (OPFS)' : 'in-memory'} database in ${metrics.openMs.toFixed(0)} ms.`);
    log(`DuckDB ${metrics.duckdbVersion} is answering queries.`);

    // The whole point of a database file: seeding is a first-visit cost, not
    // a per-load one.
    if (metrics.existingRows === 0) {
        log(`Empty database — seeding ${SEED_ROWS.toLocaleString()} rows…`);
        const seed = await db.seedRandom(ITEMS, DATE_MIN, DATE_MAX, SEED_ROWS);
        log(`Inserted ${seed.insertedRows.toLocaleString()} rows in ${seed.seedMs.toFixed(0)} ms.`);
    } else {
        log(`Restored ${metrics.existingRows.toLocaleString()} rows — no seeding needed.`);
    }

    const storage = await db.getStorageInfo();
    log(`Origin storage in use: ${formatBytes(storage.usageBytes)}.`);

    totalRows = await db.countRows(DATE_MIN, DATE_MAX, []);
    await renderPage();

    const totals = await db.aggregateForChart(DATE_MIN, DATE_MAX, []);
    fillTable('#totals', totals.map((d) => [d.item, d.amount.toLocaleString()]));

    const daily = await db.aggregateByDate(DATE_MIN, DATE_MAX, []);
    fillTable('#daily', daily.slice(0, 10).map((d) => [
        d.date, d.rows.toString(), d.total.toLocaleString(), d.items.toString(), d.ma7.toFixed(1),
    ]));
    // The column headers are data here — the months come back with the result,
    // because the query had to name them before it could run.
    const pivot = await db.pivotByMonth(DATE_MIN, DATE_MAX, []);
    document.querySelector('#pivot thead tr')!.replaceChildren(...pivot.columns.map((column) => {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = column;
        return th;
    }));
    fillTable('#pivot', pivot.rows.map((row) =>
        row.map((value) => (typeof value === 'number' ? value.toLocaleString() : value))));

    document.getElementById('daily-note')!.textContent =
        `${daily.length} days in range, showing the first 10. Before day 7 the average has fewer than 7 days to work with, so it climbs.`;
}

main().catch((error: unknown) => {
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
});
