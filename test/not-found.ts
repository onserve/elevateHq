import {
  getAccessFallbackHTTPStatus,
  isHTTPAccessFallbackError,
} from 'next/dist/client/components/http-access-fallback/http-access-fallback';

/**
 * The HTTP status a Server Component or server function asked Next.js to render with
 * `notFound()` (404), `forbidden()` (403) or `unauthorized()` (401), or `null` if it
 * didn't throw one. Next.js throws a special error for these:
 *
 *   expect(await accessFallbackStatus(ProjectsPage(props))).toBe(404);
 */
export async function accessFallbackStatus(promise: Promise<unknown>): Promise<number | null> {
  try {
    await promise;
    return null;
  } catch (error) {
    if (isHTTPAccessFallbackError(error)) {
      return getAccessFallbackHTTPStatus(error);
    }
    throw error;
  }
}
