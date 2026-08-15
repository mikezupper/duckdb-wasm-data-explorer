import { beforeAll, expect, test } from 'vitest';
import { db } from '../src/db.js';

// One fixture for the whole file: a known dataset, so every assertion below is
// against a number we can derive rather than observe.
const ITEMS = ['Apples', 'Bananas', 'Cherries', 'Dates'];
const START = '2025-01-01';
const END = '2025-03-31';
const ROWS = 2000;
const SEED = 1234;

beforeAll(async () => {
    await db.init();
    await db.resetData();
    await db.seedRandom(ITEMS, START, END, ROWS, SEED);
});

test('an empty item list means all items, not none', async () => {
    const all = await db.countRows(START, END, []);
    const everyItem = await db.countRows(START, END, ITEMS);

    expect(all).toBe(ROWS);
    expect(everyItem).toBe(ROWS);
});

test('filtering narrows the count, and the parts sum to the whole', async () => {
    const perItem = await Promise.all(
        ITEMS.map(item => db.countRows(START, END, [item])),
    );

    expect(perItem.reduce((a, b) => a + b, 0)).toBe(ROWS);
    for (const count of perItem) {
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(ROWS);
    }
});

test('pagination returns the page size and never overlaps', async () => {
    const size = 25;
    const page1 = await db.queryPaginated(START, END, [], size, 0, 'date', 'asc');
    const page2 = await db.queryPaginated(START, END, [], size, size, 'date', 'asc');

    expect(page1).toHaveLength(size);
    expect(page2).toHaveLength(size);

    // The tiebreaker in the ORDER BY is what makes this stable. Without it,
    // ties across a page boundary can repeat or vanish between two queries.
    const seen = new Set(page1.map(r => r.join('|')));
    const overlap = page2.filter(r => seen.has(r.join('|')));
    expect(overlap).toEqual([]);
});

test('the last page holds the remainder', async () => {
    const size = 300;
    const total = await db.countRows(START, END, []);
    const lastOffset = Math.floor((total - 1) / size) * size;
    const lastPage = await db.queryPaginated(START, END, [], size, lastOffset, 'date', 'asc');

    expect(lastPage).toHaveLength(total - lastOffset);
});

test('sorting by amount respects direction', async () => {
    const asc = await db.queryPaginated(START, END, [], 10, 0, 'amount', 'asc');
    const desc = await db.queryPaginated(START, END, [], 10, 0, 'amount', 'desc');

    const amounts = (rows: typeof asc) => rows.map(r => r[2]);
    expect(amounts(asc)).toEqual([...amounts(asc)].sort((a, b) => a - b));
    expect(amounts(desc)).toEqual([...amounts(desc)].sort((a, b) => b - a));
    expect(amounts(asc)[0]).toBeLessThanOrEqual(amounts(desc)[0]);
});

test('dates cross the boundary as ISO strings, whatever Arrow handed back', async () => {
    const rows = await db.queryPaginated(START, END, [], 5, 0, 'date', 'asc');

    for (const [date, item, amount] of rows) {
        expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(typeof item).toBe('string');
        expect(typeof amount).toBe('number');
    }
});

test('the sort column is a whitelist, not a passthrough', async () => {
    // The type says this cannot happen; the boundary says it can, because
    // types are erased and the far side is a message channel.
    const rows = await db.queryPaginated(
        START, END, [], 5, 0, 'amount; DROP TABLE sales' as never, 'asc',
    );

    expect(rows).toHaveLength(5);
    // The table is still there, and the unknown column fell back to date.
    expect(await db.countRows(START, END, [])).toBe(ROWS);
});
