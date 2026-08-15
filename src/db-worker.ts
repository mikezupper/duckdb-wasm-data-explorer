// db-worker.ts - Everything that touches DuckDB lives on this side of the
// boundary. The page never imports duckdb-wasm again after this lesson.
//
// Note that this creates a *second* worker: DuckDB brings its own, and this
// one wraps it. That looks redundant until you remember what runs where —
// the engine runs in DuckDB's worker, and our code (SQL assembly, Arrow
// decoding, row mapping, and soon a 20,000-row insert) runs in this one.
// Without it, all of that would run on the main thread.
import { expose } from "comlink";
import * as duckdb from "@duckdb/duckdb-wasm";
import type { DbWorkerApi, InitMetrics } from "./types.js";

let db: duckdb.AsyncDuckDB;
let conn: duckdb.AsyncDuckDBConnection;

// Choose EH when available (better threading and OPFS support), else MVP.
const DUCKDB_BUNDLES: duckdb.DuckDBBundles = {
    mvp: {
        mainModule: new URL('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm', import.meta.url).href,
        mainWorker: new URL('@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js', import.meta.url).href,
    },
    eh: {
        mainModule: new URL('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm', import.meta.url).href,
        mainWorker: new URL('@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js', import.meta.url).href,
    },
};

async function init(): Promise<InitMetrics> {
    try {
        console.log('DB Worker: Initializing DuckDB...');

        const tInstantiate = performance.now();
        const bundle = await duckdb.selectBundle(DUCKDB_BUNDLES);
        const worker = new Worker(bundle.mainWorker!, { type: 'module' });

        const logger = new duckdb.ConsoleLogger();
        db = new duckdb.AsyncDuckDB(logger, worker);

        await db.instantiate(bundle.mainModule);
        const instantiateMs = performance.now() - tInstantiate;
        const bundleKind: InitMetrics['bundle'] =
            bundle.mainModule.includes('duckdb-eh') ? 'eh' : 'mvp';

        conn = await db.connect();

        const versionRows = (await conn.query(`PRAGMA version;`)).toArray();
        const duckdbVersion = String(versionRows[0]?.library_version ?? 'unknown');

        console.log(`DB Worker: Ready (DuckDB ${duckdbVersion}).`);
        return { bundle: bundleKind, duckdbVersion, instantiateMs };
    } catch (error) {
        console.error('DB Worker: Init failed:', error);
        throw error;
    }
}

expose({
    init,
} satisfies DbWorkerApi);
