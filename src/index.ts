// index.ts - Bring DuckDB up and ask it one question.
//
// The bundle table below is the whole reason this file exists: duckdb-wasm
// ships two builds, and the right one depends on what the browser supports.
// selectBundle() picks; everything after it is ordinary database code.
import * as duckdb from '@duckdb/duckdb-wasm';

// `eh` uses WebAssembly exception handling — smaller and faster, and the build
// OPFS support expects. `mvp` is the fallback for browsers without it. Vite
// rewrites these URLs at build time, which is what vite-plugin-wasm is for.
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

const out = document.getElementById('out')!;
out.textContent = '';

function log(line: string): void {
    out.textContent += `${line}\n`;
}

async function main(): Promise<void> {
    const bundle = await duckdb.selectBundle(DUCKDB_BUNDLES);
    const kind = bundle.mainModule.includes('duckdb-eh') ? 'eh' : 'mvp';
    log(`Selected the ${kind} bundle.`);

    // AsyncDuckDB does not run the engine here — it runs it in the worker this
    // line creates, and proxies every call to it. Worth knowing now: the
    // database is already off the main thread before we write a single query.
    const t0 = performance.now();
    const worker = new Worker(bundle.mainWorker!, { type: 'module' });
    const db = new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(), worker);
    await db.instantiate(bundle.mainModule);
    log(`Instantiated in ${(performance.now() - t0).toFixed(0)} ms.`);

    const conn = await db.connect();
    const rows = (await conn.query('PRAGMA version;')).toArray();
    log(`DuckDB ${rows[0].library_version} is answering queries.`);
    await conn.close();
}

main().catch((error: unknown) => {
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
});
