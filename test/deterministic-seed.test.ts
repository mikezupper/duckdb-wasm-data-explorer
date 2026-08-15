import { beforeAll, expect, test } from 'vitest';
import { db } from '../src/db.js';
import type { ChartDatum } from '../src/types.js';

const ITEMS = ['Apples', 'Bananas', 'Cherries'];
const START = '2025-01-01';
const END = '2025-01-31';
const ROWS = 500;

async function seedWith(seed: number | undefined): Promise<void> {
    await db.resetData();
    await db.seedRandom(ITEMS, START, END, ROWS, seed);
}

function totals(rows: ChartDatum[]): Record<string, number> {
    return Object.fromEntries(rows.map(r => [r.item, r.amount]));
}

beforeAll(async () => {
    await db.init();
});

test('the same seed produces byte-identical data', async () => {
    await seedWith(42);
    const first = totals(await db.aggregateForChart(START, END, []));

    await seedWith(42);
    const second = totals(await db.aggregateForChart(START, END, []));

    expect(second).toEqual(first);
    expect(Object.keys(second).sort()).toEqual(ITEMS);
});

test('a different seed produces different data', async () => {
    await seedWith(42);
    const withFortyTwo = totals(await db.aggregateForChart(START, END, []));

    await seedWith(7);
    const withSeven = totals(await db.aggregateForChart(START, END, []));

    expect(withSeven).not.toEqual(withFortyTwo);
});

test('an unseeded run is still random', async () => {
    await seedWith(undefined);
    const first = totals(await db.aggregateForChart(START, END, []));

    await seedWith(undefined);
    const second = totals(await db.aggregateForChart(START, END, []));

    // 500 rows over three items — identical sums would be an extraordinary
    // coincidence, and would mean the seed parameter had broken the default.
    expect(second).not.toEqual(first);
});

test('the seeded dataset has the row count it claims', async () => {
    await seedWith(42);
    const count = await db.countRows(START, END, []);

    expect(count).toBe(ROWS);
});
