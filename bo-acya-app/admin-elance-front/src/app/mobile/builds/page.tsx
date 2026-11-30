"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  Smartphone,
  RefreshCw,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Eye,
  Copy,
  Check,
  ShieldCheck,
  Search,
  Plus,
  X,
  GitBranch,
  GitCommit,
  FileCode2,
  AlertTriangle,
  HardDrive,
  Sparkles,
  Flame
} from "lucide-react";
import Link from "next/link";
import { MobileBuild, MobileBuildStatus, MobileRelease, MobileTenantSummary, NextMobileVersionInfo } from "@/types/mobile";
import { useI18n } from "@/i18n/I18nProvider";

export default function MobileBuildsPage() {
  const { t, tStatus, formatDateTime, formatFileSize, formatNumber } = useI18n();
  const [builds, setBuilds] = useState<MobileBuild[]>([]);
  const [currentReleasesCount, setCurrentReleasesCount] = useState<number>(0);
  const [currentReleaseMap, setCurrentReleaseMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [tenantFilter, setTenantFilter] = useState<string>("ALL");

  // Slide-over drawer state
  const [selectedBuild, setSelectedBuild] = useState<MobileBuild | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);

  // Publish Release Modal State
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [publishTarget, setPublishTarget] = useState<MobileBuild | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");

  // Download UX state
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Create build modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [tenants, setTenants] = useState<MobileTenantSummary[]>([]);
  const [loadingTenants, setLoadingTenants] = useState(false);

  // Form fields
  const [formTenantId, setFormTenantId] = useState("");
  const [formVersion, setFormVersion] = useState("1.0.0");
  const [formEnvironment, setFormEnvironment] = useState("production");
  const [formGitBranch, setFormGitBranch] = useState("main");
  const [formReleaseNotes, setFormReleaseNotes] = useState("");

  // Version suggestion state
  const [versionInfo, setVersionInfo] = useState<NextMobileVersionInfo | null>(null);
  const [loadingVersionInfo, setLoadingVersionInfo] = useState(false);
  const [versionInfoError, setVersionInfoError] = useState("");
  const [isVersionUserEdited, setIsVersionUserEdited] = useState(false);
  const versionRequestIdRef = useRef<number>(0);

  // Track previous statuses to show live transition notifications
  const prevStatusesRef = useRef<Map<number, MobileBuildStatus>>(new Map());

  const fetchBuilds = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true);

    try {
      const [buildsRes, currentReleasesRes] = await Promise.all([
        fetch("/api/mobile/builds"),
        fetch("/api/mobile/releases/current"),
      ]);

      if (!buildsRes.ok) {
        const errorData = await buildsRes.json().catch(() => ({}));
        throw new Error(errorData.error || t("mobile.firebase.httpError", { status: buildsRes.status }));
      }

      const data: MobileBuild[] = await buildsRes.json();
      setBuilds(data);

      if (currentReleasesRes.ok) {
        const currentData: MobileRelease[] = await currentReleasesRes.json();
        setCurrentReleasesCount(currentData.length);
        const map: Record<string, number> = {};
        currentData.forEach((rel) => {
          map[rel.tenantId.toLowerCase()] = rel.mobileBuildId;
        });
        setCurrentReleaseMap(map);
      }

      setError("");
    } catch (err: unknown) {
      if (!isPolling) {
        setError(err instanceof Error ? err.message : t("mobile.builds.loadError"));
      }
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, [t]);

  const handleOpenPublishModal = (build: MobileBuild) => {
    setPublishTarget(build);
    setPublishError("");
    setIsPublishModalOpen(true);
  };

  const handleExecutePublish = async () => {
    if (!publishTarget) return;
    setPublishing(true);
    setPublishError("");

    try {
      const res = await fetch(`/api/mobile/builds/${publishTarget.id}/publish`, {
        method: "POST",
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || t("mobile.builds.publishStatusError", { status: res.status }));
      }

      setIsPublishModalOpen(false);
      setToast({
        type: "success",
        message: t("mobile.builds.publishSuccessToast", {
          tenant: publishTarget.tenantId.toUpperCase(),
          version: publishTarget.version,
          buildNumber: publishTarget.buildNumber,
        }),
      });

      await fetchBuilds(false);
    } catch (err: unknown) {
      setPublishError(err instanceof Error ? err.message : t("mobile.builds.publishError"));
    } finally {
      setPublishing(false);
    }
  };

  const fetchNextVersion = useCallback(async (tenantSlug: string, forceUpdate = false) => {
    if (!tenantSlug.trim()) {
      setVersionInfo(null);
      return;
    }

    const currentReqId = ++versionRequestIdRef.current;
    setLoadingVersionInfo(true);
    setVersionInfoError("");

    try {
      const res = await fetch(`/api/mobile/builds/next-version?tenantId=${encodeURIComponent(tenantSlug.trim().toLowerCase())}`);
      const data = await res.json().catch(() => ({}));

      if (currentReqId !== versionRequestIdRef.current) return;

      if (!res.ok) {
        throw new Error(data.error || data.message || t("mobile.builds.fetchNextVersionError", { status: res.status }));
      }

      const info: NextMobileVersionInfo = data;
      setVersionInfo(info);

      if (!isVersionUserEdited || forceUpdate) {
        setFormVersion(info.suggestedVersion);
        if (forceUpdate) setIsVersionUserEdited(false);
      }
    } catch (err: unknown) {
      if (currentReqId === versionRequestIdRef.current) {
        setVersionInfoError(err instanceof Error ? err.message : t("mobile.builds.loadVersionError"));
      }
    } finally {
      if (currentReqId === versionRequestIdRef.current) {
        setLoadingVersionInfo(false);
      }
    }
  }, [isVersionUserEdited, t]);

  const fetchTenants = useCallback(async () => {
    setLoadingTenants(true);
    try {
      const res = await fetch("/api/mobile/tenants");
      if (res.ok) {
        const data: MobileTenantSummary[] = await res.json();
        setTenants(data);
        if (!formTenantId && data.length > 0) {
          const defaultTenant = (data.find((item) => item.slug === "socofeb") || data[0]).slug;
          setFormTenantId(defaultTenant);
          void fetchNextVersion(defaultTenant, true);
        } else if (formTenantId) {
          void fetchNextVersion(formTenantId, false);
        }
      }
    } catch (err) {
      console.error("Failed to load tenants:", err);
    } finally {
      setLoadingTenants(false);
    }
  }, [formTenantId, fetchNextVersion]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchBuilds(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchBuilds]);

  useEffect(() => {
    if (builds.length === 0) return;

    let pendingToast: { type: "success" | "error"; message: string } | null = null;
    builds.forEach((b) => {
      const prev = prevStatusesRef.current.get(b.id);
      if (prev && (prev === "Pending" || prev === "Building")) {
        if (b.status === "Succeeded") {
          pendingToast = {
            type: "success",
            message: t("mobile.builds.buildSucceededToast", {
              buildNumber: b.buildNumber,
              tenant: b.tenantId.toUpperCase(),
            }),
          };
        } else if (b.status === "Failed" || b.status === "Cancelled") {
          pendingToast = {
            type: "error",
            message: t("mobile.builds.buildFailedToast", {
              buildNumber: b.buildNumber,
              tenant: b.tenantId.toUpperCase(),
              reason: b.errorMessage || t("mobile.builds.ciBuildErrorFallback"),
            }),
          };
        }
      }
      prevStatusesRef.current.set(b.id, b.status);
    });

    const updatedSelected = selectedBuild
      ? builds.find(
          (b) =>
            b.id === selectedBuild.id &&
            (b.status !== selectedBuild.status || b.artifactSize !== selectedBuild.artifactSize)
        )
      : undefined;

    if (!pendingToast && !updatedSelected) return;

    const timer = setTimeout(() => {
      if (pendingToast) setToast(pendingToast);
      if (updatedSelected) setSelectedBuild(updatedSelected);
    }, 0);
    return () => clearTimeout(timer);
  }, [builds, selectedBuild, t]);

  useEffect(() => {
    const hasActiveBuilds = builds.some(
      (b) => b.status === "Pending" || b.status === "Building"
    );

    if (!hasActiveBuilds) return;

    const timer = setInterval(() => {
      void fetchBuilds(true);
    }, 10_000);

    return () => clearInterval(timer);
  }, [builds, fetchBuilds]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const uniqueTenants = useMemo(() => {
    const set = new Set<string>();
    builds.forEach((b) => {
      if (b.tenantId) set.add(b.tenantId.toLowerCase());
    });
    return Array.from(set).sort();
  }, [builds]);

  const filteredBuilds = useMemo(() => {
    return builds.filter((b) => {
      if (statusFilter !== "ALL" && b.status.toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (tenantFilter !== "ALL" && b.tenantId.toLowerCase() !== tenantFilter.toLowerCase()) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchTenant = b.tenantId?.toLowerCase().includes(q);
        const matchVersion = b.version?.toLowerCase().includes(q);
        const matchBuildNum = `#${b.buildNumber}`.includes(q);
        const matchNotes = b.releaseNotes?.toLowerCase().includes(q);
        const matchCommit = b.gitCommitHash?.toLowerCase().includes(q);
        if (!matchTenant && !matchVersion && !matchBuildNum && !matchNotes && !matchCommit) {
          return false;
        }
      }
      return true;
    });
  }, [builds, statusFilter, tenantFilter, searchTerm]);

  const formatBuildDate = (dateString: string | null | undefined): string => {
    return formatDateTime(dateString, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  };

  const formatEnv = (env?: string | null) => {
    const lower = (env || "production").toLowerCase();
    if (lower === "staging") return t("mobile.shared.envStaging");
    if (lower === "development") return t("mobile.shared.envDevelopment");
    return t("mobile.shared.envProduction");
  };

  const renderStatusBadge = (status: MobileBuildStatus) => {
    switch (status) {
      case "Succeeded":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            {t("statuses.succeeded")}
          </span>
        );
      case "Building":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20 animate-pulse">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
            {t("statuses.building")}
          </span>
        );
      case "Pending":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-300 border border-slate-500/20">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            {t("statuses.pending")}
          </span>
        );
      case "Failed":
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="w-3.5 h-3.5 text-rose-400" />
            {tStatus(status)}
          </span>
        );
    }
  };

  const handleDownload = async (build: MobileBuild) => {
    if (build.status !== "Succeeded") return;

    setDownloadingId(build.id);
    setToast(null);

    try {
      const res = await fetch(`/api/mobile/builds/${build.id}/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) {
        throw new Error(t("mobile.builds.downloadError"));
      }

      const data = await res.json();
      if (!data.downloadUrl) {
        throw new Error(t("mobile.builds.downloadError"));
      }

      const link = document.createElement("a");
      link.href = data.downloadUrl;
      link.setAttribute("download", data.fileName || `${build.tenantId.toUpperCase()}-${build.version}-${build.buildNumber}.apk`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setToast({ type: "success", message: t("mobile.builds.downloadStartedToast") });
    } catch (err: unknown) {
      console.error("Download failed:", err);
      setToast({ type: "error", message: t("mobile.builds.downloadError") });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopySha256 = (sha: string) => {
    navigator.clipboard.writeText(sha);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  const handleOpenDetails = (build: MobileBuild) => {
    setSelectedBuild(build);
    setCopiedSha(false);
    setIsDrawerOpen(true);
  };

  const openCreateModal = () => {
    setCreateError("");
    setIsVersionUserEdited(false);
    setIsCreateModalOpen(true);
    void fetchTenants();
  };

  const handleCreateBuild = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");

    if (!formTenantId.trim()) {
      setCreateError(t("mobile.builds.selectTenantError"));
      return;
    }

    const semVerRegex = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;
    if (!semVerRegex.test(formVersion.trim())) {
      setCreateError(t("mobile.builds.invalidSemVerError"));
      return;
    }

    if (!formGitBranch.trim()) {
      setCreateError(t("mobile.builds.emptyBranchError"));
      return;
    }

    setCreating(true);

    try {
      const res = await fetch("/api/mobile/builds", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          tenantId: formTenantId.trim().toLowerCase(),
          version: formVersion.trim().replace(/^v/, ""),
          environment: formEnvironment,
          gitBranch: formGitBranch.trim(),
          releaseNotes: formReleaseNotes.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || t("mobile.builds.createStatusError", { status: res.status }));
      }

      const newBuild: MobileBuild = data;

      setIsCreateModalOpen(false);
      setFormReleaseNotes("");
      setToast({
        type: "success",
        message: t("mobile.builds.createSuccessToast", {
          buildNumber: newBuild.buildNumber,
          tenant: newBuild.tenantId.toUpperCase(),
        }),
      });

      await fetchBuilds(false);

      setSelectedBuild(newBuild);
      setCopiedSha(false);
      setIsDrawerOpen(true);
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : t("mobile.builds.createError"));
    } finally {
      setCreating(false);
    }
  };

  const latestSucceeded = builds.find((b) => b.status === "Succeeded");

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
            className="px-4 py-2 rounded-lg text-sm font-medium font-mono bg-primary/10 text-primary border border-primary/20 flex items-center gap-2 cursor-pointer whitespace-nowrap"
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
              <Smartphone className="text-primary w-8 h-8" />
              <span>{t("mobile.builds.title")}</span>
            </h1>
            <p className="text-muted-foreground mt-1 text-sm font-sans">
              {t("mobile.builds.subtitle")}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 bg-primary hover:bg-primary/90 active:scale-[0.96] text-primary-foreground font-medium rounded-md transition-[transform,background-color] cursor-pointer flex items-center gap-2 text-sm select-none shadow-[0_0_15px_rgba(59,130,246,0.25)] font-mono"
            >
              <Plus className="w-4 h-4" />
              <span>{t("mobile.builds.createBuildBtn")}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchBuilds(false)}
              disabled={loading}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 active:scale-[0.96] text-white rounded-md transition-[transform,background-color] cursor-pointer flex items-center gap-2 text-sm font-mono border border-slate-700 select-none"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
              <span>{t("mobile.shared.refreshUpper")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="glass-panel p-4 rounded-xl border border-border/50 bg-card/40">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{t("mobile.builds.metricTotalBuilds")}</div>
          <div className="text-2xl font-bold font-mono text-white mt-1 tabular-nums">{formatNumber(builds.length)}</div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-emerald-500/20 bg-card/40">
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">{t("mobile.builds.metricSucceeded")}</div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1 tabular-nums">
            {formatNumber(builds.filter((b) => b.status === "Succeeded").length)}
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-rose-500/20 bg-card/40">
          <div className="text-xs font-mono text-rose-400 uppercase tracking-wider">{t("mobile.builds.metricFailedIncomplete")}</div>
          <div className="text-2xl font-bold font-mono text-rose-400 mt-1 tabular-nums">
            {formatNumber(builds.filter((b) => b.status === "Failed" || b.status === "Cancelled").length)}
          </div>
        </div>
        <div className="glass-panel p-4 rounded-xl border border-border/50 bg-card/40">
          <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{t("mobile.builds.metricLatestProduction")}</div>
          <div className="text-sm font-semibold font-mono text-primary mt-2 truncate">
            {latestSucceeded
              ? `${latestSucceeded.tenantId.toUpperCase()} v${latestSucceeded.version} (#${latestSucceeded.buildNumber})`
              : t("common.none")}
          </div>
        </div>
        <Link
          href="/mobile/releases"
          className="glass-panel p-4 rounded-xl border border-emerald-500/30 bg-card/40 hover:border-emerald-500/60 transition-colors block cursor-pointer col-span-2 md:col-span-1"
        >
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider flex items-center justify-between">
            <span>{t("mobile.builds.metricCurrentReleases")}</span>
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-1 tabular-nums flex items-center justify-between">
            <span>{formatNumber(currentReleasesCount)}</span>
            <span className="text-[10px] font-sans font-normal text-muted-foreground underline">{t("mobile.builds.manageLink")}</span>
          </div>
        </Link>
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
            onClick={() => void fetchBuilds(false)}
            className="text-xs underline hover:text-white cursor-pointer font-bold"
          >
            {t("common.retry")}
          </button>
        </div>
      )}

      {/* Filters & Search Control Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-card/50 p-4 rounded-xl border border-border">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder={t("mobile.builds.searchPlaceholder")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-background border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-mono text-muted-foreground uppercase">{t("mobile.shared.tenantColon")}</label>
            <select
              value={tenantFilter}
              onChange={(e) => setTenantFilter(e.target.value)}
              className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary font-mono"
            >
              <option value="ALL">{t("mobile.shared.allTenants")}</option>
              {uniqueTenants.map((slug) => (
                <option key={slug} value={slug}>{slug.toUpperCase()}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-mono text-muted-foreground uppercase">{t("mobile.shared.statusColon")}</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary font-mono"
            >
              <option value="ALL">{t("mobile.shared.allStatuses")}</option>
              <option value="Succeeded">{t("statuses.succeeded")}</option>
              <option value="Building">{t("statuses.building")}</option>
              <option value="Pending">{t("statuses.pending")}</option>
              <option value="Failed">{t("statuses.failed")}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Builds Table */}
      <div className="glass-panel border border-border rounded-xl overflow-hidden bg-card/30">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 font-mono text-xs text-muted-foreground uppercase tracking-wider">
                <th className="py-3 px-4">{t("mobile.builds.colTenant")}</th>
                <th className="py-3 px-4">{t("mobile.builds.colVersionBuild")}</th>
                <th className="py-3 px-4">{t("mobile.builds.colEnvironment")}</th>
                <th className="py-3 px-4">{t("mobile.builds.colStatus")}</th>
                <th className="py-3 px-4">{t("mobile.builds.colCreated")}</th>
                <th className="py-3 px-4">{t("mobile.builds.colSize")}</th>
                <th className="py-3 px-4 text-right">{t("mobile.builds.colActions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {loading && builds.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground font-mono text-sm">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary mb-2" />
                    {t("mobile.builds.loadingBuilds")}
                  </td>
                </tr>
              ) : filteredBuilds.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground font-mono text-sm">
                    {t("mobile.builds.noBuildsFound")}
                  </td>
                </tr>
              ) : (
                filteredBuilds.map((build) => {
                  const isSucceeded = build.status === "Succeeded";
                  const isDownloading = downloadingId === build.id;

                  return (
                    <tr
                      key={build.id}
                      className="hover:bg-muted/30 transition-colors group cursor-pointer"
                      onClick={() => handleOpenDetails(build)}
                    >
                      <td className="py-3 px-4 font-mono font-medium text-foreground">
                        <span className="px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 text-xs font-bold">
                          {build.tenantId.toUpperCase()}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-mono">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-white">v{build.version}</span>
                          <span className="text-muted-foreground text-xs font-normal">#{build.buildNumber}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                        <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                          {formatEnv(build.environment)}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {renderStatusBadge(build.status)}
                      </td>

                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                        {formatBuildDate(build.createdAt)}
                      </td>

                      <td className="py-3 px-4 font-mono text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatFileSize(build.artifactSize)}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenDetails(build)}
                            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
                            title={t("mobile.builds.viewBuildDetailsTooltip")}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{t("common.view")}</span>
                          </button>

                          {isSucceeded ? (
                            <button
                              type="button"
                              onClick={() => void handleDownload(build)}
                              disabled={isDownloading}
                              className="px-2.5 py-1.5 bg-emerald-600/90 hover:bg-emerald-600 text-white rounded text-xs font-mono flex items-center gap-1.5 transition-[transform,background-color] active:scale-[0.96] cursor-pointer disabled:opacity-50 select-none shadow-[0_0_10px_rgba(16,185,129,0.2)]"
                              title={t("mobile.builds.downloadSignedApkTooltip")}
                            >
                              {isDownloading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>{t("common.download")}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="px-2.5 py-1.5 bg-zinc-800 text-zinc-500 rounded text-xs font-mono flex items-center gap-1.5 cursor-not-allowed border border-zinc-700/50 opacity-60"
                              title={t("mobile.builds.artifactUnavailableTooltip")}
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{t("common.download")}</span>
                            </button>
                          )}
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

      {/* CREATE MOBILE BUILD MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 space-y-5 text-foreground relative animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-border/40">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white tracking-tight">{t("mobile.builds.createModalTitle")}</h3>
                  <p className="text-xs text-muted-foreground">{t("mobile.builds.createModalSubtitle")}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !creating && setIsCreateModalOpen(false)}
                disabled={creating}
                aria-label={t("common.close")}
                className="text-muted-foreground hover:text-white transition-colors p-1.5 rounded-md hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createError && (
              <div className="p-3.5 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg text-xs flex items-start gap-2.5 font-mono">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">{createError}</div>
              </div>
            )}

            <form onSubmit={handleCreateBuild} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-mono font-medium text-slate-300 flex items-center justify-between">
                  <span>{t("mobile.builds.tenantFieldLabel")} <span className="text-destructive">*</span></span>
                  {loadingTenants && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> {t("mobile.builds.loadingTenants")}
                    </span>
                  )}
                </label>
                <select
                  value={formTenantId}
                  onChange={(e) => {
                    const newTenant = e.target.value;
                    setFormTenantId(newTenant);
                    setIsVersionUserEdited(false);
                    void fetchNextVersion(newTenant, true);
                  }}
                  disabled={creating || loadingTenants}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50 font-mono"
                  required
                >
                  <option value="" disabled>{t("mobile.builds.selectTenantPlaceholder")}</option>
                  {tenants.map((tenant) => (
                    <option key={tenant.id} value={tenant.slug}>
                      {tenant.name} ({tenant.slug}) — {tenant.isActive ? t("statuses.active") : t("statuses.inactive")}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-mono font-medium text-slate-300">
                      {t("mobile.builds.versionFieldLabel")} <span className="text-destructive">*</span>
                    </label>
                    {loadingVersionInfo && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-mono">
                        <Loader2 className="w-3 h-3 animate-spin text-primary" /> {t("mobile.builds.calculating")}
                      </span>
                    )}
                    {versionInfo && !loadingVersionInfo && isVersionUserEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormVersion(versionInfo.suggestedVersion);
                          setIsVersionUserEdited(false);
                        }}
                        className="text-[10px] text-primary hover:underline font-mono cursor-pointer"
                        title={t("mobile.builds.resetToSuggestedTooltip")}
                      >
                        {t("mobile.builds.resetToSuggested")}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder={t("mobile.builds.versionPlaceholder")}
                    value={formVersion}
                    onChange={(e) => {
                      setFormVersion(e.target.value);
                      setIsVersionUserEdited(true);
                    }}
                    disabled={creating}
                    required
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50"
                  />

                  {versionInfo && !loadingVersionInfo && (
                    <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                      <span className="text-[10px] text-muted-foreground font-mono mr-0.5">{t("mobile.builds.quickBumpLabel")}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFormVersion(versionInfo.patchVersion);
                          setIsVersionUserEdited(true);
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                          formVersion === versionInfo.patchVersion
                            ? "bg-primary/20 text-primary border-primary/50 font-semibold"
                            : "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800"
                        }`}
                        title={t("mobile.builds.patchTooltip")}
                      >
                        {t("mobile.builds.patchChip", { version: versionInfo.patchVersion })}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFormVersion(versionInfo.minorVersion);
                          setIsVersionUserEdited(true);
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                          formVersion === versionInfo.minorVersion
                            ? "bg-primary/20 text-primary border-primary/50 font-semibold"
                            : "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800"
                        }`}
                        title={t("mobile.builds.minorTooltip")}
                      >
                        {t("mobile.builds.minorChip", { version: versionInfo.minorVersion })}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFormVersion(versionInfo.majorVersion);
                          setIsVersionUserEdited(true);
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                          formVersion === versionInfo.majorVersion
                            ? "bg-primary/20 text-primary border-primary/50 font-semibold"
                            : "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800"
                        }`}
                        title={t("mobile.builds.majorTooltip")}
                      >
                        {t("mobile.builds.majorChip", { version: versionInfo.majorVersion })}
                      </button>
                    </div>
                  )}

                  {versionInfoError && (
                    <p className="text-[11px] text-amber-400 font-mono">⚠️ {versionInfoError}</p>
                  )}
                  {!versionInfoError && (
                    <p className="text-[11px] text-muted-foreground font-mono">
                      {versionInfo?.latestVersion
                        ? t("mobile.builds.baselineHint", {
                            version: versionInfo.latestVersion,
                            status: versionInfo.latestStatus ? tStatus(versionInfo.latestStatus) : t("mobile.builds.existingFallback"),
                          })
                        : t("mobile.builds.semVerHint")}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-medium text-slate-300">
                    {t("mobile.builds.buildNumberFieldLabel")}
                  </label>
                  <div className="w-full px-3 py-2 bg-slate-950/50 border border-slate-800/60 rounded-lg text-sm text-slate-200 font-mono flex items-center justify-between select-none">
                    <span>
                      {loadingVersionInfo ? (
                        <span className="text-muted-foreground text-xs">{t("mobile.builds.allocating")}</span>
                      ) : versionInfo ? (
                        <span className="font-semibold text-white">#{versionInfo.nextBuildNumber}</span>
                      ) : (
                        <span className="text-muted-foreground">{t("mobile.builds.automatic")}</span>
                      )}
                    </span>
                    <span className="text-[10px] text-primary uppercase font-mono tracking-wider font-semibold">
                      {t("mobile.builds.serverAssigned")}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground font-mono">
                    {versionInfo && versionInfo.nextBuildNumber > 1
                      ? t("mobile.builds.sequentialNextHint", { prior: versionInfo.nextBuildNumber - 1 })
                      : t("mobile.builds.sequentialDefaultHint")}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-medium text-slate-300">
                    {t("mobile.builds.environmentFieldLabel")} <span className="text-destructive">*</span>
                  </label>
                  <select
                    value={formEnvironment}
                    onChange={(e) => setFormEnvironment(e.target.value)}
                    disabled={creating}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50 font-mono"
                    required
                  >
                    <option value="production">{t("mobile.shared.envProduction")}</option>
                    <option value="staging">{t("mobile.shared.envStaging")}</option>
                    <option value="development">{t("mobile.shared.envDevelopment")}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-mono font-medium text-slate-300">
                    {t("mobile.builds.gitBranchFieldLabel")} <span className="text-destructive">*</span>
                  </label>
                  <div className="relative">
                    <GitBranch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      value={formGitBranch}
                      onChange={(e) => setFormGitBranch(e.target.value)}
                      disabled={creating}
                      required
                      className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-mono font-medium text-slate-300 flex items-center justify-between">
                  <span>{t("mobile.builds.releaseNotesFieldLabel")}</span>
                  <span className="text-[11px] text-muted-foreground font-normal">{t("mobile.builds.optionalMaxChars")}</span>
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  placeholder={t("mobile.builds.releaseNotesPlaceholder")}
                  value={formReleaseNotes}
                  onChange={(e) => setFormReleaseNotes(e.target.value)}
                  disabled={creating}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-100 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary disabled:opacity-50 resize-none font-sans"
                />
              </div>

              <div className="pt-3 border-t border-border/40 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  disabled={creating}
                  className="px-4 py-2 text-xs font-mono font-medium rounded-md bg-secondary text-secondary-foreground hover:bg-secondary/80 active:scale-[0.96] transition-[transform,background-color] cursor-pointer disabled:opacity-50 select-none"
                >
                  {t("common.cancel")}
                </button>

                <button
                  type="submit"
                  disabled={creating || loadingTenants}
                  className="px-5 py-2 text-xs font-mono font-medium rounded-md bg-primary hover:bg-primary/90 active:scale-[0.96] text-primary-foreground transition-[transform,background-color] cursor-pointer flex items-center gap-2 shadow-[0_0_15px_rgba(59,130,246,0.25)] disabled:opacity-50 select-none"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{t("mobile.builds.creatingBuild")}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t("mobile.builds.createBuildBtn")}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slide-over Build Details Drawer */}
      {isDrawerOpen && selectedBuild && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
            <div className="w-screen max-w-md bg-zinc-900 border-l border-zinc-800 shadow-2xl flex flex-col justify-between">
              <div className="p-6 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/60">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-white tracking-tight flex items-center gap-2 font-mono">
                      <span>{t("mobile.builds.buildHeader", { number: selectedBuild.buildNumber })}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 font-mono">
                        {t("mobile.builds.idBadge", { id: selectedBuild.id })}
                      </span>
                    </h2>
                    <p className="text-xs text-muted-foreground font-mono">
                      {selectedBuild.tenantId.toUpperCase()} • v{selectedBuild.version}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label={t("common.close")}
                  className="text-muted-foreground hover:text-white p-1 rounded-md hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6 flex-1 overflow-y-auto font-sans text-sm">
                <div className="p-4 rounded-xl border bg-zinc-950/60 flex items-center justify-between border-zinc-800">
                  <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{t("common.status")}</span>
                  <div>{renderStatusBadge(selectedBuild.status)}</div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-primary" />
                    {t("mobile.builds.buildInfoTitle")}
                  </h3>
                  <div className="bg-zinc-950/50 rounded-xl border border-zinc-800/80 divide-y divide-zinc-800/60 font-mono text-xs">
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.builds.tenantEnterpriseLabel")}</span>
                      <span className="text-white font-bold">{selectedBuild.tenantId.toUpperCase()}</span>
                    </div>
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.builds.targetVersionLabel")}</span>
                      <span className="text-white">v{selectedBuild.version}</span>
                    </div>
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.builds.environmentLabel")}</span>
                      <span className="text-white">{formatEnv(selectedBuild.environment)}</span>
                    </div>
                    <div className="p-3 flex justify-between items-center">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <GitBranch className="w-3 h-3 text-muted-foreground" />
                        {t("mobile.builds.gitBranchLabel")}
                      </span>
                      <span className="text-primary font-mono">{selectedBuild.gitBranch || "main"}</span>
                    </div>
                    {selectedBuild.gitCommitHash && (
                      <div className="p-3 flex justify-between items-center">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <GitCommit className="w-3 h-3 text-muted-foreground" />
                          {t("mobile.builds.commitHashLabel")}
                        </span>
                        <span className="text-zinc-300 font-mono">{selectedBuild.gitCommitHash.slice(0, 8)}</span>
                      </div>
                    )}
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.builds.createdDateLabel")}</span>
                      <span className="text-zinc-300">{formatBuildDate(selectedBuild.createdAt)}</span>
                    </div>
                    {selectedBuild.completedAt && (
                      <div className="p-3 flex justify-between">
                        <span className="text-muted-foreground">{t("mobile.builds.completedDateLabel")}</span>
                        <span className="text-zinc-300">{formatBuildDate(selectedBuild.completedAt)}</span>
                      </div>
                    )}
                    <div className="p-3 flex justify-between">
                      <span className="text-muted-foreground">{t("mobile.builds.createdByLabel")}</span>
                      <span className="text-zinc-300 truncate max-w-[200px]">{selectedBuild.createdBy || t("mobile.shared.adminFallback")}</span>
                    </div>
                  </div>
                </div>

                {selectedBuild.releaseNotes && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-semibold">
                      {t("mobile.shared.releaseNotesTitle")}
                    </h3>
                    <div className="p-3 rounded-xl bg-zinc-950/50 border border-zinc-800 text-xs text-zinc-300 leading-relaxed font-sans">
                      {selectedBuild.releaseNotes}
                    </div>
                  </div>
                )}

                {selectedBuild.errorMessage && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-rose-400 font-semibold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      {t("mobile.builds.failureReasonTitle")}
                    </h3>
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 font-mono leading-relaxed break-words">
                      {selectedBuild.errorMessage}
                    </div>
                  </div>
                )}

                <h3 className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1.5 pt-2">
                  <HardDrive className="w-3.5 h-3.5 text-primary" />
                  {t("mobile.shared.binaryArtifactDetails")}
                </h3>

                {selectedBuild.status === "Succeeded" && selectedBuild.isArtifactAvailable ? (
                  <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-emerald-400" />
                        <span className="font-semibold text-xs text-emerald-400 font-mono">{t("mobile.shared.signedProductionApk")}</span>
                      </div>
                      <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                        {t("mobile.builds.readyBadge")}
                      </span>
                    </div>

                    <div className="space-y-2 font-mono text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{t("mobile.shared.filenameLabel")}</span>
                        <span className="text-white font-medium">{selectedBuild.artifactFileName || `SOCOFEB-${selectedBuild.version}-${selectedBuild.buildNumber}.apk`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{t("mobile.shared.sizeLabel")}</span>
                        <span className="text-white font-bold">{formatFileSize(selectedBuild.artifactSize)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{t("mobile.shared.bytesLabel")}</span>
                        <span className="text-zinc-400 tabular-nums">
                          {formatNumber(selectedBuild.artifactSize)} {t("common.bytes")}
                        </span>
                      </div>

                      {selectedBuild.sha256 && (
                        <div className="pt-2 space-y-1.5">
                          <div className="flex items-center justify-between text-muted-foreground">
                            <span>{t("mobile.shared.sha256ChecksumLabel")}</span>
                            <button
                              type="button"
                              onClick={() => handleCopySha256(selectedBuild.sha256!)}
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
                            {selectedBuild.sha256}
                          </div>
                        </div>
                      )}

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => void handleDownload(selectedBuild)}
                          disabled={downloadingId === selectedBuild.id}
                          className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 active:scale-[0.96] text-white font-medium rounded-lg transition-[transform,background-color] cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.3)] disabled:opacity-50 select-none text-sm font-mono"
                        >
                          {downloadingId === selectedBuild.id ? (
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
                      </div>

                      <div className="pt-1">
                        {currentReleaseMap[selectedBuild.tenantId.toLowerCase()] === selectedBuild.id ? (
                          <div className="w-full py-2.5 px-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-medium rounded-lg flex items-center justify-center gap-2 select-none text-xs font-mono">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            <span>{t("mobile.shared.currentActiveRelease")}</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenPublishModal(selectedBuild)}
                            className="w-full py-2.5 px-4 bg-primary hover:bg-primary/90 active:scale-[0.96] text-primary-foreground font-medium rounded-lg transition-[transform,background-color] cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(59,130,246,0.25)] select-none text-xs font-mono"
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>{t("mobile.builds.publishReleaseBtn")}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : selectedBuild.status === "Building" || selectedBuild.status === "Pending" ? (
                  <div className="p-6 text-center text-amber-300 font-mono text-xs border border-dashed border-amber-500/30 bg-amber-500/5 rounded-xl space-y-2">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-amber-400 mb-1" />
                    <div className="font-semibold text-amber-300 text-sm">{t("mobile.builds.buildInProgressTitle")}</div>
                    <div className="text-muted-foreground text-xs leading-relaxed max-w-xs mx-auto">
                      {t("mobile.builds.buildInProgressDesc")}
                    </div>
                  </div>
                ) : (
                  <div className="p-6 text-center text-muted-foreground font-mono text-xs border border-dashed border-zinc-800 rounded-xl">
                    {t("mobile.builds.noBinaryArtifact")}
                  </div>
                )}
              </div>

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

      {/* Publish Release Confirmation Modal */}
      {isPublishModalOpen && publishTarget && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity"
            onClick={() => !publishing && setIsPublishModalOpen(false)}
          />

          <div className="flex min-h-full items-center justify-center p-4">
            <div className="relative bg-zinc-900 border border-zinc-700/80 rounded-2xl shadow-2xl max-w-lg w-full p-6 space-y-6 text-foreground animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold font-mono text-white">{t("mobile.builds.publishModalTitle")}</h2>
                    <p className="text-xs text-muted-foreground font-sans">
                      {t("mobile.builds.publishModalSubtitle")}
                    </p>
                  </div>
                </div>
                {!publishing && (
                  <button
                    type="button"
                    onClick={() => setIsPublishModalOpen(false)}
                    aria-label={t("common.close")}
                    className="text-muted-foreground hover:text-white p-1 rounded-md cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              <div className="bg-zinc-950/70 rounded-xl border border-zinc-800 divide-y divide-zinc-800/80 font-mono text-xs">
                <div className="p-3 flex justify-between">
                  <span className="text-muted-foreground">{t("mobile.shared.tenantColon")}</span>
                  <span className="text-white font-bold">{publishTarget.tenantId.toUpperCase()}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-muted-foreground">{t("mobile.shared.versionColon")}</span>
                  <span className="text-white font-semibold">v{publishTarget.version}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-muted-foreground">{t("mobile.shared.buildNumberColon")}</span>
                  <span className="text-white">#{publishTarget.buildNumber}</span>
                </div>
                <div className="p-3 flex justify-between">
                  <span className="text-muted-foreground">{t("mobile.builds.apkColon")}</span>
                  <span className="text-emerald-400 truncate max-w-[250px]">
                    {publishTarget.artifactFileName || `${publishTarget.tenantId.toUpperCase()}-${publishTarget.version}-${publishTarget.buildNumber}.apk`}
                  </span>
                </div>
                {publishTarget.sha256 && (
                  <div className="p-3 space-y-1">
                    <span className="text-muted-foreground">{t("mobile.shared.sha256ChecksumLabel")}</span>
                    <div className="text-[11px] text-zinc-300 break-all select-all font-mono">
                      {publishTarget.sha256}
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-200 leading-relaxed font-sans flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-300">{t("mobile.builds.distributionNoticeTitle")}</strong>{" "}
                  {t("mobile.builds.distributionNoticeBefore")}{" "}
                  <strong>{t("mobile.builds.distributionNoticeStrong1")}</strong>{" "}
                  {t("mobile.builds.distributionNoticeFor")}{" "}
                  <strong>{publishTarget.tenantId.toUpperCase()}</strong>
                  {t("mobile.builds.distributionNoticeAfter")}
                </div>
              </div>

              {publishError && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-mono">
                  {publishError}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(false)}
                  disabled={publishing}
                  className="px-4 py-2 text-xs font-mono font-medium rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 cursor-pointer disabled:opacity-50 select-none"
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExecutePublish()}
                  disabled={publishing}
                  className="px-5 py-2 text-xs font-mono font-semibold rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer flex items-center gap-2 disabled:opacity-50 select-none shadow-[0_0_15px_rgba(59,130,246,0.3)]"
                >
                  {publishing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{t("mobile.builds.publishingRelease")}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{t("mobile.builds.publishReleaseBtn")}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
