import { HttpHandler } from 'msw';
import { describe, expect, it } from 'vitest';
import spec from '@/lib/api/openapi.json';
import { TEST_API_BASE_URL } from '../../api';
import { handlers } from './index';
import { goalHandlers } from './goals';

/** `/api/v1/goals/{id}` and `/api/v1/goals/:goalId` both become `/api/v1/goals/{}`. */
function normalise(path: string): string {
  return path.replace(/\{[^}]+\}|:[^/]+/g, '{}');
}

const described = new Set(
  Object.entries(spec.paths).flatMap(([path, operations]) =>
    Object.keys(operations).map((method) => `${method.toUpperCase()} ${normalise(path)}`),
  ),
);

const apiPath = new URL(TEST_API_BASE_URL).pathname;

function mockedEndpoints(list: unknown[]): string[] {
  return list
    .filter((handler): handler is HttpHandler => handler instanceof HttpHandler)
    .map(({ info }) => {
      const url = String(info.path);
      return `${String(info.method)} ${normalise(apiPath + url.slice(TEST_API_BASE_URL.length))}`;
    });
}

describe('the mocked backend', () => {
  it('only mocks endpoints that exist in the API description (lib/api/openapi.json)', () => {
    const endpoints = mockedEndpoints(handlers);

    expect(endpoints.length).toBeGreaterThan(0);
    expect(endpoints.filter((endpoint) => !described.has(endpoint))).toEqual([]);
  });

  it('mocks every goal endpoint, as the worked example of the contract pipeline', () => {
    const goalEndpoints = [...described].filter((endpoint) => endpoint.includes('/api/v1/goals'));

    expect(new Set(mockedEndpoints(goalHandlers))).toEqual(new Set(goalEndpoints));
  });
});
