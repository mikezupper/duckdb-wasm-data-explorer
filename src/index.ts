// index.ts - The page. It no longer knows what a wasm bundle is: it calls
// methods on `db` and gets plain objects back, and Comlink moves the messages.
import { db } from './db.js';

const out = document.getElementById('out')!;
out.textContent = '';

function log(line: string): void {
    out.textContent += `${line}\n`;
}

async function main(): Promise<void> {
    const metrics = await db.init();
    log(`Selected the ${metrics.bundle} bundle.`);
    log(`Instantiated in ${metrics.instantiateMs.toFixed(0)} ms.`);
    log(`DuckDB ${metrics.duckdbVersion} is answering queries.`);
}

main().catch((error: unknown) => {
    log(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    console.error(error);
});
