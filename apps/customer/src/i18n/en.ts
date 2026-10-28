import { strings } from '@aurago/shared';

const s = strings();

/** Customer app strings. Keep every visible string here so Tamil can be added later. */
export const t = {
  common: { ...s.common, save: 'Save', change: 'Change', call: 'Call', close: 'Close', done: 'Done', loading: 'Loading…', edit: 'Edit' },
  auth: {
    tagline: 'South Indian favourites, delivered by the restaurant itself.',
    welcome: 'Welcome', subtitle: 'Log in or sign up with your mobile number',
    mobileLabel: 'Mobile number', getOtp: 'Get OTP',
    terms: 'By continuing you agree to our Terms and Privacy Policy.',
    verifyTitle: 'Verify number', sentTo: (p: string) => `Enter the 6-digit code sent to ${p}`,
    verify: 'Verify', resendIn: (sec: number) => `Resend code in ${sec}s`, resend: 'Resend code',
    invalidPhone: 'Enter a valid 10-digit mobile number', invalidOtp: 'That code is not right. Please try again.',
    nameTitle: 'What should we call you?', nameLabel: 'Your name', continue: 'Continue',
    wrongApp: 'This number is set up for restaurant staff or riders. Please use the right app.',
  },
  home: {
    ...s.home,
    deliverTo: 'Deliver to', addAddress: 'Add a delivery address', searchPlaceholder: 'Search for dosa, biryani…',
    veg: 'VEG', all: 'All', categories: ['All', 'Tiffin', 'Meals', 'Biryani', 'Sweets'],
    restaurantsNear: 'Restaurants near you', none: 'No restaurants deliver here yet.',
    noneFiltered: 'Nothing matches these filters.', fastestNote: 'Nothing under 15 minutes right now — fastest first.',
    closed: 'Closed', paused: 'Not taking orders', mins: (n: number) => `${n} mins`, orders: (n: number) => `${n} orders`,
    needAddress: 'Add your address to see restaurants that deliver to you.',
  },
  menu: {
    open: (until: string) => `Open until ${until}`, closedNow: 'Closed now', opensAt: (t: string) => `Opens ${t}`,
    pausedBanner: 'This restaurant is not taking orders right now.', closedBanner: 'Closed now — you can browse the menu.',
    notServiceable: 'This branch does not deliver to your address.', add: 'ADD', soldOut: 'Sold out',
    customisable: 'Customisable', other: 'More', viewCart: 'View cart', items: (n: number) => `${n} item${n === 1 ? '' : 's'}`,
    deliveryFee: (fee: string) => `${fee} delivery`,
  },
  item: {
    chooseSize: 'Choose size', required: 'Required', optional: 'Optional', upTo: (n: number) => `Up to ${n}`,
    chooseAtLeast: (n: number) => `Choose at least ${n}`, addItem: (total: string) => `Add item · ${total}`,
  },
  cart: {
    title: 'Cart', empty: 'Your cart is empty', browse: 'Browse restaurants', addInstructions: '+ Add cooking instructions',
    instructionsPlaceholder: 'e.g. less spicy, no onion', bill: 'Bill details', itemTotal: 'Item total', deliveryFee: 'Delivery fee',
    platformFee: 'Platform fee', gst: 'GST and restaurant charges', toPay: 'To pay', deliverTo: 'Deliver to',
    pay: (total: string) => `Pay ${total}`, secured: 'UPI · Cards · Wallets — secured by Razorpay',
    replaceTitle: 'Start a new cart?', replaceBody: (name: string) => `Your cart has items from ${name}. Adding this will clear it.`,
    replace: 'Start new cart', keep: 'Keep cart', priceUpdating: 'Updating prices…', minOrder: (v: string) => `Minimum order ${v}`,
  },
  pay: {
    title: 'Payment', confirming: 'Confirming your payment…', confirmingHelp: 'This takes a few seconds. Please don’t close the app.',
    cancelled: 'Payment cancelled. Your cart is still here.', failed: 'Payment failed. No money was taken — please try again.',
    slow: 'Still confirming. If money was taken, your order will appear in Orders shortly.', toOrders: 'Go to my orders',
  },
  order: {
    placed: 'Order placed!', waiting: 'Waiting for the restaurant to accept…',
    refundNote: 'Usually under 3 min. Full refund if it isn’t accepted.', track: 'Track order', cancel: 'Cancel order',
    cancelConfirm: 'Cancel this order? You will get a full refund.', cancelYes: 'Yes, cancel', cancelNo: 'Keep order',
    steps: { placed: 'Order placed', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready for pickup', picked_up: 'On the way', delivered: 'Delivered' } as Record<string, string>,
    title: (status: string) => ({
      placed: 'Order placed', accepted: 'Restaurant accepted your order', preparing: 'Your food is being prepared',
      ready: 'Ready — rider picking up', picked_up: 'On the way', delivered: 'Delivered', rejected: 'Order not accepted',
      cancelled: 'Order cancelled',
    } as Record<string, string>)[status] ?? status,
    eta: (n: number) => `Arriving in about ${n} min`,
    otpTitle: 'Delivery OTP', otpHelp: 'Share this code with the rider only when you receive your order.',
    rider: 'Your rider', riderAway: (d: string) => `${d} away`, riderAssigning: 'Assigning a rider…',
    refunded: 'A full refund has been started. It reaches your account in 5–7 working days.',
    items: 'Items', bill: 'Bill', help: 'Need help? Call the restaurant', mapSoon: 'Live map coming soon',
  },
  orders: { title: 'Your orders', empty: 'No orders yet', reorder: 'View' },
  account: {
    title: 'Account', addresses: 'Saved addresses', signOut: 'Log out', version: 'Version',
  },
  address: {
    title: 'Saved addresses', add: 'Add address', newTitle: 'New address', useLocation: 'Use my current location',
    locating: 'Finding you…', located: 'Location set', permission: 'Allow location so we can find restaurants that deliver to you.',
    label: 'Save as', labels: ['Home', 'Work', 'Other'], line1: 'House / flat, street', line2: 'Area (optional)',
    landmark: 'Landmark (optional)', city: 'City', pincode: 'Pincode', save: 'Save address', makeDefault: 'Deliver here',
    needLocation: 'Set the location first', default: 'Default',
  },
  search: { title: 'Search', placeholder: 'Restaurants or dishes', hint: 'Try “dosa”, “biryani” or a restaurant name.', none: 'No matches' },
  tabs: { home: 'Home', search: 'Search', orders: 'Orders', account: 'Account' },
  status: {
    placed: 'Placed', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready', picked_up: 'On the way',
    delivered: 'Delivered', rejected: 'Not accepted', cancelled: 'Cancelled',
  } as Record<string, string>,
};

const extra: Record<string, string> = { NETWORK: 'No internet connection. Please try again.', INVALID_INPUT: 'Please check the details.' };

export function errorText(code: string | undefined, fallback?: string): string {
  const shared = s.errors as Record<string, string>;
  if (!code) return fallback ?? shared.INTERNAL ?? 'Something went wrong';
  return shared[code] ?? extra[code] ?? (code === 'INTERNAL' ? shared.INTERNAL : fallback) ?? code;
}
