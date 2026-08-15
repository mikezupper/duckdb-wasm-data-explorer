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

// --- The transactions table ---------------------------------------------

const PAGE_SIZE = 10;

let page = 1;
let totalRows = 0;
let sortColumn: SortColumn = 'date';
let sortDirection: SortDirection = 'asc';

const tbody = document.querySelector('#rows tbody')!;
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

    tbody.replaceChildren(...rows.map(([date, item, amount]) => {
        const tr = document.createElement('tr');
        for (const value of [date, item, amount.toString()]) {
            const td = document.createElement('td');
            td.textContent = value;
            tr.append(td);
        }
        return tr;
    }));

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
}

main().catch((error: unknown) => {
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
});
