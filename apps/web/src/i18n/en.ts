import { strings } from '@aurago/shared';

/** Web (admin + merchant) strings. Keep every visible string here so Tamil can be added later. */
export const t = {
  app: { name: 'Aura Go', console: 'Restaurant console', admin: 'Admin' },
  common: {
    save: 'Save', saving: 'Saving…', cancel: 'Cancel', close: 'Close', edit: 'Edit', add: 'Add', remove: 'Remove',
    loading: 'Loading…', retry: 'Try again', search: 'Search', yes: 'Yes', no: 'No', none: '—', view: 'View',
    from: 'From', to: 'To', apply: 'Apply', all: 'All', active: 'Active', inactive: 'Inactive', status: 'Status',
    signOut: 'Sign out', confirm: 'Confirm', download: 'Download CSV', notes: 'Notes', name: 'Name', phone: 'Mobile',
  },
  auth: {
    title: 'Sign in', subtitle: 'Restaurant & admin console', phoneLabel: 'Mobile number', phoneHelp: 'We’ll send a 6-digit code',
    getOtp: 'Get OTP', otpLabel: 'Enter the 6-digit code', verify: 'Verify & sign in', resendIn: (s: number) => `Resend in ${s}s`,
    resend: 'Resend code', changeNumber: 'Change number', notStaff: 'This number is not set up for the restaurant console.',
    invalidPhone: 'Enter a valid 10-digit mobile number', invalidOtp: 'That code is not right. Please try again.',
  },
  nav: {
    liveOrders: 'Live orders', riders: 'Riders', menu: 'Menu', outlet: 'Branch settings', reports: 'Deliveries report',
    overview: 'Overview', orders: 'Orders', restaurants: 'Restaurants', staff: 'Merchant staff', refunds: 'Refunds',
    settlements: 'Settlements', settings: 'Fees & settings', banners: 'Promo banners',
  },
  status: {
    placed: 'New', accepted: 'Accepted', preparing: 'Preparing', ready: 'Ready', picked_up: 'Out for delivery',
    delivered: 'Delivered', rejected: 'Rejected', cancelled: 'Cancelled',
  } as Record<string, string>,
  riderStatus: { draft: 'Draft', verified: 'Verified', active: 'Active', suspended: 'Suspended' } as Record<string, string>,
  board: {
    columns: { new: 'New', preparing: 'Preparing', ready: 'Ready', out: 'Out for delivery' },
    accepting: 'Accepting orders', paused: 'Paused', branch: 'Branch',
    newOrderAlert: (n: number) => (n === 1 ? 'New order waiting' : `${n} new orders waiting`),
    mute: 'Mute 1 min', enableSound: 'Enable sound', acceptIn: (s: string) => `Accept within ${s}`,
    accept: 'Accept', reject: 'Reject', startPreparing: 'Start preparing', markReady: 'Mark ready',
    assign: 'Assign rider', reassign: 'Reassign', noRider: 'No rider free — assign manually',
    waitingAck: (s: number) => `Waiting for rider (${s}s)`, acknowledged: 'Rider on the way to pick up',
    resetOtp: 'Reset OTP attempts', resetOtpDone: 'OTP attempts reset. The rider can try again.',
    pickedUp: 'Picked up', empty: 'No orders here', items: (n: number) => `${n} item${n === 1 ? '' : 's'}`,
    rejectTitle: 'Reject order', rejectHelp: 'The customer gets a full refund automatically.',
    rejectReasons: ['Item out of stock', 'Kitchen too busy', 'Closing soon', 'Other'],
    assignTitle: 'Assign a rider', online: 'Online', offline: 'Offline', busy: 'On a delivery',
    noRidersMapped: 'No riders are mapped to this branch yet.', note: 'Note', noOutlets: 'You are not mapped to any branch yet. Ask the admin.',
  },
  riders: {
    title: 'Riders', add: 'Add rider', addTitle: 'Add rider', details: 'Rider details', vehicle: 'Vehicle number',
    loginPhone: 'Mobile (used for login)', branches: 'Branches', branchesHelp: 'Riders only get orders from these branches.',
    saveDraft: 'Save as draft', documents: 'Documents', docsHelp: 'Collected in person. Images or PDF, up to 5 MB.',
    upload: 'Upload', replace: 'Replace', required: 'Required', optional: 'Optional',
    docTypes: { driving_licence: 'Driving licence', vehicle_rc: 'Vehicle RC', id_proof: 'ID proof (Aadhaar / Voter ID)',
      photo: 'Photo', insurance: 'Vehicle insurance', other: 'Other' } as Record<string, string>,
    verification: 'Background verification', verifyConfirm: 'I checked the original documents in person and verified the rider’s background.',
    verifyNotes: 'Verification notes (who checked, what was checked)', recordVerification: 'Record verification',
    verifiedBy: (when: string) => `Verified on ${when}`, activate: 'Activate & send SMS', reactivate: 'Re-activate',
    suspend: 'Suspend', deactivate: 'Deactivate (block login)', deactivateConfirm: 'This rider will be signed out and cannot log in again until the admin re-activates them.',
    activated: (sms: boolean) => (sms ? 'Rider activated. SMS with the app link sent.' : 'Rider activated. SMS is not set up yet — share the app link manually.'),
    created: 'Rider saved as draft. Now upload documents.', ownerOnly: 'Only the restaurant owner can change riders.',
    empty: 'No riders yet.', online: 'Online', lastSeen: 'Last seen', deliveries: 'Deliveries',
  },
  menu: {
    title: 'Menu', addItem: 'Add item', addCategory: 'Add category', category: 'Category', price: 'Price (₹)', description: 'Description',
    veg: 'Vegetarian', active: 'Show on menu', image: 'Photo', inStock: 'In stock here', branchPrice: 'Branch price',
    variants: 'Sizes', variantName: 'Size name', priceDelta: 'Extra (₹)', addVariant: 'Add size',
    addons: 'Add-on groups', groupName: 'Group name', min: 'Min', max: 'Max', addonName: 'Add-on', addAddon: 'Add add-on',
    addGroup: 'Add group', uncategorised: 'Other', editItem: 'Edit item', newItem: 'New item', ownerOnly: 'Only the owner can edit the menu. You can change stock and branch prices.',
    categoryName: 'Category name', noItems: 'No items yet.',
  },
  outlet: {
    title: 'Branch settings', hours: 'Opening hours', closed: 'Closed', opens: 'Opens', closes: 'Closes',
    minOrder: 'Minimum order (₹)', phone: 'Branch phone', pause: 'Pause new orders', saved: 'Saved',
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  },
  reports: { title: 'Deliveries per rider', rider: 'Rider', brand: 'Restaurant', deliveries: 'Deliveries', last: 'Last delivery',
    note: 'Restaurants pay their riders directly. This report only counts deliveries.' },
  admin: {
    overview: 'Overview', ordersToday: 'Orders today', deliveredToday: 'Delivered today', gmvToday: 'Delivered value today',
    activeOrders: 'Active orders', unassigned: 'Waiting for a rider', refundsFailed: 'Failed refunds', refundsPending: 'Refunds in progress',
    ridersOnline: 'Riders online', outletsPending: 'Branches awaiting approval',
    orders: 'Orders', order: 'Order', customer: 'Customer', branch: 'Branch', total: 'Total', placed: 'Placed', rider: 'Rider',
    timeline: 'Timeline', bill: 'Bill', itemTotal: 'Item total', deliveryFee: 'Delivery fee', platformFee: 'Platform fee',
    taxes: 'Taxes', toPay: 'Paid', commission: 'Commission', payment: 'Payment', refunds: 'Refunds',
    cancelOrder: 'Cancel order', cancelReason: 'Reason', refundFull: 'Refund the customer in full', cancelHelp: 'After acceptance only the admin can cancel — also after pickup, if the customer cannot be reached. Decide whether to refund.',
    restaurants: 'Restaurants', addBrand: 'Add restaurant', addOutlet: 'Add branch', brand: 'Restaurant', commissionPct: 'Commission %',
    outlets: 'Branches', address: 'Address', lat: 'Latitude', lng: 'Longitude', radius: 'Delivery radius (m)', minOrder: 'Min order (₹)',
    acceptTimeout: 'Accept within (s)', approve: 'Approve', pending: 'Awaiting approval',
    staff: 'Merchant staff', addStaff: 'Add staff', role: 'Access', allBranches: 'Owner — all branches', oneBranch: 'Manager — one branch',
    refundsTitle: 'Refunds', retry: 'Retry', reason: 'Reason', amount: 'Amount',
    settlements: 'Weekly settlement', payout: 'Pay restaurant', collected: 'Collected', ordersCount: 'Orders',
    settlementNote: 'Restaurant payout = item total + delivery fee − commission. Platform keeps commission + platform fee.',
    settings: 'Fees & settings', baseKm: 'Base distance (km)', baseFee: 'Base delivery fee (₹)', perKm: 'Per extra km (₹)',
    platformFeeAmt: 'Platform fee per order (₹)', gstPct: 'GST on food (%)', ackTimeout: 'Rider must acknowledge within (s)',
    banners: 'Promo banners', addBanner: 'Add banner', title: 'Title', subtitle: 'Subtitle', link: 'Opens', linkNone: 'Nothing',
    linkOutlet: 'A branch', linkUrl: 'A web link', sort: 'Order', starts: 'Starts', ends: 'Ends',
  },
  toast: { saved: 'Saved', done: 'Done', failed: 'Something went wrong' },
};

/** Text for an error code from the server (shared codes + web-only codes). */
const extraErrors: Record<string, string> = {
  INVALID_PHONE: 'Enter a valid 10-digit mobile number.',
  PHONE_IN_USE: 'This mobile number already has an account.',
  DOCUMENTS_MISSING: 'Upload all required documents first.',
  ROLE_CONFLICT: 'This number is already used by a rider or admin account.',
  ALREADY_MAPPED: 'This person already has this access.',
  INVALID_OUTLETS: 'Choose branches of one restaurant.',
  RIDER_NOT_FOUND: 'Rider not found.',
  NOT_FOUND: 'Not found.',
};
export function errorText(code: string | undefined, fallback?: string): string {
  if (!code) return fallback ?? t.toast.failed;
  const shared = strings().errors as Record<string, string>;
  return shared[code] ?? extraErrors[code] ?? fallback ?? code;
}
