// index.ts - The page. Controls call actions; nothing calls the database.
//
// The runner watches the store and queries when it changes, so every control
// below is now a one-liner. Rendering is still manual, and it needs a watcher
// of its own — the same dance the runner does, written a second time. That
// duplication is the argument for the next lesson: Lit components watch the
// signals they read, and this whole block disappears.
import { Signal } from '@lit-labs/signals';
import { bootstrapDb } from './state/bootstrap.js';
import { startQueryRunner } from './state/query-runner.js';
import {
    chartData, initMetrics, lastSql, pivotData, seedMetrics, setSort, setTableView, stats,
    storageInfo, tableData, tableView, timeSeries, nextPage, prevPage,
    sortColumn, sortDirection,
} from './state/explorer.js';
import { db } from './db.js';
import type { SortColumn, SqlRunResult } from './types.js';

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

function fillHead(selector: string, columns: string[]): void {
    document.querySelector(`${selector} thead tr`)!.replaceChildren(...columns.map((column) => {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = column;
        return th;
    }));
}

// --- Rendering --------------------------------------

function render(): void {
    const { totalRecords, dateRangeDays, itemCount } = stats.get();
    document.getElementById('summary')!.textContent =
        `${totalRecords.toLocaleString()} records · ${dateRangeDays} days · ${itemCount} items`;

    fillTable('#totals', chartData.get().map((d) => [d.item, d.amount.toLocaleString()]));

    const daily = timeSeries.get();
    fillTable('#daily', daily.slice(0, 10).map((d) => [
        d.date, d.rows.toString(), d.total.toLocaleString(), d.items.toString(), d.ma7.toFixed(1),
    ]));
    document.getElementById('daily-note')!.textContent =
        `${daily.length} days in range, showing the first 10.`;

    const pivot = pivotData.get();
    document.getElementById('pivot-panel')!.hidden = pivot === null;
    if (pivot) {
        fillHead('#pivot', pivot.columns);
        fillTable('#pivot', pivot.rows.map((row) =>
            row.map((value) => (typeof value === 'number' ? value.toLocaleString() : value))));
    }

    const table = tableData.get();
    fillTable('#rows', table.rows.map(([date, item, amount]) => [date, item, amount.toString()]));
    document.getElementById('last-sql')!.textContent = Object.entries(lastSql.get())
        .map(([label, text]) => `-- ${label}\n${text}`)
        .join('\n\n');

    document.getElementById('page-info')!.textContent =
        `Page ${table.currentPage} of ${table.totalPages.toLocaleString()} · ` +
        `${table.rows.length} of ${totalRecords.toLocaleString()} rows · ` +
        `sorted by ${sortColumn.get()} ${sortDirection.get()}`;
}

// --- Repainting when the store changes -----------------------------------

// The same three moves the query runner makes: read everything you care about
// inside one computed, watch it, and re-arm in a microtask because the
// notification arrives synchronously inside the mutation that caused it.
function repaintOnChange(): void {
    const view = new Signal.Computed(() => {
        tableData.get();
        stats.get();
        chartData.get();
        timeSeries.get();
        pivotData.get();
        lastSql.get();
    });

    const watcher = new Signal.subtle.Watcher(() => {
        queueMicrotask(() => {
            watcher.watch();
            view.get();
            render();
        });
    });

    watcher.watch(view);
    view.get();
}

// --- Controls -------------------------------------------------------------

document.getElementById('prev')!.addEventListener('click', () => prevPage());
document.getElementById('next')!.addEventListener('click', () => nextPage());

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
    button.addEventListener('click', () => {
        setSort(button.dataset.sort as SortColumn);
    });
}

document.getElementById('view-toggle')!.addEventListener('click', () => {
    setTableView(tableView.get() === 'summary' ? 'transactions' : 'summary');
});

// --- The SQL console -----------------------------------------------------

const sqlInput = document.getElementById('sql') as HTMLTextAreaElement;
const consoleStatus = document.getElementById('console-status')!;
const consolePlan = document.getElementById('console-plan')!;

function renderConsoleResult(result: SqlRunResult): void {
    consolePlan.hidden = true;

    if (result.error) {
        // DuckDB's own message, verbatim. It is more useful than anything we
        // could write, and the page stays exactly as it was.
        consoleStatus.textContent = result.error;
        consoleStatus.dataset.state = 'error';
        return;
    }

    consoleStatus.dataset.state = 'ok';
    consoleStatus.textContent =
        `${result.rows.length} row${result.rows.length === 1 ? '' : 's'} in ${result.ms.toFixed(1)} ms` +
        (result.truncated ? ' (truncated)' : '');

    fillHead('#console-results', result.columns);
    fillTable('#console-results', result.rows.map((row) => row.map((v) => (v === null ? '∅' : String(v)))));
}

document.getElementById('run')!.addEventListener('click', async () => {
    consoleStatus.textContent = 'Running…';
    renderConsoleResult(await db.runQuery(sqlInput.value));
});

document.getElementById('explain')!.addEventListener('click', async () => {
    consoleStatus.textContent = 'Explaining…';
    const plan = await db.explainQuery(sqlInput.value);
    consoleStatus.textContent = 'Query plan, with the row counts each operator actually saw:';
    consoleStatus.dataset.state = 'ok';
    consolePlan.textContent = plan;
    consolePlan.hidden = false;
});

// --- Bootstrap -----------------------------------------------------------

startQueryRunner();
repaintOnChange();

async function main(): Promise<void> {
    await bootstrapDb();

    const metrics = initMetrics.get()!;
    log(`Selected the ${metrics.bundle} bundle.`);
    log(`Instantiated in ${metrics.instantiateMs.toFixed(0)} ms.`);
    log(`Opened a ${metrics.persistent ? 'persistent (OPFS)' : 'in-memory'} database in ${metrics.openMs.toFixed(0)} ms.`);
    log(`DuckDB ${metrics.duckdbVersion} is answering queries.`);

    const seed = seedMetrics.get();
    log(seed
        ? `Inserted ${seed.insertedRows.toLocaleString()} rows in ${seed.seedMs.toFixed(0)} ms.`
        : `Restored ${metrics.existingRows.toLocaleString()} rows — no seeding needed.`);
    log(`Origin storage in use: ${formatBytes(storageInfo.get()?.usageBytes ?? null)}.`);

}

main().catch((error: unknown) => {
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
});
