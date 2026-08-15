// index.ts - App entry: component registrations + the query runner.
//
// Compare this against the previous lesson. The manual render pass, the
// repaint watcher, and every control handler are gone. Components register
// themselves when imported and subscribe to the store simply by reading it,
// so there is nothing left here but wiring.
import { startQueryRunner } from './state/query-runner.js';

import './components/db-status.js';
import './components/stat-card.js';
import './components/multi-select-dropdown.js';

startQueryRunner();
