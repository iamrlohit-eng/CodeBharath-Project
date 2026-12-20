import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'VastraShop × ConsentOS — Seed Shopping App',
  description:
    'Indian e-commerce storefront protected by the ConsentOS drop-in privacy middleware engine.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
