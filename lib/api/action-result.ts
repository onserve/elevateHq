import { ApiError } from '@/lib/api/server-api-client';
import type { Schema } from '@/lib/api/types';

/** "Request validation failed" says nothing: the fields say what is wrong. */
function refusal(error: ApiError) {
  const fields = (error.details as Schema<'ApiError'> | undefined)?.fieldErrors ?? [];
  if (!fields.length) return error.message;
  return fields.map((f) => `${f.field}: ${f.message}`).join('; ');
}

/** Returned, not thrown: a server action's thrown error loses its message. */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; status: number; message?: string };

export async function attempt<T>(request: () => Promise<{ data?: T }>): Promise<ActionResult<T>> {
  try {
    const response = await request();
    return { ok: true, data: response.data as T };
  } catch (error) {
    if (error instanceof ApiError) {
      // No message when the backend could not be reached: the screen uses its own words.
      return { ok: false, status: error.status, message: error.status === 0 ? undefined : refusal(error) };
    }
    throw error;
  }
}
