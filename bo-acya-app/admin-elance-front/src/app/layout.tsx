import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import AdminLayout from "@/components/AdminLayout";
import { I18nProvider } from "@/i18n/I18nProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/components/AuthProvider";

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
  title: "ACYA | Command Center & CRM",
  description: "Super Admin Backoffice & Integrated CRM for ACYA Multi-Tenant Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className={`${outfit.variable} ${spaceGrotesk.variable} antialiased font-sans h-screen flex overflow-hidden bg-background text-foreground`}>
        <ThemeProvider>
          <I18nProvider>
            <AuthProvider>
              <AdminLayout>{children}</AdminLayout>
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
