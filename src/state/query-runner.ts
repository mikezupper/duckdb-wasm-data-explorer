// state/query-runner.ts - The one thing signals don't do declaratively:
// a debounced async reaction. A polyfill watcher observes the query inputs,
// debounces bursts (slider drags), runs the three worker calls in parallel,
// and lands only the latest result (switchMap semantics via request id).
import { Signal } from '@lit-labs/signals';
import { db } from '../db.js';
import {
    currentPage, dateRange, dbReady, lastSql, pageSize, queryPending, queryResult, queryStats,
    selectedFruits, sortColumn, sortDirection, tableView,
} from './explorer.js';

async function timed<T>(promise: Promise<T>): Promise<[T, number]> {
    const t0 = performance.now();
    const value = await promise;
    return [value, performance.now() - t0];
}

export function startQueryRunner(debounceMs = 150): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let requestId = 0;

    const params = new Signal.Computed(() => ({
        ready: dbReady.get(),
        range: dateRange.get(),
        fruits: selectedFruits.get(),
        page: currentPage.get(),
        size: pageSize.get(),
        sort: sortColumn.get(),
        direction: sortDirection.get(),
        view: tableView.get(),
    }));

    const run = async (): Promise<void> => {
        const { ready, range, fruits, page, size, sort, direction, view } = params.get();
        if (!ready) return;
        const id = ++requestId;
        queryPending.set(true);
        try {
            const t0 = performance.now();
            const [[totalRows, countMs], [rows, rowsMs], [aggregates, aggregateMs], daily, pivot] = await Promise.all([
                timed(db.countRows(range.startDate, range.endDate, fruits)),
                timed(db.queryPaginated(range.startDate, range.endDate, fruits, size, (page - 1) * size, sort, direction)),
                timed(db.aggregateForChart(range.startDate, range.endDate, fruits)),
                db.aggregateByDate(range.startDate, range.endDate, fruits),
                view === 'summary'
                    ? db.pivotByMonth(range.startDate, range.endDate, fruits)
                    : Promise.resolve(null),
            ]);
            const totalMs = performance.now() - t0;
            if (id === requestId) {
                queryResult.set({ totalRows, rows, aggregates, daily, pivot });
                const prev = queryStats.get();
                queryStats.set({
                    last: { countMs, rowsMs, aggregateMs, totalMs },
                    queries: prev.queries + 1,
                    cumulativeMs: prev.cumulativeMs + totalMs,
                });
                lastSql.set(await db.getLastSql());
            }
        } catch (error) {
            console.error('Query runner: query failed:', error);
        } finally {
            // Only the latest in-flight request clears the pending flag
            if (id === requestId) queryPending.set(false);
        }
    };

    const watcher = new Signal.subtle.Watcher(() => {
        // Notification fires synchronously inside the mutation; defer, re-arm,
        // then debounce the actual query.
        queueMicrotask(() => {
            watcher.watch();
            params.get();
            clearTimeout(timer);
            timer = setTimeout(run, debounceMs);
        });
    });

    watcher.watch(params);
    params.get(); // prime the computed so the watcher has something to observe

    return () => {
        watcher.unwatch(params);
        clearTimeout(timer);
    };
}
