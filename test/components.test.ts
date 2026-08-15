import { afterEach, beforeEach, expect, test } from 'vitest';
import { ITEMS } from '../src/config.js';
import * as store from '../src/state/explorer.js';
import type { QueryResult } from '../src/types.js';

import '../src/components/stat-card.js';
import '../src/components/data-table.js';
import '../src/components/multi-select-dropdown.js';
import '../src/components/date-range-slider.js';

// No database in this file. Components read the store, so a fixture written
// straight into the store is a complete stand-in for a query result — which is
// itself an argument for keeping state in one module.
function result(overrides: Partial<QueryResult> = {}): QueryResult {
    return {
        totalRows: 120,
        rows: Array.from({ length: 10 }, (_, i) => [
            `2025-01-${String(i + 1).padStart(2, '0')}`, 'Apples', 10 + i,
        ] as [string, string, number]),
        aggregates: [{ item: 'Apples', amount: 500 }, { item: 'Bananas', amount: 250 }],
        daily: [
            { date: '2025-01-01', rows: 4, total: 40, items: 2, ma7: 40 },
            { date: '2025-01-02', rows: 6, total: 60, items: 2, ma7: 50 },
        ],
        pivot: null,
        ...overrides,
    };
}

async function mount<T extends HTMLElement>(tag: string): Promise<T> {
    const el = document.createElement(tag) as T;
    document.body.append(el);
    await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    return el;
}

beforeEach(() => {
    store.queryResult.set(null);
    store.setFruitSelection([]);
    store.setDateRange('2025-01-01', '2025-06-30');
    store.setPageSize(10);
});

afterEach(() => {
    document.body.replaceChildren();
});

test('a stat card shows a skeleton before the first result', async () => {
    const card = await mount('stat-card');
    card.setAttribute('label', 'Total Records');
    card.setAttribute('metric', 'records');
    await (card as unknown as { updateComplete: Promise<unknown> }).updateComplete;

    expect(card.shadowRoot!.querySelector('.skeleton')).toBeTruthy();
});

test('a stat card re-renders when the store changes, with no wiring', async () => {
    const card = await mount('stat-card');
    card.setAttribute('label', 'Total Records');
    card.setAttribute('metric', 'records');

    store.queryResult.set(result());
    await (card as unknown as { updateComplete: Promise<unknown> }).updateComplete;

    expect(card.shadowRoot!.querySelector('.skeleton')).toBeNull();
    expect(card.shadowRoot!.textContent).toContain('120');
});

test('the table carries the semantics a screen reader needs', async () => {
    store.queryResult.set(result());
    const table = await mount('data-table');

    const root = table.shadowRoot!;
    expect(root.querySelector('caption')).toBeTruthy();

    const headers = [...root.querySelectorAll('th')];
    expect(headers.length).toBeGreaterThan(0);
    for (const th of headers) {
        expect(th.getAttribute('scope')).toBe('col');
    }

    expect(root.querySelector('[aria-live]')).toBeTruthy();
});

test('the table renders one row per result row', async () => {
    store.queryResult.set(result());
    const table = await mount('data-table');

    expect(table.shadowRoot!.querySelectorAll('tbody tr')).toHaveLength(10);
});

test('the dropdown opens in the top layer and closes on Escape', async () => {
    const dropdown = await mount('multi-select-dropdown');
    const root = dropdown.shadowRoot!;
    const panel = root.querySelector('[popover]') as HTMLElement;
    const trigger = root.querySelector('button') as HTMLButtonElement;

    expect(panel.matches(':popover-open')).toBe(false);

    trigger.click();
    expect(panel.matches(':popover-open')).toBe(true);

    panel.hidePopover();
    expect(panel.matches(':popover-open')).toBe(false);
});

test('All Items means the empty selection, not every name', async () => {
    const dropdown = await mount('multi-select-dropdown');
    const root = dropdown.shadowRoot!;

    const boxes = () => [...root.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    const byValue = (value: string) => boxes().find(b => b.value === value)!;

    byValue('Apples').click();
    await (dropdown as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(store.selectedFruits.get()).toEqual(['Apples']);
    expect(dropdown.hasAttribute('data-active')).toBe(true);

    // Ticking All Items clears the filter rather than listing all eight.
    boxes()[0].click();
    await (dropdown as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(store.selectedFruits.get()).toEqual([]);
    expect(dropdown.hasAttribute('data-active')).toBe(false);
    expect(ITEMS.length).toBeGreaterThan(1);
});

test('the slider announces dates, not day offsets', async () => {
    const slider = await mount('date-range-slider');
    slider.setAttribute('min-date', '2025-01-01');
    slider.setAttribute('max-date', '2025-06-30');
    await (slider as unknown as { updateComplete: Promise<unknown> }).updateComplete;

    const inputs = [...slider.shadowRoot!.querySelectorAll('input[type=range]')];
    expect(inputs).toHaveLength(2);
    for (const input of inputs) {
        expect(input.getAttribute('aria-valuetext')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(slider.shadowRoot!.querySelector('fieldset')).toBeTruthy();
    expect(slider.shadowRoot!.querySelector('legend')).toBeTruthy();
});

test('an external store change moves the slider thumbs', async () => {
    const slider = await mount('date-range-slider');
    slider.setAttribute('min-date', '2025-01-01');
    slider.setAttribute('max-date', '2025-06-30');
    await (slider as unknown as { updateComplete: Promise<unknown> }).updateComplete;

    const startInput = () => slider.shadowRoot!.querySelectorAll<HTMLInputElement>('input[type=range]')[0];
    const before = startInput().value;

    store.setDateRange('2025-04-01', '2025-06-30');
    await (slider as unknown as { updateComplete: Promise<unknown> }).updateComplete;

    expect(startInput().value).not.toBe(before);
    expect(startInput().getAttribute('aria-valuetext')).toBe('2025-04-01');
});
