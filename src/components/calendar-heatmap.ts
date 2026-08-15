// components/calendar-heatmap.ts - GitHub-style calendar of daily totals.
// Pure Lit + CSS grid: 7 rows (Sun–Sat), one column per week; each cell's
// intensity is a --v custom property fed into color-mix.
import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import { initialLoading, timeSeries } from '../state/explorer.js';
import { baseStyles, chartTipStyles, sectionHeaderStyles, skeletonStyles } from './shared-styles.js';
import './sql-peek.js';
import './info-tip.js';

interface Cell {
    date: string;
    total: number;
    intensity: number; // 0..1
}

@customElement('calendar-heatmap')
export class CalendarHeatmap extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        chartTipStyles,
        sectionHeaderStyles,
        skeletonStyles,
        css`
            :host {
                display: block;
            }

            .badge {
                display: inline-flex;
                align-items: center;
                padding: 0.25rem 0.75rem;
                background: var(--accent);
                color: oklch(100% 0 0);
                border-radius: 999px;
                font-size: 0.75rem;
                font-weight: 600;
                font-family: var(--mono);
            }

            .skeleton-pill {
                border-radius: 999px;
                padding: 0.25rem 0.75rem;
                font-size: 0.75rem;
                font-weight: 600;
                font-family: var(--mono);
            }

            .hdr-right {
                display: flex;
                align-items: center;
                gap: 0.75rem;
            }

            .grid-wrap {
                overflow-x: auto;
                padding-block-end: 0.25rem;
            }

            .grid {
                display: grid;
                grid-template-rows: repeat(7, 14px);
                grid-auto-flow: column;
                grid-auto-columns: 14px;
                gap: 3px;
            }

            .cell {
                border-radius: 3px;
                background: color-mix(
                    in oklch,
                    var(--accent) calc(var(--v) * 90%),
                    color-mix(in oklch, var(--muted) 45%, var(--panel))
                );
                transition: scale 120ms ease;
            }

            .cell.empty {
                background: transparent;
            }

            @media (hover: hover) and (pointer: fine) {
                .cell:not(.empty):hover {
                    scale: 1.35;
                }
            }

            .heatmap-skeleton {
                block-size: 116px;
                display: flex;
                align-items: center;
            }

            .heatmap-skeleton .skeleton {
                inline-size: 100%;
                block-size: 100%;
                border-radius: var(--radius-sm);
            }
        `,
    ];

    private _onCellOver(e: PointerEvent): void {
        const cell = (e.target as HTMLElement).closest?.('.cell:not(.empty)') as HTMLElement | null;
        if (!cell) {
            this._hideTip();
            return;
        }
        this._showTip(e,
            `<span class="tip-strong">${cell.dataset.date}</span><br>` +
            `${Number(cell.dataset.total).toLocaleString()} total`);
    }

    private _onCellOut(): void {
        this._hideTip();
    }

    private _showTip(e: PointerEvent | MouseEvent, markup: string): void {
        const tip = this.renderRoot.querySelector<HTMLElement>('.chart-tip');
        if (!tip) return;
        tip.innerHTML = markup;
        tip.classList.add('visible');
        const rect = tip.getBoundingClientRect();
        const left = Math.min(Math.max(8, e.clientX + 14), window.innerWidth - rect.width - 8);
        const top = Math.max(8, e.clientY - rect.height - 14);
        tip.style.transform = `translate(${left}px, ${top}px)`;
    }

    private _hideTip(): void {
        this.renderRoot.querySelector('.chart-tip')?.classList.remove('visible');
    }

    private _buildCells(): { cells: (Cell | null)[]; weeks: number } {
        const data = timeSeries.get();
        if (data.length === 0) return { cells: [], weeks: 0 };

        const byDate = new Map(data.map(d => [d.date, d.total]));
        const max = Math.max(...data.map(d => d.total)) || 1;

        const first = new Date(`${data[0].date}T00:00:00Z`);
        const last = new Date(`${data[data.length - 1].date}T00:00:00Z`);

        // Leading pad aligns the first date to its weekday row (Sun = 0)
        const cells: (Cell | null)[] = Array.from({ length: first.getUTCDay() }, () => null);
        for (const cursor = new Date(first); cursor <= last; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
            const iso = cursor.toISOString().slice(0, 10);
            const total = byDate.get(iso) ?? 0;
            cells.push({ date: iso, total, intensity: total / max });
        }
        return { cells, weeks: Math.ceil(cells.length / 7) };
    }

    render(): TemplateResult {
        const loading = initialLoading.get();
        const { cells, weeks } = loading ? { cells: [], weeks: 0 } : this._buildCells();

        return html`
      <div class="section-header">
        <h2>Activity Calendar <info-tip text="Each cell is one day; color intensity is that day's share of the busiest day. The shading is pure CSS — the accent color token mixed by a per-cell custom property — so it follows the theme hue. Hover a cell for the exact total."></info-tip></h2>
        <div class="hdr-right">
          <sql-peek sql-key="daily"></sql-peek>
          ${loading
              ? html`<span class="skeleton skeleton-pill">00 weeks</span>`
              : html`<span class="badge">${weeks} weeks</span>`}
        </div>
      </div>
      <p class="section-desc">
        The same daily totals as an intensity map — darker cells were busier days.
        Hover any cell for its exact total.
      </p>
      ${loading
          ? html`<div class="heatmap-skeleton" aria-hidden="true"><span class="skeleton"></span></div>`
          : html`
            <div class="grid-wrap">
              <div
                class="grid"
                role="img"
                aria-label="Calendar heatmap of daily sales totals"
                @pointerover=${this._onCellOver}
                @pointermove=${this._onCellOver}
                @pointerout=${this._onCellOut}
              >
                ${cells.map(cell => cell === null
                    ? html`<span class="cell empty"></span>`
                    : html`<span
                        class="cell"
                        style="--v: ${cell.intensity.toFixed(3)}"
                        data-date=${cell.date}
                        data-total=${cell.total}
                      ></span>`)}
              </div>
            </div>`}
      <div class="chart-tip" aria-hidden="true"></div>
      ${nothing}
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'calendar-heatmap': CalendarHeatmap;
    }
}
