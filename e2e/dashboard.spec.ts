import { expect, test, type Page } from '@playwright/test';

// Helpers that reach into shadow roots. Playwright pierces shadow DOM for its
// own selectors, but reading rendered text out of a specific component is
// clearer done explicitly.
const statCardText = (page: Page, index = 0) =>
    page.evaluate((i) => {
        const cards = document.querySelectorAll('stat-card');
        return cards[i]?.shadowRoot?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    }, index);

const dbStatusText = (page: Page) =>
    page.evaluate(() => document.querySelector('db-status')?.shadowRoot?.textContent?.trim() ?? '');

async function waitForData(page: Page) {
    await page.waitForFunction(
        () => !document.querySelector('stat-card')?.shadowRoot?.querySelector('.skeleton'),
        null,
        { timeout: 60_000 },
    );
}

test('seeds on first visit and restores from OPFS on reload', async ({ page }) => {
    await page.goto('/');
    await waitForData(page);

    expect(await dbStatusText(page)).toContain('Seeded');
    expect(await statCardText(page)).toContain('20,000');

    // The claim this whole test exists for: the database is a file, so the
    // second visit does not pay the seeding cost.
    await page.reload();
    await waitForData(page);

    expect(await dbStatusText(page)).toContain('Restored');
    expect(await statCardText(page)).toContain('20,000');
});

test('the shell paints before the database is ready', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Header text is present immediately — components register at import time
    // and the wasm download happens off the main thread.
    await expect(page.locator('.app-header h1')).toHaveText('Data Explorer');
});

test('clicking a bar cross-filters every panel', async ({ page }) => {
    await page.goto('/');
    await waitForData(page);
    expect(await statCardText(page)).toContain('20,000');

    await page.evaluate(() => {
        const rect = document.querySelector('chart-section')?.shadowRoot?.querySelector('rect');
        rect?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    });

    await expect
        .poll(() => statCardText(page), { timeout: 30_000 })
        .not.toContain('20,000');

    // Items in View collapses to the single selected item.
    expect(await statCardText(page, 2)).toContain('1');

    // And the reset control, which is revealed purely by :has(), puts it back.
    await page.click('#reset-filters');
    await expect.poll(() => statCardText(page), { timeout: 30_000 }).toContain('20,000');
});

test('narrowing the date range narrows every panel together', async ({ page }) => {
    await page.goto('/');
    await waitForData(page);

    await page.evaluate(() => {
        const input = document.querySelector('date-range-slider')
            ?.shadowRoot?.querySelectorAll<HTMLInputElement>('input[type=range]')[0];
        if (!input) throw new Error('slider not found');
        input.value = String(Math.round(Number(input.max) / 2));
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    });

    await expect.poll(() => statCardText(page), { timeout: 30_000 }).not.toContain('20,000');
    await expect.poll(() => statCardText(page, 1)).not.toContain('180');
});

test('a broken query shows the engine error and leaves the app standing', async ({ page }) => {
    await page.goto('/');
    await waitForData(page);

    await page.evaluate(() => {
        const root = document.querySelector('sql-console')!.shadowRoot!;
        const textarea = root.querySelector('textarea') as HTMLTextAreaElement;
        textarea.value = 'SELEC * FROM sales';
        textarea.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
        [...root.querySelectorAll('button')].find(b => /^run$/i.test(b.textContent!.trim()))?.click();
    });

    await expect
        .poll(() => page.evaluate(() =>
            document.querySelector('sql-console')?.shadowRoot?.textContent ?? ''), { timeout: 30_000 })
        .toContain('Parser Error');

    // The rest of the dashboard is untouched.
    const rows = await page.evaluate(() =>
        document.querySelector('data-table')?.shadowRoot?.querySelectorAll('tbody tr').length ?? 0);
    expect(rows).toBeGreaterThan(0);
});

test('the hue slider recolours the whole application', async ({ page }) => {
    await page.goto('/');
    await waitForData(page);

    const accent = () => page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    const before = await accent();

    await page.evaluate(() => {
        const input = document.querySelector('hue-picker')
            ?.shadowRoot?.querySelector<HTMLInputElement>('input[type=range]');
        if (!input) throw new Error('hue picker not found');
        input.value = String((Number(input.value) + 120) % 360);
        input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    });

    await expect.poll(accent).not.toBe(before);
});
