// components/date-range-slider.ts - Dual-handle date range slider
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { dateRange, setDateRange } from '../state/explorer.js';
import { baseStyles, filterGroupStyles } from './shared-styles.js';

@customElement('date-range-slider')
export class DateRangeSlider extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        filterGroupStyles,
        css`
            :host {
                display: block;
            }

            /* Legend line carries the values so every filter group shares the
               same one-line-label + 44px-control shape (toolbar alignment) */
            legend {
                display: flex;
                align-items: baseline;
                gap: 0.5rem;
                inline-size: 100%;
            }

            .range-values {
                margin-inline-start: auto;
                font-family: var(--mono);
                font-size: 0.75rem;
                color: var(--accent);
                font-weight: 600;
            }

            .date-range-slider {
                position: relative;
                block-size: 2.75rem;
                display: flex;
                align-items: center;
            }

            .date-range-slider::before {
                content: '';
                position: absolute;
                inset-inline: 0;
                block-size: 8px;
                background: var(--muted);
                border-radius: 4px;
            }

            input[type="range"] {
                position: absolute;
                inline-size: 100%;
                block-size: 8px;
                -webkit-appearance: none;
                appearance: none;
                background: transparent;
                pointer-events: none;
                margin: 0;
            }

            input[type="range"]::-webkit-slider-track {
                height: 8px;
                background: transparent;
            }

            input[type="range"]::-moz-range-track {
                height: 8px;
                background: transparent;
            }

            input[type="range"]::-webkit-slider-thumb {
                -webkit-appearance: none;
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: var(--accent);
                cursor: grab;
                pointer-events: auto;
                border: 3px solid var(--panel);
                box-shadow: 0 2px 8px var(--shadow-tint-1);
                transition: transform 150ms ease, box-shadow 150ms ease;
            }

            input[type="range"]::-moz-range-thumb {
                width: 20px;
                height: 20px;
                border-radius: 50%;
                background: var(--accent);
                cursor: grab;
                pointer-events: auto;
                border: 3px solid var(--panel);
                box-shadow: 0 2px 8px var(--shadow-tint-1);
            }

            input[type="range"]:active::-webkit-slider-thumb {
                cursor: grabbing;
                transform: scale(1.15);
            }

            input[type="range"]:active::-moz-range-thumb {
                cursor: grabbing;
                transform: scale(1.15);
            }

            input[type="range"]:focus-visible {
                outline: none;
            }

            input[type="range"]:focus-visible::-webkit-slider-thumb {
                box-shadow: 0 0 0 4px var(--focus-ring), 0 2px 8px var(--shadow-tint-1);
            }

            input[type="range"]:focus-visible::-moz-range-thumb {
                box-shadow: 0 0 0 4px var(--focus-ring), 0 2px 8px var(--shadow-tint-1);
            }

            input[type="range"]#end-slider {
                pointer-events: none;
            }

            input[type="range"]#end-slider::-webkit-slider-thumb {
                pointer-events: auto;
            }

            input[type="range"]#end-slider::-moz-range-thumb {
                pointer-events: auto;
            }

            :host([data-active]) legend {
                color: var(--accent);
                opacity: 1;
            }
        `,
    ];

    @property({ type: String, attribute: 'min-date' }) minDate = '';
    @property({ type: String, attribute: 'max-date' }) maxDate = '';

    @state() private _startValue = 0;
    @state() private _endValue = 100;

    private _getTotalDays(): number {
        return Math.floor(
            (new Date(this.maxDate).getTime() - new Date(this.minDate).getTime()) / (1000 * 60 * 60 * 24)
        );
    }

    private _dateFromSliderValue(value: number): string {
        const totalDays = this._getTotalDays();
        const days = Math.floor((value / 100) * totalDays);
        const date = new Date(this.minDate);
        date.setDate(date.getDate() + days);
        return date.toISOString().split('T')[0];
    }

    private _valueFromDate(isoDate: string): number {
        const totalDays = this._getTotalDays();
        if (totalDays <= 0) return 0;
        const days = Math.floor(
            (new Date(isoDate).getTime() - new Date(this.minDate).getTime()) / (1000 * 60 * 60 * 24)
        );
        return Math.min(100, Math.max(0, Math.round((days / totalDays) * 100)));
    }

    willUpdate(): void {
        // Keep thumbs in sync with the store so external resets move them;
        // while dragging, the emitted date round-trips to the same value and
        // this is a no-op.
        if (!this.minDate || !this.maxDate) return;
        const { startDate, endDate } = dateRange.get();

        // Reflect filter state so the page can style via :has([data-active])
        this.toggleAttribute('data-active', startDate !== this.minDate || endDate !== this.maxDate);
        if (this._dateFromSliderValue(this._startValue) !== startDate) {
            this._startValue = this._valueFromDate(startDate);
        }
        if (this._dateFromSliderValue(this._endValue) !== endDate) {
            this._endValue = this._valueFromDate(endDate);
        }
    }

    private _handleStartChange(e: Event): void {
        const input = e.target as HTMLInputElement;
        this._startValue = parseInt(input.value);

        // Prevent start from going past end
        if (this._startValue > this._endValue) {
            this._startValue = this._endValue;
            input.value = String(this._endValue);
        }

        setDateRange(
            this._dateFromSliderValue(this._startValue),
            this._dateFromSliderValue(this._endValue),
        );
    }

    private _handleEndChange(e: Event): void {
        const input = e.target as HTMLInputElement;
        this._endValue = parseInt(input.value);

        // Prevent end from going before start
        if (this._endValue < this._startValue) {
            this._endValue = this._startValue;
            input.value = String(this._startValue);
        }

        setDateRange(
            this._dateFromSliderValue(this._startValue),
            this._dateFromSliderValue(this._endValue),
        );
    }

    render(): TemplateResult {
        const { startDate, endDate } = dateRange.get();

        return html`
      <fieldset class="filter-group">
        <legend>
          Date Range
          <span class="range-values">
            <time id="start-label" datetime=${startDate}>${startDate}</time>
            <span aria-hidden="true">–</span>
            <time id="end-label" datetime=${endDate}>${endDate}</time>
          </span>
        </legend>
        <div class="date-range-slider">
          <input
            type="range"
            id="start-slider"
            min="0"
            max="100"
            .value=${String(this._startValue)}
            @input=${this._handleStartChange}
            aria-label="Start date"
            aria-valuetext=${startDate}
          />
          <input
            type="range"
            id="end-slider"
            min="0"
            max="100"
            .value=${String(this._endValue)}
            @input=${this._handleEndChange}
            aria-label="End date"
            aria-valuetext=${endDate}
          />
        </div>
      </fieldset>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'date-range-slider': DateRangeSlider;
    }
}
