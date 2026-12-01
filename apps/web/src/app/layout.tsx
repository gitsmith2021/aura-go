import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
});

export const metadata: Metadata = {
  title: 'Aura Go — Admin & Merchant',
  description: 'Aura Go operations console',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={jakarta.variable} style={{ ['--font-sans' as string]: 'var(--font-jakarta), system-ui, sans-serif' }}>
      <body>{children}</body>
    </html>
  );
}
