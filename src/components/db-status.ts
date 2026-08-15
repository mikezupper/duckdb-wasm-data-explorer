// components/db-status.ts - Bootstraps DuckDB via @lit/task and shows a
// visible loading/error state while the rest of the UI is already painted.
// Seeding only happens when the OPFS database is empty; reloads restore.
import { LitElement, css, html, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { Task } from '@lit/task';
import { bootstrapDb, type BootstrapResult } from '../state/bootstrap.js';
import { SEED_ROWS } from '../config.js';
import { baseStyles } from './shared-styles.js';

@customElement('db-status')
export class DbStatus extends LitElement {
    static styles = [
        baseStyles,
        css`
            :host {
                display: block;
            }

            p {
                margin: 0;
                font-size: 0.8rem;
                font-family: var(--mono);
                color: var(--fg);
                opacity: 0.7;
            }

            .error {
                color: oklch(55% 0.19 25);
                opacity: 1;
            }
        `,
    ];

    private _init = new Task(this, {
        args: () => [] as const,
        task: bootstrapDb,
    });

    private _summary({ metrics, seeded }: BootstrapResult): string {
        if (!metrics.persistent) return 'In-memory database (no persistence)';
        return seeded
            ? `Seeded ${SEED_ROWS.toLocaleString()} rows → saved to OPFS`
            : `Restored ${metrics.existingRows.toLocaleString()} rows from OPFS`;
    }

    render(): TemplateResult {
        return this._init.render({
            pending: () => html`
                <p role="status">Loading DuckDB…</p>`,
            complete: (result) => html`
                <p role="status">${this._summary(result)}</p>`,
            error: (e) => html`
                <p class="error" role="alert">Database failed to initialize: ${String(e)}</p>`,
        }) as TemplateResult;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'db-status': DbStatus;
    }
}
