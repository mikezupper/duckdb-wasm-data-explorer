// index.ts - The page, now reading a store instead of local variables.
//
// This is still scaffolding: it renders by hand and refreshes by hand. What
// changed is where the truth lives. Nothing below owns any state — the store
// does, and every control goes through an action.
import { bootstrapDb } from './state/bootstrap.js';
import {
    chartData, dateRange, initMetrics, pivotData, queryResult, seedMetrics, selectedFruits,
    setSort, setTableView, stats, storageInfo, tableData, tableView, timeSeries,
    nextPage, prevPage, currentPage, pageSize, sortColumn, sortDirection,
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

// --- The query, still called by hand --------------------------------------

// Every control below calls an action and then calls this. That second half is
// the part that does not belong here: the store already knows something
// changed, so something should be watching it. Lesson 2 is that watcher, and
// deletes every `void refresh()` on the page.
async function refresh(): Promise<void> {
    const { startDate, endDate } = dateRange.get();
    const fruits = selectedFruits.get();
    const size = pageSize.get();
    const offset = (currentPage.get() - 1) * size;

    const [totalRows, rows, aggregates, daily, pivot] = await Promise.all([
        db.countRows(startDate, endDate, fruits),
        db.queryPaginated(startDate, endDate, fruits, size, offset, sortColumn.get(), sortDirection.get()),
        db.aggregateForChart(startDate, endDate, fruits),
        db.aggregateByDate(startDate, endDate, fruits),
        tableView.get() === 'summary'
            ? db.pivotByMonth(startDate, endDate, fruits)
            : Promise.resolve(null),
    ]);

    queryResult.set({ totalRows, rows, aggregates, daily, pivot });
    render();
}

// --- Rendering, still called by hand --------------------------------------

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
    document.getElementById('page-info')!.textContent =
        `Page ${table.currentPage} of ${table.totalPages.toLocaleString()} · ` +
        `${table.rows.length} of ${totalRecords.toLocaleString()} rows · ` +
        `sorted by ${sortColumn.get()} ${sortDirection.get()}`;
}

// --- Controls -------------------------------------------------------------

document.getElementById('prev')!.addEventListener('click', () => { prevPage(); void refresh(); });
document.getElementById('next')!.addEventListener('click', () => { nextPage(); void refresh(); });

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
    button.addEventListener('click', () => {
        setSort(button.dataset.sort as SortColumn);
        void refresh();
    });
}

document.getElementById('view-toggle')!.addEventListener('click', () => {
    setTableView(tableView.get() === 'summary' ? 'transactions' : 'summary');
    void refresh();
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

    await refresh();

    const sql = await db.getLastSql();
    document.getElementById('last-sql')!.textContent = Object.entries(sql)
        .map(([label, text]) => `-- ${label}\n${text}`)
        .join('\n\n');
}

main().catch((error: unknown) => {
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
});
