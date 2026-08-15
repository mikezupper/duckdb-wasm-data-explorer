// components/hue-picker.ts - Live theme hue control. The entire palette
// (accent, neutrals tint, aurora, glow rings) derives from the single --hue
// token in oklch, so one inline custom property recolors the whole app.
// --hue is a registered @property, so :root can transition it smoothly.
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { baseStyles, filterGroupStyles } from './shared-styles.js';

const STORAGE_KEY = 'theme-hue';
const DEFAULT_HUE = 258;

function applyHue(hue: number): void {
    document.documentElement.style.setProperty('--hue', String(hue));
}

// Restore at module-eval time (before first render) to avoid a color flash
const stored = localStorage.getItem(STORAGE_KEY);
const initialHue = stored !== null && Number.isFinite(Number(stored)) ? Number(stored) : DEFAULT_HUE;
if (stored !== null) {
    applyHue(initialHue);
}

@customElement('hue-picker')
export class HuePicker extends LitElement {
    static styles = [
        baseStyles,
        filterGroupStyles,
        css`
            :host {
                display: block;
            }

            /* Compact horizontal form for the header toolbar */
            .hue-row {
                display: flex;
                align-items: center;
                gap: 0.6rem;
            }

            label {
                white-space: nowrap;
                font-size: 0.75rem;
            }

            /* The track is the oklch hue wheel itself, swept the long way */
            input[type="range"] {
                appearance: none;
                -webkit-appearance: none;
                inline-size: 8.5rem;
                block-size: 10px;
                border-radius: 999px;
                background: linear-gradient(
                    to right in oklch longer hue,
                    oklch(65% 0.15 0),
                    oklch(65% 0.15 359)
                );
                cursor: pointer;
                margin: 0;
            }

            input[type="range"]::-webkit-slider-thumb {
                -webkit-appearance: none;
                width: 20px;
                height: 20px;
                margin-top: 0;
                border-radius: 50%;
                background: var(--accent);
                border: 3px solid var(--panel);
                box-shadow: 0 2px 8px var(--shadow-tint-1);
                cursor: grab;
                transition: transform 150ms ease;
            }

            input[type="range"]::-moz-range-thumb {
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: var(--accent);
                border: 3px solid var(--panel);
                box-shadow: 0 2px 8px var(--shadow-tint-1);
                cursor: grab;
            }

            input[type="range"]:active::-webkit-slider-thumb {
                cursor: grabbing;
                transform: scale(1.15);
            }

            input[type="range"]:active::-moz-range-thumb {
                cursor: grabbing;
                transform: scale(1.15);
            }

            .hue-value {
                font-family: var(--mono);
                font-size: 0.75rem;
                color: var(--accent);
                font-weight: 600;
            }
        `,
    ];

    @state() private _hue = initialHue;

    private _onInput(e: Event): void {
        this._hue = parseInt((e.target as HTMLInputElement).value);
        applyHue(this._hue);
        localStorage.setItem(STORAGE_KEY, String(this._hue));
    }

    render(): TemplateResult {
        return html`
      <div class="hue-row">
        <label for="hue">Hue <span class="hue-value">${this._hue}°</span></label>
        <input
          type="range"
          id="hue"
          min="0"
          max="360"
          step="1"
          .value=${String(this._hue)}
          @input=${this._onInput}
          aria-valuetext="${this._hue} degrees"
        />
      </div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'hue-picker': HuePicker;
    }
}
