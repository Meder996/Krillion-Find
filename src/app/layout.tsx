import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Abyssal Index — Go deeper. Find rarer.',
  description: 'Find rare, verified answers for Krillion, Pointless & more.',
  manifest: '/manifest.json',
  icons: { icon: '/logo.svg', apple: '/logo.svg' }
};
export const viewport: Viewport = { themeColor: '#050d19', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
