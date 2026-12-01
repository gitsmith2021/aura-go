'use client';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

type Toast = { id: number; text: string; tone: 'ok' | 'error' };
const Ctx = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => undefined);

/** Small floating confirmations ("Saved", errors). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const show = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, text, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3000);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" className="fixed bottom-lg right-lg z-[60] flex flex-col gap-xs">
        {items.map((x) => (
          <div key={x.id} className={`max-w-[24rem] rounded-md px-md py-sm text-body-strong shadow-raised ${x.tone === 'error' ? 'bg-status-error-bg text-status-error-fg' : 'bg-brand-purple-900 text-text-on-brand'}`}>
            {x.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
