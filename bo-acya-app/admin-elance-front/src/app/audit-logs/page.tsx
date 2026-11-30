"use client";

import { useCallback, useEffect, useState } from "react";
import { Terminal, RefreshCw } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";

interface AuditLog {
  id: number;
  tenantId: number | null;
  tenantName: string;
  action: string;
  details: string;
  performedBy: string;
  timestamp: string;
}

export default function AuditLogsPage() {
  const { t, formatDateTime } = useI18n();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const getHeaders = useCallback(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
    };
  }, []);

  const fetchAuditLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/auditlogs?limit=150`, {
        headers: getHeaders(),
      });

      if (!res.ok) {
        throw new Error(t("auditLogs.fetchError"));
      }

      const data = await res.json();
      setLogs(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("auditLogs.loadError"));
    } finally {
      setLoading(false);
    }
  }, [getHeaders, t]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchAuditLogs();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchAuditLogs]);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white flex items-center gap-2">
            <Terminal className="text-primary w-8 h-8" />
            {t("auditLogs.title")}
          </h1>
          <p className="text-muted-foreground mt-1">{t("auditLogs.subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={fetchAuditLogs}
          disabled={loading}
          className="p-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-md transition-colors cursor-pointer flex items-center gap-2 text-sm font-mono shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          {t("auditLogs.refreshLedger")}
        </button>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg font-mono text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-panel p-12 text-center text-muted-foreground font-mono">
          {t("auditLogs.loading")}
        </div>
      ) : (
        <div className="glass-panel rounded-xl overflow-hidden bg-card/25 border border-border/50 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border/50 bg-secondary/30">
                <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("auditLogs.colTimestamp")}</th>
                <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("auditLogs.colActor")}</th>
                <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("auditLogs.colTenantSchema")}</th>
                <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("auditLogs.colAction")}</th>
                <th className="px-6 py-4 text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">{t("auditLogs.colDetails")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 font-mono text-xs text-slate-300">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                    {t("auditLogs.emptyState")}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-secondary/20 transition-colors group">
                    <td className="px-6 py-4 text-slate-400 whitespace-nowrap">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="px-6 py-4 font-bold text-slate-200">
                      {log.performedBy}
                    </td>
                    <td className="px-6 py-4">
                      {log.tenantName === "System" ? (
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          {t("common.system")}
                        </span>
                      ) : (
                        <span className="text-slate-300">
                          {log.tenantName}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-primary font-bold">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-slate-400 max-w-sm truncate" title={log.details}>
                      {log.details}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
