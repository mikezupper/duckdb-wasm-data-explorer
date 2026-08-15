// db-worker.ts - Everything that touches DuckDB lives on this side of the
// boundary. The page never imports duckdb-wasm again after this lesson.
//
// Note that this creates a *second* worker: DuckDB brings its own, and this
// one wraps it. That looks redundant until you remember what runs where —
// the engine runs in DuckDB's worker, and our code (SQL assembly, Arrow
// decoding, row mapping, and a 20,000-row insert) runs in this one. Without
// it, all of that would run on the main thread.
import { expose } from "comlink";
import * as duckdb from "@duckdb/duckdb-wasm";
import type {
    ChartDatum, DailyDatum, DbWorkerApi, InitMetrics, PivotResult, SalesRow,
    SeedMetrics, SortColumn, SortDirection, SqlRunResult, StorageInfo,
} from "./types.js";

const OPFS_PATH = 'opfs://sales-demo.duckdb';

let db: duckdb.AsyncDuckDB;
let conn: duckdb.AsyncDuckDBConnection;

// Choose EH when available (better threading and OPFS support), else MVP.
const DUCKDB_BUNDLES: duckdb.DuckDBBundles = {
    mvp: {
        mainModule: new URL('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm', import.meta.url).href,
        mainWorker: new URL('@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js', import.meta.url).href,
    },
    eh: {
        mainModule: new URL('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm', import.meta.url).href,
        mainWorker: new URL('@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js', import.meta.url).href,
    },
};

// Arrow hands DATE columns back as Date objects or epoch numbers depending on
// the bundle; normalize to an ISO date string at the boundary.
function toISODate(value: unknown): string {
    if (typeof value === 'string') return value;
    const date = value instanceof Date ? value : new Date(Number(value));
    return date.toISOString().split('T')[0];
}

async function init(): Promise<InitMetrics> {
    try {
        console.log('DB Worker: Initializing DuckDB...');

        const tInstantiate = performance.now();
        const bundle = await duckdb.selectBundle(DUCKDB_BUNDLES);
        const worker = new Worker(bundle.mainWorker!, { type: 'module' });

        const logger = new duckdb.ConsoleLogger();
        db = new duckdb.AsyncDuckDB(logger, worker);

        // Instantiate the engine
        await db.instantiate(bundle.mainModule);
        const instantiateMs = performance.now() - tInstantiate;
        const bundleKind: InitMetrics['bundle'] =
            bundle.mainModule.includes('duckdb-eh') ? 'eh' : 'mvp';

        // Open a persistent database file in OPFS so seeded data survives
        // reloads; fall back to in-memory where OPFS is unavailable (or the
        // file is locked by another tab).
        const tOpen = performance.now();
        let persistent = true;
        try {
            await db.open({
                path: OPFS_PATH,
                accessMode: duckdb.DuckDBAccessMode.READ_WRITE,
            });
        } catch (error) {
            console.warn('DB Worker: OPFS unavailable, using in-memory database:', error);
            persistent = false;
            await db.open({});
        }

        conn = await db.connect();
        const openMs = performance.now() - tOpen;

        // Create table if it doesn't exist (idempotent)
        await conn.query(`CREATE TABLE IF NOT EXISTS sales (date DATE, item VARCHAR, amount INT);`);

        const versionRows = (await conn.query(`PRAGMA version;`)).toArray();
        const duckdbVersion = String(versionRows[0]?.library_version ?? 'unknown');

        const existingRows = Number(
            (await conn.query(`SELECT COUNT(*) AS c FROM sales;`)).toArray()[0].c
        );

        console.log(`DB Worker: Ready (${persistent ? 'OPFS' : 'in-memory'}, ${existingRows} existing rows).`);
        return { bundle: bundleKind, duckdbVersion, instantiateMs, openMs, persistent, existingRows };
    } catch (error) {
        console.error('DB Worker: Init failed:', error);
        throw error;
    }
}

