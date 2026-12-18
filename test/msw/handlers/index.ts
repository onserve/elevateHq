import { featureHandlers } from './features';
import { goalHandlers } from './goals';

/**
 * Default backend behaviour for every unit test.
 *
 * One file per feature in this folder (goals.ts, statements.ts, ...), each
 * exporting its handlers and fixtures; add the new list here. Override a
 * handler for one test with `server.use(...)`: it is reset after each test.
 */
export const handlers = [...featureHandlers, ...goalHandlers];

// Not here on purpose: projectHandlers (./projects) and taskHandlers (./tasks).
// Projects and Tasks are parked behind feature flags, so with a flag off a request
// to them must fail the test. Add them with server.use(...) where a flag is on.
