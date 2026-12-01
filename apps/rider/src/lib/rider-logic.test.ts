import { describe, expect, it } from 'vitest';
import { fractionLeft, secondsLeft, windowSeconds } from './countdown';
import { canPickUp, deliveryPath, itemCount, stepOf } from './job';
import { googleNavUrl, mapsWebUrl, telUrl } from './links';
import { attemptsLeft, isComplete, pressKey } from './otp';
import { guideFor } from './phone';
import { applied, freshState, isValidFix, plan, type Fix } from './tracker';

describe('acknowledge countdown', () => {
  const job = { ackDeadline: '2026-11-14T10:01:00Z', serverTime: '2026-11-14T10:00:10Z', receivedAt: 1_000_000 };

  it('counts from the server clock, not the phone clock', () => {
    expect(secondsLeft(job, 1_000_000)).toBe(50);            // just received: 50 s left on the server
    expect(secondsLeft(job, 1_000_000 + 20_000)).toBe(30);   // 20 s later on the phone
  });
  it('is not fooled by a phone whose clock is hours off', () => {
    const wrongClock = { ...job, receivedAt: 9_999_999_999_999 };
    expect(secondsLeft(wrongClock, 9_999_999_999_999 + 5_000)).toBe(45);
  });
  it('stops at zero and never goes up if the phone clock jumps back', () => {
    expect(secondsLeft(job, 1_000_000 + 120_000)).toBe(0);
    expect(secondsLeft(job, 1_000_000 - 60_000)).toBe(50);
  });
  it('treats unreadable dates as expired', () => {
    expect(secondsLeft({ ...job, ackDeadline: 'nope' }, 1_000_000)).toBe(0);
  });
  it('knows the window length (admin setting) and the ring fraction', () => {
    expect(windowSeconds('2026-11-14T10:00:00Z', '2026-11-14T10:01:30Z')).toBe(90);
    expect(windowSeconds('bad', 'worse')).toBe(60);
    expect(fractionLeft(30, 60)).toBe(0.5);
    expect(fractionLeft(90, 60)).toBe(1);
    expect(fractionLeft(5, 0)).toBe(0);
  });
});

describe('location service plan', () => {
  const t0 = 10_000_000;
  const fix = (at: number): Fix => ({ lat: 13.085, lng: 80.2101, at });

  it('idle: only a heartbeat, once a minute, never a broadcast', () => {
    let s = freshState();
    const first = plan(t0, s, false, fix(t0));
    expect(first).toEqual({ broadcast: false, db: 'heartbeat' });
    s = applied(t0, s, first);
    expect(plan(t0 + 30_000, s, false, fix(t0 + 30_000)).db).toBeNull();
    expect(plan(t0 + 60_000, s, false, null).db).toBe('heartbeat');       // works without GPS too
  });

  it('on an order: broadcast about every 5 s, database at most every 30 s', () => {
    let s = freshState();
    let broadcasts = 0, writes = 0;
    for (let ms = 0; ms <= 60_000; ms += 5_000) {
      const p = plan(t0 + ms, s, true, fix(t0 + ms));
      if (p.broadcast) broadcasts++;
      if (p.db) { writes++; expect(p.db).toBe('location'); }
      s = applied(t0 + ms, s, p);
    }
    expect(broadcasts).toBe(13);   // every 5 s tick for a minute
    expect(writes).toBe(3);        // 0 s, 30 s, 60 s
  });

  it('does not broadcast faster than every ~5 s even when GPS fires every second', () => {
    let s = freshState(), broadcasts = 0;
    for (let ms = 0; ms < 20_000; ms += 1_000) {
      const p = plan(t0 + ms, s, true, fix(t0 + ms));
      if (p.broadcast) broadcasts++;
      s = applied(t0 + ms, s, p);
    }
    expect(broadcasts).toBe(4);
  });

  it('never sends a stale fix; falls back to a heartbeat so the rider stays assignable', () => {
    const old = fix(t0 - 60_000);
    expect(plan(t0, freshState(), true, old)).toEqual({ broadcast: false, db: 'heartbeat' });
    expect(plan(t0, freshState(), true, null)).toEqual({ broadcast: false, db: 'heartbeat' });
  });

  it('rejects impossible coordinates', () => {
    expect(isValidFix(13.08, 80.21)).toBe(true);
    expect(isValidFix(0, 0)).toBe(false);
    expect(isValidFix(91, 80)).toBe(false);
    expect(isValidFix(Number.NaN, 80)).toBe(false);
    expect(isValidFix('13', 80)).toBe(false);
  });
});

