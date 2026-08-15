// index.ts - App entry: component registrations + the query runner.
//
// Compare this against the previous lesson. The manual render pass, the
// repaint watcher, and every control handler are gone. Components register
// themselves when imported and subscribe to the store simply by reading it,
// so there is nothing left here but wiring.
import { startQueryRunner } from './state/query-runner.js';
import { setDateRange, setFruitSelection } from './state/explorer.js';
import { DATE_MAX, DATE_MIN } from './config.js';

import './components/db-status.js';
import './components/data-table.js';
import './components/stat-card.js';
import './components/multi-select-dropdown.js';
import './components/page-size-select.js';
import './components/date-range-slider.js';
import './components/chart-section.js';
import './components/time-series-chart.js';
import './components/calendar-heatmap.js';
import './components/sql-console.js';
import './components/perf-panel.js';

startQueryRunner();

// The reset action lives in light DOM (revealed by :has([data-active]))
document.getElementById('reset-filters')?.addEventListener('click', () => {
    setDateRange(DATE_MIN, DATE_MAX);
    setFruitSelection([]);
});
