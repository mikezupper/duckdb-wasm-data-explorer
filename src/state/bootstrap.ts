// state/bootstrap.ts - Bring DuckDB up (and optionally reseed it), recording
// metrics along the way. The database file lives in OPFS, so seeding only
// happens when the table is empty — a reload restores the existing rows.
import { db } from '../db.js';
import { DATE_MAX, DATE_MIN, ITEMS, SEED_ROWS } from '../config.js';
import { dbReady, initMetrics, queryResult, seedMetrics, storageInfo } from './explorer.js';
import type { InitMetrics } from '../types.js';

export interface BootstrapResult {
    metrics: InitMetrics;
    seeded: boolean;
}

/** Called once by <db-status>'s task. */
export async function bootstrapDb(): Promise<BootstrapResult> {
    const metrics = await db.init();
    initMetrics.set(metrics);

    const seeded = metrics.existingRows === 0;
    if (seeded) {
        seedMetrics.set(await db.seedRandom(ITEMS, DATE_MIN, DATE_MAX, SEED_ROWS));
    } else {
        seedMetrics.set(null);
    }

    storageInfo.set(await db.getStorageInfo());
    dbReady.set(true);
    return { metrics, seeded };
}

/** Wipes and reseeds the dataset; the UI drops back to skeletons meanwhile. */
export async function reseedDb(): Promise<void> {
    dbReady.set(false);
    queryResult.set(null);

    await db.resetData();
    seedMetrics.set(await db.seedRandom(ITEMS, DATE_MIN, DATE_MAX, SEED_ROWS));
    const metrics = initMetrics.get();
    if (metrics) initMetrics.set({ ...metrics, existingRows: 0 });

    storageInfo.set(await db.getStorageInfo());
    dbReady.set(true);
}