describe('links', () => {
  it('builds a Google Maps two-wheeler navigation link and a web fallback', () => {
    expect(googleNavUrl({ lat: 13.085, lng: 80.2101 })).toBe('google.navigation:q=13.085000,80.210100&mode=l');
    expect(mapsWebUrl({ lat: 13.085, lng: 80.2101 }))
      .toBe('https://www.google.com/maps/dir/?api=1&destination=13.085000,80.210100&travelmode=two-wheeler');
  });
  it('builds dial links from the formats stored in the database', () => {
    expect(telUrl('919000000021')).toBe('tel:+919000000021');
    expect(telUrl('+91 98765 43210')).toBe('tel:+919876543210');
    expect(telUrl('98765 43210')).toBe('tel:+919876543210');
    expect(telUrl('914400000001')).toBe('tel:+914400000001');
    expect(telUrl('')).toBeNull();
    expect(telUrl(null)).toBeNull();
    expect(telUrl('12345')).toBeNull();
  });
});

describe('delivery OTP entry', () => {
  it('accepts four digits, then ignores more', () => {
    let v = '';
    for (const k of ['4', '8', '2', '1', '9']) v = pressKey(v, k);
    expect(v).toBe('4821');
    expect(isComplete(v)).toBe(true);
  });
  it('backspace removes one digit; other keys do nothing', () => {
    expect(pressKey('48', 'back')).toBe('4');
    expect(pressKey('', 'back')).toBe('');
    expect(pressKey('4', 'x')).toBe('4');
    expect(isComplete('482')).toBe(false);
  });
  it('reads attempts left from the server error (0 means locked)', () => {
    expect(attemptsLeft({ attemptsLeft: 3 })).toBe(3);
    expect(attemptsLeft({ attemptsLeft: -1 })).toBe(0);
    expect(attemptsLeft(undefined)).toBeNull();
    expect(attemptsLeft({ attemptsLeft: 'x' })).toBeNull();
  });
});

describe('delivery step', () => {
  it('stays on pickup until the order is picked up, then moves to drop', () => {
    expect(stepOf('accepted')).toBe('pickup');
    expect(stepOf('preparing')).toBe('pickup');
    expect(stepOf('ready')).toBe('pickup');
    expect(stepOf('picked_up')).toBe('drop');
    expect(deliveryPath('o1', 'ready')).toBe('/delivery/o1/pickup');
    expect(deliveryPath('o1', 'picked_up')).toBe('/delivery/o1/drop');
  });
  it('allows "Mark picked up" only when the restaurant marked the order ready', () => {
    expect(canPickUp('ready')).toBe(true);
    expect(canPickUp('preparing')).toBe(false);
    expect(canPickUp('accepted')).toBe(false);
  });
  it('counts items by quantity', () => {
    expect(itemCount([{ qty: 2 }, { qty: 1 }])).toBe(3);
    expect(itemCount([])).toBe(0);
  });
});

describe('battery guide', () => {
  it('matches the phone maker, including sub-brands', () => {
    expect(guideFor('Xiaomi')).toBe('xiaomi');
    expect(guideFor('Redmi')).toBe('xiaomi');
    expect(guideFor('POCO')).toBe('xiaomi');
    expect(guideFor('OPPO')).toBe('oppo');
    expect(guideFor('realme')).toBe('oppo');
    expect(guideFor('OnePlus')).toBe('oppo');
    expect(guideFor('vivo')).toBe('vivo');
    expect(guideFor('iQOO')).toBe('vivo');
    expect(guideFor('samsung')).toBe('other');
    expect(guideFor(null)).toBe('other');
  });
});