// A small seedable PRNG (mulberry32). Math.random() cannot be seeded, so a
// test that wants to assert on generated data has nothing stable to assert
// against. Passing a seed makes the dataset a fixture; omitting one keeps the
// app's behaviour exactly as it was.
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return function (): number {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function randInt(rand: () => number, min: number, max: number): number {
    return Math.floor(rand() * (max - min + 1)) + min;
}

function randDateISO(rand: () => number, startISO: string, endISO: string): string {
    const start = new Date(startISO).getTime();
    const end = new Date(endISO).getTime();
    const t = start + rand() * (end - start);
    return new Date(t).toISOString().split("T")[0];
}

// One INSERT with 20,000 tuples, not 20,000 INSERTs. Each round trip to the
// engine costs more than the row it carries, so the statement is assembled as
// text and sent once. Every value here is generated a few lines above — the
// moment any of it came from a user, this would have to become a prepared
// statement instead, which is exactly what the query path does from lesson 5.
async function seedRandom(
    items: string[], startISO: string, endISO: string, rows: number, seed?: number,
): Promise<SeedMetrics> {
    try {
        console.log(`DB Worker: Seeding ${rows} random rows...`);
        const t0 = performance.now();
        const rand = seed === undefined ? Math.random : mulberry32(seed);
        const values: string[] = [];
        for (let i = 0; i < rows; i++) {
            const item = items[randInt(rand, 0, items.length - 1)];
            const amount = randInt(rand, 5, 45);
            const d = randDateISO(rand, startISO, endISO);
            values.push(`('${d}','${item}',${amount})`);
        }
        if (values.length) {
            await conn.query(`INSERT INTO sales VALUES ${values.join(",")};`);
            // Flush to the OPFS file so the data survives reloads
            await conn.query('CHECKPOINT;');
        }
        const seedMs = performance.now() - t0;
        console.log(`DB Worker: Inserted ${values.length} rows in ${seedMs.toFixed(0)}ms.`);
        return { insertedRows: values.length, seedMs };
    } catch (error) {
        console.error('DB Worker: Seed failed:', error);
        throw error;
    }
}

async function resetData(): Promise<void> {
    await conn.query('DELETE FROM sales;');
    await conn.query('CHECKPOINT;');
}

async function getStorageInfo(): Promise<StorageInfo> {
    if ('storage' in navigator && navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate();
        return { usageBytes: estimate.usage ?? null, quotaBytes: estimate.quota ?? null };
    }
    return { usageBytes: null, quotaBytes: null };
}

// Shared filter clause with bound parameters; an empty fruits array means all
// items. Values are bound via prepared statements — never interpolated.
function filterClause(fruits: string[]): string {
    const dateFilter = `date BETWEEN CAST(? AS DATE) AND CAST(? AS DATE)`;
    if (fruits.length === 0) return dateFilter;
    const placeholders = fruits.map(() => '?').join(',');
    return `${dateFilter} AND item IN (${placeholders})`;
}

// The SQL behind each dashboard query, params inlined — powers the per-panel
// "view SQL" peek and EXPLAIN ANALYZE.
const lastSql: Record<string, string> = {};

// Only ever used to *display* a query, never to run one. The running version
// still binds its parameters; this is a readable copy for humans.
function inlineParams(sql: string, params: (string | number)[]): string {
    let i = 0;
    return sql
        .replace(/\?/g, () => {
            const value = params[i++];
            return typeof value === 'number' ? String(value) : `'${String(value).replace(/'/g, "''")}'`;
        })
        .replace(/\n\s+/g, '\n  ');
}

// A prepared statement is compiled once and executed with values bound
// separately, so the values can never be read as SQL. Closing it matters: the
// engine holds resources until you do.
async function runPrepared(label: string, sql: string, params: (string | number)[]) {
    lastSql[label] = inlineParams(sql, params);
    const stmt = await conn.prepare(sql);
    try {
        const res = await stmt.query(...params);
        return res.toArray();
    } finally {
        await stmt.close();
    }
}

async function countRows(startISO: string, endISO: string, fruits: string[]): Promise<number> {
    try {
        const rows = await runPrepared(
            'count',
            `SELECT COUNT(*) AS count FROM sales WHERE ${filterClause(fruits)}`,
            [startISO, endISO, ...fruits],
        );
        return Number(rows[0].count);
    } catch (error) {
        console.error('DB Worker: Count query failed:', error);
        throw error;
    }
}

// Sort columns are interpolated into SQL, so they pass through a whitelist —
// never the raw client string.
const SORT_COLUMNS: Record<SortColumn, string> = { date: 'date', item: 'item', amount: 'amount' };

async function queryPaginated(
    startISO: string,
    endISO: string,
    fruits: string[],
    limit: number,
    offset: number,
    sortColumn: SortColumn,
    sortDirection: SortDirection,
): Promise<SalesRow[]> {
    try {
        const orderBy = SORT_COLUMNS[sortColumn] ?? 'date';
        const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
        const rows = await runPrepared(
            'rows',
            `SELECT date, item, amount FROM sales WHERE ${filterClause(fruits)}
             ORDER BY ${orderBy} ${direction}, date ASC LIMIT ? OFFSET ?`,
            [startISO, endISO, ...fruits, limit, offset],
        );
        return rows.map((r): SalesRow => [toISODate(r.date), String(r.item), Number(r.amount)]);
    } catch (error) {
        console.error('DB Worker: Paginated query failed:', error);
        throw error;
    }
}

async function aggregateForChart(startISO: string, endISO: string, fruits: string[]): Promise<ChartDatum[]> {
    try {
        const rows = await runPrepared(
            'aggregate',
            `SELECT item, SUM(amount) AS total FROM sales WHERE ${filterClause(fruits)}
             GROUP BY item ORDER BY item`,
            [startISO, endISO, ...fruits],
        );
        return rows.map((r): ChartDatum => ({ item: String(r.item), amount: Number(r.total) }));
    } catch (error) {
        console.error('DB Worker: Aggregate query failed:', error);
        throw error;
    }
}

// The interesting line is the window: AVG(SUM(amount)) reads as a mistake until
// you see the two stages. GROUP BY date collapses each day to one SUM; the
// OVER clause then averages that SUM across the current row and the six before
// it. One pass, no client-side loop, no second query.
async function aggregateByDate(startISO: string, endISO: string, fruits: string[]): Promise<DailyDatum[]> {
    try {
        const rows = await runPrepared(
            'daily',
            `SELECT date, COUNT(*) AS rows, SUM(amount) AS total, COUNT(DISTINCT item) AS items,
                    AVG(SUM(amount)) OVER (ORDER BY date ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)::DOUBLE AS ma7
             FROM sales WHERE ${filterClause(fruits)}
             GROUP BY date ORDER BY date`,
            [startISO, endISO, ...fruits],
        );
        return rows.map((r): DailyDatum => ({
            date: toISODate(r.date),
            rows: Number(r.rows),
            total: Number(r.total),
            items: Number(r.items),
            ma7: Number(r.ma7),
        }));
    } catch (error) {
        console.error('DB Worker: Daily aggregate failed:', error);
        throw error;
    }
}

/** Months spanned by an ISO date range, as 'YYYY-MM'. */
function monthsBetween(startISO: string, endISO: string): string[] {
    const months: string[] = [];
    const cursor = new Date(`${startISO}T00:00:00Z`);
    const end = new Date(`${endISO}T00:00:00Z`);
    cursor.setUTCDate(1);
    while (cursor <= end && months.length < 120) {
        months.push(cursor.toISOString().slice(0, 7));
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return months;
}

async function pivotByMonth(startISO: string, endISO: string, fruits: string[]): Promise<PivotResult> {
    try {
        // PIVOT can't infer columns from a parameterized source, so the month
        // list is spelled out — derived from our own ISO dates, not user text.
        // amount casts to DOUBLE so sums arrive as plain numbers, not decimals.
        const months = monthsBetween(startISO, endISO);
        const monthList = months.map(m => `'${m}'`).join(',');
        const rows = await runPrepared(
            'pivot',
            `PIVOT (SELECT strftime(date, '%Y-%m') AS month, item, amount::DOUBLE AS amount
                    FROM sales WHERE ${filterClause(fruits)})
             ON month IN (${monthList}) USING SUM(amount) GROUP BY item ORDER BY item`,
            [startISO, endISO, ...fruits],
        );
        return {
            columns: ['Item', ...months],
            rows: rows.map(r => [
                String(r.item),
                ...months.map(m => (r[m] == null ? 0 : Number(r[m]))),
            ]),
        };
    } catch (error) {
        console.error('DB Worker: Pivot query failed:', error);
        throw error;
    }
}

async function getLastSql(): Promise<Record<string, string>> {
    return { ...lastSql };
}

// A console can return anything, so values arrive in shapes the dashboard
// queries never produce: bigints from COUNT, Dates from DATE columns, Arrow
// vectors from list aggregates. Flatten to something structured-cloneable.
function normalizeValue(value: unknown): string | number | null {
    if (value == null) return null;
    if (typeof value === 'number' || typeof value === 'string') return value;
    if (typeof value === 'bigint') return Number(value);
    if (value instanceof Date) return value.toISOString().split('T')[0];
    const n = Number(value);
    return Number.isNaN(n) ? String(value) : n;
}

const CONSOLE_ROW_CAP = 500;

// The error is a return value, not an exception. A typo in the console is an
// ordinary outcome — the page should render DuckDB's message, not blank out.
async function runQuery(sql: string): Promise<SqlRunResult> {
    const t0 = performance.now();
    try {
        const res = await conn.query(sql);
        const columns = res.schema.fields.map(f => f.name);
        const all = res.toArray();
        const truncated = all.length > CONSOLE_ROW_CAP;
        const rows = all.slice(0, CONSOLE_ROW_CAP).map(r => columns.map(c => normalizeValue(r[c])));
        return { columns, rows, ms: performance.now() - t0, truncated, error: null };
    } catch (error) {
        return {
            columns: [],
            rows: [],
            ms: performance.now() - t0,
            truncated: false,
            error: error instanceof Error ? error.message : String(error),
        };
    }
}

async function explainQuery(sql: string): Promise<string> {
    try {
        const res = await conn.query(`EXPLAIN ANALYZE ${sql}`);
        const rows = res.toArray();
        return rows.map(r => String(r.explain_value ?? '')).join('\n');
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

async function vacuum(): Promise<void> {
    await conn.query('VACUUM;');
}

async function checkpoint(): Promise<void> {
    await conn.query('CHECKPOINT;');
}

expose({
    init,
    seedRandom,
    resetData,
    getStorageInfo,
    countRows,
    queryPaginated,
    aggregateForChart,
    aggregateByDate,
    pivotByMonth,
    getLastSql,
    runQuery,
    explainQuery,
    vacuum,
    checkpoint,
} satisfies DbWorkerApi);
