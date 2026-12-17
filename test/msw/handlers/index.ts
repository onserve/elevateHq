import { goalHandlers } from './goals';

/**
 * Default backend behaviour for every unit test.
 *
 * One file per feature in this folder (goals.ts, statements.ts, ...), each
 * exporting its handlers and fixtures; add the new list here. Override a
 * handler for one test with `server.use(...)`: it is reset after each test.
 */
export const handlers = [...goalHandlers];
