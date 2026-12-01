/** Delivery OTP entry (pure — unit tested). The code itself is only ever checked on the server. */
export const OTP_LENGTH = 4;

/** Next value after a keypad press. `key` is a digit or 'back'. */
export function pressKey(value: string, key: string): string {
  if (key === 'back') return value.slice(0, -1);
  if (!/^\d$/.test(key) || value.length >= OTP_LENGTH) return value;
  return value + key;
}

export const isComplete = (value: string) => new RegExp(`^\\d{${OTP_LENGTH}}$`).test(value);

/** `details.attemptsLeft` from the complete-delivery function, when present. */
export function attemptsLeft(details: unknown): number | null {
  const n = (details as { attemptsLeft?: unknown } | null | undefined)?.attemptsLeft;
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : null;
}
