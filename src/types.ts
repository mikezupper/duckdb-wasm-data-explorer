// types.ts - Shared domain model and the worker API contract.
//
// This file is the only thing both sides of the worker boundary agree on.
// The worker implements DbWorkerApi; the page consumes it. Neither imports
// the other, so the contract is the only place a mismatch can be caught —
// and TypeScript catches it at compile time.

/** Timings and environment facts captured while bringing DuckDB up. */
export interface InitMetrics {
    bundle: 'eh' | 'mvp';
    duckdbVersion: string;
    instantiateMs: number;
}

export interface SeedMetrics {
    insertedRows: number;
    seedMs: number;
}

/** Contract for everything db-worker.ts exposes over Comlink. */
export interface DbWorkerApi {
    init(): Promise<InitMetrics>;
    seedRandom(items: string[], startISO: string, endISO: string, rows: number): Promise<SeedMetrics>;
}
