/**
 * Everything the rider app knows about the signed-in rider: profile (rider_home), the current job
 * (rider_current_job) and the Online switch. One place keeps the server state, the location service
 * and push registration in step.
 *
 * The job is refreshed from four directions, because any one of them can fail on a cheap phone:
 * Realtime, the push notification, the app coming to the foreground, and a 15 s poll while open.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { AppError, rpc } from './api';
import { clearTray, notificationsAllowed, onPush, registerPush, unregisterPush } from './notifications';
import { useSession } from './session';
import { sb } from './supabase';
import { locationAllowed, onForcedOffline, setTrackedOrder, startTracking, stopTracking } from './tracking';
import type { RiderHome, RiderJob } from './types';

/** `receivedAt` = local clock when the server answered (see ./countdown). */
export type Job = RiderJob & { receivedAt: number };
export type Notice = 'missedOffline' | 'jobGone' | null;

type RiderState = {
  loading: boolean;
  home: RiderHome | null;
  job: Job | null;
  /** The last refresh failed (no internet); `home` and `job` may be stale. */
  stale: boolean;
  notice: Notice;
  /** Location or notification permission is missing — the rider must open Phone setup. */
  needsSetup: boolean;
  refresh: () => Promise<void>;
  /** Returns 'setup' when permissions are missing. Throws AppError otherwise on failure. */
  setOnline: (online: boolean) => Promise<'ok' | 'setup'>;
  acknowledge: () => Promise<string>;
  /** Tell the provider the rider finished the job, so its disappearance is not reported as "cancelled". */
  jobFinished: () => void;
  dismissNotice: () => void;
  recheckSetup: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<RiderState | null>(null);
const POLL_MS = 15_000;

export function RiderProvider({ children }: { children: ReactNode }) {
  const { session, profile } = useSession();
  const uid = profile?.role === 'rider' ? session?.user.id ?? null : null;

  const [home, setHome] = useState<RiderHome | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [needsSetup, setNeedsSetup] = useState(false);

  // What we last knew, to tell "the server changed it" from "the rider did it".
  const last = useRef<{ online: boolean; ackedOrder: string | null }>({ online: false, ackedOrder: null });
  const expected = useRef<{ offline: boolean; jobDone: string | null }>({ offline: false, jobDone: null });
  const inFlight = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async () => {
    if (!uid) return;
    inFlight.current ??= (async () => {
      try {
        const [h, j] = await Promise.all([rpc<RiderHome | null>('rider_home'), rpc<RiderJob | null>('rider_current_job')]);
        const nextJob = j ? { ...j, receivedAt: Date.now() } : null;
        const acked = nextJob?.assignmentStatus === 'acknowledged' ? nextJob.order.id : null;

        if (last.current.online && h && !h.isOnline && !expected.current.offline) setNotice('missedOffline');
        if (last.current.ackedOrder && last.current.ackedOrder !== acked && expected.current.jobDone !== last.current.ackedOrder) setNotice('jobGone');
        last.current = { online: !!h?.isOnline, ackedOrder: acked };
        expected.current = { offline: false, jobDone: null };

        setHome(h); setJob(nextJob); setStale(false);
      } catch {
        setStale(true);
      } finally {
        setLoading(false);
        inFlight.current = null;
      }
    })();
    return inFlight.current;
  }, [uid]);

  // Signed in / out: reset during render (not in an effect), then load the new rider.
  const [prevUid, setPrevUid] = useState(uid);
  if (prevUid !== uid) {
    setPrevUid(uid);
    setHome(null); setJob(null); setNotice(null); setStale(false); setLoading(!!uid);
  }
  useEffect(() => {
    last.current = { online: false, ackedOrder: null };
    if (uid) void refresh();
  }, [uid, refresh]);

  // Realtime, push, foreground, poll → refresh
  useEffect(() => {
    if (!uid) return;
    const client = sb();
    const bump = () => { void refresh(); };
    // `rider:{id}` is a private channel: only this rider may join.
    let ch: ReturnType<typeof client.channel> | null = null;
    let gone = false;
    void client.realtime.setAuth().then(() => {
      if (gone) return;
      ch = client.channel(`rider:${uid}`, { config: { private: true } })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_assignments', filter: `rider_id=eq.${uid}` }, bump)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `rider_id=eq.${uid}` }, bump)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'riders', filter: `id=eq.${uid}` }, bump)
        .subscribe();
    });
    const offPush = onPush(bump);
    onForcedOffline(bump);
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') bump(); });
    const poll = setInterval(() => { if (AppState.currentState === 'active') bump(); }, POLL_MS);
    return () => { gone = true; if (ch) void client.removeChannel(ch); offPush(); onForcedOffline(null); app.remove(); clearInterval(poll); };
  }, [uid, refresh]);

  // Keep the location service in step with the server: running while online, tuned to the job.
  const online = !!home?.isOnline && home.status === 'active' && home.isActive;
  const ackedOrder = job?.assignmentStatus === 'acknowledged' ? job.order.id : null;
  useEffect(() => {
    if (!uid) { void stopTracking(); return; }
    if (!home) return;                                   // unknown yet (or offline network): leave the service as it is
    let cancelled = false;
    (async () => {
      if (!online && !ackedOrder) { await stopTracking(); return; }
      const perms = await locationAllowed();
      if (cancelled) return;
      if (!perms.foreground) { setNeedsSetup(true); return; }
      try {
        await setTrackedOrder(ackedOrder);
        await startTracking(ackedOrder ? 'job' : 'idle');
        setNeedsSetup(!(await notificationsAllowed()));
      } catch {
        setNeedsSetup(true);
      }
    })();
    return () => { cancelled = true; };
  }, [uid, home, online, ackedOrder]);

  // Push token: once per sign-in while online (tokens can rotate).
  const pushDone = useRef<string | null>(null);
  useEffect(() => {
    if (!uid || !online || pushDone.current === uid) return;
    pushDone.current = uid;
    void registerPush();
  }, [uid, online]);

  // Stable identity: screens call it whenever they regain focus.
  const recheckSetup = useCallback(async () => {
    const [loc, notif] = await Promise.all([locationAllowed(), notificationsAllowed()]);
    setNeedsSetup(!loc.foreground || !notif);
    await refresh();
  }, [refresh]);

  const value = useMemo<RiderState>(() => ({
    loading, home, job, stale, notice, needsSetup, refresh, recheckSetup,
    setOnline: async (next) => {
      if (next) {
        const [loc, notif] = await Promise.all([locationAllowed(), notificationsAllowed()]);
        if (!loc.foreground || !notif) { setNeedsSetup(true); return 'setup'; }
      } else {
        if (job) throw new AppError('TRANSITION_NOT_ALLOWED');
        expected.current.offline = true;
      }
      await rpc('set_rider_online', { p_online: next });
      if (next) setNotice(null);
      await refresh();
      return 'ok';
    },
    acknowledge: async () => {
      if (!job) throw new AppError('ASSIGNMENT_NOT_FOUND');
      const res = await rpc<{ ok: boolean; orderId: string }>('acknowledge_assignment', { p_assignment: job.assignmentId });
      clearTray();
      await refresh();
      return res.orderId;
    },
    jobFinished: () => { expected.current.jobDone = last.current.ackedOrder; },
    dismissNotice: () => setNotice(null),
    signOut: async () => {
      if (job) throw new AppError('TRANSITION_NOT_ALLOWED');
      expected.current.offline = true;
      if (home?.isOnline) await rpc('set_rider_online', { p_online: false }).catch(() => undefined);
      await unregisterPush();
      await stopTracking();
      pushDone.current = null;
      await sb().auth.signOut();
    },
  }), [loading, home, job, stale, notice, needsSetup, refresh, recheckSetup]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRider(): RiderState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRider outside RiderProvider');
  return v;
}
