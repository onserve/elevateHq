import { notFound } from 'next/navigation';

/**
 * Catches signed-in URLs that match no other route, so that the not-found page renders
 * inside the app shell (an unmatched URL would otherwise skip the (main) layout).
 */
export default function UnknownPage() {
  notFound();
}
