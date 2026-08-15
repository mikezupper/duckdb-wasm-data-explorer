// state/explorer.ts - Shared reactive app state. A plain module is the store:
// signals hold the sources of truth, computeds derive view data, and exported
// functions are the only way to mutate. Components read these directly via
// SignalWatcher; no wiring layer needed.
import { signal, computed } from '@lit-labs/signals';
import type {
    ChartDatum, DailyDatum, DateRange, InitMetrics, PivotResult, QueryResult,
    SeedMetrics, SortColumn, SortDirection, StorageInfo,
} from '../types.js';
import { DATE_MIN, DATE_MAX } from '../config.js';

export interface TableData {
    headers: string[];
    rows: QueryResult['rows'];
    currentPage: number;
    totalPages: number;
    pageSize: number;
}

export interface Stats {
    totalRecords: number;
    dateRangeDays: number;
    itemCount: number;
}

// --- Sources of truth ---

export const dateRange = signal<DateRange>({ startDate: DATE_MIN, endDate: DATE_MAX });
export const selectedFruits = signal<string[]>([]);
export const pageSize = signal(10);
export const currentPage = signal(1);
export const sortColumn = signal<SortColumn>('date');
export const sortDirection = signal<SortDirection>('asc');

export type TableView = 'transactions' | 'summary';
export const tableView = signal<TableView>('transactions');

/** Flipped by the bootstrap task once DuckDB is initialized and seeded. */
export const dbReady = signal(false);

/** Latest query result; null until the first query lands. */
export const queryResult = signal<QueryResult | null>(null);

/** True while a (debounced) query is in flight; set by the query runner. */
export const queryPending = signal(false);

// --- Loading state ---

/** True from first paint until the first query result lands — drives skeletons. */
export const initialLoading = computed(() => queryResult.get() === null);

// --- Performance metrics ---

/** Engine/bootstrap facts from db.init(); null until init completes. */
export const initMetrics = signal<InitMetrics | null>(null);

/** Set when this session seeded; null when data was restored from OPFS. */
export const seedMetrics = signal<SeedMetrics | null>(null);

export const storageInfo = signal<StorageInfo | null>(null);

export interface QueryTiming {
    countMs: number;
    rowsMs: number;
    aggregateMs: number;
    totalMs: number;
}

export interface QueryStats {
    last: QueryTiming | null;
    queries: number;
    cumulativeMs: number;
}

/** Rolling query round-trip stats, updated by the query runner. */
export const queryStats = signal<QueryStats>({ last: null, queries: 0, cumulativeMs: 0 });

/** The SQL behind each dashboard query (params inlined), from the worker. */
export const lastSql = signal<Record<string, string>>({});

// --- Derived state ---

export const tableData = computed<TableData>(() => {
    const result = queryResult.get();
    const size = pageSize.get();
    const totalRows = result?.totalRows ?? 0;
    return {
        headers: ["Date", "Item", "Amount"],
        rows: result?.rows ?? [],
        currentPage: currentPage.get(),
        totalPages: Math.max(1, Math.ceil(totalRows / size)),
        pageSize: size,
    };
});

export const chartData = computed<ChartDatum[]>(() => queryResult.get()?.aggregates ?? []);

export const timeSeries = computed<DailyDatum[]>(() => queryResult.get()?.daily ?? []);

export const pivotData = computed<PivotResult | null>(() => queryResult.get()?.pivot ?? null);

export const stats = computed<Stats>(() => {
    const { startDate, endDate } = dateRange.get();
    const days = Math.ceil(
        (new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 60 * 60 * 24)
    );
    return {
        totalRecords: queryResult.get()?.totalRows ?? 0,
        dateRangeDays: days,
        itemCount: chartData.get().length,
    };
});

// --- Actions (the only mutation points; filter changes reset the page) ---

export function setDateRange(startDate: string, endDate: string): void {
    dateRange.set({ startDate, endDate });
    currentPage.set(1);
}

export function setFruitSelection(fruits: string[]): void {
    selectedFruits.set([...fruits]);
    currentPage.set(1);
}

export function setPageSize(size: number): void {
    pageSize.set(size);
    currentPage.set(1);
}

/** Same column toggles direction; a new column starts ascending. */
export function setSort(column: SortColumn): void {
    if (sortColumn.get() === column) {
        sortDirection.set(sortDirection.get() === 'asc' ? 'desc' : 'asc');
    } else {
        sortColumn.set(column);
        sortDirection.set('asc');
    }
    currentPage.set(1);
}

export function setTableView(view: TableView): void {
    tableView.set(view);
}

/** Toggle one item in the selection (chart click-to-filter). */
export function toggleFruit(item: string): void {
    const selected = selectedFruits.get();
    setFruitSelection(
        selected.includes(item) ? selected.filter(f => f !== item) : [...selected, item],
    );
}

export function goToFirstPage(): void {
    currentPage.set(1);
}

export function goToLastPage(): void {
    currentPage.set(tableData.get().totalPages);
}

export function nextPage(): void {
    const { currentPage: page, totalPages } = tableData.get();
    if (page < totalPages) currentPage.set(page + 1);
}

export function prevPage(): void {
    const page = currentPage.get();
    if (page > 1) currentPage.set(page - 1);
}
