import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';

// The app's build settings have to be repeated here: a test run is a Vite
// build, and it needs the same wasm handling — including inside the worker
// pipeline, which has its own plugin list.
export default defineConfig({
    plugins: [wasm(), topLevelAwait()],
    worker: {
        format: 'es',
        plugins: () => [wasm(), topLevelAwait()],
    },
    optimizeDeps: {
        exclude: ['@duckdb/duckdb-wasm'],
        // Pre-bundle these up front. Discovering them mid-run makes Vite
        // reload the page in the middle of a test file, which shows up as
        // flakiness that has nothing to do with your code.
        include: ['@lit-labs/signals', 'lit', 'lit/decorators.js', '@lit/task', 'comlink', 'd3'],
        esbuildOptions: {
            target: 'esnext',
            supported: { 'top-level-await': true },
        },
    },
    esbuild: {
        target: 'esnext',
        supported: { 'top-level-await': true },
    },
    test: {
        // Two runners live in this repo and their default file patterns
        // overlap: without this, vitest picks up e2e/*.spec.ts, imports
        // @playwright/test, and dies trying to bundle a Node-only package for
        // the browser. Each runner owns one directory.
        include: ['test/**/*.test.ts'],
        // No jsdom option here, and there could not be one: these tests need
        // real Workers, real WebAssembly, real OPFS, and real shadow DOM.
        browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: 'chromium' }],
        },
        testTimeout: 30_000,
        hookTimeout: 30_000,
    },
});
