"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Sparkles,
  Smartphone,
  RefreshCw,
  Download,
  CheckCircle2,
  Loader2,
  Eye,
  Copy,
  Check,
  ShieldCheck,
  Search,
  X,
  AlertTriangle,
  HardDrive,
  Calendar,
  User,
  History,
  Tag,
  Send,
  Flame
} from "lucide-react";
import { MobileRelease, MobileTenantSummary, MobileTenantUser } from "@/types/mobile";
import { useI18n } from "@/i18n/I18nProvider";

export default function MobileReleasesPage() {
  const { t, formatDateTime, formatFileSize, formatNumber } = useI18n();
  const [releases, setReleases] = useState<MobileRelease[]>([]);
  const [currentReleases, setCurrentReleases] = useState<MobileRelease[]>([]);
  const [tenants, setTenants] = useState<MobileTenantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [tenantFilter, setTenantFilter] = useState<string>("ALL");

  // Slide-over drawer state
  const [selectedRelease, setSelectedRelease] = useState<MobileRelease | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  // Download UX state
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Send Mobile App Modal state
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [sendTargetRelease, setSendTargetRelease] = useState<MobileRelease | null>(null);
  const [tenantUsers, setTenantUsers] = useState<MobileTenantUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [userLoadError, setUserLoadError] = useState("");

  const fetchReleasesData = useCallback(async () => {
    setLoading(true);
    try {
      const [releasesRes, currentRes, tenantsRes] = await Promise.all([
        fetch("/api/mobile/releases"),
        fetch("/api/mobile/releases/current"),
        fetch("/api/mobile/tenants"),
      ]);

      if (!releasesRes.ok) {
        throw new Error(t("mobile.releases.loadStatusError", { status: releasesRes.status }));
      }

      const releasesData: MobileRelease[] = await releasesRes.json();
      setReleases(releasesData);

      if (currentRes.ok) {
        const currentData: MobileRelease[] = await currentRes.json();
        setCurrentReleases(currentData);
      }

      if (tenantsRes.ok) {
        const tenantsData: MobileTenantSummary[] = await tenantsRes.json();
        setTenants(tenantsData);
      }

      setError("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("mobile.releases.loadError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchReleasesData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchReleasesData]);

  const formatReleaseDate = (isoString?: string | null): string => {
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

  const formatEnv = (env?: string | null) => {
    const lower = (env || "production").toLowerCase();
    if (lower === "staging") return t("mobile.shared.envStaging");
    if (lower === "development") return t("mobile.shared.envDevelopment");
    return t("mobile.shared.envProduction");
  };

  const handleCopySha256 = (sha: string) => {
    navigator.clipboard.writeText(sha);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  const handleOpenDetails = (release: MobileRelease) => {
    setSelectedRelease(release);
    setCopiedSha(false);
    setIsDrawerOpen(true);
  };

  const handleDownload = async (release: MobileRelease) => {
    setDownloadingId(release.id);
    try {
      const res = await fetch(`/api/mobile/builds/${release.mobileBuildId}/download`, {
        method: "POST",
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || t("mobile.releases.downloadHttpError", { status: res.status }));
      }

      const data = await res.json();
      if (!data.downloadUrl) {
        throw new Error(t("mobile.releases.noDownloadUrlError"));
      }

      const link = document.createElement("a");
      link.href = data.downloadUrl;
      link.download = data.fileName || `${release.tenantId}-v${release.version}.apk`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setToast({
        type: "success",
        message: t("mobile.releases.downloadInitiatedToast", {
          tenant: release.tenantId.toUpperCase(),
          version: release.version,
          buildNumber: release.buildNumber,
        }),
      });
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : t("mobile.releases.downloadFailedToast"),
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenSendModal = async (rel: MobileRelease) => {
    setSendTargetRelease(rel);
    setSendModalOpen(true);
    setLoadingUsers(true);
    setUserLoadError("");
    setTenantUsers([]);
    setSelectedUserId(null);

    try {
      const res = await fetch(`/api/mobile/tenants/${encodeURIComponent(rel.tenantId)}/users`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || t("mobile.releases.fetchUsersError", { status: res.status }));
      }
      const users: MobileTenantUser[] = await res.json();
      setTenantUsers(users);
      if (users.length > 0) {
        setSelectedUserId(users[0].id);
      }
    } catch (err: unknown) {
      setUserLoadError(err instanceof Error ? err.message : t("mobile.releases.loadUsersError"));
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleSendInvitation = async () => {
    if (!sendTargetRelease || !selectedUserId) return;
    const selectedUser = tenantUsers.find((u) => u.id === selectedUserId);
    setSendingEmail(true);

    try {
      const res = await fetch("/api/mobile/releases/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: sendTargetRelease.tenantId,
          userId: selectedUserId,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || data.error || t("mobile.releases.sendEmailHttpError", { status: res.status }));
      }

      const recipientName =
        selectedUser?.name?.trim() ||
        selectedUser?.fullName?.trim() ||
        selectedUser?.userName?.trim() ||
        selectedUser?.login?.trim() ||
        data.recipientName?.trim();

      const recipientIdentity =
        recipientName ||
        selectedUser?.email?.trim() ||
        data.recipient?.trim() ||
        data.recipientEmail?.trim() ||
        t("mobile.releases.recipientFallback");

      setToast({
        type: "success",
        message: t("mobile.releases.sendSuccessToast", { recipient: recipientIdentity }),
      });
      setSendModalOpen(false);
    } catch (err: unknown) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : t("mobile.releases.sendEmailFallbackError"),
      });
    } finally {
      setSendingEmail(false);
    }
  };

  const filteredReleases = useMemo(() => {
    return releases.filter((r) => {
      const matchesTenant = tenantFilter === "ALL" || r.tenantId.toLowerCase() === tenantFilter.toLowerCase();
      const search = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !search ||
        r.tenantId.toLowerCase().includes(search) ||
        r.version.toLowerCase().includes(search) ||
        (r.releaseNotes && r.releaseNotes.toLowerCase().includes(search)) ||
        (r.publishedByName && r.publishedByName.toLowerCase().includes(search)) ||
        (r.publishedByEmail && r.publishedByEmail.toLowerCase().includes(search)) ||
        (r.publishedBy && r.publishedBy.toLowerCase().includes(search)) ||
        (r.sha256 && r.sha256.toLowerCase().includes(search));

      return matchesTenant && matchesSearch;
    });
  }, [releases, tenantFilter, searchTerm]);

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
            className="px-4 py-2 rounded-lg text-sm font-medium font-mono text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-[background-color,color] flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Flame className="w-4 h-4" />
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
            className="px-4 py-2 rounded-lg text-sm font-medium font-mono bg-primary/10 text-primary border border-primary/20 flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t("mobile.tabs.releases")}</span>
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-white flex items-center gap-3">
              <Sparkles className="text-primary w-8 h-8" />
              <span>{t("mobile.releases.title")}</span>
            </h1>
            <p className="text-muted-foreground mt-1 text-sm font-sans">
              {t("mobile.releases.subtitle")}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void fetchReleasesData()}
              disabled={loading}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 active:scale-[0.96] text-white rounded-md transition-[transform,background-color] cursor-pointer flex items-center gap-2 text-sm font-mono border border-slate-700 select-none"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
              <span>{t("mobile.shared.refreshUpper")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg font-mono text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchReleasesData()}
            className="text-xs underline hover:text-white cursor-pointer font-bold"
          >
            {t("common.retry")}
          </button>
        </div>
      )}

      {/* Current Releases Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2 font-mono">
            <Tag className="w-5 h-5 text-emerald-400" />
            <span>{t("mobile.releases.activeCurrentTitle")}</span>
          </h2>
          <span className="text-xs font-mono text-muted-foreground">
            {currentReleases.length === 1
              ? t("mobile.releases.tenantsReleasedSingular", { count: formatNumber(currentReleases.length) })
              : t("mobile.releases.tenantsReleasedPlural", { count: formatNumber(currentReleases.length) })}
          </span>
        </div>

        {currentReleases.length === 0 && !loading ? (
          <div className="p-8 text-center text-muted-foreground font-mono text-sm border border-dashed border-zinc-800 rounded-xl bg-card/20 space-y-2">
            <div className="text-zinc-300 font-semibold">{t("mobile.releases.noPublishedTitle")}</div>
            <div className="text-xs text-muted-foreground max-w-md mx-auto">
              {t("mobile.releases.noPublishedBefore")}{" "}
              <Link href="/mobile/builds" className="text-primary underline">{t("mobile.releases.noPublishedLink")}</Link>{" "}
              {t("mobile.releases.noPublishedMid")}{" "}
              <strong>{t("mobile.releases.noPublishedStrong")}</strong>{" "}
              {t("mobile.releases.noPublishedAfter")}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {currentReleases.map((rel) => (
              <div
                key={rel.id}
                className="glass-panel p-5 rounded-xl border border-emerald-500/30 bg-card/40 space-y-4 hover:border-emerald-500/50 transition-colors shadow-[0_0_20px_rgba(16,185,129,0.06)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{t("mobile.releases.tenantEnterpriseLabel")}</div>
                    <div className="text-lg font-bold text-white font-mono mt-0.5">{rel.tenantId.toUpperCase()}</div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t("mobile.releases.currentReleaseBadge")}</span>
                  </span>
                </div>

                <div className="p-3 rounded-lg bg-zinc-950/60 border border-zinc-800/80 space-y-2 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("mobile.shared.versionColon")}</span>
                    <span className="text-white font-semibold tabular-nums">v{rel.version} (#{rel.buildNumber})</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("mobile.releases.publishedLabel")}</span>
                    <span className="text-zinc-300">{formatReleaseDate(rel.publishedAt)}</span>
                  </div>
                  <div className="flex justify-between items-start">
                    <span className="text-muted-foreground">{t("mobile.releases.publishedByLabel")}</span>
                    <div className="text-right max-w-[170px]">
                      <div className="text-zinc-300 truncate" title={rel.publishedByName || rel.publishedBy || t("mobile.shared.adminFallback")}>
                        {rel.publishedByName || rel.publishedBy || t("mobile.shared.adminFallback")}
                      </div>
                      {rel.publishedByEmail && rel.publishedByName && rel.publishedByEmail.toLowerCase() !== rel.publishedByName.toLowerCase() && (
                        <div className="text-[10px] text-zinc-400 font-mono truncate" title={rel.publishedByEmail}>
                          {rel.publishedByEmail}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t("mobile.releases.apkSizeLabel")}</span>
                    <span className="text-emerald-400 font-semibold tabular-nums">{formatFileSize(rel.artifactSize)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleDownload(rel)}
                    disabled={downloadingId === rel.id}
                    className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.96] text-white rounded-lg transition-[transform,background-color] cursor-pointer flex items-center justify-center gap-2 text-xs font-mono font-medium disabled:opacity-50 select-none shadow-[0_0_12px_rgba(16,185,129,0.25)]"
                  >
                    {downloadingId === rel.id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{t("mobile.releases.authorizing")}</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>{t("mobile.releases.downloadApk")}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleOpenSendModal(rel)}
                    className="flex-1 py-2 px-3 bg-corp-blue-600 hover:bg-corp-blue-500 active:scale-[0.96] text-white rounded-lg transition-[transform,background-color] cursor-pointer flex items-center justify-center gap-2 text-xs font-mono font-medium select-none shadow-[0_0_12px_rgba(20,70,160,0.25)]"
                    title={t("mobile.releases.sendMobileAppTooltip")}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t("mobile.releases.sendMobileApp")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenDetails(rel)}
                    className="p-2 bg-secondary hover:bg-secondary/80 active:scale-[0.96] text-secondary-foreground rounded-lg transition-[transform,background-color] cursor-pointer select-none"
                    title={t("mobile.releases.viewReleaseDetailsTooltip")}
                    aria-label={t("mobile.releases.viewReleaseDetailsTooltip")}
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Release History Header & Filters */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2 font-mono">
            <History className="w-5 h-5 text-primary" />
            <span>{t("mobile.releases.historyTitle")}</span>
          </h2>
          <span className="text-xs font-mono text-muted-foreground tabular-nums">
            {t("mobile.releases.showingReleases", {
              shown: formatNumber(filteredReleases.length),
              total: formatNumber(releases.length),
            })}
          </span>
        </div>

        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-card/50 p-4 rounded-xl border border-border">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder={t("mobile.releases.searchPlaceholder")}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-background border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-mono text-muted-foreground uppercase">{t("mobile.shared.tenantColon")}</label>
            <select
              value={tenantFilter}
              onChange={(e) => setTenantFilter(e.target.value)}
              className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary font-mono"
            >
              <option value="ALL">{t("mobile.shared.allTenants").toUpperCase()}</option>
              {tenants.map((tenant) => (
                <option key={tenant.slug} value={tenant.slug}>
                  {tenant.name.toUpperCase()} ({tenant.slug})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Releases Table */}
        <div className="glass-panel border border-border rounded-xl overflow-hidden bg-card/40">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-border/80 bg-muted/30 text-muted-foreground uppercase tracking-wider text-[11px]">
                  <th className="p-3 pl-4">{t("mobile.releases.colTenant")}</th>
                  <th className="p-3">{t("mobile.releases.colVersion")}</th>
                  <th className="p-3">{t("mobile.releases.colBuildNum")}</th>
                  <th className="p-3">{t("mobile.releases.colReleaseState")}</th>
                  <th className="p-3">{t("mobile.releases.colApkArtifact")}</th>
                  <th className="p-3">{t("mobile.releases.colPublishedDate")}</th>
                  <th className="p-3">{t("mobile.releases.colPublishedBy")}</th>
                  <th className="p-3 pr-4 text-right">{t("mobile.releases.colActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {loading && releases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                        <span>{t("mobile.releases.loadingRecords")}</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredReleases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-muted-foreground">
                      {t("mobile.releases.noMatchingRecords")}
                    </td>
                  </tr>
                ) : (
                  filteredReleases.map((rel) => (
                    <tr
                      key={rel.id}
                      className="hover:bg-muted/20 transition-colors group cursor-pointer"
                      onClick={() => handleOpenDetails(rel)}
                    >
                      <td className="p-3 pl-4 font-bold text-white">
                        {rel.tenantId.toUpperCase()}
                      </td>
                      <td className="p-3 text-white tabular-nums">
                        v{rel.version}
                      </td>
                      <td className="p-3 text-muted-foreground tabular-nums">
                        #{rel.buildNumber}
                      </td>
                      <td className="p-3">
                        {rel.isCurrent ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" />
                            {t("mobile.releases.currentBadge")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-800 text-zinc-400 border border-zinc-700">
                            {t("mobile.releases.previousBadge")}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-zinc-300">
                        <div className="flex items-center gap-2">
                          <HardDrive className="w-3.5 h-3.5 text-muted-foreground" />
                          <span>{formatFileSize(rel.artifactSize)}</span>
                        </div>
                      </td>
                      <td className="p-3 text-muted-foreground whitespace-nowrap">
                        {formatReleaseDate(rel.publishedAt)}
                      </td>
                      <td className="p-3 text-zinc-300 max-w-[160px]">
                        <div className="truncate text-xs font-medium text-zinc-200" title={rel.publishedByName || rel.publishedBy || t("mobile.shared.adminFallback")}>
                          {rel.publishedByName || rel.publishedBy || t("mobile.shared.adminFallback")}
                        </div>
                        {rel.publishedByEmail && rel.publishedByName && rel.publishedByEmail.toLowerCase() !== rel.publishedByName.toLowerCase() && (
                          <div className="truncate text-[10px] text-zinc-400 font-mono" title={rel.publishedByEmail}>
                            {rel.publishedByEmail}
                          </div>
                        )}
                      </td>
                      <td className="p-3 pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDownload(rel)}
                            disabled={downloadingId === rel.id}
                            className="p-1.5 hover:bg-emerald-500/20 text-emerald-400 rounded transition-colors cursor-pointer disabled:opacity-50 select-none"
                            title={t("mobile.releases.downloadApk")}
                            aria-label={t("mobile.releases.downloadApk")}
                          >
                            {downloadingId === rel.id ? (
                              <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDetails(rel)}
                            className="p-1.5 hover:bg-zinc-800 text-muted-foreground hover:text-white rounded transition-colors cursor-pointer select-none"
                            title={t("mobile.releases.viewDetailsTooltip")}
                            aria-label={t("mobile.releases.viewDetailsTooltip")}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Slide-over Release Details Drawer */}
      {isDrawerOpen && selectedRelease && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity animate-in fade-in duration-300"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-zinc-900 border-l border-zinc-800 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
              {/* Drawer Header */}
              <div className="p-5 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/80">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white font-mono flex items-center gap-2">
                      <span>{selectedRelease.tenantId.toUpperCase()}</span>
                      <span className="text-muted-foreground">v{selectedRelease.version}</span>
                    </h2>
                    <p className="text-xs text-muted-foreground font-mono">
                      {t("mobile.releases.releaseBuildSubtitle", {
                        releaseId: selectedRelease.id,
                        buildNumber: selectedRelease.buildNumber,
                      })}
                    </p>
                  </div>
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

              {/* Drawer Content */}
              <div className="flex-1 overflow-y-auto p-5 space-y-6">
                <div className={`p-4 rounded-xl border flex items-center justify-between ${
                  selectedRelease.isCurrent
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-zinc-800 bg-zinc-950/60"
                }`}>
                  <div className="flex items-center gap-2.5">
                    {selectedRelease.isCurrent ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <History className="w-5 h-5 text-zinc-400" />
                    )}
                    <div>
                      <div className="text-xs font-bold font-mono text-white">
                        {selectedRelease.isCurrent ? t("mobile.shared.currentActiveRelease") : t("mobile.releases.previousReleaseBanner")}
                      </div>
                      <div className="text-[11px] text-muted-foreground font-sans">
                        {selectedRelease.isCurrent
                          ? t("mobile.releases.currentReleaseDesc")
                          : t("mobile.releases.previousReleaseDesc")}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Release Metadata */}
                <div className="space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-primary" />
                    {t("mobile.releases.releaseMetadataTitle")}
                  </h3>
                  <div className="bg-zinc-950/50 rounded-xl border border-zinc-800/80 divide-y divide-zinc-800/60 font-mono text-xs">
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.releases.tenantLabel")}</span>
                      <span className="text-white font-bold">{selectedRelease.tenantId.toUpperCase()}</span>
                    </div>
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.releases.versionLabel")}</span>
                      <span className="text-white">v{selectedRelease.version}</span>
                    </div>
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.releases.buildNumberLabel")}</span>
                      <span className="text-white">#{selectedRelease.buildNumber}</span>
                    </div>
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.releases.environmentLabel")}</span>
                      <span className="text-white">{formatEnv(selectedRelease.environment)}</span>
                    </div>
                    <div className="p-3 flex justify-between items-center">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-muted-foreground" />
                        {t("mobile.releases.publishedAtLabel")}
                      </span>
                      <span className="text-zinc-300">{formatReleaseDate(selectedRelease.publishedAt)}</span>
                    </div>
                    <div className="p-3 flex justify-between items-center gap-3">
                      <span className="text-muted-foreground flex items-center gap-1 shrink-0">
                        <User className="w-3 h-3 text-muted-foreground" />
                        {t("mobile.releases.publishedByTitle")}
                      </span>
                      <div className="text-right max-w-[220px]">
                        <div className="text-zinc-200 font-medium truncate" title={selectedRelease.publishedByName || selectedRelease.publishedBy || t("mobile.shared.adminFallback")}>
                          {selectedRelease.publishedByName || selectedRelease.publishedBy || t("mobile.shared.adminFallback")}
                        </div>
                        {selectedRelease.publishedByEmail && selectedRelease.publishedByName && selectedRelease.publishedByEmail.toLowerCase() !== selectedRelease.publishedByName.toLowerCase() && (
                          <div className="text-[11px] text-zinc-400 font-mono truncate" title={selectedRelease.publishedByEmail}>
                            {selectedRelease.publishedByEmail}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Release Notes */}
                {selectedRelease.releaseNotes && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-semibold">
                      {t("mobile.shared.releaseNotesTitle")}
                    </h3>
                    <div className="p-3 rounded-xl bg-zinc-950/50 border border-zinc-800 text-xs text-zinc-300 leading-relaxed font-sans">
                      {selectedRelease.releaseNotes}
                    </div>
                  </div>
                )}

                {/* Artifact Details Section */}
                <div className="space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-primary" />
                    {t("mobile.shared.binaryArtifactDetails")}
                  </h3>

                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-400" />
                        <span className="font-semibold text-xs text-emerald-400 font-mono">{t("mobile.shared.signedProductionApk")}</span>
                      </div>
                      <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                        {t("statuses.verified")}
                      </span>
                    </div>

                    <div className="space-y-2 font-mono text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{t("mobile.shared.filenameLabel")}</span>
                        <span className="text-white font-medium">{selectedRelease.artifactFileName || `${selectedRelease.tenantId.toUpperCase()}-${selectedRelease.version}-${selectedRelease.buildNumber}.apk`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{t("mobile.shared.sizeLabel")}</span>
                        <span className="text-white font-bold">{formatFileSize(selectedRelease.artifactSize)}</span>
                      </div>
                      {selectedRelease.artifactSize && (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{t("mobile.shared.bytesLabel")}</span>
                          <span className="text-zinc-400 tabular-nums">
                            {formatNumber(selectedRelease.artifactSize)} {t("common.bytes")}
                          </span>
                        </div>
                      )}

                      {selectedRelease.sha256 && (
                        <div className="pt-2 space-y-1.5">
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>{t("mobile.shared.sha256ChecksumLabel")}</span>
                            <button
                              type="button"
                              onClick={() => handleCopySha256(selectedRelease.sha256!)}
                              className="text-xs text-primary hover:text-primary/80 font-mono flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              {copiedSha ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-400">{t("common.copied")}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{t("mobile.shared.copySha256")}</span>
                                </>
                              )}
                            </button>
                          </div>
                          <div className="bg-zinc-950 p-2.5 rounded-lg border border-zinc-800 font-mono text-xs text-emerald-300 break-all select-all">
                            {selectedRelease.sha256}
                          </div>
                        </div>
                      )}

                      <div className="pt-2 space-y-2">
                        <button
                          type="button"
                          onClick={() => void handleDownload(selectedRelease)}
                          disabled={downloadingId === selectedRelease.id}
                          className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.96] text-white font-medium rounded-lg transition-[transform,background-color] cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.3)] disabled:opacity-50 select-none text-sm font-mono"
                        >
                          {downloadingId === selectedRelease.id ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>{t("mobile.shared.preparingDownload")}</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-4 h-4" />
                              <span>{t("mobile.shared.downloadApkBinary")}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleOpenSendModal(selectedRelease)}
                          className="w-full py-2.5 px-4 bg-corp-blue-600 hover:bg-corp-blue-500 active:scale-[0.96] text-white font-medium rounded-lg transition-[transform,background-color] cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(20,70,160,0.3)] select-none text-sm font-mono"
                        >
                          <Send className="w-4 h-4" />
                          <span>{t("mobile.releases.sendToTenantUserBtn")}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-zinc-800 bg-zinc-900/60 flex justify-end">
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

      {/* Send Mobile App Dialog */}
      {sendModalOpen && sendTargetRelease && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl p-6 space-y-5 animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-corp-blue-500/10 border border-corp-blue-500/20 text-corp-blue-400">
                  <Send className="w-5 h-5 text-corp-blue-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white font-mono">{t("mobile.releases.sendModalTitle")}</h3>
                  <p className="text-xs text-muted-foreground font-mono">
                    {t("mobile.releases.sendModalSubtitle")}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSendModalOpen(false)}
                aria-label={t("common.close")}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer select-none"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 font-mono text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("mobile.releases.applicationLabel")}</span>
                <span className="text-white font-bold">
                  {t("mobile.releases.mobileAppSuffix", { tenant: sendTargetRelease.tenantId.toUpperCase() })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("mobile.shared.versionColon")}</span>
                <span className="text-emerald-400 font-semibold tabular-nums">
                  {t("mobile.releases.versionWithBuild", {
                    version: sendTargetRelease.version,
                    buildNumber: sendTargetRelease.buildNumber,
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t("mobile.releases.portalLinkLabel")}</span>
                <span className="text-corp-blue-400 truncate max-w-[200px]">
                  https://{sendTargetRelease.tenantId.toLowerCase()}.acya.site/mobile-app
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-mono font-medium text-zinc-300 block">
                {t("mobile.releases.recipientUserLabel")}
              </label>
              {loadingUsers ? (
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-center gap-2 text-xs font-mono text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin text-corp-blue-400" />
                  <span>{t("mobile.releases.loadingTenantUsers")}</span>
                </div>
              ) : userLoadError ? (
                <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-mono">
                  {userLoadError}
                </div>
              ) : tenantUsers.length === 0 ? (
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-muted-foreground">
                  {t("mobile.releases.noActiveUsersFound", { tenant: sendTargetRelease.tenantId.toUpperCase() })}
                </div>
              ) : (
                <div className="space-y-3">
                  <select
                    value={selectedUserId || ""}
                    onChange={(e) => setSelectedUserId(Number(e.target.value))}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 text-xs font-mono text-white focus:outline-none focus:border-corp-blue-500 cursor-pointer"
                  >
                    {tenantUsers.map((u) => {
                      const userDisplayName =
                        u.name?.trim() ||
                        u.fullName?.trim() ||
                        u.userName?.trim() ||
                        u.login?.trim();
                      const userEmail = u.email?.trim();
                      const optionLabel = userDisplayName
                        ? `${userDisplayName} (${userEmail || t("mobile.releases.noEmailDefined")})`
                        : userEmail || t("mobile.releases.userFallback", { id: u.id });
                      return (
                        <option key={u.id} value={u.id}>
                          {optionLabel}
                        </option>
                      );
                    })}
                  </select>

                  {(() => {
                    const sel = tenantUsers.find((u) => u.id === selectedUserId);
                    if (!sel) return null;
                    const displayName =
                      sel.name?.trim() ||
                      sel.fullName?.trim() ||
                      sel.userName?.trim() ||
                      sel.login?.trim() ||
                      t("mobile.releases.nameUnavailable");
                    return (
                      <div className="p-3 rounded-lg bg-zinc-950/50 border border-zinc-800/60 font-mono text-xs space-y-1">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{t("mobile.releases.nameLabel")}</span>
                          <span className="text-white font-medium">{displayName}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{t("mobile.releases.emailLabel")}</span>
                          <span className="text-corp-blue-400 font-medium">{sel.email || t("mobile.releases.noEmailDefined")}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setSendModalOpen(false)}
                disabled={sendingEmail}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 active:scale-[0.96] text-white rounded-lg text-xs font-mono font-medium transition-[transform,background-color] cursor-pointer disabled:opacity-50"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleSendInvitation()}
                disabled={sendingEmail || loadingUsers || !selectedUserId || tenantUsers.length === 0}
                className="px-4 py-2 bg-corp-blue-600 hover:bg-corp-blue-500 active:scale-[0.96] text-white rounded-lg text-xs font-mono font-medium transition-[transform,background-color] cursor-pointer flex items-center gap-2 disabled:opacity-50 shadow-md shadow-corp-blue-600/20"
              >
                {sendingEmail ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t("mobile.releases.sendingInvitation")}</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>{t("mobile.releases.sendMobileApp")}</span>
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
