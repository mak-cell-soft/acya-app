"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  FileCheck2,
  History,
  Lock,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import {
  ORDERED_RESTORE_STAGES,
  SubmitTenantRestoreRequest,
  TenantRestoreHistoryResponse,
  TenantRestoreJobStatus,
  TenantSnapshotEligibilityDetail,
  TenantSnapshotRestorePoint,
} from "@/types/restore";
import { useI18n } from "@/i18n/I18nProvider";
import type { TranslationKey } from "@/i18n/dictionaries";

interface TenantRestorePanelProps {
  tenantId: number;
  tenantName: string;
  tenantSlug: string;
  onRestoreStateChanged?: () => void;
}

export function TenantRestorePanel({
  tenantId,
  tenantName,
  tenantSlug,
  onRestoreStateChanged,
}: TenantRestorePanelProps) {
  const { t, tStatus, formatDateTime, formatFileSize, formatNumber } = useI18n();
  const [historyData, setHistoryData] = useState<TenantRestoreHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState<boolean>(true);
  const [historyError, setHistoryError] = useState<string>("");

  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [activeOperation, setActiveOperation] = useState<TenantRestoreJobStatus | null>(null);

  // Confirmation modal state
  const [confirmModalOpen, setConfirmModalOpen] = useState<boolean>(false);
  const [eligibilityDetail, setEligibilityDetail] = useState<TenantSnapshotEligibilityDetail | null>(null);
  const [eligibilityLoading, setEligibilityLoading] = useState<boolean>(false);
  const [eligibilityError, setEligibilityError] = useState<string>("");
  const [confirmTenantSlugInput, setConfirmTenantSlugInput] = useState<string>("");
  const [confirmSnapshotIdInput, setConfirmSnapshotIdInput] = useState<string>("");
  const [submittingRestore, setSubmittingRestore] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>("");

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const getHeaders = useCallback(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return {
      "Content-Type": "application/json",
      Authorization: token ? `Bearer ${token}` : "",
    };
  }, []);

  const formatTimestamp = (isoString: string | null | undefined) => {
    return formatDateTime(isoString, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  };

  const getStageLabel = (state: string): string => {
    const key = `tenantRestore.stages.${state}.label` as TranslationKey;
    const translated = t(key);
    return translated === key ? tStatus(state) : translated;
  };

  const getStageDescription = (state: string, fallback: string): string => {
    const key = `tenantRestore.stages.${state}.description` as TranslationKey;
    const translated = t(key);
    return translated === key ? fallback : translated;
  };

  const fetchHistoryAndStatus = useCallback(
    async (silent = false) => {
      if (!silent) {
        setHistoryLoading(true);
      }
      setHistoryError("");

      try {
        const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
        const res = await fetch(`${apiBase}admin/backup/tenants/${tenantId}/history`, {
          headers: getHeaders(),
        });

        if (!res.ok) {
          let errMsg = t("tenantRestore.loadHistoryError");
          try {
            const errJson = await res.json();
            if (errJson?.message) errMsg = errJson.message;
          } catch {
            // keep default message
          }
          throw new Error(errMsg);
        }

        const data: TenantRestoreHistoryResponse = await res.json();
        setHistoryData(data);
        setActiveOperation(data.activeOrLatestOperation || null);

        // Pre-select the newest eligible snapshot if none is selected or if tenant changed
        setSelectedSnapshotId((prev) => {
          const stillValid = data.restorePoints.find(
            (p) => p.snapshotId === prev && p.restoreEligibility
          );
          if (stillValid) return prev;
          const newestEligible = data.restorePoints.find((p) => p.restoreEligibility);
          return newestEligible ? newestEligible.snapshotId : null;
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : t("tenantRestore.loadCatalogError");
        setHistoryError(message);
      } finally {
        if (!silent) {
          setHistoryLoading(false);
        }
      }
    },
    [tenantId, getHeaders, t]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchHistoryAndStatus(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchHistoryAndStatus]);

  useEffect(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    if (!activeOperation || activeOperation.isTerminal) {
      return;
    }

    const opId = activeOperation.operationId;
    pollTimerRef.current = setInterval(async () => {
      try {
        const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
        const res = await fetch(
          `${apiBase}admin/backup/restore-operations/${encodeURIComponent(opId)}`,
          {
            headers: getHeaders(),
          }
        );
        if (!res.ok) return;
        const updated: TenantRestoreJobStatus = await res.json();
        setActiveOperation(updated);
        if (updated.isTerminal) {
          if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          void fetchHistoryAndStatus(true);
          onRestoreStateChanged?.();
        }
      } catch {
        // Keep polling on transient network blip
      }
    }, 1500);

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [activeOperation, fetchHistoryAndStatus, getHeaders, onRestoreStateChanged]);

  const selectedPoint = useMemo<TenantSnapshotRestorePoint | null>(() => {
    if (!historyData || !selectedSnapshotId) return null;
    return (
      historyData.restorePoints.find(
        (p) => p.snapshotId === selectedSnapshotId && p.restoreEligibility
      ) || null
    );
  }, [historyData, selectedSnapshotId]);

  const isRestoreRunning = Boolean(
    (activeOperation && !activeOperation.isTerminal) || historyData?.anotherRestoreInProgress
  );

  const handleOpenConfirmModal = async (point: TenantSnapshotRestorePoint) => {
    if (!point.restoreEligibility || isRestoreRunning) return;

    setSelectedSnapshotId(point.snapshotId);
    setConfirmTenantSlugInput("");
    setConfirmSnapshotIdInput("");
    setSubmitError("");
    setEligibilityError("");
    setEligibilityDetail(null);
    setConfirmModalOpen(true);
    setEligibilityLoading(true);

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(
        `${apiBase}admin/backup/tenants/${tenantId}/snapshots/${encodeURIComponent(point.snapshotId)}`,
        {
          headers: getHeaders(),
        }
      );

      if (!res.ok) {
        let msg = t("tenantRestore.verifyEligibilityError");
        try {
          const errJson = await res.json();
          if (errJson?.message) msg = errJson.message;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      const detail: TenantSnapshotEligibilityDetail = await res.json();
      setEligibilityDetail(detail);
    } catch (err: unknown) {
      setEligibilityError(
        err instanceof Error ? err.message : t("tenantRestore.verifyEligibilityFallback")
      );
    } finally {
      setEligibilityLoading(false);
    }
  };

  const handleCloseConfirmModal = () => {
    if (submittingRestore) return;
    setConfirmModalOpen(false);
    setSubmitError("");
    setEligibilityError("");
  };

  const expectedSlug = eligibilityDetail?.requiredConfirmationTenantSlug || historyData?.tenantSlug || tenantSlug;
  const expectedSnapshotShortId =
    eligibilityDetail?.requiredConfirmationSnapshotId || selectedPoint?.snapshotShortId || "";

  const isConfirmationValid =
    Boolean(selectedPoint) &&
    Boolean(eligibilityDetail?.canSubmitRestore) &&
    confirmTenantSlugInput.trim() === expectedSlug &&
    (confirmSnapshotIdInput.trim() === expectedSnapshotShortId ||
      confirmSnapshotIdInput.trim() === selectedPoint?.snapshotId);

  const handleSubmitRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoint || !isConfirmationValid || submittingRestore) return;

    setSubmittingRestore(true);
    setSubmitError("");

    const payload: SubmitTenantRestoreRequest = {
      snapshotId: selectedPoint.snapshotId,
      confirmTenantSlug: confirmTenantSlugInput.trim(),
      confirmSnapshotId: confirmSnapshotIdInput.trim(),
    };

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/backup/tenants/${tenantId}/restore`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let msg = t("tenantRestore.restoreRejected");
        try {
          const errJson = await res.json();
          if (errJson?.message) msg = errJson.message;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      const jobStatus: TenantRestoreJobStatus = await res.json();
      setActiveOperation(jobStatus);
      setConfirmModalOpen(false);
      onRestoreStateChanged?.();
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : t("tenantRestore.submitRestoreError"));
    } finally {
      setSubmittingRestore(false);
    }
  };

  const renderOutcomeBanner = (op: TenantRestoreJobStatus) => {
    const state = op.finalState || op.currentState;

    if (!op.isTerminal) {
      return (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
          <Loader2 className="w-5 h-5 text-amber-400 animate-spin shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <div className="font-mono font-bold text-amber-300 uppercase tracking-wide">
              {t("tenantRestore.inProgressTitle", { stage: getStageLabel(op.currentState) })}
            </div>
            <p className="text-slate-300 text-pretty leading-relaxed">
              {t("tenantRestore.inProgressBodyBefore")}{" "}
              <span className="font-mono font-semibold text-white">{op.schemaName}</span>{" "}
              {t("tenantRestore.inProgressBodyMid")}{" "}
              <span className="font-mono font-semibold text-amber-300">{op.snapshotShortId}</span>
              {t("tenantRestore.inProgressBodyAfter")}
            </p>
          </div>
        </div>
      );
    }

    if (state === "Completed") {
      return (
        <div
          data-testid="restore-outcome-completed"
          className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold text-emerald-300 uppercase tracking-wide">
                {t("tenantRestore.completedTitle")}
              </span>
              <span className="font-mono text-[11px] text-emerald-400/90 tabular-nums">
                {t("tenantRestore.finishedLabel", { time: formatTimestamp(op.finishedAtUtc) })}
              </span>
            </div>
            <p className="text-slate-200 text-pretty leading-relaxed">
              {t("tenantRestore.completedBodyBefore")}{" "}
              <span className="font-mono font-semibold text-white">{op.schemaName}</span>{" "}
              {t("tenantRestore.completedBodyMid")}{" "}
              <span className="font-mono font-semibold text-emerald-300">{op.snapshotShortId}</span>
              {t("tenantRestore.completedBodyAfter")}
            </p>
            <div className="flex flex-wrap gap-3 pt-1 font-mono text-[11px] text-slate-300 tabular-nums">
              {op.restoredTableCount !== null && (
                <span className="px-2 py-0.5 rounded-md bg-slate-900/80 border border-slate-800">
                  {t("tenantRestore.restoredTables")} <strong className="text-emerald-300">{formatNumber(op.restoredTableCount)}</strong>
                </span>
              )}
              {op.unaffectedTenantCount !== null && (
                <span className="px-2 py-0.5 rounded-md bg-slate-900/80 border border-slate-800">
                  {t("tenantRestore.unaffectedTenantsVerified")} <strong className="text-emerald-300">{formatNumber(op.unaffectedTenantCount)}</strong>
                </span>
              )}
              {op.preRestoreBackupCreated && (
                <span className="px-2 py-0.5 rounded-md bg-slate-900/80 border border-slate-800">
                  {t("tenantRestore.preRestoreBackupLabel")} <strong className="text-emerald-300">{t("statuses.verified")}</strong>
                </span>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (state === "RolledBack") {
      return (
        <div
          data-testid="restore-outcome-rolled-back"
          className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-start gap-3"
        >
          <RotateCcw className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold text-cyan-300 uppercase tracking-wide">
                {t("tenantRestore.rolledBackTitle")}
              </span>
              <span className="font-mono text-[11px] text-cyan-400/90 tabular-nums">
                {t("tenantRestore.finishedLabel", { time: formatTimestamp(op.finishedAtUtc) })}
              </span>
            </div>
            <p className="text-slate-200 text-pretty leading-relaxed">
              {t("tenantRestore.rolledBackBodyBefore")}{" "}
              <strong className="text-cyan-300">{t("tenantRestore.rolledBackBodyStrong")}</strong>{" "}
              <span className="font-mono font-semibold text-white">{op.schemaName}</span>{" "}
              {t("tenantRestore.rolledBackBodyAfter")}
            </p>
            {op.errorMessage && (
              <div className="p-2.5 rounded-lg bg-slate-950/80 border border-cyan-500/20 font-mono text-[11px] text-cyan-200">
                {t("tenantRestore.triggeringError", {
                  category: op.errorCategory || "cutover_validation_error",
                  message: op.errorMessage,
                })}
              </div>
            )}
          </div>
        </div>
      );
    }

    if (state === "RollbackFailed") {
      return (
        <div
          data-testid="restore-outcome-rollback-failed"
          className="p-4 rounded-xl bg-rose-500/15 border-2 border-rose-500/50 flex items-start gap-3"
        >
          <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5 text-xs flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-bold text-rose-300 uppercase tracking-wide">
                {t("tenantRestore.rollbackFailedTitle")}
              </span>
              <span className="font-mono text-[11px] text-rose-300 tabular-nums">
                {t("tenantRestore.finishedLabel", { time: formatTimestamp(op.finishedAtUtc) })}
              </span>
            </div>
            <p className="text-rose-100 text-pretty leading-relaxed">
              {t("tenantRestore.rollbackFailedBodyBefore")}{" "}
              <span className="font-mono font-semibold text-white">{op.tenantSlug}</span>{" "}
              {t("tenantRestore.rollbackFailedBodyAfter")}
            </p>
            {op.errorMessage && (
              <div className="p-2.5 rounded-lg bg-slate-950/90 border border-rose-500/30 font-mono text-[11px] text-rose-300">
                {op.errorMessage}
              </div>
            )}
          </div>
        </div>
      );
    }

    // Default: pre-cutover Failed
    return (
      <div
        data-testid="restore-outcome-failed"
        className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3"
      >
        <XCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5 text-xs flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono font-bold text-amber-300 uppercase tracking-wide">
              {t("tenantRestore.failedTitle")}
            </span>
            <span className="font-mono text-[11px] text-amber-400/90 tabular-nums">
              {t("tenantRestore.finishedLabel", { time: formatTimestamp(op.finishedAtUtc) })}
            </span>
          </div>
          <p className="text-slate-200 text-pretty leading-relaxed">
            {t("tenantRestore.failedBodyBefore")}{" "}
            <span className="font-mono font-semibold text-white">{op.schemaName}</span>{" "}
            {t("tenantRestore.failedBodyAfter")}
          </p>
          {op.errorMessage && (
            <div className="p-2.5 rounded-lg bg-slate-950/80 border border-amber-500/20 font-mono text-[11px] text-amber-200">
              {op.errorCategory ? `[${op.errorCategory}] ` : ""}
              {op.errorMessage}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div id="tenant-restore" className="glass-panel p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-lg font-bold text-slate-100 text-balance">
              {t("tenantRestore.title")}
            </h3>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-primary/10 text-primary border border-primary/20">
              {t("tenantRestore.verifiedCatalogBadge")}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 font-mono text-pretty">
            {t("tenantRestore.subtitleBefore")}{" "}
            <span className="text-slate-200 font-semibold">{tenantName}</span> (
            <span className="text-primary">{historyData?.schemaName || `tenant_${tenantSlug}`}</span>){" "}
            {t("tenantRestore.subtitleAfter")}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => void fetchHistoryAndStatus(false)}
            disabled={historyLoading}
            className="min-h-[40px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 active:scale-[0.96] text-slate-200 rounded-xl text-xs font-mono font-semibold transition-[transform,background-color] cursor-pointer inline-flex items-center gap-1.5 select-none disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${historyLoading ? "animate-spin" : ""}`} />
            <span>{t("tenantRestore.refreshCatalog")}</span>
          </button>

          <button
            type="button"
            onClick={() => selectedPoint && void handleOpenConfirmModal(selectedPoint)}
            disabled={!selectedPoint || isRestoreRunning || historyLoading}
            className="min-h-[40px] px-4 py-2 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 active:scale-[0.96] text-xs font-mono cursor-pointer inline-flex items-center gap-2 transition-[transform,background-color,opacity] shadow-[0_0_15px_rgba(16,185,129,0.2)] select-none disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isRestoreRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{t("tenantRestore.restoreActive")}</span>
              </>
            ) : (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {selectedPoint
                    ? t("tenantRestore.restoreSnapshotBtn", { id: selectedPoint.snapshotShortId })
                    : t("tenantRestore.selectEligibleSnapshot")}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {historyError && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive font-mono text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{historyError}</span>
        </div>
      )}

      {/* Active or Most Recent Restore State Machine Progress */}
      {activeOperation && (
        <div className="p-5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
                {t("tenantRestore.stateMachineTitle")}
              </span>
              <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                ({activeOperation.operationId})
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-muted-foreground tabular-nums flex-wrap">
              <span>
                {t("tenantRestore.snapshotLabel")} <strong className="text-slate-200">{activeOperation.snapshotShortId}</strong>
              </span>
              <span>
                {t("tenantRestore.operatorLabel")} <strong className="text-slate-200">{activeOperation.requestedBy}</strong>
              </span>
              <span>
                {t("tenantRestore.startedLabel")} <strong className="text-slate-200">{formatTimestamp(activeOperation.startedAtUtc)}</strong>
              </span>
            </div>
          </div>

          {/* Outcome Banner */}
          {renderOutcomeBanner(activeOperation)}

          {/* 9-Stage Pipeline Stepper */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-9 gap-2">
            {ORDERED_RESTORE_STAGES.map((stageDef) => {
              const reached = activeOperation.stateHistory.includes(stageDef.state);
              const isCurrent = activeOperation.currentState === stageDef.state;
              const isCompletedStage =
                reached &&
                (!isCurrent || activeOperation.currentState === "Completed");

              let cardClasses =
                "border-slate-800/80 bg-slate-900/40 text-muted-foreground";
              if (isCurrent && !activeOperation.isTerminal) {
                cardClasses =
                  "border-amber-500/50 bg-amber-500/10 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.12)]";
              } else if (isCompletedStage) {
                cardClasses =
                  "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
              }

              const stageLabel = getStageLabel(stageDef.state);
              const stageDesc = getStageDescription(stageDef.state, stageDef.shortDescription);

              return (
                <div
                  key={stageDef.state}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${cardClasses}`}
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                    <span className="tabular-nums opacity-75">0{stageDef.stepNumber}</span>
                    {isCurrent && !activeOperation.isTerminal ? (
                      <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
                    ) : isCompletedStage ? (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Clock className="w-3 h-3 opacity-40" />
                    )}
                  </div>
                  <div className="font-mono text-[11px] font-bold mt-1 truncate" title={stageLabel}>
                    {stageLabel}
                  </div>
                  <div className="text-[10px] opacity-75 mt-0.5 leading-tight line-clamp-2">
                    {stageDesc}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rollback / Failure State Pill when triggered */}
          {(activeOperation.stateHistory.includes("RollingBack") ||
            activeOperation.currentState === "Failed" ||
            activeOperation.currentState === "RolledBack" ||
            activeOperation.currentState === "RollbackFailed") && (
            <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px]">
              <span className="text-muted-foreground">{t("tenantRestore.failureRecoveryPath")}</span>
              {activeOperation.stateHistory.includes("RollingBack") && (
                <span className="px-2.5 py-1 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                  {tStatus("RollingBack")}
                </span>
              )}
              {activeOperation.currentState === "RolledBack" && (
                <span className="px-2.5 py-1 rounded-md bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 font-bold">
                  {t("tenantRestore.rolledBackPill")}
                </span>
              )}
              {activeOperation.currentState === "RollbackFailed" && (
                <span className="px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-500/50 text-rose-200 font-bold">
                  {t("tenantRestore.rollbackFailedPill")}
                </span>
              )}
              {activeOperation.currentState === "Failed" && (
                <span className="px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-200 font-bold">
                  {t("tenantRestore.failedPill")}
                </span>
              )}
            </div>
          )}

          {/* Sanitized Audit Trail */}
          {activeOperation.auditTrail && activeOperation.auditTrail.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                {t("tenantRestore.auditTrailTitle", { count: formatNumber(activeOperation.auditTrail.length) })}
              </div>
              <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 divide-y divide-slate-800/60 font-mono text-[11px]">
                {activeOperation.auditTrail.map((entry, idx) => (
                  <div key={`${entry.timestampUtc}-${idx}`} className="px-3 py-2 flex items-start justify-between gap-4">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 text-[10px] font-bold">
                          {getStageLabel(entry.state)}
                        </span>
                        <span className="text-slate-400 text-[10px]">{entry.action}</span>
                      </div>
                      <div className="text-slate-200 break-words">{entry.summary}</div>
                    </div>
                    <div className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
                      {formatTimestamp(entry.timestampUtc)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Catalog Summary Strip */}
      {historyData && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between">
            <span className="text-muted-foreground">{t("tenantRestore.indexedGlobalSnapshots")}</span>
            <span className="text-sm font-bold text-slate-100 tabular-nums">
              {formatNumber(historyData.totalSnapshotsIndexed)}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between">
            <span className="text-muted-foreground">{t("tenantRestore.eligibleRestorePoints")}</span>
            <span className="text-sm font-bold text-emerald-400 tabular-nums">
              {formatNumber(historyData.eligibleSnapshotCount)} / {formatNumber(historyData.restorePoints.length)}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between">
            <span className="text-muted-foreground">{t("tenantRestore.catalogIndexedAt")}</span>
            <span className="text-[11px] font-semibold text-slate-200 tabular-nums">
              {formatTimestamp(historyData.catalogGeneratedAt)}
            </span>
          </div>
        </div>
      )}

      {/* Restore Points Table */}
      {historyLoading ? (
        <div className="py-12 text-center text-xs text-muted-foreground font-mono flex flex-col items-center justify-center gap-2.5">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
          <span>{t("tenantRestore.readingCatalog")}</span>
        </div>
      ) : !historyData || historyData.restorePoints.length === 0 ? (
        <div className="py-12 text-center text-xs text-muted-foreground font-mono border border-dashed border-slate-800 rounded-xl">
          {t("tenantRestore.noRestorePoints")}
        </div>
      ) : (
        <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950/40">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 font-mono text-muted-foreground uppercase text-[11px]">
                  <th className="px-4 py-3 w-10">{t("tenantRestore.colSelect")}</th>
                  <th className="px-4 py-3">{t("tenantRestore.colSnapshotDate")}</th>
                  <th className="px-4 py-3">{t("tenantRestore.colSnapshotId")}</th>
                  <th className="px-4 py-3">{t("tenantRestore.colSnapshotStatus")}</th>
                  <th className="px-4 py-3">{t("tenantRestore.colArchiveSize")}</th>
                  <th className="px-4 py-3">{t("tenantRestore.colEligibility")}</th>
                  <th className="px-4 py-3 text-right">{t("tenantRestore.colAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {historyData.restorePoints.map((point) => {
                  const isEligible = point.restoreEligibility;
                  const isSelected = selectedSnapshotId === point.snapshotId && isEligible;

                  return (
                    <tr
                      key={point.snapshotId}
                      onClick={() => {
                        if (isEligible && !isRestoreRunning) {
                          setSelectedSnapshotId(point.snapshotId);
                        }
                      }}
                      className={`transition-colors ${
                        isEligible
                          ? isSelected
                            ? "bg-primary/10 hover:bg-primary/15 cursor-pointer"
                            : "hover:bg-slate-900/50 cursor-pointer"
                          : "opacity-60 bg-slate-950/40 cursor-not-allowed"
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <input
                          type="radio"
                          name={`restore-point-${tenantId}`}
                          checked={isSelected}
                          disabled={!isEligible || isRestoreRunning}
                          onChange={() => {
                            if (isEligible && !isRestoreRunning) {
                              setSelectedSnapshotId(point.snapshotId);
                            }
                          }}
                          aria-label={t("tenantRestore.selectSnapshotAria", { id: point.snapshotShortId })}
                          className="w-4 h-4 accent-primary cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>

                      <td className="px-4 py-3.5 text-slate-200 tabular-nums whitespace-nowrap">
                        <div className="font-semibold">{formatTimestamp(point.snapshotTimestamp)}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">{point.snapshotTimestamp}</div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-primary font-bold border border-slate-700 tabular-nums">
                          {point.snapshotShortId}
                        </span>
                        <div
                          className="text-[10px] text-muted-foreground mt-1 max-w-[140px] truncate tabular-nums"
                          title={point.snapshotId}
                        >
                          {point.snapshotId}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {point.snapshotVerificationStatus === "verified" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            <ShieldCheck className="w-3 h-3" />
                            {t("statuses.verified")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <AlertTriangle className="w-3 h-3" />
                            {tStatus(point.snapshotVerificationStatus)}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 tabular-nums">
                        <div className="text-slate-200 font-semibold">{formatFileSize(point.dumpSize)}</div>
                        {point.manifestSha256 ? (
                          <div
                            className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1"
                            title={t("tenantRestore.manifestShaTooltip", { hash: point.manifestSha256 })}
                          >
                            <FileCheck2 className="w-3 h-3 text-cyan-400 shrink-0" />
                            <span>SHA-256: {point.manifestSha256.slice(0, 12)}…</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-amber-400/90 mt-0.5">{t("tenantRestore.noShaDigest")}</div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 max-w-xs">
                        {isEligible ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-primary/15 text-primary border border-primary/30 uppercase">
                              <CheckCircle2 className="w-3 h-3" />
                              {t("tenantRestore.eligibleForRestore")}
                            </span>
                            <div className="text-[10px] text-muted-foreground font-sans">
                              {t("tenantRestore.eligibleHint")}
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700 uppercase">
                              <Lock className="w-3 h-3" />
                              {point.tenantPresenceStatus === "unavailable" ? t("statuses.unavailable") : t("statuses.ineligible")}
                            </span>
                            <div className="text-[11px] text-amber-300/90 font-sans leading-snug text-pretty">
                              {point.ineligibilityExplanation ||
                                point.ineligibilityReason ||
                                t("tenantRestore.notEligibleFallback")}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {isEligible ? (
                          <button
                            type="button"
                            disabled={isRestoreRunning}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleOpenConfirmModal(point);
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-primary/15 hover:bg-primary text-primary hover:text-primary-foreground border border-primary/30 font-mono text-xs font-semibold transition-[transform,background-color,color] active:scale-[0.96] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{t("tenantRestore.restoreButton")}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground font-mono">{t("tenantRestore.notSelectable")}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EXPLICIT CONFIRMATION MODAL */}
      {confirmModalOpen && selectedPoint && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingRestore) {
              handleCloseConfirmModal();
            }
          }}
        >
          <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-5">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h4 id="restore-confirm-modal-title" className="text-base font-bold text-slate-100 text-balance">
                    {t("tenantRestore.confirmModalTitle")}
                  </h4>
                  <p className="text-xs text-muted-foreground font-mono mt-0.5">
                    {t("tenantRestore.targetTenantLabel")} <strong className="text-slate-200">{tenantName}</strong> ({expectedSlug})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseConfirmModal}
                disabled={submittingRestore}
                className="min-w-[40px] min-h-[40px] rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                aria-label={t("tenantRestore.closeModalAria")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {eligibilityLoading ? (
              <div className="py-8 text-center font-mono text-xs text-muted-foreground flex flex-col items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-primary" />
                <span>{t("tenantRestore.verifyingEligibility")}</span>
              </div>
            ) : eligibilityError ? (
              <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive font-mono text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{eligibilityError}</span>
              </div>
            ) : (
              <form onSubmit={handleSubmitRestore} className="space-y-4">
                {/* Target Summary Box */}
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 font-mono text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t("tenantRestore.targetTenantSlug")}</span>
                    <span className="font-bold text-slate-100">{expectedSlug}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t("tenantRestore.postgresSchema")}</span>
                    <span className="font-bold text-primary">
                      {eligibilityDetail?.schemaName || historyData?.schemaName || `tenant_${expectedSlug}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t("tenantRestore.selectedSnapshot")}</span>
                    <span className="font-bold text-amber-300 tabular-nums">
                      {selectedPoint.snapshotShortId} ({formatTimestamp(selectedPoint.snapshotTimestamp)})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{t("tenantRestore.archiveSize")}</span>
                    <span className="text-slate-200 tabular-nums">{formatFileSize(selectedPoint.dumpSize)}</span>
                  </div>
                  {selectedPoint.manifestSha256 && (
                    <div className="pt-1 border-t border-slate-800/80">
                      <div className="text-[10px] text-muted-foreground">{t("tenantRestore.manifestShaTitle")}</div>
                      <div className="text-[11px] text-cyan-300 break-all tabular-nums mt-0.5">
                        {selectedPoint.manifestSha256}
                      </div>
                    </div>
                  )}
                </div>

                {/* Safety Notice */}
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200/95 space-y-1.5 leading-relaxed text-pretty">
                  <div className="font-mono font-bold text-amber-300 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 shrink-0" />
                    <span>{t("tenantRestore.safeguardsTitle")}</span>
                  </div>
                  <p>
                    {t("tenantRestore.safeguardsBodyBefore")}{" "}
                    <code className="text-white">{expectedSlug}</code>{" "}
                    {t("tenantRestore.safeguardsBodyAfter")}
                  </p>
                </div>

                {!eligibilityDetail?.canSubmitRestore && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono text-xs flex items-start gap-2">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{t("tenantRestore.policyDisabledNotice")}</span>
                  </div>
                )}

                {submitError && (
                  <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive font-mono text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Explicit Confirmation Inputs */}
                <div className="space-y-3 pt-1">
                  <div className="space-y-1">
                    <label
                      htmlFor="confirm-tenant-slug-input"
                      className="block text-xs font-mono text-slate-300"
                    >
                      {t("tenantRestore.confirmSlugBefore")}{" "}
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-primary font-bold">
                        {expectedSlug}
                      </span>{" "}
                      {t("tenantRestore.confirmSlugAfter")}
                    </label>
                    <input
                      id="confirm-tenant-slug-input"
                      type="text"
                      required
                      autoComplete="off"
                      value={confirmTenantSlugInput}
                      onChange={(e) => setConfirmTenantSlugInput(e.target.value)}
                      placeholder={expectedSlug}
                      disabled={submittingRestore}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-slate-100 focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="confirm-snapshot-id-input"
                      className="block text-xs font-mono text-slate-300"
                    >
                      {t("tenantRestore.confirmSnapshotBefore")}{" "}
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-bold tabular-nums">
                        {expectedSnapshotShortId}
                      </span>{" "}
                      {t("tenantRestore.confirmSnapshotAfter")}
                    </label>
                    <input
                      id="confirm-snapshot-id-input"
                      type="text"
                      required
                      autoComplete="off"
                      value={confirmSnapshotIdInput}
                      onChange={(e) => setConfirmSnapshotIdInput(e.target.value)}
                      placeholder={expectedSnapshotShortId}
                      disabled={submittingRestore}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm font-mono text-slate-100 tabular-nums focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                {/* Modal Actions */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleCloseConfirmModal}
                    disabled={submittingRestore}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.96] text-xs font-mono font-semibold uppercase text-slate-200 transition-[transform,background-color] cursor-pointer"
                  >
                    {t("common.cancel")}
                  </button>

                  <button
                    type="submit"
                    disabled={!isConfirmationValid || submittingRestore}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 active:scale-[0.96] text-xs font-mono font-bold text-primary-foreground transition-[transform,background-color,opacity] cursor-pointer inline-flex items-center gap-2 shadow-[0_0_15px_rgba(16,185,129,0.25)] disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {submittingRestore ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{t("tenantRestore.startingRestore")}</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t("tenantRestore.confirmRestoreButton")}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
