/** English strings. Add `ta.ts` (Tamil) later with the same keys. Keep keys grouped by app/screen. */
export const en = {
  common: { appName: 'Aura Go', retry: 'Try again', cancel: 'Cancel', continue: 'Continue' },
  auth: {
    welcome: 'Welcome',
    mobileLabel: 'Mobile number',
    getOtp: 'Get OTP',
    verifyTitle: 'Verify number',
  },
  home: {
    tileMostOrdered: 'Most Ordered',
    tileUnder15: 'Under 15 Mins',
    tileChaats: 'Chaats & Drinks',
    feedNearYou: 'Near you',
    feedOpenNow: 'Open now',
  },
  rider: { online: 'Online', offline: 'Offline', acknowledge: 'Acknowledge' },
  merchant: { liveOrders: 'Live orders', addRider: 'Add rider' },
  dev: { setupOk: 'Stage 0 — app boots and reads shared tokens.' },
} as const;

export type Strings = typeof en;
