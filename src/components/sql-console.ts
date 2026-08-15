// components/sql-console.ts - A live SQL playground against the sales table.
// Free-form queries run through the worker; errors are part of the demo
// (DuckDB's parser messages are shown verbatim). The reseed action recovers
// from anything destructive.
import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { db } from '../db.js';
import { dbReady, lastSql } from '../state/explorer.js';
import type { SqlRunResult } from '../types.js';
import { baseStyles, sectionHeaderStyles } from './shared-styles.js';
import './info-tip.js';

const DEFAULT_SQL = `SELECT item,
       COUNT(*) AS orders,
       SUM(amount) AS total,
       RANK() OVER (ORDER BY SUM(amount) DESC) AS rank
FROM sales
GROUP BY item
ORDER BY total DESC;`;

@customElement('sql-console')
export class SqlConsole extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        sectionHeaderStyles,
        css`
            :host {
                display: block;
            }

            .console-row {
                display: flex;
                gap: 0.75rem;
                align-items: stretch;
            }

            textarea {
                flex: 1;
                field-sizing: content;
                min-block-size: 5rem;
                max-block-size: 40dvh;
                resize: vertical;
                padding: 0.75rem 0.875rem;
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                background: color-mix(in oklch, var(--panel) 70%, transparent);
                color: var(--fg);
                font-family: var(--mono);
                font-size: 0.8rem;
                line-height: 1.55;
                transition: border-color 150ms ease;
            }

            textarea:hover {
                border-color: var(--accent);
            }

            .run-btn {
                align-self: end;
                padding: 0.5rem 1.1rem;
                min-block-size: 2.75rem;
                border: 1px solid var(--accent);
                border-radius: var(--radius-sm);
                background: var(--accent);
                color: oklch(100% 0 0);
                font-size: 0.875rem;
                font-weight: 600;
                font-family: var(--font);
                cursor: pointer;
                transition: background-color 150ms ease, border-color 150ms ease, scale 250ms var(--spring);
                touch-action: manipulation;
            }

            .run-btn:hover:not(:disabled) {
                background: var(--accent-2);
                border-color: var(--accent-2);
            }

            .run-btn:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            .actions {
                display: flex;
                flex-direction: column;
                justify-content: end;
                gap: 0.5rem;
            }

            .explain-btn,
            .load-btn {
                padding: 0.5rem 1.1rem;
                min-block-size: 2.75rem;
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                background: transparent;
                color: var(--fg);
                font-size: 0.875rem;
                font-weight: 600;
                font-family: var(--font);
                cursor: pointer;
                transition: border-color 150ms ease, color 150ms ease, scale 250ms var(--spring);
                touch-action: manipulation;
            }

            .load-btn {
                min-block-size: 2.25rem;
                font-size: 0.75rem;
                font-weight: 500;
            }

            .explain-btn:hover:not(:disabled),
            .load-btn:hover:not(:disabled) {
                border-color: var(--accent);
                color: var(--accent);
            }

            .explain-btn:disabled,
            .load-btn:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

            /* Full-width profiled query plan */
            .plan {
                margin-block-start: 1rem;
            }

            .plan-head {
                margin: 0;
                margin-block-end: 0.5rem;
                font-size: 0.7rem;
                font-weight: 600;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                color: var(--accent);
            }

            .plan pre {
                margin: 0;
                max-block-size: 480px;
                overflow: auto;
                padding: 0.875rem 1rem;
                border: 1px solid color-mix(in oklch, var(--muted) 55%, transparent);
                border-radius: var(--radius-sm);
                background: color-mix(in oklch, var(--sidebar-bg) 70%, transparent);
                font-family: var(--mono);
                font-size: 0.72rem;
                line-height: 1.35;
                white-space: pre;
            }

            .hint {
                margin: 0;
                margin-block-start: 0.4rem;
                font-size: 0.7rem;
                opacity: 0.55;
                font-family: var(--mono);
            }

            .result {
                margin-block-start: 1rem;
            }

            .meta {
                margin: 0;
                margin-block-end: 0.5rem;
                font-size: 0.75rem;
                font-family: var(--mono);
                color: var(--accent);
                font-weight: 600;
            }

            .error {
                margin: 0;
                margin-block-start: 1rem;
                padding: 0.75rem 0.875rem;
                border: 1px solid color-mix(in oklch, oklch(55% 0.19 25) 50%, transparent);
                border-radius: var(--radius-sm);
                background: color-mix(in oklch, oklch(55% 0.19 25) 8%, transparent);
                color: oklch(55% 0.19 25);
                font-family: var(--mono);
                font-size: 0.75rem;
                white-space: pre-wrap;
            }

            .table-wrap {
                overflow: auto;
                max-block-size: 340px;
                border: 1px solid color-mix(in oklch, var(--muted) 55%, transparent);
                border-radius: var(--radius-sm);
            }

            table {
                inline-size: 100%;
                border-collapse: collapse;
                font-size: 0.8rem;
            }

            th, td {
                padding: 0.5rem 0.875rem;
                text-align: start;
                font-family: var(--mono);
                font-variant-numeric: tabular-nums;
            }

            thead th {
                background: var(--sidebar-bg);
                font-size: 0.7rem;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                border-block-end: 2px solid var(--muted);
                position: sticky;
                inset-block-start: 0;
            }

            tbody tr {
                border-block-end: 1px solid color-mix(in oklch, var(--muted) 60%, transparent);
            }

            tbody tr:hover {
                background: var(--row-hover);
            }
        `,
    ];

    @state() private _sql = DEFAULT_SQL;
    @state() private _result: SqlRunResult | null = null;
    @state() private _running = false;
    @state() private _plan: string | null = null;
    @state() private _explaining = false;

    private async _run(): Promise<void> {
        if (this._running || !dbReady.get()) return;
        this._running = true;
        this._plan = null;
        try {
            this._result = await db.runQuery(this._sql);
        } finally {
            this._running = false;
        }
    }

    private async _explain(): Promise<void> {
        if (this._explaining || !dbReady.get()) return;
        this._explaining = true;
        try {
            this._plan = await db.explainQuery(this._sql);
        } finally {
            this._explaining = false;
        }
    }

    /** Pull the dashboard's last transactions SQL into the editor. */
    private _loadDashboardSql(): void {
        const sql = lastSql.get()['rows'];
        if (sql) {
            this._sql = sql.endsWith(';') ? sql : `${sql};`;
        }
    }

    private _onKeydown(e: KeyboardEvent): void {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            void this._run();
        }
    }

    private _renderResult(result: SqlRunResult): TemplateResult {
        if (result.error) {
            return html`<pre class="error" role="alert">${result.error}</pre>`;
        }

        return html`
      <div class="result">
        <p class="meta">
          ${result.rows.length.toLocaleString()} row${result.rows.length === 1 ? '' : 's'}
          in ${result.ms.toFixed(1)} ms${result.truncated ? ' (showing first 500)' : ''}
        </p>
        ${result.columns.length > 0 ? html`
          <div class="table-wrap">
            <table>
              <thead>
                <tr>${result.columns.map(col => html`<th scope="col">${col}</th>`)}</tr>
              </thead>
              <tbody>
                ${result.rows.map(row => html`
                  <tr>${row.map(cell => html`<td>${cell === null
                      ? 'NULL'
                      : typeof cell === 'number' ? cell.toLocaleString() : cell}</td>`)}</tr>
                `)}
              </tbody>
            </table>
          </div>` : nothing}
      </div>
    `;
    }

    render(): TemplateResult {
        const ready = dbReady.get();

        return html`
      <div class="section-header">
        <h2>SQL Console <info-tip text="Run any SQL against the live sales table — the default query demos a window function. Errors show DuckDB's real messages, and the Reset &amp; reseed action (⚡ popover) recovers from anything destructive."></info-tip></h2>
      </div>
      <p class="section-desc">
        Type any SQL against the live sales table and press Run (or Ctrl+Enter) —
        or press Explain to see DuckDB's profiled execution plan with per-operator
        timings. This is the real engine, not a mock: errors show DuckDB's actual
        messages, and mistakes are safe — Reset &amp; reseed in the ⚡ menu rebuilds
        the data.
      </p>
      <div class="console-row">
        <textarea
          spellcheck="false"
          aria-label="SQL query"
          .value=${this._sql}
          @input=${(e: Event) => { this._sql = (e.target as HTMLTextAreaElement).value; }}
          @keydown=${this._onKeydown}
        ></textarea>
        <div class="actions">
          <button
            type="button"
            class="load-btn"
            @click=${this._loadDashboardSql}
            ?disabled=${!ready}
            title="Replace the editor contents with the dashboard's most recent transactions query"
          >Load dashboard SQL</button>
          <button
            type="button"
            class="explain-btn"
            @click=${this._explain}
            ?disabled=${!ready || this._explaining}
            title="EXPLAIN ANALYZE: run the query and show DuckDB's profiled execution plan"
          >${this._explaining ? 'Profiling…' : 'Explain'}</button>
          <button
            type="button"
            class="run-btn"
            @click=${this._run}
            ?disabled=${!ready || this._running}
          >${this._running ? 'Running…' : 'Run'}</button>
        </div>
      </div>
      ${this._result ? this._renderResult(this._result) : nothing}
      ${this._plan !== null ? html`
        <div class="plan">
          <p class="plan-head">Profiled execution plan (EXPLAIN ANALYZE)</p>
          <pre>${this._plan}</pre>
        </div>` : nothing}
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'sql-console': SqlConsole;
    }
}
