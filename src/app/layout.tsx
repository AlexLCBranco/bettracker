import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { MOVE_SCRIPT } from '@/lib/move';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'BetTracker',
  description: 'Personal bet tracking',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        {/* BT-83: on the old address, go on to the same place under gauntlet-home.vercel.app/bets (src/lib/move.ts) */}
        <script dangerouslySetInnerHTML={{ __html: MOVE_SCRIPT }} />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
