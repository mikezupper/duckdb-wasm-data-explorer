import { defineConfig } from '@playwright/test';

// These run against the built app, not the dev server, because the thing most
// likely to break in production is the wasm and worker asset pipeline — and
// that only exists after `vite build`.
export default defineConfig({
    testDir: './e2e',
    timeout: 90_000,
    expect: { timeout: 30_000 },
    fullyParallel: false,
    workers: 1,
    use: {
        baseURL: 'http://localhost:4173',
        trace: 'retain-on-failure',
    },
    webServer: {
        command: 'npm run build && npm run serve',
        url: 'http://localhost:4173',
        reuseExistingServer: false,
        timeout: 180_000,
    },
});
