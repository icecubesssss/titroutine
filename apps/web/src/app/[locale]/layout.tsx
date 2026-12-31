import type { Metadata, Viewport } from "next";
import "../globals.css";
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { PushSync } from '@/components/push/PushSync';
import { SosReminder } from '@/components/sos/SosReminder';

import localFont from "next/font/local";

const quicksand = localFont({
  src: "../fonts/Quicksand-Variable.ttf",
  weight: "300 700",
  style: "normal",
  display: "swap",
  variable: "--font-quicksand",
});

export const metadata: Metadata = {
  title: "Titroutine",
  description: "Your Cozy Habit Tracker & Virtual Pet",
  appleWebApp: { capable: true, title: "Titroutine", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#FDFBF7",
  // Without this, every env(safe-area-inset-*) is 0 and the bottom bar sits on the home indicator.
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
  params
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{locale: string}>;
}>) {
  const resolvedParams = await params;
  const locale = resolvedParams.locale;
  // Ensure that the incoming `locale` is valid
  if (!routing.locales.includes(locale as typeof routing.locales[number])) {
    notFound();
  }

  // Providing all messages to the client
  // side is the easiest way to get started
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body
        className={`${quicksand.variable} pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] antialiased`}
      >
        <NextIntlClientProvider messages={messages}>
          {children}
          <SosReminder />
          <PushSync />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
