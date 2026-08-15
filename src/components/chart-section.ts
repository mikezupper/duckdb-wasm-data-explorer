// components/chart-section.ts - D3 chart wrapper component
import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import * as d3 from 'd3';
import { chartData, initialLoading, stats, toggleFruit } from '../state/explorer.js';
import type { ChartDatum } from '../types.js';
import { baseStyles, chartTipStyles, sectionHeaderStyles, skeletonStyles } from './shared-styles.js';
import './sql-peek.js';
import './info-tip.js';

/** Placeholder bar heights (% of the plot) echoing the chart's final shape. */
const SKELETON_BARS = [62, 40, 76, 55, 32, 68, 47, 71];

interface Chart {
    update(data: ChartDatum[]): void;
}

@customElement('chart-section')
export class ChartSection extends SignalWatcher(LitElement) {
    static styles = [
        baseStyles,
        chartTipStyles,
        sectionHeaderStyles,
        skeletonStyles,
        css`
            :host {
                display: block;
            }

            .chart-skeleton {
                block-size: 350px;
                display: flex;
                align-items: flex-end;
                justify-content: space-between;
                gap: 4%;
                padding: 2.75rem;
            }

            .chart-skeleton .skeleton {
                flex: 1;
                border-radius: 4px 4px 0 0;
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

            figure {
                margin: 0;
                block-size: 350px;
            }

            svg {
                inline-size: 100%;
                block-size: 100%;
                font-size: 0.75rem;
            }

            svg rect {
                fill: var(--accent);
                transition: fill 150ms ease;
                /* Bars grow up from the baseline when first inserted */
                transform-box: fill-box;
                transform-origin: bottom center;
                animation: bar-in 600ms cubic-bezier(0.22, 1.3, 0.3, 1) backwards;
            }

            @supports (animation-delay: calc(sibling-index() * 1ms)) {
                svg rect {
                    animation-delay: calc((sibling-index() - 1) * 50ms);
                }
            }

            @keyframes bar-in {
                from { transform: scaleY(0); }
            }

            svg rect:hover {
                fill: var(--accent-2);
            }

            svg path, svg line {
                stroke: var(--muted);
                stroke-width: 1;
            }

            svg text {
                fill: var(--fg);
                font-weight: 500;
            }
        `,
    ];

    private _chart: Chart | null = null;
    private _renderedData: ChartDatum[] | null = null;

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

    firstUpdated(): void {
        // Initialize D3 chart once DOM is ready
        const container = this.renderRoot.querySelector<HTMLElement>('#chart');
        if (container) {
            this._chart = this._initChart(container);
        }
    }

    updated(): void {
        // Imperatively sync D3 with the store after each reactive update
        const data = chartData.get();
        if (this._chart && data !== this._renderedData) {
            this._renderedData = data;
            this._chart.update(data);
        }
    }

    private _initChart(container: HTMLElement): Chart {
        const width = 640, height = 360, margin = 44;
        const showTip = (e: PointerEvent | MouseEvent, markup: string) => this._showTip(e, markup);
        const hideTip = () => this._hideTip();

        const svg = d3.select(container)
            .append("svg")
            .attr("viewBox", `0 0 ${width} ${height}`)
            .attr("aria-label", "Bar chart of totals by item")
            .attr("role", "img");

        const x = d3.scaleBand<string>().range([margin, width - margin]).padding(0.2);
        const y = d3.scaleLinear().range([height - margin, margin]);

        const xAxis = svg.append("g").attr("transform", `translate(0,${height - margin})`);
        const yAxis = svg.append("g").attr("transform", `translate(${margin},0)`);

        function update(data: ChartDatum[]): void {
            if (!data || data.length === 0) {
                // Clear chart if no data
                svg.selectAll("rect").remove();
                return;
            }

            x.domain(data.map(d => d.item));
            y.domain([0, d3.max(data, d => d.amount) ?? 0]).nice();

            xAxis.call(d3.axisBottom(x));
            yAxis.call(d3.axisLeft(y));

            const bars = svg.selectAll<SVGRectElement, ChartDatum>("rect")
                .data(data, d => d.item);

            const merged = bars.join(
                enter => enter.append("rect")
                    .attr("x", d => x(d.item) ?? 0)
                    .attr("y", d => y(d.amount))
                    .attr("width", x.bandwidth())
                    .attr("height", d => y(0) - y(d.amount)),
                sel => sel.transition()
                    .duration(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400)
                    .attr("x", d => x(d.item) ?? 0)
                    .attr("y", d => y(d.amount))
                    .attr("width", x.bandwidth())
                    .attr("height", d => y(0) - y(d.amount))
                    .selection(),
                exit => exit.remove()
            );

            // Click-to-filter: clicking a bar toggles that item in the
            // selection; the whole app reacts through the signal store
            merged
                .style('cursor', 'pointer')
                .on('click', (_event, d) => toggleFruit(d.item))
                .on('pointermove', (event: PointerEvent, d) => showTip(event,
                    `<span class="tip-strong">${d.item}</span><br>` +
                    `${d.amount.toLocaleString()} total<br>click to filter`))
                .on('pointerleave', hideTip);
        }

        return { update };
    }

    render(): TemplateResult {
        // Read both signals here so SignalWatcher re-renders on either change;
        // updated() then syncs D3 with the fresh chartData.
        chartData.get();
        const { itemCount } = stats.get();
        const loading = initialLoading.get();

        return html`
      <div class="section-header">
        <h2>Sales by Item <info-tip text="Total sales per item under the current filters, aggregated by DuckDB. Click a bar to filter the entire dashboard to that item; click it again (or Reset filters) to clear."></info-tip></h2>
        <div class="hdr-right">
          <sql-peek sql-key="aggregate"></sql-peek>
          ${loading
              ? html`<span class="skeleton skeleton-pill">0 items</span>`
              : html`<span class="badge">${itemCount} items</span>`}
        </div>
      </div>
      <p class="section-desc">
        Item totals under the current filters. Click a bar to focus the whole
        dashboard on that item; click it again to release the filter.
      </p>
      <figure id="chart" ?hidden=${loading} aria-busy=${loading ? 'true' : 'false'}></figure>
      <div class="chart-tip" aria-hidden="true"></div>
      ${loading
          ? html`
            <div class="chart-skeleton" aria-hidden="true">
              ${SKELETON_BARS.map(h => html`<span class="skeleton" style="block-size: ${h}%"></span>`)}
            </div>`
          : nothing}
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'chart-section': ChartSection;
    }
}
