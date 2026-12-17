import { setupServer } from 'msw/node';
import { handlers } from './handlers';

/**
 * The mocked backend. Started for every test file in test/setup.ts; any
 * request without a matching handler fails the test.
 */
export const server = setupServer(...handlers);
