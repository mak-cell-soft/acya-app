"use client";

import { useEffect, useState, useCallback } from "react";
import { Database, Users, Activity, Download, RefreshCw, AlertTriangle, CheckCircle, Search, Filter, Archive } from "lucide-react";
import { TenantRestorePanel } from "@/components/TenantRestorePanel";
import { BackupSchedulerPanel } from "@/components/BackupSchedulerPanel";
import { useI18n } from "@/i18n/I18nProvider";

interface Enterprise {
  id: number;
  slug: string;
  name: string;
}

interface MonitorStats {
  databaseSize: number;
  userCount: number;
  activeConnections: number;
  lastActivity: string | null;
  status: string;
  errorMessage: string | null;
}

interface BackupJob {
  id: number;
  tenantId: number;
  type: string;
  status: string;
  filePath: string;
  createdAt: string;
  completedAt: string | null;
  errorMessage: string | null;
}

export default function MonitoringPage() {
  const { t, tStatus, formatDateTime, formatFileSize, formatNumber } = useI18n();
  const [enterprises, setEnterprises] = useState<Enterprise[]>([]);
  const [selectedEnt, setSelectedEnt] = useState<Enterprise | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [stats, setStats] = useState<MonitorStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  const [backupJobs, setBackupJobs] = useState<BackupJob[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);

  const getHeaders = useCallback(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
    };
  }, []);

  const fetchEnterprises = useCallback(async () => {
    setLoading(true);
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise`, {
        headers: getHeaders(),
      });
      if (res.ok) {
        const data: Enterprise[] = await res.json();
        setEnterprises(data);
        if (data.length > 0) {
          let initial = data[0];
          if (typeof window !== "undefined") {
            const requestedId = Number(new URLSearchParams(window.location.search).get("tenantId"));
            const matched = requestedId > 0 ? data.find((e) => e.id === requestedId) : undefined;
            if (matched) initial = matched;
          }
          setSelectedEnt(initial);
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("monitoring.loadEnterprisesError"));
    } finally {
      setLoading(false);
    }
  }, [getHeaders, t]);

  const fetchStatsAndJobs = useCallback(async (entId: number) => {
    setStatsLoading(true);
    setBackupsLoading(true);
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      // Stats
      const statsRes = await fetch(`${apiBase}admin/monitoring/${entId}`, {
        headers: getHeaders(),
      });
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }

      // Backup Jobs
      const backupRes = await fetch(`${apiBase}admin/backup/jobs/${entId}`, {
        headers: getHeaders(),
      });
      if (backupRes.ok) {
        const backupData = await backupRes.json();
        setBackupJobs(backupData);
      }
    } catch (err: unknown) {
      console.error(err);
    } finally {
      setStatsLoading(false);
      setBackupsLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchEnterprises();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchEnterprises]);

  useEffect(() => {
    if (selectedEnt) {
      const id = selectedEnt.id;
      const timer = setTimeout(() => {
        void fetchStatsAndJobs(id);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [selectedEnt, fetchStatsAndJobs]);

  const handleDownloadBackup = async (jobId: number, filename: string) => {
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

      const res = await fetch(`${apiBase}admin/backup/download/${jobId}`, {
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });

      if (!res.ok) throw new Error(t("monitoring.downloadFailed"));

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("monitoring.backupDownloadFailed"));
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">{t("monitoring.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("monitoring.subtitle")}</p>
        </div>
        {selectedEnt && (
          <button
            type="button"
            onClick={() => void fetchStatsAndJobs(selectedEnt.id)}
            disabled={statsLoading || backupsLoading}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 active:scale-[0.96] text-white rounded-md transition-[transform,background-color] cursor-pointer flex items-center gap-2 text-sm font-mono select-none shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${(statsLoading || backupsLoading) ? "animate-spin" : ""}`} />
            {t("monitoring.refreshData")}
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg font-mono text-sm">
          {error}
        </div>
      )}

      {/* Production Automatic Backup Scheduler */}
      <BackupSchedulerPanel />

      {loading ? (
        <div className="glass-panel p-12 text-center text-muted-foreground font-mono">
          {t("monitoring.loadingEngine")}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Controls Bar: Search & Status Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-card/50 p-4 rounded-xl border border-border">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={t("monitoring.searchPlaceholder")}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <Filter className="w-4 h-4 text-muted-foreground mr-1 shrink-0" />
              {["ALL", "COMPLETED", "PENDING", "FAILED"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"
                  }`}
                >
                  {tStatus(st)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-4 gap-8">
            {/* Enterprises Selector */}
            <div className="lg:col-span-1 space-y-4">
              <h3 className="text-xs uppercase font-mono tracking-wider text-muted-foreground">{t("monitoring.selectTenant")}</h3>
              <div className="glass-panel p-2 rounded-xl bg-card/25 border border-border/50 space-y-1 max-h-[600px] overflow-y-auto">
                {enterprises.filter((ent) => {
                  if (searchTerm) {
                    const s = searchTerm.toLowerCase();
                    return ent.name?.toLowerCase().includes(s) || ent.slug?.toLowerCase().includes(s);
                  }
                  return true;
                }).map((ent) => (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => setSelectedEnt(ent)}
                    className={`w-full text-left px-4 py-3 rounded-lg text-sm transition-all flex items-center justify-between cursor-pointer ${
                      selectedEnt?.id === ent.id
                        ? "bg-primary text-primary-foreground font-medium"
                        : "text-slate-300 hover:bg-slate-800/40"
                    }`}
                  >
                    <div>
                      <div>{ent.name}</div>
                      <div className={`text-[10px] font-mono mt-0.5 ${selectedEnt?.id === ent.id ? "text-primary-foreground/75" : "text-muted-foreground"}`}>{ent.slug}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Monitoring Metrics & Actions */}
            <div className="lg:col-span-3 space-y-8">
              {selectedEnt ? (
                <>
                  {/* Stats Panel Cards */}
                  {statsLoading ? (
                    <div className="glass-panel p-12 text-center text-muted-foreground font-mono">
                      {t("monitoring.queryingCatalog")}
                    </div>
                  ) : stats ? (
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      {/* Database Sizing */}
                      <div className="glass-panel p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-muted-foreground text-xs uppercase font-mono">
                          <span>{t("monitoring.schemaSize")}</span>
                          <Database className="w-4 h-4 text-primary" />
                        </div>
                        <div className="text-xl font-bold font-mono text-slate-100">{formatFileSize(stats.databaseSize)}</div>
                        <div className="text-[10px] text-muted-foreground">{t("monitoring.totalRelationsSize")}</div>
                      </div>

                      {/* Active User Registrations */}
                      <div className="glass-panel p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-muted-foreground text-xs uppercase font-mono">
                          <span>{t("monitoring.activeUsers")}</span>
                          <Users className="w-4 h-4 text-primary" />
                        </div>
                        <div className="text-xl font-bold font-mono text-slate-100">{formatNumber(stats.userCount)}</div>
                        <div className="text-[10px] text-muted-foreground">{t("monitoring.appUsersRegistered")}</div>
                      </div>

                      {/* Database Connections */}
                      <div className="glass-panel p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-muted-foreground text-xs uppercase font-mono">
                          <span>{t("monitoring.dbConnections")}</span>
                          <Activity className="w-4 h-4 text-primary" />
                        </div>
                        <div className="text-xl font-bold font-mono text-slate-100">{formatNumber(stats.activeConnections)}</div>
                        <div className="text-[10px] text-muted-foreground">{t("monitoring.globalConnectionCount")}</div>
                      </div>

                      {/* Catalog Status */}
                      <div className="glass-panel p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between text-muted-foreground text-xs uppercase font-mono">
                          <span>{t("monitoring.statusLabel")}</span>
                          {stats.status === "Healthy" ? (
                            <CheckCircle className="w-4 h-4 text-primary" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-yellow-500" />
                          )}
                        </div>
                        <div className={`text-xl font-bold font-mono ${stats.status === "Healthy" ? "text-primary" : "text-yellow-500"}`}>
                          {tStatus(stats.status)}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">{stats.errorMessage || t("monitoring.allSchemasOnline")}</div>
                      </div>
                    </div>
                  ) : null}

                  {/* Individual Tenant Restore */}
                  <TenantRestorePanel
                    key={selectedEnt.id}
                    tenantId={selectedEnt.id}
                    tenantName={selectedEnt.name}
                    tenantSlug={selectedEnt.slug}
                    onRestoreStateChanged={() => void fetchStatsAndJobs(selectedEnt.id)}
                  />

                  {/* Legacy Backup Archive (read-only history) */}
                  <div className="glass-panel p-6 rounded-xl bg-slate-900 border border-slate-800 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                      <div>
                        <h3 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                          <Archive className="w-4 h-4 text-muted-foreground" />
                          {t("monitoring.legacyArchiveTitle")}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5 font-mono text-pretty">
                          {t("monitoring.legacyArchiveSubtitle")}
                        </p>
                      </div>
                    </div>

                    {/* Backups List */}
                    {backupsLoading ? (
                      <div className="text-center py-12 text-xs text-muted-foreground font-mono">{t("monitoring.loadingBackupJobs")}</div>
                    ) : (
                      <div className="glass-panel rounded-lg overflow-hidden border border-slate-800/80 bg-slate-950/20 overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-800 bg-slate-900/40 font-mono text-muted-foreground">
                              <th className="px-4 py-3">{t("monitoring.colJobId")}</th>
                              <th className="px-4 py-3">{t("monitoring.colJobType")}</th>
                              <th className="px-4 py-3">{t("monitoring.colCreatedAt")}</th>
                              <th className="px-4 py-3">{t("monitoring.colStatus")}</th>
                              <th className="px-4 py-3">{t("monitoring.colBackupFile")}</th>
                              <th className="px-4 py-3 text-right">{t("monitoring.colActions")}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/60 font-mono">
                            {(() => {
                              const filteredBackupJobs = backupJobs.filter((job) => {
                                if (statusFilter !== "ALL" && (job.status || "").toUpperCase() !== statusFilter) return false;
                                if (searchTerm) {
                                  const s = searchTerm.trim().toLowerCase();
                                  return job.filePath?.toLowerCase().includes(s) || job.id?.toString().includes(s) || job.type?.toLowerCase().includes(s);
                                }
                                return true;
                              });

                              if (filteredBackupJobs.length === 0) {
                                return (
                                  <tr>
                                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                                      {t("monitoring.noBackupHistory")}
                                    </td>
                                  </tr>
                                );
                              }

                              return filteredBackupJobs.map((job) => (
                                <tr key={job.id} className="hover:bg-slate-900/10">
                                  <td className="px-4 py-3 text-slate-400">#{job.id.toString().padStart(4, "0")}</td>
                                  <td className="px-4 py-3 font-bold uppercase">{job.type}</td>
                                  <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{formatDateTime(job.createdAt)}</td>
                                  <td className="px-4 py-3">
                                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                                      job.status === "Completed" ? "bg-primary/20 text-primary" :
                                        job.status === "Failed" ? "bg-red-500/20 text-red-400" :
                                          "bg-yellow-500/20 text-yellow-500"
                                    }`}>
                                      {tStatus(job.status)}
                                    </span>
                                    {job.errorMessage && (
                                      <div className="text-[9px] text-red-400 mt-1 max-w-xs truncate" title={job.errorMessage}>
                                        {job.errorMessage}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-slate-400 max-w-xs truncate" title={job.filePath.split("/").pop()}>
                                    {job.filePath.split("/").pop()}
                                  </td>
                                  <td className="px-4 py-3 text-right space-x-2">
                                    {job.type === "Backup" && job.status === "Completed" && (
                                      <button
                                        type="button"
                                        onClick={() => void handleDownloadBackup(job.id, job.filePath.split("/").pop() || "backup.dump")}
                                        className="text-xs font-semibold text-primary hover:underline cursor-pointer inline-flex items-center gap-0.5"
                                      >
                                        <Download className="w-3 h-3" />
                                        {t("common.download")}
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ));
                            })()}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="glass-panel p-12 text-center text-muted-foreground font-mono">
                  {t("monitoring.noTenantsMessage")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
