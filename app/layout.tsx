import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'DesiLingo: talk like a local',
  description: 'Learn the Malayalam people really speak: short tap-and-choose lessons, then voice calls with an AI local.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffc21a' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
