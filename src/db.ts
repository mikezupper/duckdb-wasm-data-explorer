// db.ts - The Comlink-wrapped DuckDB worker client
import { wrap } from "comlink";
import type { DbWorkerApi } from './types.js';

const worker = new Worker(
    new URL("./db-worker.js", import.meta.url),
    { type: "module" }
);

export const db = wrap<DbWorkerApi>(worker);
