// components/time-series-chart.ts - Daily sales totals as a D3 area + line
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { SignalWatcher } from '@lit-labs/signals';
import * as d3 from 'd3';
import { initialLoading, timeSeries } from '../state/explorer.js';
import type { DailyDatum } from '../types.js';
import { baseStyles, chartTipStyles, sectionHeaderStyles, skeletonStyles } from './shared-styles.js';
import './sql-peek.js';
import './info-tip.js';

interface Chart {
    update(data: DailyDatum[]): void;
}

@customElement('time-series-chart')
export class TimeSeriesChart extends SignalWatcher(LitElement) {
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

            figure {
                margin: 0;
                block-size: 220px;
            }

            .chart-skeleton {
                block-size: 220px;
                display: flex;
                align-items: center;
            }

            .chart-skeleton .skeleton {
                inline-size: 100%;
                block-size: 60%;
                border-radius: var(--radius-sm);
            }

            svg {
                inline-size: 100%;
                block-size: 100%;
                font-size: 0.7rem;
            }

            svg .ts-line {
                fill: none;
                stroke: var(--accent);
                stroke-width: 2;
                stroke-linejoin: round;
            }

            svg .ts-area {
                fill: url(#ts-gradient);
            }

            /* 7-day moving average — a SQL window function, not JS math */
            svg .ts-ma {
                fill: none;
                stroke: var(--accent-2);
                stroke-width: 2;
                stroke-dasharray: 6 4;
                stroke-linejoin: round;
            }

            .hdr-right {
                display: flex;
                align-items: center;
                gap: 0.75rem;
                flex-wrap: wrap;
            }

            .ts-legend {
                display: flex;
                gap: 0.75rem;
                font-size: 0.7rem;
                opacity: 0.75;
            }

            .ts-legend .sw {
                display: inline-block;
                inline-size: 14px;
                border-block-start: 2px solid var(--accent);
                vertical-align: middle;
                margin-inline-end: 0.3rem;
            }

            .ts-legend .sw.dash {
                border-block-start-style: dashed;
                border-color: var(--accent-2);
            }

            svg .stop-top { stop-color: var(--accent); stop-opacity: 0.35; }
            svg .stop-bottom { stop-color: var(--accent); stop-opacity: 0; }

            svg path.domain, svg .tick line {
                stroke: var(--muted);
                stroke-width: 1;
            }

            svg .tick text {
                fill: var(--fg);
                font-weight: 500;
            }

            svg .focus-line {
                stroke: var(--muted);
                stroke-dasharray: 3 3;
            }

            svg .focus-dot {
                fill: var(--accent);
                stroke: var(--panel);
                stroke-width: 2;
            }
        `,
    ];

    private _chart: Chart | null = null;
    private _renderedData: DailyDatum[] | null = null;

    firstUpdated(): void {
        const container = this.renderRoot.querySelector<HTMLElement>('#ts-chart');
        if (container) {
            this._chart = this._initChart(container);
        }
    }

    updated(): void {
        const data = timeSeries.get();
        if (this._chart && data !== this._renderedData) {
            this._renderedData = data;
            this._chart.update(data);
        }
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

    private _initChart(container: HTMLElement): Chart {
        const width = 960, height = 220;
        const margin = { top: 12, right: 12, bottom: 26, left: 48 };

        const svg = d3.select(container)
            .append('svg')
            .attr('viewBox', `0 0 ${width} ${height}`)
            .attr('role', 'img')
            .attr('aria-label', 'Daily sales totals over the selected date range');

        const defs = svg.append('defs');
        const gradient = defs.append('linearGradient')
            .attr('id', 'ts-gradient')
            .attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 1);
        gradient.append('stop').attr('offset', '0%').attr('class', 'stop-top');
        gradient.append('stop').attr('offset', '100%').attr('class', 'stop-bottom');

        const x = d3.scaleUtc().range([margin.left, width - margin.right]);
        const y = d3.scaleLinear().range([height - margin.bottom, margin.top]);

        const xAxis = svg.append('g').attr('transform', `translate(0,${height - margin.bottom})`);
        const yAxis = svg.append('g').attr('transform', `translate(${margin.left},0)`);

        const areaPath = svg.append('path').attr('class', 'ts-area');
        const linePath = svg.append('path').attr('class', 'ts-line');
        const maPath = svg.append('path').attr('class', 'ts-ma');

        const parse = (d: DailyDatum): Date => new Date(`${d.date}T00:00:00Z`);

        // Hover crosshair: nearest-date lookup + pointer-following readout
        let current: DailyDatum[] = [];
        const bisect = d3.bisector((d: DailyDatum) => parse(d).getTime()).center;
        const focus = svg.append('g').style('display', 'none');
        const focusLine = focus.append('line').attr('class', 'focus-line');
        const focusDot = focus.append('circle').attr('class', 'focus-dot').attr('r', 4);

        svg.append('rect')
            .attr('x', margin.left)
            .attr('y', margin.top)
            .attr('width', width - margin.left - margin.right)
            .attr('height', height - margin.top - margin.bottom)
            .attr('fill', 'transparent')
            .on('pointermove', (event: PointerEvent) => {
                if (current.length === 0) return;
                const [mx] = d3.pointer(event);
                const idx = bisect(current, x.invert(mx).getTime());
                const d = current[Math.max(0, Math.min(idx, current.length - 1))];
                const cx = x(parse(d));
                focus.style('display', null);
                focusLine.attr('x1', cx).attr('x2', cx)
                    .attr('y1', margin.top).attr('y2', height - margin.bottom);
                focusDot.attr('cx', cx).attr('cy', y(d.total));
                this._showTip(event,
                    `<span class="tip-strong">${d.date}</span><br>` +
                    `total ${d.total.toLocaleString()}<br>` +
                    `7-day avg ${Math.round(d.ma7).toLocaleString()}`);
            })
            .on('pointerleave', () => {
                focus.style('display', 'none');
                this._hideTip();
            });

        function update(data: DailyDatum[]): void {
            current = data ?? [];
            if (!data || data.length === 0) {
                areaPath.attr('d', null);
                linePath.attr('d', null);
                maPath.attr('d', null);
                return;
            }

            x.domain(d3.extent(data, parse) as [Date, Date]);
            y.domain([0, d3.max(data, d => d.total) ?? 0]).nice();

            xAxis.call(d3.axisBottom(x).ticks(6).tickSizeOuter(0));
            yAxis.call(d3.axisLeft(y).ticks(5));

            const area = d3.area<DailyDatum>()
                .x(d => x(parse(d)))
                .y0(y(0))
                .y1(d => y(d.total))
                .curve(d3.curveMonotoneX);

            const line = d3.line<DailyDatum>()
                .x(d => x(parse(d)))
                .y(d => y(d.total))
                .curve(d3.curveMonotoneX);

            const maLine = d3.line<DailyDatum>()
                .x(d => x(parse(d)))
                .y(d => y(d.ma7))
                .curve(d3.curveMonotoneX);

            areaPath.datum(data).attr('d', area);
            linePath.datum(data).attr('d', line);
            maPath.datum(data).attr('d', maLine);
        }

        return { update };
    }

    render(): TemplateResult {
        const data = timeSeries.get();
        const loading = initialLoading.get();

        return html`
      <div class="section-header">
        <h2>Daily Sales <info-tip text="SUM(amount) per day over the selected range. The dashed line is a 7-day moving average computed by a SQL window function inside DuckDB — press </> to see the exact query. Hover the chart for daily values."></info-tip></h2>
        <div class="hdr-right">
          <span class="ts-legend" aria-hidden="true">
            <span><i class="sw"></i>Daily</span>
            <span><i class="sw dash"></i>7-day avg</span>
          </span>
          <sql-peek sql-key="daily"></sql-peek>
          ${loading
              ? html`<span class="skeleton skeleton-pill">00 days</span>`
              : html`<span class="badge">${data.length} days</span>`}
        </div>
      </div>
      <p class="section-desc">
        Sales totals per day across the selected range. The dashed line is a 7-day
        moving average calculated by a SQL window function — hover for exact values.
      </p>
      <figure id="ts-chart" ?hidden=${loading}></figure>
      ${loading
          ? html`<div class="chart-skeleton" aria-hidden="true"><span class="skeleton"></span></div>`
          : ''}
      <div class="chart-tip" aria-hidden="true"></div>
    `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'time-series-chart': TimeSeriesChart;
    }
}
