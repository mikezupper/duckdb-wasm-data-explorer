// components/sql-peek.ts - A small `</>` button that reveals the live SQL
// behind its panel in an anchored popover; every panel is a teaching artifact.
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { lastSql } from '../state/explorer.js';
import { baseStyles } from './shared-styles.js';

const supportsAnchorPositioning = CSS.supports('anchor-name: --a');

@customElement('sql-peek')
export class SqlPeek extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        css`
            :host {
                display: inline-block;
            }

            .peek-btn {
                display: inline-flex;
                align-items: center;
                padding: 0.2rem 0.5rem;
                min-block-size: 1.75rem;
                border: 1px solid color-mix(in oklch, var(--muted) 70%, transparent);
                border-radius: var(--radius-sm);
                background: transparent;
                color: var(--fg);
                opacity: 0.65;
                font-family: var(--mono);
                font-size: 0.7rem;
                font-weight: 600;
                cursor: pointer;
                transition: border-color 150ms ease, opacity 150ms ease, scale 250ms var(--spring);
                touch-action: manipulation;
            }

            .peek-btn:hover {
                border-color: var(--accent);
                opacity: 1;
                color: var(--accent);
            }

            .sql-pop {
                position: fixed;
                inset: auto;
                margin: 0;
                position-area: block-end span-inline-start;
                position-try-fallbacks: flip-block, flip-inline;
                margin-block-start: 0.5rem;
                inline-size: min(520px, 90vw);
                max-block-size: 320px;
                overflow: auto;
                padding: 0.875rem 1rem;
                background: color-mix(in oklch, var(--panel) 82%, transparent);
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

            .sql-pop:popover-open {
                opacity: 1;
                translate: 0 0;

                @starting-style {
                    opacity: 0;
                    translate: 0 -8px;
                }
            }

            .sql-pop .label {
                margin: 0;
                margin-block-end: 0.5rem;
                font-size: 0.65rem;
                font-weight: 600;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                color: var(--accent);
            }

            pre {
                margin: 0;
                font-family: var(--mono);
                font-size: 0.72rem;
                line-height: 1.5;
                white-space: pre-wrap;
                word-break: break-word;
            }
        `,
    ];

    /** Key into the worker's lastSql map (count/rows/aggregate/daily/pivot). */
    @property({ attribute: 'sql-key' }) sqlKey = '';

    /** Measured fallback for browsers without CSS anchor positioning. */
    private _positionPanel(e: Event): void {
        if (supportsAnchorPositioning) return;
        const toggle = e as ToggleEvent;
        if (toggle.newState !== 'open') return;

        const button = this.renderRoot.querySelector<HTMLElement>('.peek-btn');
        const panel = e.target as HTMLElement;
        if (!button) return;
        const rect = button.getBoundingClientRect();
        const width = Math.min(520, window.innerWidth * 0.9);
        panel.style.top = `${rect.bottom + 8}px`;
        panel.style.bottom = 'auto';
        panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
        panel.style.width = `${width}px`;
    }

    render(): TemplateResult {
        const sql = lastSql.get()[this.sqlKey] ?? '-- no query has run yet';

        return html`
      <button
        type="button"
        class="peek-btn"
        popovertarget="sql-pop"
        aria-label="View the SQL behind this panel"
        title="View SQL"
      >&lt;/&gt;</button>
      <div id="sql-pop" popover class="sql-pop" @beforetoggle=${this._positionPanel}>
        <p class="label">Live SQL — ${this.sqlKey}</p>
        <pre><code>${sql}</code></pre>
      </div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'sql-peek': SqlPeek;
    }
}
