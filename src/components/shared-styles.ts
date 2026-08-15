// components/shared-styles.ts - Style fragments composed into each component's
// static styles. Shadow boundaries stop global selectors, so cross-cutting
// concerns (focus rings, reduced motion, scrollbars) ship with every component;
// design tokens still flow in as inherited custom properties.
import { css } from 'lit';

/** Focus rings, thin scrollbars, and the reduced-motion kill-switch. */
export const baseStyles = css`
    * {
        box-sizing: border-box;
        scrollbar-width: thin;
        scrollbar-color: var(--muted) transparent;
    }

    :focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }

    /* Springy press: pairs with a "scale 250ms var(--spring)" entry in each
       component button's transition list */
    button:not(:disabled):active {
        scale: 0.96;
    }

    @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
            animation-duration: 0.01ms !important;
            animation-delay: 0s !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
        }
    }
`;

/** Shimmering placeholder blocks shown while the first query is in flight.
    The reduced-motion kill-switch in baseStyles freezes the shimmer into a
    plain muted block. */
export const skeletonStyles = css`
    .skeleton {
        display: inline-block;
        border-radius: 4px;
        color: transparent;
        user-select: none;
        background: linear-gradient(
            90deg,
            var(--muted),
            color-mix(in oklch, var(--muted) 40%, var(--panel)),
            var(--muted)
        );
        background-size: 200% 100%;
        animation: skeleton-shimmer 1.4s ease-in-out infinite;
    }

    @keyframes skeleton-shimmer {
        from { background-position: 200% 0; }
        to { background-position: -200% 0; }
    }
`;

/** Pointer-following value readout used by the charts (aria-hidden — the
    underlying data is available via table/titles). */
export const chartTipStyles = css`
    .chart-tip {
        position: fixed;
        inset-block-start: 0;
        inset-inline-start: 0;
        z-index: 10;
        pointer-events: none;
        padding: 0.4rem 0.65rem;
        background: color-mix(in oklch, var(--panel) 90%, transparent);
        backdrop-filter: blur(12px) saturate(140%);
        border: 1px solid var(--muted);
        border-radius: var(--radius-sm);
        box-shadow: var(--shadow);
        font-family: var(--mono);
        font-size: 0.72rem;
        line-height: 1.55;
        white-space: nowrap;
        opacity: 0;
        transition: opacity 120ms ease;
    }

    .chart-tip.visible {
        opacity: 1;
    }

    .chart-tip .tip-strong {
        color: var(--accent);
        font-weight: 700;
    }
`;

export const visuallyHiddenStyles = css`
    .visually-hidden {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
`;

/** The header row shared by the chart and table panels. */
export const sectionHeaderStyles = css`
    h2 {
        margin: 0;
        font-weight: 700;
        line-height: 1.2;
        font-size: 1rem;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--fg);
        opacity: 0.7;
        text-wrap: balance;
    }

    .section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-block-end: 1.5rem;
        padding-block-end: 0.75rem;
        border-block-end: 1px solid var(--muted);
        flex-shrink: 0;
    }

    /* Visible one-line description under a panel heading */
    .section-header:has(+ .section-desc) {
        margin-block-end: 0.6rem;
    }

    .section-desc {
        margin: 0;
        margin-block-end: 1.25rem;
        font-size: 0.8rem;
        line-height: 1.55;
        color: var(--fg);
        opacity: 0.62;
        text-wrap: pretty;
        max-inline-size: 72ch;
    }

    /* Eyebrow accent bar in front of panel headings */
    .section-header h2 {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .section-header h2::before {
        content: '';
        inline-size: 4px;
        block-size: 1em;
        border-radius: 999px;
        background: linear-gradient(180deg, var(--accent), var(--accent-2));
    }
`;

/** Label/legend + stacked control group used by the sidebar filters. */
export const filterGroupStyles = css`
    label,
    legend {
        font-weight: 600;
        font-size: 0.875rem;
        color: var(--fg);
        opacity: 0.9;
        padding: 0;
    }

    fieldset {
        border: 0;
        margin: 0;
        padding: 0;
        min-inline-size: 0;
    }

    .filter-group {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    /* legend sits outside the fieldset's flex flow, so gap doesn't apply */
    .filter-group legend {
        margin: 0;
        margin-block-end: 0.5rem;
    }
`;
