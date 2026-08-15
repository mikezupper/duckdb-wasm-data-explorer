import { expect, test } from 'vitest';
import { db } from '../src/db.js';

// The whole point of browser mode in one assertion: this is a real DuckDB,
// compiled to WebAssembly, running in a worker, inside a real browser.
test('DuckDB instantiates and reports its version', async () => {
    const metrics = await db.init();

    expect(metrics.duckdbVersion).toMatch(/^v?\d+\.\d+/);
    expect(['eh', 'mvp']).toContain(metrics.bundle);
    expect(metrics.instantiateMs).toBeGreaterThan(0);
});

test('the database answers SQL', async () => {
    const result = await db.runQuery('SELECT 6 * 7 AS answer');

    expect(result.error).toBeNull();
    expect(result.columns).toEqual(['answer']);
    expect(result.rows[0][0]).toBe(42);
});
