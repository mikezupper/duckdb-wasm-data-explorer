// index.ts - The page. It no longer knows what a wasm bundle is: it calls
// methods on `db` and gets plain objects back, and Comlink moves the messages.
import { db } from './db.js';
import { DATE_MAX, DATE_MIN, ITEMS, SEED_ROWS } from './config.js';

const out = document.getElementById('out')!;
out.textContent = '';

function log(line: string): void {
    out.textContent += `${line}\n`;
}

function formatBytes(bytes: number | null): string {
    if (bytes === null) return 'unknown';
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function main(): Promise<void> {
    const metrics = await db.init();
    log(`Selected the ${metrics.bundle} bundle.`);
    log(`Instantiated in ${metrics.instantiateMs.toFixed(0)} ms.`);
    log(`Opened a ${metrics.persistent ? 'persistent (OPFS)' : 'in-memory'} database in ${metrics.openMs.toFixed(0)} ms.`);
    log(`DuckDB ${metrics.duckdbVersion} is answering queries.`);

    // The whole point of a database file: seeding is a first-visit cost, not
    // a per-load one.
    if (metrics.existingRows === 0) {
        log(`Empty database — seeding ${SEED_ROWS.toLocaleString()} rows…`);
        const seed = await db.seedRandom(ITEMS, DATE_MIN, DATE_MAX, SEED_ROWS);
        log(`Inserted ${seed.insertedRows.toLocaleString()} rows in ${seed.seedMs.toFixed(0)} ms.`);
    } else {
        log(`Restored ${metrics.existingRows.toLocaleString()} rows — no seeding needed.`);
    }

    const storage = await db.getStorageInfo();
    log(`Origin storage in use: ${formatBytes(storage.usageBytes)}.`);
}

main().catch((error: unknown) => {
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
});
