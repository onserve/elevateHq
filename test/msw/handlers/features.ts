import { http, HttpResponse } from 'msw/http';
import type { Features } from '@/lib/features';
import { apiUrl } from '../../api';
import { requireAuth } from '../responses';

/** The backend's defaults (`app.features.*` unset): every parked feature off. */
export const defaultFeatures: Features = { projects: false, tasks: false };

/**
 * GET /features answering with these flags. The backend returns them unwrapped
 * (`{ projects, tasks }`, no `{ code, message, data }` envelope).
 * Turn a flag on for one test: `server.use(featuresHandler({ projects: true, tasks: false }))`.
 */
export function featuresHandler(flags: Features = defaultFeatures) {
  return http.get(apiUrl('/features'), ({ request }) => {
    const denied = requireAuth(request);
    if (denied) return denied;
    return HttpResponse.json(flags);
  });
}

export const featureHandlers = [featuresHandler()];
