// components/multi-select-dropdown.ts - Multi-select with checkboxes
//
// Open/close, light dismiss, Escape, and top-layer stacking all come from the
// Popover API (popovertarget) — no JS state or document listeners needed.
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { selectedFruits, setFruitSelection } from '../state/explorer.js';
import { ITEMS } from '../config.js';
import { baseStyles, filterGroupStyles, visuallyHiddenStyles } from './shared-styles.js';

const supportsAnchorPositioning = CSS.supports('anchor-name: --a');

@customElement('multi-select-dropdown')
export class MultiSelectDropdown extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        filterGroupStyles,
        visuallyHiddenStyles,
        css`
            :host {
                display: block;
            }

            .multi-select-wrapper {
                position: relative;
            }

            .multi-select-trigger {
                inline-size: 100%;
                padding: 0.625rem 0.875rem;
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                background: var(--panel);
                font-size: 0.875rem;
                font-family: var(--font);
                color: var(--fg);
                cursor: pointer;
                display: flex;
                justify-content: space-between;
                align-items: center;
                min-block-size: 2.75rem;
                transition: border-color 150ms ease, scale 250ms var(--spring);
                text-align: start;
                touch-action: manipulation;
            }

            .multi-select-trigger:hover {
                border-color: var(--accent);
            }

            .multi-select-trigger .arrow {
                font-size: 0.7rem;
                transition: rotate 150ms ease;
            }

            .multi-select-wrapper:has(:popover-open) .arrow {
                rotate: 180deg;
            }

            /* Top-layer popover panel, pinned to its invoker (the popovertarget
               button is the implicit anchor) — no z-index, no click-outside JS */
            .multi-select-dropdown {
                position: fixed;
                inset: auto;
                margin: 0;
                position-area: block-end;
                position-try-fallbacks: flip-block;
                inline-size: anchor-size(inline);
                margin-block-start: 0.25rem;
                padding: 0;
                background: color-mix(in oklch, var(--panel) 80%, transparent);
                backdrop-filter: blur(16px) saturate(140%);
                border: 1px solid var(--muted);
                border-radius: var(--radius-sm);
                box-shadow: var(--shadow-lg);
                max-block-size: 250px;
                overflow-y: auto;

                opacity: 0;
                translate: 0 -8px;
                transition:
                    opacity 180ms ease,
                    translate 300ms var(--spring),
                    display 300ms allow-discrete,
                    overlay 300ms allow-discrete;
            }

            .multi-select-dropdown:popover-open {
                opacity: 1;
                translate: 0 0;

                @starting-style {
                    opacity: 0;
                    translate: 0 -4px;
                }
            }

            .multi-select-option {
                display: flex;
                align-items: center;
                padding: 0.625rem 0.875rem;
                cursor: pointer;
                transition: background-color 150ms ease;
                gap: 0.625rem;
                font-size: 0.875rem;
            }

            .multi-select-option:hover {
                background: var(--sidebar-bg);
            }

            .multi-select-option input[type="checkbox"] {
                cursor: pointer;
                inline-size: 16px;
                block-size: 16px;
                margin: 0;
            }

            .multi-select-divider {
                border: none;
                block-size: 1px;
                background: var(--muted);
                margin-block: 0.25rem;
            }

            :host([data-active]) #item-filter-label {
                color: var(--accent);
                opacity: 1;
            }

            :host([data-active]) .multi-select-trigger {
                border-color: color-mix(in oklch, var(--accent) 55%, var(--muted));
            }
        `,
    ];

    @property({ type: Array }) items: string[] = ITEMS;

    willUpdate(): void {
        // Reflect filter state so the page can style via :has([data-active])
        this.toggleAttribute('data-active', selectedFruits.get().length > 0);
    }

    private _handleCheckboxChange(e: Event): void {
        const checkbox = e.target as HTMLInputElement;
        const value = checkbox.value;
        const checked = checkbox.checked;

        const selected = selectedFruits.get();
        let newSelection: string[];
        if (value === '') {
            // "All Items" checkbox
            newSelection = [];
        } else {
            // Individual item checkbox
            newSelection = checked
                ? [...selected, value]
                : selected.filter(item => item !== value);
        }

        setFruitSelection(newSelection);
    }

    /**
     * Anchor positioning pins the panel to its invoker in CSS. For browsers
     * without it, measure the trigger just before the popover opens.
     */
    private _positionPanel(e: Event): void {
        if (supportsAnchorPositioning) return;
        const toggle = e as ToggleEvent;
        if (toggle.newState !== 'open') return;

        const trigger = this.renderRoot.querySelector<HTMLElement>('#item-filter-trigger');
        const panel = e.target as HTMLElement;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        panel.style.top = `${rect.bottom + 4}px`;
        panel.style.left = `${rect.left}px`;
        panel.style.width = `${rect.width}px`;
    }

    private _getDisplayLabel(): string {
        const selected = selectedFruits.get();
        if (selected.length === 0) {
            return 'All Items';
        } else if (selected.length === 1) {
            return selected[0];
        } else {
            return `${selected.length} items selected`;
        }
    }

    render(): TemplateResult {
        const selected = selectedFruits.get();

        return html`
      <div class="filter-group">
        <label for="item-filter-trigger" id="item-filter-label">Item Filter</label>
        <div class="multi-select-wrapper">
          <button
            type="button"
            id="item-filter-trigger"
            class="multi-select-trigger"
            popovertarget="item-filter-popover"
            aria-labelledby="item-filter-label fruit-label"
          >
            <span id="fruit-label">${this._getDisplayLabel()}</span>
            <span class="arrow" aria-hidden="true">▼</span>
          </button>
          <div
            id="item-filter-popover"
            popover
            class="multi-select-dropdown"
            @beforetoggle=${this._positionPanel}
          >
            <fieldset>
              <legend class="visually-hidden">Filter by item</legend>
              <label class="multi-select-option">
                <input
                  type="checkbox"
                  value=""
                  ?checked=${selected.length === 0}
                  @change=${this._handleCheckboxChange}
                />
                <span>All Items</span>
              </label>
              <hr class="multi-select-divider" />
              ${this.items.map(item => html`
                <label class="multi-select-option">
                  <input
                    type="checkbox"
                    value=${item}
                    ?checked=${selected.includes(item)}
                    @change=${this._handleCheckboxChange}
                  />
                  <span>${item}</span>
                </label>
              `)}
            </fieldset>
          </div>
        </div>
      </div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'multi-select-dropdown': MultiSelectDropdown;
    }
}
