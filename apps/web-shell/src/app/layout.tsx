import type { Metadata } from 'next';
import { headers } from 'next/headers';
import React from 'react';
import '@creatorconnect/design-system/globals.css';
import { AuthProvider } from '../providers/auth-provider';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: {
    default: 'CreatorPeep — Creator & Brand Collaboration Platform',
    template: '%s — CreatorPeep',
  },
  description:
    'Curated marketplace for creators, production professionals, podcasters, and brands.',
  applicationName: 'CreatorPeep',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon.png', type: 'image/png' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    shortcut: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'CreatorPeep — Create Together',
    description:
      'Curated marketplace for creators, production professionals, podcasters, and brands.',
    siteName: 'CreatorPeep',
    type: 'website',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'CreatorPeep',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CreatorPeep — Create Together',
    description:
      'Curated marketplace for creators, production professionals, podcasters, and brands.',
    images: ['/og-image.png'],
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Opt into per-request dynamic rendering so middleware-generated CSP nonces bind safely on every render
  const requestHeaders = await headers();
  void requestHeaders.get('x-nonce');

  return (
    <html lang="en" className="light">
      <head />
      <body className="min-h-screen bg-[#FAF6EF] font-sans text-foreground antialiased selection:bg-[#FFD64A]/30 selection:text-[#14110F]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
