import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// The runner's two guarantees — debounce and staleness — are pure control
// flow. Testing them against a real database would measure DuckDB; testing
// them against a fake measures the thing that can actually be wrong.
const state = {
    calls: 0,
    /** Resolvers for in-flight countRows calls, in call order. */
    pending: [] as Array<(value: number) => void>,
    /** When set, countRows waits for a manual release instead of resolving. */
    manual: false,
};

function countRows(): Promise<number> {
    state.calls += 1;
    if (!state.manual) return Promise.resolve(state.calls);
    return new Promise<number>(resolve => state.pending.push(resolve));
}

vi.mock('../src/db.js', () => ({
    db: {
        countRows: () => countRows(),
        queryPaginated: () => Promise.resolve([]),
        aggregateForChart: () => Promise.resolve([]),
        aggregateByDate: () => Promise.resolve([]),
        pivotByMonth: () => Promise.resolve({ columns: [], rows: [] }),
        getLastSql: () => Promise.resolve({}),
    },
}));

const { startQueryRunner } = await import('../src/state/query-runner.js');
const store = await import('../src/state/explorer.js');

let stop: (() => void) | undefined;

beforeEach(() => {
    vi.useFakeTimers();
    state.calls = 0;
    state.pending = [];
    state.manual = false;
    store.queryResult.set(null);
    store.dbReady.set(false);
    store.setDateRange('2025-01-01', '2025-06-30');
    store.setFruitSelection([]);
});

afterEach(() => {
    stop?.();
    stop = undefined;
    vi.useRealTimers();
});

test('nothing runs until the database is ready', async () => {
    stop = startQueryRunner(150);
    store.setFruitSelection(['Apples']);

    await vi.advanceTimersByTimeAsync(1000);

    expect(state.calls).toBe(0);
});

test('a burst of changes collapses into one query', async () => {
    stop = startQueryRunner(150);
    store.dbReady.set(true);
    await vi.advanceTimersByTimeAsync(200);
    const afterReady = state.calls;

    // Eight changes inside the debounce window.
    for (let i = 0; i < 8; i++) {
        store.setPageSize(10 + i);
        await vi.advanceTimersByTimeAsync(10);
    }
    await vi.advanceTimersByTimeAsync(300);

    expect(state.calls - afterReady).toBe(1);
});

test('changes further apart than the debounce each run', async () => {
    stop = startQueryRunner(150);
    store.dbReady.set(true);
    await vi.advanceTimersByTimeAsync(200);
    const afterReady = state.calls;

    store.setPageSize(25);
    await vi.advanceTimersByTimeAsync(300);
    store.setPageSize(50);
    await vi.advanceTimersByTimeAsync(300);

    expect(state.calls - afterReady).toBe(2);
});

test('a slow earlier query cannot overwrite a newer result', async () => {
    state.manual = true;
    stop = startQueryRunner(150);
    store.dbReady.set(true);
    await vi.advanceTimersByTimeAsync(200);

    // First query is in flight and unresolved.
    expect(state.pending).toHaveLength(1);

    // A newer change starts a second query before the first has returned.
    store.setPageSize(99);
    await vi.advanceTimersByTimeAsync(200);
    expect(state.pending).toHaveLength(2);

    // The newer one lands first.
    state.pending[1](2222);
    await vi.advanceTimersByTimeAsync(10);
    expect(store.queryResult.get()?.totalRows).toBe(2222);

    // Then the stale one returns — and must be ignored.
    state.pending[0](1111);
    await vi.advanceTimersByTimeAsync(10);
    expect(store.queryResult.get()?.totalRows).toBe(2222);
});

test('a superseded request does not clear the pending flag', async () => {
    state.manual = true;
    stop = startQueryRunner(150);
    store.dbReady.set(true);
    await vi.advanceTimersByTimeAsync(200);

    store.setPageSize(77);
    await vi.advanceTimersByTimeAsync(200);
    expect(state.pending).toHaveLength(2);

    // The stale request finishes first; the newest is still running, so the
    // UI must still consider a query to be in flight.
    state.pending[0](1111);
    await vi.advanceTimersByTimeAsync(10);
    expect(store.queryPending.get()).toBe(true);

    state.pending[1](2222);
    await vi.advanceTimersByTimeAsync(10);
    expect(store.queryPending.get()).toBe(false);
});

test('stopping the runner stops the queries', async () => {
    stop = startQueryRunner(150);
    store.dbReady.set(true);
    await vi.advanceTimersByTimeAsync(200);
    const before = state.calls;

    stop();
    stop = undefined;
    store.setPageSize(33);
    await vi.advanceTimersByTimeAsync(500);

    expect(state.calls).toBe(before);
});
