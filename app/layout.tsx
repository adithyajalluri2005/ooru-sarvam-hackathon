import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { CourseGate } from '@/components/CourseGate';
import './globals.css';

export const metadata: Metadata = {
  title: 'DesiLingo: talk like a local',
  description: 'Learn Malayalam, Telugu, Tamil, Kannada or Hindi the way people really speak it: short tap-and-choose lessons, then voice calls with an AI local.',
  // app/opengraph-image.png is the picture shown with a shared link. It needs the full address.
  metadataBase: new URL('https://desilingo-opal.vercel.app'),
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffc21a' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><CourseGate>{children}</CourseGate></body></html>;
}
