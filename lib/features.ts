// lib/features.ts
// Shared by server and client code: the feature flags returned by GET /api/v1/features.

/**
 * Flags for features that are parked (hidden from users, nothing deleted).
 * Each one is `true` only when the backend says so.
 */
export interface Features {
  projects: boolean;
  tasks: boolean;
  /** The new statement, account and groups screens. Left out when off. */
  meaning?: boolean;
  /** The new Finance and Dashboard screens. Left out when off. */
  overview?: boolean;
}

export type FeatureName = keyof Features;

/** Used whenever the flags are unknown: every parked feature stays hidden. */
export const FEATURES_OFF: Features = Object.freeze({ projects: false, tasks: false });

/** Reads a GET /api/v1/features body. Anything other than a literal `true` counts as off. */
export function toFeatures(data: unknown): Features {
  const body = (data ?? {}) as Partial<Record<FeatureName, unknown>>;
  return {
    projects: body.projects === true,
    tasks: body.tasks === true,
    ...(body.meaning === true && { meaning: true }),
    ...(body.overview === true && { overview: true }),
  };
}
