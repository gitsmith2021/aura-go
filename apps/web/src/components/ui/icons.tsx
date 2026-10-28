// Outline icons matching the Figma set (24 grid, 1.8 stroke, currentColor).
import type { SVGProps } from 'react';

const base = (d: string) => function Icon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      <path d={d} />
    </svg>
  );
};

export const IconOrders = base('M6 3h12l1 4H5l1-4ZM5 7h14v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7Zm4 4h6M9 15h6');
export const IconBike = base('M5 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm14 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM5 15l4-7h5l3 7M9 8l3 7h2M14 5h3');
export const IconMenu = base('M4 6h16M4 12h16M4 18h10');
export const IconStore = base('M4 9 5.5 4h13L20 9M4 9h16v11H4V9Zm0 0a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 20v-5h4v5');
export const IconChart = base('M4 20V10M10 20V4M16 20v-8M22 20H2');
export const IconHome = base('M3 11 12 4l9 7M5 10v10h14V10');
export const IconUsers = base('M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 9v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8');
export const IconRefund = base('M3 12a9 9 0 1 0 3-6.7M3 4v5h5');
export const IconCash = base('M3 6h18v12H3V6Zm9 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 9v.01M18 15v.01');
export const IconSettings = base('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z');
export const IconImage = base('M4 5h16v14H4V5Zm0 11 4-4 4 4 3-3 5 5M15 9.5v.01');
export const IconBell = base('M6 16V11a6 6 0 1 1 12 0v5l2 2H4l2-2Zm4 4h4');
export const IconPower = base('M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0');
export const IconPlus = base('M12 5v14M5 12h14');
export const IconUpload = base('M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3');
export const IconPhone = base('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1Z');
export const IconAlert = base('M12 9v4m0 4v.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z');
