'use client';
import { useEffect, useState } from 'react';

/**
 * Current time, re-rendering every `ms` (for countdowns).
 * Starts at 0 and reads the clock only after mount, so pages can be pre-rendered
 * (Next 16 refuses to prerender components that read the time during render).
 */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, ms);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [ms]);
  return now;
}
