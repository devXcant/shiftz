import type { Metadata } from 'next';
import { SessionProvider } from '@/components/session-provider';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Ayorshiftz — Every shift, in sync',
    template: '%s · Ayorshiftz',
  },
  description:
    'Workforce operations for teams that work across sites and shifts. Plan rotas, coordinate people, and keep every site covered with Ayorshiftz.',
  applicationName: 'Ayorshiftz',
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" data-scroll-behavior="smooth">
      <body><SessionProvider>{children}</SessionProvider></body>
    </html>
  );
}
