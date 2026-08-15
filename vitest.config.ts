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
