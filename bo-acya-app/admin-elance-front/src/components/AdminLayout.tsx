"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import LanguageSelector from "@/components/LanguageSelector";
import { ThemeToggle } from "@/components/ThemeProvider";
import { useAuth } from "@/components/AuthProvider";
import { useI18n } from "@/i18n/I18nProvider";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const { user } = useAuth();
  const isLoginPage = pathname === "/login";
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    if (isLoginPage) {
      return;
    }

    let mounted = true;

    fetch("/api/auth/session")
      .then((res) => {
        if (!res.ok) {
          const hasLocalToken = typeof window !== "undefined" && !!localStorage.getItem("token");
          if (!hasLocalToken) {
            router.push("/login");
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setAuthChecked(true);
      });

    return () => {
      mounted = false;
    };
  }, [pathname, isLoginPage, router]);

  if (isLoginPage) {
    return (
      <div className="w-screen h-screen flex flex-col items-center justify-center bg-background relative">
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <ThemeToggle />
          <LanguageSelector />
        </div>
        {children}
      </div>
    );
  }

  if (!authChecked) {
    return <div className="w-screen h-screen bg-background" />;
  }

  const handleLogout = async () => {
    localStorage.removeItem("token");
    localStorage.removeItem("username");
    localStorage.removeItem("role");
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/login");
  };

  return (
    <>
      <Sidebar />
      <main className="flex-1 flex flex-col h-full overflow-hidden relative bg-background">
        {/* Subtle grid background */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none" />

        <header className="h-16 flex items-center justify-between px-4 sm:px-8 border-b border-border shrink-0 bg-card/80 backdrop-blur-md z-10 gap-4">
          <div className="font-mono text-sm text-muted-foreground flex items-center gap-2.5 min-w-0 truncate">
            <span className="w-2 h-2 bg-primary rounded-full animate-pulse shrink-0" />
            <span className="truncate">
              {t("header.systemStatus")} <span className="text-primary font-semibold">{t("header.online")}</span>
            </span>
            {user?.role && (
              <span className="hidden md:inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-semibold rounded-full bg-primary/10 text-primary border border-primary/20">
                {user.role}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <LanguageSelector />
            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-1.5 text-sm font-medium bg-secondary text-secondary-foreground border border-border rounded-lg hover:bg-secondary/80 active:scale-[0.96] transition-[transform,background-color] cursor-pointer select-none whitespace-nowrap"
            >
              {t("header.logout")}
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-8 z-10">
          <div className="max-w-[1600px] w-full mx-auto">
            {children}
          </div>
        </div>
      </main>
    </>
  );
}
