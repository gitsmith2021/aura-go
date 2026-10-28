import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Providers } from './providers';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
});

export const metadata: Metadata = {
  title: 'Aura Go — Restaurant console',
  description: 'Aura Go admin and merchant console',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={jakarta.variable} style={{ ['--font-sans' as string]: 'var(--font-jakarta), system-ui, sans-serif' }}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
