// components/perf-panel.ts - Performance readout as a live status chip pinned
// at the sidebar foot; the full metrics panel opens as an anchored top-layer
// popover (same Popover API pattern as the item filter).
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import {
    dbReady, initMetrics, queryStats, seedMetrics, storageInfo,
} from '../state/explorer.js';
import { reseedDb } from '../state/bootstrap.js';
import { baseStyles } from './shared-styles.js';

const supportsAnchorPositioning = CSS.supports('anchor-name: --a');

function ms(value: number | undefined | null): string {
    return value == null ? '—' : `${value.toFixed(value < 10 ? 1 : 0)} ms`;
}

function mb(bytes: number | null | undefined): string {
    return bytes == null ? '—' : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

@customElement('perf-panel')
export class PerfPanel extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        css`
            :host {
                display: block;
            }

            /* Status chip: always-visible one-line summary */
            .perf-chip {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 0.45rem;
                padding: 0.45rem 0.875rem;
                min-block-size: 2.25rem;
                border: 1px solid color-mix(in oklch, var(--muted) 70%, transparent);
                border-radius: 999px;
                background: color-mix(in oklch, var(--panel) 65%, transparent);
                color: var(--fg);
                font-family: var(--mono);
                font-size: 0.75rem;
                font-weight: 600;
                font-variant-numeric: tabular-nums;
                cursor: pointer;
                transition: border-color 150ms ease, scale 250ms var(--spring);
                touch-action: manipulation;
            }

            .perf-chip:hover {
                border-color: var(--accent);
            }

            .perf-chip .bolt {
                color: var(--accent);
            }

            .perf-chip .dim {
                opacity: 0.55;
                font-weight: 500;
            }

            /* Anchored glass popover opening downward from the header chip */
            .perf-popover {
                position: fixed;
                inset: auto;
                margin: 0;
                position-area: block-end span-inline-start;
                position-try-fallbacks: flip-block, flip-inline;
                margin-block-start: 0.5rem;
                inline-size: 280px;
                padding: 1rem;
                background: color-mix(in oklch, var(--panel) 80%, transparent);
                backdrop-filter: blur(16px) saturate(140%);
                border: 1px solid var(--muted);
                border-radius: var(--radius);
                box-shadow: var(--shadow-lg);
                color: var(--fg);

                opacity: 0;
                translate: 0 -8px;
                transition:
                    opacity 180ms ease,
                    translate 300ms var(--spring),
                    display 300ms allow-discrete,
                    overlay 300ms allow-discrete;
            }

            .perf-popover:popover-open {
                opacity: 1;
                translate: 0 0;

                @starting-style {
                    opacity: 0;
                    translate: 0 -8px;
                }
            }

            /* Hero metric: the headline number of the demo */
            .hero {
                margin: 0;
                display: flex;
                align-items: baseline;
                gap: 0.5rem;
            }

            .hero data {
                font-family: var(--mono);
                font-size: 1.75rem;
                font-weight: 700;
                color: var(--accent);
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }

            .hero .hero-label {
                font-size: 0.7rem;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                opacity: 0.6;
            }

            dl {
                margin: 0;
                margin-block-start: 0.75rem;
                display: grid;
                grid-template-columns: auto 1fr;
                column-gap: 0.75rem;
                row-gap: 0.35rem;
                font-size: 0.75rem;
            }

            dt {
                color: var(--fg);
                opacity: 0.6;
            }

            dd {
                margin: 0;
                font-family: var(--mono);
                font-variant-numeric: tabular-nums;
                text-align: end;
            }

            .group {
                margin-block-start: 0.5rem;
                font-size: 0.7rem;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                font-weight: 600;
                color: var(--accent);
                grid-column: 1 / -1;
            }

            .group:first-child {
                margin-block-start: 0;
            }

            .reseed {
                margin-block-start: 0.75rem;
                inline-size: 100%;
                padding: 0.5rem 0.875rem;
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                background: var(--panel);
                color: var(--fg);
                font-size: 0.8rem;
                font-weight: 600;
                font-family: var(--font);
                cursor: pointer;
                min-block-size: 2.75rem;
                transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease,
                    scale 250ms var(--spring);
                touch-action: manipulation;
            }

            .reseed:hover:not(:disabled) {
                background: var(--accent);
                color: oklch(100% 0 0);
                border-color: var(--accent);
            }

            .reseed:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }

        `,
    ];

    @state() private _reseeding = false;

    private async _reseed(): Promise<void> {
        this._reseeding = true;
        try {
            await reseedDb();
        } catch (error) {
            console.error('Reseed failed:', error);
        } finally {
            this._reseeding = false;
        }
    }

    /** Measured fallback for browsers without CSS anchor positioning. */
    private _positionPanel(e: Event): void {
        if (supportsAnchorPositioning) return;
        const toggle = e as ToggleEvent;
        if (toggle.newState !== 'open') return;

        const chip = this.renderRoot.querySelector<HTMLElement>('#perf-chip');
        const panel = e.target as HTMLElement;
        if (!chip) return;
        const rect = chip.getBoundingClientRect();
        panel.style.top = `${rect.bottom + 8}px`;
        panel.style.bottom = 'auto';
        panel.style.left = `${Math.max(8, rect.right - 280)}px`;
        panel.style.width = '280px';
    }

    render(): TemplateResult {
        const init = initMetrics.get();
        const seed = seedMetrics.get();
        const storage = storageInfo.get();
        const { last, queries, cumulativeMs } = queryStats.get();
        const avgMs = queries > 0 ? cumulativeMs / queries : null;
        const mode = init ? (init.persistent ? 'OPFS' : 'memory') : '…';

        return html`
      <button
        type="button"
        id="perf-chip"
        class="perf-chip"
        popovertarget="perf-popover"
        aria-label="Performance details"
      >
        <span class="bolt" aria-hidden="true">⚡</span>
        <span>${last ? ms(last.totalMs) : '…'}</span>
        <span class="dim" aria-hidden="true">·</span>
        <span class="dim">${mode}</span>
      </button>

      <div
        id="perf-popover"
        popover
        class="perf-popover"
        @beforetoggle=${this._positionPanel}
      >
        <p class="hero">
          <data value=${last ? String(last.totalMs) : ''}>${last ? ms(last.totalMs) : '—'}</data>
          <span class="hero-label">last query round-trip</span>
        </p>
        <dl>
          <div class="group">Engine</div>
          <dt>DuckDB</dt>
          <dd>${init ? `v${init.duckdbVersion.replace(/^v/, '')} · ${init.bundle.toUpperCase()}` : '—'}</dd>
          <dt>WASM instantiate</dt>
          <dd>${ms(init?.instantiateMs)}</dd>

          <div class="group">Storage</div>
          <dt>Mode</dt>
          <dd>${init ? (init.persistent ? 'OPFS (persistent)' : 'In-memory') : '—'}</dd>
          <dt>DB open</dt>
          <dd>${ms(init?.openMs)}</dd>
          <dt>Bootstrap</dt>
          <dd>${init
              ? seed
                  ? `seeded ${seed.insertedRows.toLocaleString()} in ${ms(seed.seedMs)}`
                  : `restored ${init.existingRows.toLocaleString()} rows`
              : '—'}</dd>
          <dt>Origin storage</dt>
          <dd>${mb(storage?.usageBytes)}</dd>

          <div class="group">Queries</div>
          <dt>count / rows / agg</dt>
          <dd>${last ? `${ms(last.countMs)} / ${ms(last.rowsMs)} / ${ms(last.aggregateMs)}` : '—'}</dd>
          <dt>Run this session</dt>
          <dd>${queries} ${avgMs != null ? `(avg ${ms(avgMs)})` : ''}</dd>
        </dl>
        <button
          type="button"
          class="reseed"
          @click=${this._reseed}
          ?disabled=${this._reseeding || !dbReady.get()}
        >
          ${this._reseeding ? 'Reseeding…' : 'Reset & reseed data'}
        </button>
      </div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'perf-panel': PerfPanel;
    }
}
