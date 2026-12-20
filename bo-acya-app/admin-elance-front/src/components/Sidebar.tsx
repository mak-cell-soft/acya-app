"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
  Lock,
  X,
  Key,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LayoutDashboard,
  Shield,
  CreditCard,
  Activity,
  ClipboardList,
  Settings,
  Eye,
  EyeOff,
  Mail,
  Smartphone,
  Sparkles,
  Flame,
  Ticket,
  Building2,
  Kanban,
  CalendarClock,
  Users
} from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { useAuth } from "@/components/AuthProvider";

export default function Sidebar() {
  const pathname = usePathname();
  const { t } = useI18n();
  const { isSuperAdmin, hasPermission } = useAuth();
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"username" | "password">("username");

  const [username, setUsername] = useState("admin");
  const [newUsernameInput, setNewUsernameInput] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mounted, setMounted] = useState(false);

  const isMobileActive = pathname.startsWith("/mobile");
  const [isMobileExpanded, setIsMobileExpanded] = useState(true);

  const toggleMobileExpanded = () => {
    setIsMobileExpanded((prev) => !prev);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setMounted(true);
      const stored = localStorage.getItem("sidebar_collapsed");
      if (stored === "true") {
        setIsCollapsed(true);
      }
      const storedUser = localStorage.getItem("username");
      if (storedUser) {
        setUsername(storedUser);
        setNewUsernameInput(storedUser);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const toggleCollapse = () => {
    const nextVal = !isCollapsed;
    setIsCollapsed(nextVal);
    localStorage.setItem("sidebar_collapsed", String(nextVal));
  };

  const handleUpdateUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!newUsernameInput || newUsernameInput.trim().length < 3) {
      setError(t("credentials.usernameMinLength"));
      return;
    }

    setLoading(true);

    try {
      const token = localStorage.getItem("token");
      const res = await fetch("/api/auth/update-username", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": token ? `Bearer ${token}` : ""
        },
        body: JSON.stringify({ newUsername: newUsernameInput.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || t("credentials.usernameUpdateFailed"));
      }

      if (data.username) {
        setUsername(data.username);
        localStorage.setItem("username", data.username);
      }
      if (data.token) {
        localStorage.setItem("token", data.token);
      }

      setSuccess(t("credentials.usernameUpdateSuccess"));
      setTimeout(() => {
        setIsPasswordOpen(false);
        setSuccess("");
      }, 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("common.errorOccurred"));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!currentPassword) {
      setError(t("credentials.currentPasswordRequired"));
      return;
    }
    if (newPassword.length < 12) {
      setError(t("credentials.newPasswordMinLength"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("credentials.passwordsDoNotMatch"));
      return;
    }

    setLoading(true);

    try {
      const token = localStorage.getItem("token");
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/auth/update-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || t("credentials.passwordUpdateFailed"));
      }

      setSuccess(t("credentials.passwordUpdateSuccess"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => {
        setIsPasswordOpen(false);
        setSuccess("");
      }, 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("common.errorOccurred"));
    } finally {
      setLoading(false);
    }
  };

  const getLinkClasses = (href: string) => {
    const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
    const base = "flex items-center rounded-md text-sm transition-all duration-200 border";
    const layout = (mounted && isCollapsed) ? "justify-center p-2.5" : "gap-3 px-3 py-2.5";
    const colors = isActive
      ? "font-semibold bg-primary/10 text-primary border-primary/20 shadow-[0_0_15px_rgba(16,185,129,0.05)]"
      : "font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/50 border-transparent hover:scale-[1.01]";
    return `${base} ${layout} ${colors}`;
  };

  const getMobileParentClasses = () => {
    const base = "flex items-center rounded-md text-sm transition-all duration-200 border cursor-pointer select-none w-full";
    const layout = (mounted && isCollapsed) ? "justify-center p-2.5" : "justify-between px-3 py-2.5";
    const colors = isMobileActive
      ? "font-semibold bg-primary/10 text-primary border-primary/20 shadow-[0_0_15px_rgba(16,185,129,0.05)]"
      : "font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/50 border-transparent hover:scale-[1.01]";
    return `${base} ${layout} ${colors}`;
  };

  const getSubLinkClasses = (href: string) => {
    const isActive = href === "/" ? pathname === "/" : pathname.startsWith(href);
    const base = "flex items-center rounded-md transition-all duration-200 border cursor-pointer";
    const layout = (mounted && isCollapsed) ? "justify-center p-2 w-9 h-9" : "gap-2.5 px-2.5 py-2 text-xs";
    const colors = isActive
      ? "font-semibold bg-primary/15 text-primary border-primary/30 shadow-[0_0_12px_rgba(16,185,129,0.08)]"
      : "font-medium text-muted-foreground hover:text-foreground hover:bg-secondary/50 border-transparent hover:scale-[1.01]";
    return `${base} ${layout} ${colors}`;
  };

  return (
    <aside className={`border-r border-border bg-card flex flex-col h-full shrink-0 transition-all duration-300 ${isCollapsed ? "w-16" : "w-64"}`}>
      <div className={`h-16 flex items-center justify-between border-b border-border px-4 ${isCollapsed ? "justify-center" : ""}`}>
        {(!isCollapsed || !mounted) && (
          <div className="flex items-center gap-3 overflow-hidden select-none">
            <svg className="w-7 h-7 shrink-0" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <linearGradient id="logo_grad_1" x1="0" y1="0" x2="40" y2="40">
                  <stop offset="0%" stopColor="#60A5FA"/>
                  <stop offset="100%" stopColor="#3B82F6"/>
                </linearGradient>
                <linearGradient id="logo_grad_2" x1="0" y1="0" x2="40" y2="40">
                  <stop offset="0%" stopColor="#3B82F6"/>
                  <stop offset="100%" stopColor="#2563EB"/>
                </linearGradient>
                <linearGradient id="logo_grad_3" x1="0" y1="0" x2="40" y2="40">
                  <stop offset="0%" stopColor="#2563EB"/>
                  <stop offset="100%" stopColor="#1D4ED8"/>
                </linearGradient>
              </defs>
              <path d="M 20 3 L 27.79 7.5 L 27.79 16.5 L 20 21 L 12.21 16.5 L 12.21 7.5 Z" fill="url(#logo_grad_1)" />
              <path d="M 11.34 18 L 19.13 22.5 L 19.13 31.5 L 11.34 36 L 3.55 31.5 L 3.55 22.5 Z" fill="url(#logo_grad_2)" />
              <path d="M 28.66 18 L 36.45 22.5 L 36.45 31.5 L 28.66 36 L 20.87 31.5 L 20.87 22.5 Z" fill="url(#logo_grad_3)" />
            </svg>
            <h1 className="text-[1.05rem] font-bold font-mono tracking-tight text-gradient">ACYA // OMEGA</h1>
          </div>
        )}
        {isCollapsed && mounted && (
          <svg className="w-7 h-7 shrink-0 select-none cursor-pointer" onClick={toggleCollapse} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
            <use href="#logo-sym" />
            <defs>
              <linearGradient id="logo_grad_1b" x1="0" y1="0" x2="40" y2="40">
                <stop offset="0%" stopColor="#60A5FA"/>
                <stop offset="100%" stopColor="#3B82F6"/>
              </linearGradient>
              <linearGradient id="logo_grad_2b" x1="0" y1="0" x2="40" y2="40">
                <stop offset="0%" stopColor="#3B82F6"/>
                <stop offset="100%" stopColor="#2563EB"/>
              </linearGradient>
              <linearGradient id="logo_grad_3b" x1="0" y1="0" x2="40" y2="40">
                <stop offset="0%" stopColor="#2563EB"/>
                <stop offset="100%" stopColor="#1D4ED8"/>
              </linearGradient>
            </defs>
            <path d="M 20 3 L 27.79 7.5 L 27.79 16.5 L 20 21 L 12.21 16.5 L 12.21 7.5 Z" fill="url(#logo_grad_1b)" />
            <path d="M 11.34 18 L 19.13 22.5 L 19.13 31.5 L 11.34 36 L 3.55 31.5 L 3.55 22.5 Z" fill="url(#logo_grad_2b)" />
            <path d="M 28.66 18 L 36.45 22.5 L 36.45 31.5 L 28.66 36 L 20.87 31.5 L 20.87 22.5 Z" fill="url(#logo_grad_3b)" />
          </svg>
        )}
        <button
          type="button"
          onClick={toggleCollapse}
          aria-label={t("nav.toggleSidebar")}
          className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors cursor-pointer select-none"
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
        {(!isCollapsed || !mounted) && (
          <div className="text-[10px] uppercase text-muted-foreground font-mono font-bold tracking-wider mb-2 mt-2 px-3 select-none">
            {t("crmNav.sectionTitle")}
          </div>
        )}
        <Link
          href="/"
          className={getLinkClasses("/")}
          title={isCollapsed ? t("nav.overview") : undefined}
        >
          <LayoutDashboard className="w-4.5 h-4.5 shrink-0" />
          {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.overview")}</span>}
        </Link>

        {hasPermission("crm.read") && (
          <>
            <Link
              href="/crm/customers"
              className={getLinkClasses("/crm/customers")}
              title={isCollapsed ? t("crmNav.customers") : undefined}
            >
              <Building2 className="w-4.5 h-4.5 shrink-0" />
              {(!isCollapsed || !mounted) && <span className="truncate">{t("crmNav.customers")}</span>}
            </Link>

            <Link
              href="/crm/pipeline"
              className={getLinkClasses("/crm/pipeline")}
              title={isCollapsed ? t("crmNav.pipeline") : undefined}
            >
              <Kanban className="w-4.5 h-4.5 shrink-0" />
              {(!isCollapsed || !mounted) && <span className="truncate">{t("crmNav.pipeline")}</span>}
            </Link>

            <Link
              href="/crm/activities"
              className={getLinkClasses("/crm/activities")}
              title={isCollapsed ? t("crmNav.activities") : undefined}
            >
              <CalendarClock className="w-4.5 h-4.5 shrink-0" />
              {(!isCollapsed || !mounted) && <span className="truncate">{t("crmNav.activities")}</span>}
            </Link>
          </>
        )}

        {isSuperAdmin && (
          <>
            {(!isCollapsed || !mounted) && (
              <div className="text-[10px] uppercase text-muted-foreground font-mono font-bold tracking-wider mb-2 mt-5 px-3 select-none">
                {t("nav.commandCore")}
              </div>
            )}

            <Link
              href="/enterprises"
              className={getLinkClasses("/enterprises")}
              title={isCollapsed ? t("nav.enterprises") : undefined}
            >
              <Shield className="w-4.5 h-4.5 shrink-0" />
              {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.enterprises")}</span>}
            </Link>

        <div className="space-y-1">
          <button
            type="button"
            onClick={toggleMobileExpanded}
            className={getMobileParentClasses()}
            title={isCollapsed ? t("nav.mobileManagement") : undefined}
            aria-expanded={isMobileExpanded}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Smartphone className="w-4.5 h-4.5 shrink-0" />
              {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.mobileManagement")}</span>}
            </div>
            {(!isCollapsed || !mounted) && (
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 shrink-0 ${
                  isMobileExpanded ? "rotate-180" : ""
                } ${isMobileActive ? "text-primary" : "text-muted-foreground"}`}
              />
            )}
          </button>

          {isMobileExpanded && (
            <div
              className={
                (mounted && isCollapsed)
                  ? "space-y-1 pt-1 flex flex-col items-center"
                  : "ml-3 pl-3 border-l border-border/60 space-y-1 pt-1"
              }
            >
              <Link
                href="/mobile/firebase"
                className={getSubLinkClasses("/mobile/firebase")}
                title={isCollapsed ? t("nav.firebaseApps") : undefined}
              >
                <Flame className="w-4 h-4 shrink-0 text-orange-400" />
                {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.firebaseApps")}</span>}
              </Link>

              <Link
                href="/mobile/builds"
                className={getSubLinkClasses("/mobile/builds")}
                title={isCollapsed ? t("nav.mobileBuilds") : undefined}
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.mobileBuilds")}</span>}
              </Link>

              <Link
                href="/mobile/releases"
                className={getSubLinkClasses("/mobile/releases")}
                title={isCollapsed ? t("nav.mobileReleases") : undefined}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.mobileReleases")}</span>}
              </Link>
            </div>
          )}
        </div>

        <Link
          href="/billing"
          className={getLinkClasses("/billing")}
          title={isCollapsed ? t("nav.billing") : undefined}
        >
          <CreditCard className="w-4.5 h-4.5 shrink-0" />
          {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.billing")}</span>}
        </Link>

        <Link
          href="/monitoring"
          className={getLinkClasses("/monitoring")}
          title={isCollapsed ? t("nav.monitoring") : undefined}
        >
          <Activity className="w-4.5 h-4.5 shrink-0" />
          {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.monitoring")}</span>}
        </Link>

        <Link
          href="/audit-logs"
          className={getLinkClasses("/audit-logs")}
          title={isCollapsed ? t("nav.auditLogs") : undefined}
        >
          <ClipboardList className="w-4.5 h-4.5 shrink-0" />
          {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.auditLogs")}</span>}
        </Link>

        <Link
          href="/email-logs"
          className={getLinkClasses("/email-logs")}
          title={isCollapsed ? t("nav.emailLogs") : undefined}
        >
          <Mail className="w-4.5 h-4.5 shrink-0" />
          {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.emailLogs")}</span>}
        </Link>

        <Link
          href="/support-tickets"
          className={getLinkClasses("/support-tickets")}
          title={isCollapsed ? t("nav.supportTickets") : undefined}
        >
          <Ticket className="w-4.5 h-4.5 shrink-0" />
          {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.supportTickets")}</span>}
        </Link>
          </>
        )}

        {(!isCollapsed || !mounted) && (
          <div className="text-[10px] uppercase text-muted-foreground font-mono font-bold tracking-wider mb-2 mt-6 px-3 select-none">
            {t("nav.systemSection")}
          </div>
        )}
        {hasPermission("users.manage") && (
          <Link
            href="/users"
            className={getLinkClasses("/users")}
            title={isCollapsed ? t("crmNav.teamUsers") : undefined}
          >
            <Users className="w-4.5 h-4.5 shrink-0" />
            {(!isCollapsed || !mounted) && <span className="truncate">{t("crmNav.teamUsers")}</span>}
          </Link>
        )}
        {isSuperAdmin && (
          <Link
            href="/settings"
            className={getLinkClasses("/settings")}
            title={isCollapsed ? t("nav.settings") : undefined}
          >
            <Settings className="w-4.5 h-4.5 shrink-0" />
            {(!isCollapsed || !mounted) && <span className="truncate">{t("nav.settings")}</span>}
          </Link>
        )}
      </nav>

      <div className={`p-3 border-t border-border ${isCollapsed ? "flex justify-center" : ""}`}>
        <button
          type="button"
          onClick={() => {
            setError("");
            setSuccess("");
            setIsPasswordOpen(true);
          }}
          className={`flex items-center rounded-lg hover:bg-secondary transition-colors cursor-pointer group ${isCollapsed ? "justify-center p-1.5" : "gap-3 px-3 py-2 w-full text-left"}`}
          title={isCollapsed ? t("nav.saCredentials") : undefined}
        >
          <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center font-mono text-xs group-hover:bg-primary group-hover:text-primary-foreground transition-colors shrink-0 uppercase font-bold">
            {username.slice(0, 2)}
          </div>
          {(!isCollapsed || !mounted) && (
            <>
              <div className="flex flex-col flex-1 overflow-hidden">
                <span className="text-sm font-medium leading-none group-hover:text-primary transition-colors truncate">{t("nav.superAdmin")}</span>
                <span className="text-xs text-muted-foreground mt-1 font-mono truncate">@{username}</span>
              </div>
              <Lock className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
            </>
          )}
        </button>
      </div>

      {isPasswordOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 w-full max-w-md space-y-5 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => {
                setIsPasswordOpen(false);
                setError("");
                setSuccess("");
              }}
              aria-label={t("common.close")}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors rounded-full p-1 bg-zinc-800/50 hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-primary" />
                <h3 className="text-lg font-bold font-mono tracking-tight text-gradient bg-clip-text text-transparent bg-gradient-to-r from-primary to-cyan-400">
                  {t("credentials.title")}
                </h3>
              </div>
              <p className="text-xs text-muted-foreground">{t("credentials.subtitle")}</p>
            </div>

            {/* Tab switcher */}
            <div className="flex bg-zinc-800/50 p-1 rounded-xl border border-zinc-800 text-xs font-mono">
              <button
                type="button"
                onClick={() => { setActiveTab("username"); setError(""); setSuccess(""); }}
                className={`flex-1 py-2 rounded-lg transition-all text-center ${activeTab === "username" ? "bg-primary text-primary-foreground font-bold shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {t("credentials.tabUsername")}
              </button>
              <button
                type="button"
                onClick={() => { setActiveTab("password"); setError(""); setSuccess(""); }}
                className={`flex-1 py-2 rounded-lg transition-all text-center ${activeTab === "password" ? "bg-primary text-primary-foreground font-bold shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {t("credentials.tabPassword")}
              </button>
            </div>

            {error && (
              <div className="p-3 text-xs bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-lg font-mono">
                {error}
              </div>
            )}

            {success && (
              <div className="p-3 text-xs bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg font-mono">
                {success}
              </div>
            )}

            {activeTab === "username" ? (
              <form onSubmit={handleUpdateUsername} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-mono uppercase text-muted-foreground font-medium">
                    {t("credentials.currentUsername")}
                  </label>
                  <input
                    type="text"
                    disabled
                    className="w-full px-4 py-2.5 bg-zinc-800/50 border border-zinc-800 rounded-lg text-sm font-mono text-muted-foreground cursor-not-allowed"
                    value={username}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-mono uppercase text-muted-foreground font-medium">
                    {t("credentials.newUsername")}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    className="w-full px-4 py-2.5 bg-zinc-850 border border-zinc-800 rounded-lg text-sm font-mono focus:outline-none focus:border-primary focus:shadow-[0_0_0_2px_rgba(16,185,129,0.15)] transition-[border-color,box-shadow] text-foreground"
                    value={newUsernameInput}
                    onChange={(e) => setNewUsernameInput(e.target.value)}
                    placeholder={t("credentials.usernamePlaceholder")}
                  />
                  <p className="text-[11px] text-muted-foreground font-mono">{t("credentials.usernameHint")}</p>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsPasswordOpen(false)}
                    className="px-4 py-2 text-xs font-mono uppercase bg-zinc-800 text-muted-foreground rounded-lg hover:bg-zinc-700 active:scale-[0.96] transition-[transform,background-color] cursor-pointer"
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 text-xs font-mono bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 active:scale-[0.96] transition-[transform,background-color] flex items-center gap-1.5 cursor-pointer select-none"
                  >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {t("credentials.updateUsername")}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleUpdatePassword} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-mono uppercase text-muted-foreground font-medium">
                    {t("credentials.currentPassword")}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showCurrentPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      maxLength={128}
                      className="w-full pl-4 pr-11 py-2.5 bg-zinc-850 border border-zinc-800 rounded-lg text-sm focus:outline-none focus:border-primary focus:shadow-[0_0_0_2px_rgba(16,185,129,0.15)] transition-[border-color,box-shadow] text-foreground"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                      className="absolute right-1 p-2 text-muted-foreground hover:text-foreground transition-[color,transform] active:scale-[0.96] rounded-md flex items-center justify-center cursor-pointer min-w-[40px] min-h-[40px]"
                      aria-label={showCurrentPassword ? t("credentials.hideCurrentPassword") : t("credentials.showCurrentPassword")}
                    >
                      {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-mono uppercase text-muted-foreground font-medium">
                    {t("credentials.newPassword")}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      maxLength={128}
                      className="w-full pl-4 pr-11 py-2.5 bg-zinc-850 border border-zinc-800 rounded-lg text-sm focus:outline-none focus:border-primary focus:shadow-[0_0_0_2px_rgba(16,185,129,0.15)] transition-[border-color,box-shadow] text-foreground"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t("credentials.newPasswordPlaceholder")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-1 p-2 text-muted-foreground hover:text-foreground transition-[color,transform] active:scale-[0.96] rounded-md flex items-center justify-center cursor-pointer min-w-[40px] min-h-[40px]"
                      aria-label={showNewPassword ? t("credentials.hideNewPassword") : t("credentials.showNewPassword")}
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-mono uppercase text-muted-foreground font-medium">
                    {t("credentials.confirmNewPassword")}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      maxLength={128}
                      className="w-full pl-4 pr-11 py-2.5 bg-zinc-850 border border-zinc-800 rounded-lg text-sm focus:outline-none focus:border-primary focus:shadow-[0_0_0_2px_rgba(16,185,129,0.15)] transition-[border-color,box-shadow] text-foreground"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-1 p-2 text-muted-foreground hover:text-foreground transition-[color,transform] active:scale-[0.96] rounded-md flex items-center justify-center cursor-pointer min-w-[40px] min-h-[40px]"
                      aria-label={showConfirmPassword ? t("credentials.hideConfirmPassword") : t("credentials.showConfirmPassword")}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsPasswordOpen(false)}
                    className="px-4 py-2 text-xs font-mono uppercase bg-zinc-800 text-muted-foreground rounded-lg hover:bg-zinc-700 active:scale-[0.96] transition-[transform,background-color] cursor-pointer"
                  >
                    {t("common.cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 text-xs font-mono bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 active:scale-[0.96] transition-[transform,background-color] flex items-center gap-1.5 cursor-pointer select-none"
                  >
                    {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {t("credentials.updatePassword")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
