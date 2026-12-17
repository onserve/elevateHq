// lib/api/service/feature-service.ts
// Server only: imported by Server Components (layouts and pages), never by Client Components.
// Client Components read the flags with useFeatures() from components/providers/features-provider.

import 'server-only';
import { cache } from 'react';
import { notFound, unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { serverApi } from '@/lib/api/server-api-client';
import { FEATURES_OFF, toFeatures, type FeatureName, type Features } from '@/lib/features';

export type { FeatureName, Features };

/**
 * GET /api/v1/features for the signed-in user.
 *
 * Wrapped in React `cache`, so one server render makes at most one call, however many
 * layouts and pages ask. The (main) layout reads it once and hands it to FeaturesProvider;
 * layouts don't re-render on client-side navigation, so the shell keeps those flags for
 * the rest of the visit.
 *
 * If the request fails for any reason (backend down, timeout, error status, rejected
 * token), parked features are treated as off and the page still renders.
 *
 * That includes the redirect to `/` the API client throws on a 401: it is swallowed on
 * purpose. `/` sends signed-in users back to /dashboard, so letting it through from the
 * (main) layout would loop. Pages keep handling an expired session as before.
 */
export const getFeatures = cache(async (): Promise<Features> => {
  // The flags are per user, so only read them for a real request. Outside the try: during
  // the build this stops prerendering here (the API client would otherwise turn that signal
  // into an ordinary error, and the flags would be logged as failed).
  await connection();

  try {
    // No retries and a short timeout: the flags must never hold up the page.
    const response = await serverApi.get<unknown>('/features', { retries: 0, timeout: 5000 });
    return toFeatures(response.data);
  } catch (error) {
    // Let Next.js handle its own control flow (dynamic rendering bail-outs and the like),
    // except the 401 redirect explained above.
    if (!isRedirectError(error)) {
      unstable_rethrow(error);
    }
    console.warn(
      '[Features] Could not load feature flags; parked features stay off.',
      error instanceof Error ? error.message : error,
    );
    return FEATURES_OFF;
  }
});

/**
 * For routes of a parked feature: renders not-found when the feature is off.
 * Call it before any data fetching, so a parked route makes no API calls.
 */
export async function requireFeature(name: FeatureName): Promise<void> {
  const features = await getFeatures();
  if (!features[name]) {
    notFound();
  }
}
