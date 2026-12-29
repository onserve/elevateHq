import { describe, expect, it } from 'vitest';
import nextConfig from './next.config';

describe('redirects', () => {
  it('sends the old Documents URLs to Statements, and nothing else', async () => {
    await expect(nextConfig.redirects?.()).resolves.toEqual([
      { source: '/documents', destination: '/statements', permanent: true },
      { source: '/documents/:id', destination: '/statements/:id', permanent: true },
    ]);
  });
});
