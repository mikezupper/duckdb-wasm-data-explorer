// components/info-tip.ts - A small ⓘ button that explains its section in an
// anchored popover. Click-to-open (Popover API), so it works for keyboard and
// touch users, with light dismiss and Escape for free.
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { baseStyles } from './shared-styles.js';

const supportsAnchorPositioning = CSS.supports('anchor-name: --a');

@customElement('info-tip')
export class InfoTip extends LitElement {
    static styles = [
        baseStyles,
        css`
            :host {
                display: inline-flex;
                vertical-align: middle;
            }

            .info-btn {
                inline-size: 1.15rem;
                block-size: 1.15rem;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                padding: 0;
                border: 1px solid color-mix(in oklch, var(--muted) 85%, transparent);
                border-radius: 999px;
                background: transparent;
                color: var(--fg);
                opacity: 0.55;
                font-size: 0.65rem;
                font-weight: 700;
                font-family: Georgia, 'Times New Roman', serif;
                font-style: italic;
                cursor: pointer;
                transition: opacity 150ms ease, border-color 150ms ease, color 150ms ease,
                    scale 250ms var(--spring);
                touch-action: manipulation;
            }

            .info-btn:hover {
                opacity: 1;
                border-color: var(--accent);
                color: var(--accent);
            }

            .info-pop {
                position: fixed;
                inset: auto;
                margin: 0;
                position-area: block-end;
                position-try-fallbacks: flip-block, flip-inline;
                margin-block-start: 0.5rem;
                inline-size: min(300px, 85vw);
                padding: 0.75rem 0.875rem;
                background: color-mix(in oklch, var(--panel) 88%, transparent);
                backdrop-filter: blur(16px) saturate(140%);
                border: 1px solid var(--muted);
                border-radius: var(--radius);
                box-shadow: var(--shadow-lg);
                color: var(--fg);

                opacity: 0;
                translate: 0 -6px;
                transition:
                    opacity 180ms ease,
                    translate 300ms var(--spring),
                    display 300ms allow-discrete,
                    overlay 300ms allow-discrete;
            }

            .info-pop:popover-open {
                opacity: 1;
                translate: 0 0;

                @starting-style {
                    opacity: 0;
                    translate: 0 -6px;
                }
            }

            .info-pop p {
                margin: 0;
                font-family: var(--font);
                font-size: 0.78rem;
                font-weight: 400;
                line-height: 1.55;
                letter-spacing: normal;
                text-transform: none;
                text-wrap: pretty;
            }
        `,
    ];

    /** Explanation shown in the popover. */
    @property() text = '';

    /** Measured fallback for browsers without CSS anchor positioning. */
    private _positionPanel(e: Event): void {
        if (supportsAnchorPositioning) return;
        const toggle = e as ToggleEvent;
        if (toggle.newState !== 'open') return;

        const button = this.renderRoot.querySelector<HTMLElement>('.info-btn');
        const panel = e.target as HTMLElement;
        if (!button) return;
        const rect = button.getBoundingClientRect();
        const width = Math.min(300, window.innerWidth * 0.85);
        panel.style.top = `${rect.bottom + 8}px`;
        panel.style.bottom = 'auto';
        panel.style.left = `${Math.max(8, Math.min(rect.left - width / 2, window.innerWidth - width - 8))}px`;
        panel.style.width = `${width}px`;
    }

    render(): TemplateResult {
        return html`
      <button
        type="button"
        class="info-btn"
        popovertarget="info-pop"
        aria-label="About this section"
        title="About this section"
      >i</button>
      <div id="info-pop" popover class="info-pop" @beforetoggle=${this._positionPanel}>
        <p>${this.text}</p>
      </div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'info-tip': InfoTip;
    }
}
