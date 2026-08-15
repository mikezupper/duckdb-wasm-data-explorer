import { beforeAll, expect, test } from 'vitest';
import { db } from '../src/db.js';

// A deliberately awkward fixture: three months, but every row lands in
// January, so February and March are genuinely empty rather than merely small.
const ITEMS = ['Apples', 'Bananas'];
const SEED = 99;

beforeAll(async () => {
    await db.init();
    await db.resetData();
    await db.seedRandom(ITEMS, '2025-01-01', '2025-01-31', 300, SEED);
});

test('a range matching nothing returns empty results, not an error', async () => {
    const count = await db.countRows('2026-01-01', '2026-12-31', []);
    const rows = await db.queryPaginated('2026-01-01', '2026-12-31', [], 10, 0, 'date', 'asc');
    const chart = await db.aggregateForChart('2026-01-01', '2026-12-31', []);
    const daily = await db.aggregateByDate('2026-01-01', '2026-12-31', []);

    expect(count).toBe(0);
    expect(rows).toEqual([]);
    expect(chart).toEqual([]);
    expect(daily).toEqual([]);
});

test('an item that does not exist matches nothing', async () => {
    const count = await db.countRows('2025-01-01', '2025-01-31', ['Kumquat']);

    expect(count).toBe(0);
});

test('an inverted range (end before start) is empty, not an error', async () => {
    const count = await db.countRows('2025-01-31', '2025-01-01', []);

    expect(count).toBe(0);
});

test('a single-day range returns exactly that day', async () => {
    const daily = await db.aggregateByDate('2025-01-15', '2025-01-15', []);

    expect(daily.length).toBeLessThanOrEqual(1);
    for (const day of daily) {
        expect(day.date).toBe('2025-01-15');
        // With one row in the frame, the trailing average is that row's total.
        expect(day.ma7).toBeCloseTo(day.total, 6);
    }
});

test('the moving average ramps before it has seven days', async () => {
    const daily = await db.aggregateByDate('2025-01-01', '2025-01-31', []);
    expect(daily.length).toBeGreaterThan(7);

    // Every point must equal the mean of its own total and up to six before it.
    for (let i = 0; i < daily.length; i++) {
        const frame = daily.slice(Math.max(0, i - 6), i + 1);
        const mean = frame.reduce((sum, d) => sum + d.total, 0) / frame.length;
        expect(daily[i].ma7).toBeCloseTo(mean, 6);
    }
});

test('daily rows and totals reconcile against the unfiltered aggregates', async () => {
    const daily = await db.aggregateByDate('2025-01-01', '2025-01-31', []);
    const chart = await db.aggregateForChart('2025-01-01', '2025-01-31', []);
    const count = await db.countRows('2025-01-01', '2025-01-31', []);

    expect(daily.reduce((s, d) => s + d.rows, 0)).toBe(count);
    expect(daily.reduce((s, d) => s + d.total, 0)).toBe(chart.reduce((s, c) => s + c.amount, 0));
});

test('the pivot fills empty months with zero, not null', async () => {
    const pivot = await db.pivotByMonth('2025-01-01', '2025-03-31', []);

    expect(pivot.columns).toEqual(['Item', '2025-01', '2025-02', '2025-03']);
    expect(pivot.rows).toHaveLength(ITEMS.length);

    for (const row of pivot.rows) {
        const [, jan, feb, mar] = row;
        expect(typeof jan).toBe('number');
        expect(jan as number).toBeGreaterThan(0);
        // February and March have no rows at all in this fixture.
        expect(feb).toBe(0);
        expect(mar).toBe(0);
    }
});

test('pivot rows reconcile against per-item totals', async () => {
    const pivot = await db.pivotByMonth('2025-01-01', '2025-03-31', []);
    const chart = await db.aggregateForChart('2025-01-01', '2025-03-31', []);
    const totals = Object.fromEntries(chart.map(c => [c.item, c.amount]));

    for (const [item, ...cells] of pivot.rows) {
        const sum = (cells as number[]).reduce((a, b) => a + b, 0);
        expect(sum).toBe(totals[item as string]);
    }
});

test('a pivot over an empty range still returns its month columns', async () => {
    const pivot = await db.pivotByMonth('2026-01-01', '2026-02-28', []);

    expect(pivot.columns).toEqual(['Item', '2026-01', '2026-02']);
    expect(pivot.rows).toEqual([]);
});

test('a malformed query returns an error value rather than throwing', async () => {
    const result = await db.runQuery('SELEC * FROM sales');

    expect(result.error).toBeTruthy();
    expect(result.error).toMatch(/SELEC/);
    expect(result.rows).toEqual([]);

    // And the connection still works afterwards.
    const after = await db.runQuery('SELECT 1 AS ok');
    expect(after.error).toBeNull();
});

test('console results are capped rather than unbounded', async () => {
    await db.resetData();
    await db.seedRandom(ITEMS, '2025-01-01', '2025-01-31', 900, SEED);

    const result = await db.runQuery('SELECT * FROM sales');

    expect(result.truncated).toBe(true);
    expect(result.rows).toHaveLength(500);

    // Restore the fixture the rest of the file assumes.
    await db.resetData();
    await db.seedRandom(ITEMS, '2025-01-01', '2025-01-31', 300, SEED);
});
