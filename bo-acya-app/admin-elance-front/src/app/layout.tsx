import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import AdminLayout from "@/components/AdminLayout";
import { I18nProvider } from "@/i18n/I18nProvider";

const outfit = localFont({
  src: "./fonts/outfit.woff2",
  variable: "--font-outfit",
  display: "swap",
});

const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk.woff2",
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ACYA | Command Center",
  description: "Super Admin Backoffice for ACYA Multi-Tenant Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${outfit.variable} ${spaceGrotesk.variable} antialiased font-sans h-screen flex overflow-hidden bg-background`}>
        <I18nProvider>
          <AdminLayout>{children}</AdminLayout>
        </I18nProvider>
      </body>
    </html>
  );
}
