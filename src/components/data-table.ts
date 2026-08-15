// components/data-table.ts - Paginated, sortable transaction table with a
// Detail/Summary (item × month pivot) view toggle
import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import {
    goToFirstPage, goToLastPage, initialLoading, nextPage, pivotData, prevPage,
    queryPending, setSort, setTableView, sortColumn, sortDirection, tableData, tableView,
} from '../state/explorer.js';
import type { PivotResult, SortColumn } from '../types.js';
import { baseStyles, sectionHeaderStyles, skeletonStyles, visuallyHiddenStyles } from './shared-styles.js';
import './sql-peek.js';
import './info-tip.js';

const COLUMNS: { key: SortColumn; label: string }[] = [
    { key: 'date', label: 'Date' },
    { key: 'item', label: 'Item' },
    { key: 'amount', label: 'Amount' },
];

@customElement('data-table')
export class DataTable extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        sectionHeaderStyles,
        skeletonStyles,
        visuallyHiddenStyles,
        css`
            :host {
                display: flex;
                flex-direction: column;
            }

            .section-header {
                padding: 1.5rem 1.5rem 0.75rem;
                margin-block-end: 0;
                gap: 0.75rem;
            }

            .section-header:has(+ .section-desc) {
                padding-block-end: 0.5rem;
                border-block-end: none;
            }

            .section-desc {
                padding-inline: 1.5rem;
                padding-block-end: 0.75rem;
                margin-block-end: 0;
                border-block-end: 1px solid var(--muted);
            }

            .header-controls {
                display: flex;
                align-items: center;
                justify-content: end;
                gap: 0.75rem;
                flex-wrap: wrap;
            }

            .table-container {
                overflow-y: auto;
                overflow-x: auto;
                flex: 1;
                min-block-size: 0;
                transition: opacity 150ms ease;
            }

            /* Stale data stays visible but dims while a new query runs */
            .table-container[aria-busy="true"] {
                opacity: 0.6;
            }

            td .skeleton {
                inline-size: 6ch;
            }

            /* Scroll-driven progress bar: pure CSS, no scroll listeners */
            .scroll-progress {
                display: none;
                position: sticky;
                inset-block-start: 0;
                block-size: 3px;
                margin-block-end: -3px;
                z-index: 2;
                background: linear-gradient(90deg, var(--accent), var(--accent-2));
                transform-origin: 0 50%;
                /* Base state = progress 0, so the bar is invisible whenever
                   the scroll timeline is inactive or unsupported */
                scale: 0 1;
                pointer-events: none;
            }

            @supports (animation-timeline: scroll()) {
                .scroll-progress {
                    display: block;
                    animation: table-progress linear both;
                    animation-timeline: scroll(nearest block);
                }
            }

            @keyframes table-progress {
                from { scale: 0 1; }
                to { scale: 1 1; }
            }

            table {
                inline-size: 100%;
                border-collapse: collapse;
                font-size: 0.875rem;
            }

            th, td {
                padding: 0.875rem 1.25rem;
                text-align: start;
            }

            thead th {
                background: var(--sidebar-bg);
                color: var(--fg);
                font-weight: 600;
                text-transform: uppercase;
                font-size: 0.75rem;
                letter-spacing: 0.5px;
                border-block-end: 2px solid var(--muted);
                position: sticky;
                inset-block-start: 0;
                z-index: 1;
            }

            tbody th {
                font-family: var(--mono);
                font-size: 0.8rem;
                font-weight: 600;
            }

            tbody tr {
                border-block-end: 1px solid var(--muted);
                transition: background-color 150ms ease;
                animation: row-in 300ms ease backwards;
            }

            @supports (animation-delay: calc(sibling-index() * 1ms)) {
                tbody tr {
                    animation-delay: calc((sibling-index() - 1) * 25ms);
                }
            }

            @keyframes row-in {
                from {
                    opacity: 0;
                    translate: 0 6px;
                }
            }

            tbody tr:hover {
                background: var(--row-hover);
            }

            tbody tr:last-child {
                border-block-end: none;
            }

            td {
                font-family: var(--mono);
                font-size: 0.8rem;
                font-variant-numeric: tabular-nums;
            }

            .pagination {
                display: flex;
                align-items: center;
                gap: 0.5rem;
            }

            button {
                padding: 0.5rem 0.875rem;
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                background: var(--panel);
                color: var(--fg);
                font-size: 0.875rem;
                font-weight: 600;
                cursor: pointer;
                min-block-size: 2.75rem;
                min-inline-size: 2.75rem;
                transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease,
                    scale 250ms var(--spring);
                font-family: var(--font);
                touch-action: manipulation;
            }

            button:hover:not(:disabled) {
                background: var(--accent);
                color: oklch(100% 0 0);
                border-color: var(--accent);
            }

            button:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            /* Detail | Summary segmented toggle */
            .view-toggle {
                display: inline-flex;
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                overflow: clip;
            }

            .view-toggle button {
                border: 0;
                border-radius: 0;
                min-block-size: 2.25rem;
                min-inline-size: auto;
                padding: 0.35rem 0.75rem;
                font-size: 0.75rem;
                background: transparent;
            }

            .view-toggle button[aria-pressed="true"] {
                background: var(--accent);
                color: oklch(100% 0 0);
            }

            /* Sortable column headers */
            .sort-btn {
                border: 0;
                background: transparent;
                padding: 0;
                min-block-size: auto;
                min-inline-size: auto;
                display: inline-flex;
                align-items: center;
                gap: 0.35rem;
                font: inherit;
                font-weight: 600;
                text-transform: inherit;
                letter-spacing: inherit;
                color: inherit;
                cursor: pointer;
            }

            .sort-btn:hover:not(:disabled) {
                background: transparent;
                color: var(--accent);
                border-color: transparent;
            }

            .sort-ind {
                font-size: 0.6rem;
                color: var(--accent);
                min-inline-size: 0.8em;
            }

            th[aria-sort="ascending"] .sort-btn,
            th[aria-sort="descending"] .sort-btn {
                color: var(--accent);
            }

            #page-info {
                font-family: var(--mono);
                font-size: 0.8rem;
                padding-inline: 0.5rem;
                color: var(--fg);
                opacity: 0.8;
            }
        `,
    ];

    private _skeletonRows(count: number, cols = 3): TemplateResult[] {
        return Array.from({ length: count }, () => html`
          <tr>
            ${Array.from({ length: cols }, () => html`<td><span class="skeleton">000000</span></td>`)}
          </tr>
        `);
    }

    private _renderDetail(loading: boolean): TemplateResult {
        const { rows, pageSize } = tableData.get();
        const column = sortColumn.get();
        const direction = sortDirection.get();

        return html`
      <table>
        <caption class="visually-hidden">Filtered sales transactions</caption>
        <thead>
          <tr>
            ${COLUMNS.map(col => html`
              <th
                scope="col"
                aria-sort=${column === col.key
                    ? (direction === 'asc' ? 'ascending' : 'descending')
                    : 'none'}
              >
                <button type="button" class="sort-btn" @click=${() => setSort(col.key)}>
                  ${col.label}
                  <span class="sort-ind" aria-hidden="true">
                    ${column === col.key ? (direction === 'asc' ? '▲' : '▼') : ''}
                  </span>
                </button>
              </th>
            `)}
          </tr>
        </thead>
        <tbody>
          ${loading
              ? this._skeletonRows(pageSize)
              : rows.map(([date, item, amount]) => html`
                <tr>
                  <td><time datetime=${date}>${date}</time></td>
                  <td>${item}</td>
                  <td>${amount}</td>
                </tr>
              `)}
        </tbody>
      </table>
    `;
    }

    private _renderSummary(pivot: PivotResult | null): TemplateResult {
        if (!pivot) {
            return html`
        <table>
          <caption class="visually-hidden">Sales totals by item and month</caption>
          <tbody>
            ${this._skeletonRows(6, 4)}
          </tbody>
        </table>
      `;
        }

        return html`
      <table>
        <caption class="visually-hidden">Sales totals by item and month</caption>
        <thead>
          <tr>
            ${pivot.columns.map(col => html`<th scope="col">${col}</th>`)}
          </tr>
        </thead>
        <tbody>
          ${pivot.rows.map(([item, ...totals]) => html`
            <tr>
              <th scope="row">${item}</th>
              ${totals.map(total => html`<td>${Number(total).toLocaleString()}</td>`)}
            </tr>
          `)}
        </tbody>
      </table>
    `;
    }

    render(): TemplateResult {
        const { currentPage, totalPages } = tableData.get();
        const loading = initialLoading.get();
        const pending = queryPending.get();
        const view = tableView.get();
        const pivot = pivotData.get();

        return html`
      <div class="section-header">
        <h2>Transactions <info-tip text="Raw rows paginated and sorted inside DuckDB (LIMIT/OFFSET + ORDER BY) — click a column header to sort. Summary switches to an item × month PIVOT computed by the database."></info-tip></h2>
        <div class="header-controls">
          <sql-peek sql-key=${view === 'summary' ? 'pivot' : 'rows'}></sql-peek>
          <div class="view-toggle" role="group" aria-label="Table view">
            <button
              type="button"
              aria-pressed=${view === 'transactions' ? 'true' : 'false'}
              @click=${() => setTableView('transactions')}
            >Detail</button>
            <button
              type="button"
              aria-pressed=${view === 'summary' ? 'true' : 'false'}
              @click=${() => setTableView('summary')}
            >Summary</button>
          </div>
          ${view === 'transactions' ? html`
            <nav class="pagination" aria-label="Pagination">
              <button
                type="button"
                @click=${goToFirstPage}
                ?disabled=${loading || currentPage === 1}
                aria-label="First page"
                title="First page"
              >⟪</button>
              <button
                type="button"
                @click=${prevPage}
                ?disabled=${loading || currentPage === 1}
                aria-label="Previous page"
                title="Previous page"
              >‹</button>
              <span id="page-info" aria-live="polite">
                ${loading ? 'Loading…' : `Page ${currentPage} of ${totalPages}`}
              </span>
              <button
                type="button"
                @click=${nextPage}
                ?disabled=${loading || currentPage === totalPages}
                aria-label="Next page"
                title="Next page"
              >›</button>
              <button
                type="button"
                @click=${goToLastPage}
                ?disabled=${loading || currentPage === totalPages}
                aria-label="Last page"
                title="Last page"
              >⟫</button>
            </nav>` : nothing}
        </div>
      </div>
      <p class="section-desc">
        Raw records, paginated and sorted by the database — not in JavaScript.
        Click a column to sort, or switch to Summary for an item-by-month pivot.
      </p>
      <div class="table-container" aria-busy=${loading || pending ? 'true' : 'false'}>
        <div class="scroll-progress" aria-hidden="true"></div>
        ${view === 'summary' ? this._renderSummary(pivot) : this._renderDetail(loading)}
      </div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'data-table': DataTable;
    }
}
