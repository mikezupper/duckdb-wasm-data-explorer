// components/page-size-select.ts - Rows-per-page control
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { pageSize, setPageSize } from '../state/explorer.js';
import { baseStyles, filterGroupStyles } from './shared-styles.js';

const SIZES = [5, 10, 25, 50, 100];

@customElement('page-size-select')
export class PageSizeSelect extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        filterGroupStyles,
        css`
            :host {
                display: block;
            }

            select {
                padding: 0.625rem 0.875rem;
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                background: var(--panel);
                font-size: 0.875rem;
                font-family: var(--font);
                color: var(--fg);
                cursor: pointer;
                min-block-size: 2.75rem;
                transition: border-color 150ms ease;
            }

            select:hover {
                border-color: var(--accent);
            }
        `,
    ];

    private _handleChange(e: Event): void {
        setPageSize(parseInt((e.target as HTMLSelectElement).value));
    }

    render(): TemplateResult {
        const current = pageSize.get();

        return html`
      <div class="filter-group">
        <label for="page-size">Rows per Page</label>
        <select id="page-size" .value=${String(current)} @change=${this._handleChange}>
          ${SIZES.map(size => html`
            <option value=${size} ?selected=${size === current}>${size}</option>
          `)}
        </select>
      </div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'page-size-select': PageSizeSelect;
    }
}
