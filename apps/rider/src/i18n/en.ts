import { strings } from '@aurago/shared';

const s = strings();

/** Rider app strings. Keep every visible string here — Tamil is next (add `ta.ts` with the same keys). */
export const t = {
  common: {
    ...s.common, appName: 'Aura Go Rider', call: 'Call', navigate: 'Navigate', close: 'Close', done: 'Done', back: 'Back',
    loading: 'Loading…', refresh: 'Refresh', ok: 'OK', notNow: 'Not now', openSettings: 'Open settings',
  },
  auth: {
    tagline: 'Deliveries for your restaurant.',
    welcome: 'Rider login', subtitle: 'Use the mobile number your restaurant registered for you.',
    mobileLabel: 'Mobile number', getOtp: 'Get OTP',
    verifyTitle: 'Verify number', sentTo: (p: string) => `Enter the 6-digit code sent to ${p}`,
    verify: 'Verify', resendIn: (sec: number) => `Resend code in ${sec}s`, resend: 'Resend code',
    invalidPhone: 'Enter a valid 10-digit mobile number', invalidOtp: 'That code is not right. Please try again.',
    notRegistered: 'This number is not registered as a rider. Ask your restaurant to add you.',
    wrongApp: 'This number is not a rider account. Please use the right Aura Go app.',
    notActiveTitle: 'Your account is not active yet',
    notActive: 'Your restaurant has to finish your registration and activate you. Check again after they confirm.',
    suspended: 'Your account is suspended. Please speak to your restaurant.',
    suspendedTitle: 'Account suspended',
    profileFailed: 'Could not load your account. Check your internet and open the app again.',
    checkAgain: 'Check again',
    signOut: 'Log out',
  },
  home: {
    greeting: (name: string) => `Hello, ${name}`,
    online: s.rider.online, offline: s.rider.offline,
    onlineHelp: 'You will get delivery alerts', offlineHelp: 'Go online to get deliveries',
    switchLabel: 'Online or offline',
    waitingTitle: 'Waiting for orders', waitingBody: 'Keep your phone with you. You will hear the alert.',
    offlineTitle: 'You are offline', offlineBody: 'Switch to Online when you are ready to deliver.',
    branches: 'Your branches', noBranches: 'No branch yet — ask your restaurant.',
    today: 'Today', deliveries: 'Deliveries', branchCount: 'Branches',
    recent: 'Recent deliveries', noRecent: 'No deliveries yet',
    current: 'Current delivery', continue: 'Continue delivery',
    setupNeeded: 'Finish phone setup', setupNeededBody: 'Allow location and notifications so you do not miss orders.',
    setupOpen: 'Set up now',
    missedOffline: 'You were set offline because you missed an order.',
    goOnline: 'Go online',
    jobGone: 'That delivery was cancelled or given to another rider.',
    busyOffline: 'Finish your current delivery before going offline.',
    noInternet: 'No internet. Showing the last known state.',
  },
  alert: {
    overline: 'New delivery assigned', seconds: 'seconds', pickup: 'Pickup', drop: 'Drop',
    order: (no: number) => `Order #${no}`, items: (n: number) => `${n} item${n === 1 ? '' : 's'}`,
    away: (d: string) => `${d} from the branch`,
    prepaid: 'Prepaid — no cash to collect',
    acknowledge: s.rider.acknowledge, acknowledging: 'Confirming…',
    cantTake: 'Can’t take it? Call your branch manager.',
    expired: s.errors.ASSIGNMENT_EXPIRED,
  },
  delivery: {
    steps: ['Pickup', 'Drop', 'OTP'],
    pickupTitle: 'Pickup', dropTitle: 'Drop', otpTitle: 'Delivery OTP',
    branch: 'Branch', itemsTitle: 'Items',
    matchBag: (no: number) => `Match #${no} on the bag before you leave.`,
    notReady: 'The restaurant is still preparing this order.', ready: 'The order is ready. Collect it now.',
    markPickedUp: 'Mark picked up',
    customer: 'Customer', landmark: 'Landmark',
    prepaid: 'Prepaid · no cash to collect',
    mapSoon: 'Map preview comes later. Use Navigate for directions.',
    arrived: 'Arrived — enter OTP',
    otpHint: 'Ask the customer for the 4-digit code shown in their app.',
    otpCallHint: 'Customer not at the door? Call them — they can read the code to you.',
    complete: 'Complete delivery', delivered: 'Delivered!',
    wrongCode: (left: number | null) => (left == null ? 'Wrong code. Check with the customer.' : `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.`),
    locked: 'Too many wrong codes. Call your branch — they can unlock it.',
    callBranch: 'Call branch', callCustomer: 'Call customer',
    digit: (d: string) => `Digit ${d}`, backspace: 'Delete last digit',
    noMapsApp: 'Could not open maps on this phone.', noPhone: 'No phone number available.',
    backHome: 'Back to Home', stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
  },
  history: { title: 'History', empty: 'Your completed deliveries will show here.', pickedUp: 'Picked up', delivered: 'Delivered' },
  profile: {
    title: 'Profile', phone: 'Mobile', vehicle: 'Vehicle', restaurant: 'Restaurant', branches: 'Branches', account: 'Account status',
    setup: 'Phone setup', setupHelp: 'Location, notifications and battery settings', version: 'Version',
    signOut: 'Log out', signOutBusy: 'Finish your current delivery before logging out.',
  },
  setup: {
    title: 'Phone setup',
    intro: 'Do these once so the app keeps working in your pocket and you never miss an order.',
    allow: 'Allow', allowed: 'Done', markDone: 'I have done this',
    location: 'Location', locationBody: 'Needed to share your position with the customer during a delivery.',
    background: 'Location: “Allow all the time”', backgroundBody: 'On the next screen choose “Allow all the time”, so tracking continues when the screen is off.',
    notifications: 'Notifications', notificationsBody: 'Needed for the new-delivery alert sound.',
    battery: 'Battery: don’t optimise Aura Go Rider',
    batteryBody: 'Low-cost phones close apps to save battery. Turn that off for Aura Go Rider:',
    testSound: 'Play test alert', stopSound: 'Stop',
    testSoundBody: 'Check that you can hear the alert at your normal volume.',
    yourPhone: 'Your phone', otherPhones: 'Other phones', showOther: 'Show steps for other phones', hideOther: 'Hide other phones',
    needsLocationFirst: 'Allow location first.',
    denied: 'Permission was refused. Open settings and allow it there.',
    guides: {
      xiaomi: {
        name: 'Xiaomi · Redmi · POCO',
        steps: ['Settings → Apps → Manage apps → Aura Go Rider', 'Turn on “Autostart”', 'Battery saver → choose “No restrictions”',
          'Open Recent apps, long-press Aura Go Rider and tap the lock icon'],
      },
      oppo: {
        name: 'Oppo · Realme · OnePlus',
        steps: ['Settings → Apps → App management → Aura Go Rider', 'Battery usage → turn on “Allow background activity” and “Allow auto launch”',
          'Open Recent apps, tap ⋮ on Aura Go Rider and choose “Lock”'],
      },
      vivo: {
        name: 'Vivo · iQOO',
        steps: ['Settings → Battery → Background power consumption management → Aura Go Rider → “Don’t restrict”',
          'Settings → Apps → Autostart → turn on Aura Go Rider', 'Open Recent apps, pull Aura Go Rider down and tap the lock'],
      },
      other: {
        name: 'Samsung and other phones',
        steps: ['Settings → Apps → Aura Go Rider → Battery', 'Choose “Unrestricted”'],
      },
    },
  },
  service: {
    idleTitle: 'Aura Go Rider — online', idleBody: 'Waiting for deliveries',
    jobTitle: 'Aura Go Rider — on a delivery', jobBody: 'Sharing your location with the customer',
    channelAssignments: 'New deliveries', channelAssignmentsHelp: 'Loud alert when a delivery is assigned to you',
    channelStatus: 'Account updates',
  },
  tabs: { home: 'Home', history: 'History', profile: 'Profile' },
  status: {
    placed: 'Placed', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready', picked_up: 'Picked up',
    delivered: 'Delivered', rejected: 'Not accepted', cancelled: 'Cancelled',
  } as Record<string, string>,
  riderStatus: { draft: 'Not active yet', verified: 'Not active yet', active: 'Active', suspended: 'Suspended' } as Record<string, string>,
};

const extra: Record<string, string> = {
  NETWORK: 'No internet connection. Please try again.',
  LOCATION_PERMISSION: 'Allow location to go online.',
};

export function errorText(code: string | undefined, fallback?: string): string {
  const shared = s.errors as Record<string, string>;
  if (!code) return fallback ?? shared.INTERNAL ?? 'Something went wrong';
  return shared[code] ?? extra[code] ?? (code === 'INTERNAL' ? shared.INTERNAL : fallback) ?? code;
}
