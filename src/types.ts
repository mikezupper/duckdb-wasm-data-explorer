// types.ts - Shared domain model and the worker API contract.
//
// This file is the only thing both sides of the worker boundary agree on.
// The worker implements DbWorkerApi; the page consumes it. Neither imports
// the other, so the contract is the only place a mismatch can be caught —
// and TypeScript catches it at compile time.

/** One sales record as rendered in the table: [date, item, amount]. */
export type SalesRow = [date: string, item: string, amount: number];

export interface ChartDatum {
    item: string;
    amount: number;
}

export interface DateRange {
    startDate: string; // ISO date, e.g. "2025-01-01"
    endDate: string;
}

/** One day's aggregates for the time series, sparklines, and heatmap. */
export interface DailyDatum {
    date: string;
    rows: number;
    total: number;
    items: number;
    /** 7-day trailing moving average of total (SQL window function). */
    ma7: number;
}

/** Result of a free-form SQL Console query. */
export interface SqlRunResult {
    columns: string[];
    rows: (string | number | null)[][];
    ms: number;
    truncated: boolean;
    error: string | null;
}

/** Item × month pivot for the table's summary view. */
export interface PivotResult {
    columns: string[];
    rows: (string | number)[][];
}

export type SortColumn = 'date' | 'item' | 'amount';
export type SortDirection = 'asc' | 'desc';

export interface QueryResult {
    totalRows: number;
    rows: SalesRow[];
    aggregates: ChartDatum[];
    daily: DailyDatum[];
    /** Present only when the table's summary view is active. */
    pivot: PivotResult | null;
}

/** Timings and environment facts captured while bringing DuckDB up. */
export interface InitMetrics {
    bundle: 'eh' | 'mvp';
    duckdbVersion: string;
    instantiateMs: number;
    openMs: number;
    /** True when the database file lives in OPFS and survives reloads. */
    persistent: boolean;
    /** Rows already present when the database was opened (0 = needs seeding). */
    existingRows: number;
}

export interface SeedMetrics {
    insertedRows: number;
    seedMs: number;
}

export interface StorageInfo {
    usageBytes: number | null;
    quotaBytes: number | null;
}

/**
 * Contract for everything db-worker.ts exposes over Comlink.
 * An empty `fruits` array means "all items".
 */
export interface DbWorkerApi {
    init(): Promise<InitMetrics>;
    /** `seed` makes the generated dataset reproducible; omit it for real randomness. */
    seedRandom(items: string[], startISO: string, endISO: string, rows: number, seed?: number): Promise<SeedMetrics>;
    /** Deletes all rows (and checkpoints) so the demo can be reseeded. */
    resetData(): Promise<void>;
    getStorageInfo(): Promise<StorageInfo>;
    countRows(startISO: string, endISO: string, fruits: string[]): Promise<number>;
    queryPaginated(
        startISO: string,
        endISO: string,
        fruits: string[],
        limit: number,
        offset: number,
        sortColumn: SortColumn,
        sortDirection: SortDirection,
    ): Promise<SalesRow[]>;
    aggregateForChart(startISO: string, endISO: string, fruits: string[]): Promise<ChartDatum[]>;
    aggregateByDate(startISO: string, endISO: string, fruits: string[]): Promise<DailyDatum[]>;
    pivotByMonth(startISO: string, endISO: string, fruits: string[]): Promise<PivotResult>;
    /** The SQL behind each dashboard query, with parameters inlined. */
    getLastSql(): Promise<Record<string, string>>;
    /** Free-form SQL for the console panel; errors return, never throw. */
    runQuery(sql: string): Promise<SqlRunResult>;
    /** EXPLAIN ANALYZE of arbitrary SQL; errors return as the string. */
    explainQuery(sql: string): Promise<string>;
    vacuum(): Promise<void>;
    checkpoint(): Promise<void>;
}
