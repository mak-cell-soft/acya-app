"use client";

import { useEffect, useState } from "react";
import { FileText, Save, CheckCircle2, ShieldCheck, AlertCircle, Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";

type DbStatusKey = "checking" | "connected" | "error" | "offline";

type FeedbackState =
  | { type: "success"; kind: "required" | "optional" }
  | { type: "error"; text: string }
  | null;

export default function SettingsPage() {
  const { t } = useI18n();
  const [dbStatusKey, setDbStatusKey] = useState<DbStatusKey>("checking");
  const [apiEndpoint, setApiEndpoint] = useState("");
  const [isRneRequired, setIsRneRequired] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setApiEndpoint(process.env.NEXT_PUBLIC_API_URL || window.location.origin + "/api/");
    }, 0);

    const loadSettingsAndStatus = async () => {
      const token = localStorage.getItem("token");
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const headers = { "Authorization": `Bearer ${token}` };

      try {
        const metricsRes = await fetch(`${apiBase}admin/dashboard/metrics`, { headers });
        if (metricsRes.ok) {
          setDbStatusKey("connected");
        } else {
          setDbStatusKey("error");
        }
      } catch {
        setDbStatusKey("offline");
      }

      try {
        const settingsRes = await fetch(`${apiBase}admin/settings`, { headers });
        if (settingsRes.ok) {
          const data = await settingsRes.json();
          if (typeof data.isRneRequired === "boolean") {
            setIsRneRequired(data.isRneRequired);
          }
        }
      } catch (err) {
        console.error("Failed to load settings:", err);
      } finally {
        setLoading(false);
      }
    };

    loadSettingsAndStatus();
    return () => clearTimeout(timer);
  }, []);

  const handleSaveSettings = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const token = localStorage.getItem("token");
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/settings`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ isRneRequired })
      });

      if (!res.ok) {
        throw new Error(t("settings.saveError"));
      }

      const data = await res.json();
      setIsRneRequired(data.isRneRequired);
      setFeedback({
        type: "success",
        kind: data.isRneRequired ? "required" : "optional",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : t("settings.saveFallbackError"),
      });
    } finally {
      setSaving(false);
    }
  };

  const dbStatusText =
    dbStatusKey === "connected"
      ? t("settings.dbConnected")
      : dbStatusKey === "error"
        ? t("settings.dbError")
        : dbStatusKey === "offline"
          ? t("settings.dbOffline")
          : t("settings.dbChecking");

  const feedbackText =
    feedback?.type === "success"
      ? feedback.kind === "required"
        ? t("settings.saveSuccessRequired")
        : t("settings.saveSuccessOptional")
      : feedback?.text;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-5xl">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("settings.title")}</h1>
        <p className="text-muted-foreground mt-1">{t("settings.subtitle")}</p>
      </div>

      {feedback && feedbackText && (
        <div className={`p-4 rounded-xl font-mono text-sm border flex items-center gap-3 transition-all ${
          feedback.type === "success"
            ? "bg-primary/10 border-primary/30 text-primary"
            : "bg-destructive/10 border-destructive/30 text-destructive"
        }`}>
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{feedbackText}</span>
        </div>
      )}

      {/* RNE & Registration Configuration */}
      <div className="glass-panel p-8 rounded-xl bg-card/25 border border-border/50 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold font-mono tracking-tight text-gradient bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-400">
                {t("settings.rneSectionTitle")}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5 font-sans">
                {t("settings.rneSectionSubtitle")}
              </p>
            </div>
          </div>
          <span className={`text-xs px-3 py-1 rounded-full font-mono font-semibold border shrink-0 self-start sm:self-center ${
            isRneRequired
              ? "bg-primary/10 border-primary/30 text-primary"
              : "bg-amber-500/10 border-amber-500/30 text-amber-400"
          }`}>
            {isRneRequired ? t("settings.rneRequiredBadge") : t("settings.rneOptionalBadge")}
          </span>
        </div>

        <div className="p-5 rounded-lg bg-secondary/30 border border-border/40 space-y-4">
          <label className="flex items-start gap-4 cursor-pointer group">
            <div className="relative flex items-center mt-1">
              <input
                type="checkbox"
                checked={isRneRequired}
                onChange={(e) => setIsRneRequired(e.target.checked)}
                className="w-5 h-5 rounded border-border text-primary focus:ring-primary focus:ring-offset-background cursor-pointer accent-primary"
              />
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">
                {t("settings.rneCheckboxTitle")}
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {isRneRequired ? (
                  <span className="text-primary font-medium">
                    {t("settings.rneEnabledHint")}
                  </span>
                ) : (
                  <span className="text-amber-400 font-medium">
                    {t("settings.rneDisabledHint")}
                  </span>
                )}
              </p>
            </div>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={saving || loading}
            className="px-5 py-2.5 bg-primary text-primary-foreground font-mono text-sm font-medium rounded-lg hover:bg-primary/90 active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t("settings.saving")}</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{t("settings.saveConfiguration")}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* System Parameters Panel */}
      <div className="glass-panel p-8 rounded-xl bg-card/25 border border-border/50 space-y-6">
        <h2 className="text-lg font-semibold font-mono tracking-tight text-gradient bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-400 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-primary" />
          {t("settings.systemParametersTitle")}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-mono text-sm">
          <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{t("settings.commandCenterVersion")}</div>
            <div className="text-foreground font-semibold">v1.0.0-PROD</div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{t("settings.gatewayRoutingDomain")}</div>
            <div className="text-primary font-semibold">admin.acya.site</div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{t("settings.apiBaseUrl")}</div>
            <div className="text-foreground break-all">{apiEndpoint}</div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-muted-foreground">{t("settings.databaseStatus")}</div>
            <div className="text-foreground flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${dbStatusKey === "connected" ? "bg-primary animate-pulse" : "bg-destructive"}`}></span>
              {dbStatusText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
