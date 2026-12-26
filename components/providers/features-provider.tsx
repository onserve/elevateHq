// components/providers/features-provider.tsx
'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { FEATURES_OFF, type Features } from '@/lib/features';

const FeaturesContext = createContext<Features>(FEATURES_OFF);

interface Props {
  features: Features;
  children: ReactNode;
}

/** Makes the flags read by the (main) layout available to every Client Component below it. */
export function FeaturesProvider({ features, children }: Props) {
  return <FeaturesContext value={features}>{children}</FeaturesContext>;
}

/**
 * The feature flags for the signed-in user.
 * Outside a FeaturesProvider, every parked feature is off.
 */
export function useFeatures(): Features {
  return useContext(FeaturesContext);
}
