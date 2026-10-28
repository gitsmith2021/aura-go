import { useCallback, useEffect, useState } from 'react';
import type { ApiResult } from '@aurago/shared';
import { env } from './env';
import { sb } from './supabase';
import { errorText } from '@/i18n/en';

/** Error with a server code (e.g. OUTLET_CLOSED); `message` is user-facing text. */
export class AppError extends Error {
  constructor(public code: string, message?: string, public details?: unknown) {
    super(errorText(code, message));
  }
}

const codeOf = (msg: string) => (/^[A-Z_]+$/.test(msg) ? msg : 'INTERNAL');

/** Call an Edge Function with the user's session. Throws AppError on `{ ok: false }`. */
export async function callFn<T>(name: string, body: unknown): Promise<T> {
  const { data: { session } } = await sb().auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${env.supabaseUrl}/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: env.supabaseAnonKey, Authorization: `Bearer ${session?.access_token ?? env.supabaseAnonKey}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AppError('NETWORK');
  }
  const json = (await res.json().catch(() => null)) as ApiResult<T> | null;
  if (!json) throw new AppError('INTERNAL');
  if (!json.ok) throw new AppError(json.error.code, json.error.message, json.error.details);
  return json.data;
}

/** Call a Postgres RPC. Business errors arrive as short codes in `message`. */
export async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(name, args);
  if (error) throw new AppError(codeOf(error.message), error.message);
  return data as T;
}

/** Unwrap a Supabase query result or throw. */
export function must<T>(res: { data: unknown; error: { message: string } | null }): T {
  if (res.error) throw new AppError(codeOf(res.error.message), res.error.message);
  return res.data as T;
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Load on mount / when deps change; `reload()` refetches, `refreshing` is true during a reload. */
export function useLoad<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    load()
      .then((data) => alive && setState({ data, loading: false }))
      .catch((e) => alive && setState((s) => ({ ...s, error: messageOf(e), loading: false })));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { ...state, reload };
}
