// components/stat-card.ts - One element, parameterized by metric
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { initialLoading, stats, timeSeries } from '../state/explorer.js';
import { baseStyles, skeletonStyles } from './shared-styles.js';
import { nothing } from 'lit';
import './info-tip.js';

@customElement('stat-card')
export class StatCard extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        skeletonStyles,
        css`
            :host {
                display: block;
            }

            .stat-card {
                position: relative;
                margin: 0;
                background: var(--panel);
                border-radius: var(--radius-sm);
                padding: 1rem;
                box-shadow: var(--shadow);
                transition: box-shadow 300ms ease, translate 300ms ease;
            }

            /* Hover: lift + rotating conic glow ring (masked to a thin band) */
            .stat-card::after {
                content: '';
                position: absolute;
                inset: 0;
                border-radius: inherit;
                padding: 1.5px;
                background: conic-gradient(
                    from var(--glow-angle),
                    transparent 0turn,
                    var(--accent) 0.18turn,
                    var(--accent-2) 0.32turn,
                    transparent 0.5turn,
                    transparent 1turn
                );
                -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
                -webkit-mask-composite: xor;
                mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
                mask-composite: exclude;
                opacity: 0;
                transition: opacity 350ms ease;
                pointer-events: none;
            }

            @media (hover: hover) and (pointer: fine) {
                .stat-card:hover {
                    translate: 0 -2px;
                    box-shadow: var(--shadow), 0 0 16px color-mix(in oklch, var(--accent) 20%, transparent);
                }

                .stat-card:hover::after {
                    opacity: 1;
                    animation: glow-spin 2.5s linear infinite;
                }
            }

            @keyframes glow-spin {
                to { --glow-angle: 1turn; }
            }

            /* Flat variant: a plain row for use inside an already-carded
               container — no chrome, no hover ring */
            :host([flat]) .stat-card {
                background: transparent;
                box-shadow: none;
                padding: 0.35rem 0;
            }

            :host([flat]) .stat-card::after {
                display: none;
            }

            :host([flat]) .stat-card:hover {
                translate: none;
                box-shadow: none;
            }

            .stat-label {
                display: flex;
                align-items: center;
                gap: 0.4rem;
                font-size: 0.75rem;
                text-transform: uppercase;
                letter-spacing: 0.5px;
                color: var(--fg);
                opacity: 0.6;
                margin: 0;
                margin-block-end: 0.25rem;
            }

            .stat-value {
                font-size: 1.5rem;
                font-weight: 700;
                color: var(--accent);
                font-family: var(--mono);
                font-variant-numeric: tabular-nums;
                margin: 0;
            }

            .spark {
                inline-size: 100%;
                block-size: 24px;
                margin-block-start: 0.4rem;
            }

            .spark polyline {
                fill: none;
                stroke: var(--accent-2);
                stroke-width: 1.5;
                vector-effect: non-scaling-stroke;
                stroke-linejoin: round;
            }

            /* Springy pop when the real value replaces the skeleton */
            .stat-value data {
                display: inline-block;
                animation: pop-in 450ms var(--spring) backwards;
            }

            @keyframes pop-in {
                from {
                    opacity: 0;
                    scale: 0.7;
                    filter: blur(3px);
                }
            }
        `,
    ];

    @property({ type: String }) label = '';
    @property({ type: String }) metric: 'records' | 'days' | 'items' = 'records';
    @property({ type: String }) tip = '';

    render(): TemplateResult {
        const current = stats.get();
        let value: string;
        let raw: string;
        switch (this.metric) {
            case 'days':
                value = `${current.dateRangeDays} days`;
                // Machine-readable backing value: ISO 8601 duration
                raw = `P${current.dateRangeDays}D`;
                break;
            case 'items':
                value = String(current.itemCount);
                raw = String(current.itemCount);
                break;
            default:
                value = current.totalRecords.toLocaleString();
                raw = String(current.totalRecords);
        }

        // Daily trend behind the number: rows/day for records, distinct
        // items/day for items; the date-range tile has no trend
        const daily = timeSeries.get();
        const series = this.metric === 'records'
            ? daily.map(d => d.rows)
            : this.metric === 'items'
                ? daily.map(d => d.items)
                : null;

        return html`
      <dl class="stat-card">
        <dt class="stat-label">${this.label}${this.tip
            ? html` <info-tip .text=${this.tip}></info-tip>`
            : nothing}</dt>
        <dd class="stat-value">
          ${initialLoading.get()
              ? html`<span class="skeleton">00,000</span>`
              : html`<data value=${raw}>${value}</data>`}
        </dd>
        ${!initialLoading.get() && series && series.length > 1
            ? html`
              <dd class="spark-row">
                <svg class="spark" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
                  <polyline points=${this._sparkPoints(series)}></polyline>
                </svg>
              </dd>`
            : nothing}
      </dl>
    `;
    }

    private _sparkPoints(values: number[]): string {
        const w = 100, h = 24, pad = 2;
        const max = Math.max(...values);
        const min = Math.min(...values);
        const span = max - min;
        return values
            .map((v, i) => {
                const x = (i / (values.length - 1)) * w;
                // Zero variance renders as a centered steady line
                const y = span === 0 ? h / 2 : h - pad - ((v - min) / span) * (h - pad * 2);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'stat-card': StatCard;
    }
}
