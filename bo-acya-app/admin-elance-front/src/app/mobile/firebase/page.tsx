"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Flame,
  Smartphone,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Eye,
  Copy,
  Check,
  Search,
  X,
  AlertTriangle,
  Package,
  Globe,
  HelpCircle,
  Plus
} from "lucide-react";
import { FirebaseAppSummary, FirebaseAppProvisioningStatus } from "@/types/mobile";
import { useI18n } from "@/i18n/I18nProvider";

export default function FirebaseAppsPage() {
  const { t, tStatus, formatDateTime, formatNumber } = useI18n();
  const [apps, setApps] = useState<FirebaseAppSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Slide-over drawer state
  const [selectedApp, setSelectedApp] = useState<FirebaseAppSummary | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Provisioning confirmation modal state
  const [provisionTarget, setProvisionTarget] = useState<FirebaseAppSummary | null>(null);
  const [isProvisionModalOpen, setIsProvisionModalOpen] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [provisionError, setProvisionError] = useState("");

  // Toast notification state
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const fetchFirebaseAppsData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const res = await fetch("/api/mobile/firebase");
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || t("mobile.firebase.httpError", { status: res.status }));
      }
      const data: FirebaseAppSummary[] = await res.json();
      setApps(data);
      setError("");

      if (selectedApp) {
        const updated = data.find((a) => a.tenantId === selectedApp.tenantId);
        if (updated) setSelectedApp(updated);
      }
    } catch (err: unknown) {
      if (!isSilent) {
        setError(err instanceof Error ? err.message : t("mobile.firebase.loadError"));
      }
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [selectedApp, t]);

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch("/api/mobile/firebase");
        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error || t("mobile.firebase.httpError", { status: res.status }));
        }
        const data: FirebaseAppSummary[] = await res.json();
        if (!ignore) {
          setApps(data);
          setError("");
        }
      } catch (err: unknown) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : t("mobile.firebase.loadError"));
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      ignore = true;
    };
  }, [t]);

  const metrics = useMemo(() => {
    const totalTenants = apps.length;
    const registered = apps.filter((a) => a.status === "Active").length;
    const notRegistered = apps.filter((a) => a.status === "NotRegistered").length;
    const configsAvailable = apps.filter((a) => a.hasConfiguration).length;

    return {
      totalTenants,
      registered,
      notRegistered,
      configsAvailable,
    };
  }, [apps]);

  const filteredApps = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return apps.filter((app) => {
      if (statusFilter !== "ALL") {
        if (statusFilter === "Active" && app.status !== "Active") return false;
        if (statusFilter === "NotRegistered" && app.status !== "NotRegistered") return false;
        if (statusFilter === "Pending" && app.status !== "Pending") return false;
        if (statusFilter === "Failed" && app.status !== "Failed") return false;
      }

      if (!search) return true;

      const matchesTenant = app.tenantId.toLowerCase().includes(search);
      const matchesName = app.tenantName.toLowerCase().includes(search);
      const matchesPackage = app.packageName.toLowerCase().includes(search);
      const matchesProject = app.firebaseProjectId.toLowerCase().includes(search);
      const matchesAppId = app.firebaseAppId ? app.firebaseAppId.toLowerCase().includes(search) : false;

      return matchesTenant || matchesName || matchesPackage || matchesProject || matchesAppId;
    });
  }, [apps, statusFilter, searchTerm]);

  const handleCopy = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleOpenDetails = (app: FirebaseAppSummary) => {
    setSelectedApp(app);
    setCopiedField(null);
    setIsDrawerOpen(true);
  };

  const handleOpenProvisionModal = (app: FirebaseAppSummary) => {
    setProvisionTarget(app);
    setProvisionError("");
    setIsProvisionModalOpen(true);
  };

  const handleExecuteProvision = async () => {
    if (!provisionTarget || isProvisioning) return;

    setIsProvisioning(true);
    setProvisionError("");

    try {
      const res = await fetch(`/api/mobile/firebase/${encodeURIComponent(provisionTarget.tenantId)}`, {
        method: "POST",
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || t("mobile.firebase.provisionStatusError", { status: res.status }));
      }

      setToast({
        type: "success",
        message: t("mobile.firebase.provisionSuccessToast", {
          name: provisionTarget.tenantName,
          slug: provisionTarget.tenantId.toUpperCase(),
        }),
      });

      setIsProvisionModalOpen(false);
      setProvisionTarget(null);

      await fetchFirebaseAppsData(false);
    } catch (err: unknown) {
      setProvisionError(err instanceof Error ? err.message : t("mobile.firebase.provisionUnexpectedError"));
    } finally {
      setIsProvisioning(false);
    }
  };

  const formatAppDate = (isoString?: string | null): string => {
    return formatDateTime(isoString, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
      hour12: false,
    });
  };

  const renderStatusBadge = (status: FirebaseAppProvisioningStatus | string) => {
    switch (status) {
      case "Active":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-semibold uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{t("statuses.active")}</span>
          </span>
        );
      case "NotRegistered":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium uppercase bg-zinc-800 text-zinc-400 border border-zinc-700">
            <HelpCircle className="w-3.5 h-3.5 text-zinc-400" />
            <span>{t("statuses.notRegistered")}</span>
          </span>
        );
      case "Pending":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium uppercase bg-amber-500/10 text-amber-400 border border-amber-500/30">
            <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
            <span>{t("statuses.pending")}</span>
          </span>
        );
      case "Failed":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-medium uppercase bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <XCircle className="w-3.5 h-3.5 text-rose-400" />
            <span>{t("statuses.failed")}</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono bg-zinc-800 text-zinc-300">
            {tStatus(status)}
          </span>
        );
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-6 right-6 z-50 px-4 py-3 rounded-lg shadow-xl border flex items-center gap-3 font-mono text-sm transition-all duration-300 animate-in fade-in slide-in-from-top-2 ${
            toast.type === "success"
              ? "bg-slate-900 border-emerald-500/40 text-emerald-400 shadow-emerald-500/10"
              : "bg-slate-900 border-rose-500/40 text-rose-400 shadow-rose-500/10"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400" />
          )}
          <span className="text-slate-100 font-medium">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={t("common.close")}
            className="text-slate-400 hover:text-white ml-2 text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Header & Navigation Tabs */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-border/60 pb-3 overflow-x-auto">
          <Link
            href="/mobile/firebase"
            className="px-4 py-2 rounded-lg text-sm font-medium font-mono bg-primary/10 text-primary border border-primary/20 flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Flame className="w-4 h-4 text-orange-400" />
            <span>{t("mobile.tabs.firebaseApps")}</span>
          </Link>
          <Link
            href="/mobile/builds"
            className="px-4 py-2 rounded-lg text-sm font-medium font-mono text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-[background-color,color] flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4" />
            <span>{t("mobile.tabs.builds")}</span>
          </Link>
          <Link
            href="/mobile/releases"
            className="px-4 py-2 rounded-lg text-sm font-medium font-mono text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-[background-color,color] flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t("mobile.tabs.releases")}</span>
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-white flex items-center gap-3">
              <Flame className="text-orange-400 w-8 h-8" />
              <span>{t("mobile.firebase.title")}</span>
            </h1>
            <p className="text-muted-foreground mt-1 text-sm font-sans">
              {t("mobile.firebase.subtitle")}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void fetchFirebaseAppsData(false)}
              disabled={loading}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 active:scale-[0.96] text-white rounded-md transition-[transform,background-color] cursor-pointer flex items-center gap-2 text-sm font-mono border border-slate-700 select-none"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
              <span>{t("mobile.shared.refreshUpper")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-border/50 bg-card/40">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{t("mobile.firebase.metricActiveTenants")}</div>
          <div className="text-2xl font-bold font-mono text-white mt-1 tabular-nums">{formatNumber(metrics.totalTenants)}</div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-emerald-500/20 bg-card/40">
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">{t("mobile.firebase.metricRegistered")}</div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1 tabular-nums">{formatNumber(metrics.registered)}</div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-amber-500/20 bg-card/40">
          <div className="text-xs font-mono text-amber-400 uppercase tracking-wider">{t("mobile.firebase.metricNotRegistered")}</div>
          <div className="text-2xl font-bold font-mono text-amber-400 mt-1 tabular-nums">{formatNumber(metrics.notRegistered)}</div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-blue-500/20 bg-card/40">
          <div className="text-xs font-mono text-blue-400 uppercase tracking-wider">{t("mobile.firebase.metricConfigsAvailable")}</div>
          <div className="text-2xl font-bold font-mono text-blue-400 mt-1 tabular-nums">{formatNumber(metrics.configsAvailable)}</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 glass-panel p-4 rounded-xl border border-border/50 bg-card/30">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder={t("mobile.firebase.searchPlaceholder")}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-zinc-950/80 border border-zinc-800 rounded-lg text-sm font-mono text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {["ALL", "Active", "NotRegistered", "Pending", "Failed"].map((status) => {
            const isSelected = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors cursor-pointer shrink-0 ${
                  isSelected
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "bg-zinc-900 hover:bg-zinc-800 text-muted-foreground hover:text-white border border-zinc-800"
                }`}
              >
                {status === "ALL" ? t("mobile.shared.allStatuses") : tStatus(status)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive font-mono text-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchFirebaseAppsData(false)}
            className="px-3 py-1 bg-destructive/20 hover:bg-destructive/30 rounded text-xs cursor-pointer font-bold"
          >
            {t("mobile.shared.retryUpper")}
          </button>
        </div>
      )}

      {/* Table Section */}
      <div className="rounded-xl border border-border/60 bg-card/40 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm font-sans border-collapse">
            <thead>
              <tr className="border-b border-border/60 bg-secondary/30 font-mono text-xs uppercase tracking-wider text-muted-foreground">
                <th className="py-3.5 px-4 font-semibold">{t("mobile.firebase.colTenantEnterprise")}</th>
                <th className="py-3.5 px-4 font-semibold">{t("mobile.firebase.colAndroidPackage")}</th>
                <th className="py-3.5 px-4 font-semibold">{t("mobile.firebase.colFirebaseProject")}</th>
                <th className="py-3.5 px-4 font-semibold">{t("mobile.firebase.colFirebaseAppId")}</th>
                <th className="py-3.5 px-4 font-semibold">{t("mobile.firebase.colStatus")}</th>
                <th className="py-3.5 px-4 font-semibold">{t("mobile.firebase.colConfiguration")}</th>
                <th className="py-3.5 px-4 font-semibold">{t("mobile.firebase.colLastUpdate")}</th>
                <th className="py-3.5 px-4 font-semibold text-right">{t("mobile.firebase.colActions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40 font-mono text-xs">
              {loading && apps.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <Loader2 className="w-6 h-6 animate-spin text-primary" />
                      <span>{t("mobile.firebase.loadingRegistry")}</span>
                    </div>
                  </td>
                </tr>
              ) : filteredApps.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-muted-foreground">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Flame className="w-8 h-8 text-zinc-600" />
                      <span className="text-zinc-300 font-medium">{t("mobile.firebase.emptyTitle")}</span>
                      <span className="text-xs text-muted-foreground">{t("mobile.firebase.emptySubtitle")}</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredApps.map((app) => {
                  const isRegistered = app.status === "Active";

                  return (
                    <tr
                      key={app.tenantId}
                      className="hover:bg-zinc-800/30 transition-colors group"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white font-sans text-sm">
                          {app.tenantName}
                        </div>
                        <div className="text-muted-foreground font-mono text-[11px] flex items-center gap-1.5 mt-0.5">
                          <span className="px-1.5 py-0.2 bg-zinc-800 rounded text-zinc-300 uppercase">
                            {app.tenantId}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-zinc-300">
                        <span className="text-zinc-200 select-all font-mono">
                          {app.packageName}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-zinc-400">
                        <span className="truncate max-w-[160px] inline-block font-mono" title={app.firebaseProjectId}>
                          {app.firebaseProjectId}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        {app.firebaseAppId ? (
                          <span
                            className="text-emerald-400/90 font-mono text-[11px] bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 select-all"
                            title={app.firebaseAppId}
                          >
                            {app.firebaseAppId}
                          </span>
                        ) : (
                          <span className="text-zinc-500 font-mono italic">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {renderStatusBadge(app.status)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {app.hasConfiguration ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{t("mobile.firebase.available")}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-zinc-500">
                            <XCircle className="w-3.5 h-3.5 text-zinc-500" />
                            <span>{t("mobile.firebase.missing")}</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-zinc-400 whitespace-nowrap">
                        {formatAppDate(app.updatedAt)}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {!isRegistered ? (
                            <button
                              type="button"
                              onClick={() => handleOpenProvisionModal(app)}
                              className="px-2.5 py-1.5 bg-orange-600/90 hover:bg-orange-500 text-white rounded font-mono text-xs flex items-center gap-1.5 cursor-pointer active:scale-[0.96] transition-[transform,background-color] shadow-sm select-none"
                              title={t("mobile.firebase.provisionTooltip")}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{t("mobile.firebase.provisionBtn")}</span>
                            </button>
                          ) : (
                            <span
                              className="px-2 py-1 bg-emerald-950/40 border border-emerald-500/20 rounded text-[11px] font-mono text-emerald-400 select-none flex items-center gap-1"
                              title={t("mobile.firebase.readyTooltip")}
                            >
                              <Check className="w-3 h-3" />
                              <span>{t("mobile.firebase.readyBadge")}</span>
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenDetails(app)}
                            className="p-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition-colors cursor-pointer select-none"
                            title={t("mobile.firebase.viewDetailsTooltip")}
                            aria-label={t("mobile.firebase.viewDetailsTooltip")}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over Details Drawer */}
      {isDrawerOpen && selectedApp && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-zinc-900 border-l border-zinc-800 shadow-2xl flex flex-col justify-between animate-in slide-in-from-right duration-300">
              {/* Drawer Header */}
              <div className="p-6 border-b border-zinc-800 flex items-start justify-between bg-zinc-950/40">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Flame className="w-5 h-5 text-orange-400" />
                    <h2 className="text-lg font-bold font-mono text-white">{t("mobile.firebase.drawerTitle")}</h2>
                  </div>
                  <p className="text-xs text-muted-foreground font-mono">
                    {t("mobile.firebase.drawerSubtitle")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label={t("common.close")}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer select-none"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-950/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase text-muted-foreground">{t("mobile.firebase.provisioningStatus")}</span>
                    {renderStatusBadge(selectedApp.status)}
                  </div>
                  <div className="text-xl font-bold text-white font-sans">
                    {selectedApp.tenantName}
                  </div>
                  <div className="text-xs font-mono text-zinc-400">
                    {t("mobile.firebase.tenantSlugLabel")}{" "}
                    <span className="text-primary uppercase font-bold">{selectedApp.tenantId}</span>
                  </div>
                </div>

                {/* Identity & Android Package Section */}
                <div className="space-y-3 font-mono text-xs">
                  <h3 className="text-xs uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-primary" />
                    <span>{t("mobile.firebase.androidIdentityTitle")}</span>
                  </h3>

                  <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-950/40 space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>{t("mobile.firebase.canonicalPackageName")}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedApp.packageName, "package")}
                          className="text-primary hover:text-primary/80 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedField === "package" ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">{t("common.copied")}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>{t("common.copy")}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="p-2.5 rounded bg-zinc-900 border border-zinc-800 text-white font-medium select-all break-all">
                        {selectedApp.packageName}
                      </div>
                    </div>

                    <div className="flex justify-between items-center pt-1 border-t border-zinc-800/60">
                      <span className="text-muted-foreground">{t("mobile.firebase.displayName")}</span>
                      <span className="text-white font-medium">{selectedApp.displayName}</span>
                    </div>
                  </div>
                </div>

                {/* Firebase Infrastructure Section */}
                <div className="space-y-3 font-mono text-xs">
                  <h3 className="text-xs uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-orange-400" />
                    <span>{t("mobile.firebase.firebaseInfraTitle")}</span>
                  </h3>

                  <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-950/40 space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>{t("mobile.firebase.firebaseProjectId")}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(selectedApp.firebaseProjectId, "project")}
                          className="text-primary hover:text-primary/80 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedField === "project" ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">{t("common.copied")}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>{t("common.copy")}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="p-2.5 rounded bg-zinc-900 border border-zinc-800 text-white font-medium select-all break-all">
                        {selectedApp.firebaseProjectId}
                      </div>
                    </div>

                    <div className="space-y-1 pt-1 border-t border-zinc-800/60">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span>{t("mobile.firebase.firebaseAppId")}</span>
                        {selectedApp.firebaseAppId && (
                          <button
                            type="button"
                            onClick={() => handleCopy(selectedApp.firebaseAppId!, "appId")}
                            className="text-primary hover:text-primary/80 flex items-center gap-1 cursor-pointer"
                          >
                            {copiedField === "appId" ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span className="text-emerald-400">{t("common.copied")}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>{t("common.copy")}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <div className="p-2.5 rounded bg-zinc-900 border border-zinc-800 text-white font-medium select-all break-all">
                        {selectedApp.firebaseAppId || t("statuses.notRegistered")}
                      </div>
                    </div>

                    <div className="flex justify-between items-center pt-1 border-t border-zinc-800/60">
                      <span className="text-muted-foreground">{t("mobile.firebase.configArtifact")}</span>
                      {selectedApp.hasConfiguration ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{t("mobile.firebase.presentInMasterDb")}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-zinc-500 italic">
                          <XCircle className="w-3.5 h-3.5 text-zinc-500" />
                          <span>{t("mobile.firebase.notPresent")}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Audit Lifecycle Timestamps */}
                <div className="space-y-3 font-mono text-xs">
                  <h3 className="text-xs uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{t("mobile.firebase.auditLifecycleTitle")}</span>
                  </h3>

                  <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-950/40 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">{t("mobile.firebase.createdRegistered")}</span>
                      <span className="text-zinc-300">{formatAppDate(selectedApp.createdAt)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">{t("mobile.firebase.lastUpdated")}</span>
                      <span className="text-zinc-300">{formatAppDate(selectedApp.updatedAt)}</span>
                    </div>
                  </div>
                </div>

                {/* Unregistered Callout & Action */}
                {selectedApp.status === "NotRegistered" && (
                  <div className="p-4 rounded-xl border border-orange-500/30 bg-orange-500/5 space-y-3">
                    <div className="flex items-center gap-2 text-orange-400 font-bold font-mono text-xs">
                      <Flame className="w-4 h-4" />
                      <span>{t("mobile.firebase.readyForProvisioning")}</span>
                    </div>
                    <p className="text-xs text-muted-foreground font-sans">
                      {t("mobile.firebase.unregisteredCallout")}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleOpenProvisionModal(selectedApp)}
                      className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-500 active:scale-[0.96] text-white font-medium rounded-lg transition-[transform,background-color] cursor-pointer flex items-center justify-center gap-2 text-xs font-mono shadow-[0_0_15px_rgba(249,115,22,0.3)] select-none"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{t("mobile.firebase.provisionFirebaseAppBtn")}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-zinc-800 bg-zinc-950/60 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  className="px-4 py-2 text-xs font-mono font-medium rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 active:scale-[0.96] transition-[transform,background-color] cursor-pointer select-none"
                >
                  {t("mobile.shared.closeDetailsUpper")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Provisioning Confirmation Dialog */}
      {isProvisionModalOpen && provisionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400">
                  <Flame className="w-5 h-5 text-orange-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white font-mono">{t("mobile.firebase.modalTitle")}</h3>
                  <p className="text-xs text-muted-foreground font-mono">
                    {t("mobile.firebase.modalSubtitle")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isProvisioning}
                onClick={() => setIsProvisionModalOpen(false)}
                aria-label={t("common.close")}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer select-none disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 font-mono text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("mobile.firebase.modalTenantEnterprise")}</span>
                <span className="text-white font-bold">{provisionTarget.tenantName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("mobile.firebase.tenantSlugLabel")}</span>
                <span className="text-primary font-bold uppercase">{provisionTarget.tenantId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("mobile.firebase.modalDerivedPackage")}</span>
                <span className="text-orange-400 font-semibold">{provisionTarget.packageName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("mobile.firebase.modalTargetProject")}</span>
                <span className="text-zinc-300">{provisionTarget.firebaseProjectId}</span>
              </div>
            </div>

            <div className="text-xs text-zinc-400 font-sans leading-relaxed bg-zinc-950/40 p-3 rounded border border-zinc-800/60">
              {t("mobile.firebase.modalInfoNote")}
            </div>

            {provisionError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-mono space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{t("mobile.firebase.provisioningFailedTitle")}</span>
                </div>
                <div>{provisionError}</div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isProvisioning}
                onClick={() => setIsProvisionModalOpen(false)}
                className="px-4 py-2 text-xs font-mono uppercase bg-zinc-800 text-muted-foreground rounded-lg hover:bg-zinc-700 active:scale-[0.96] transition-[transform,background-color] cursor-pointer disabled:opacity-50 select-none"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                disabled={isProvisioning}
                onClick={() => void handleExecuteProvision()}
                className="px-4 py-2 text-xs font-mono bg-orange-600 hover:bg-orange-500 text-white font-medium rounded-lg active:scale-[0.96] transition-[transform,background-color] flex items-center gap-2 cursor-pointer disabled:opacity-50 select-none shadow-[0_0_15px_rgba(249,115,22,0.3)]"
              >
                {isProvisioning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t("mobile.firebase.provisioningBtn")}</span>
                  </>
                ) : (
                  <>
                    <Flame className="w-3.5 h-3.5" />
                    <span>{t("mobile.firebase.confirmProvisionBtn")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
