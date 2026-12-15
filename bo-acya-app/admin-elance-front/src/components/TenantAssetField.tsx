"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Upload,
  Loader2,
  Image as ImageIcon,
  AlertCircle,
  Trash2,
  RefreshCw,
  Link2,
  CheckCircle2,
} from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";

export interface TenantAssetFieldProps {
  id: string;
  label: string;
  assetType: "logo" | "favicon";
  value: string;
  onChange: (url: string) => void;
  placeholder: string;
  enterpriseId?: number | null;
  stagingId?: string | null;
  onStagingIdChange?: (id: string) => void;
  disabled?: boolean;
}

interface UploadedMeta {
  width: number;
  height: number;
  sizeBytes: number;
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const MAX_FAVICON_BYTES = 512 * 1024;

export function TenantAssetField({
  id,
  label,
  assetType,
  value,
  onChange,
  placeholder,
  enterpriseId,
  stagingId,
  onStagingIdChange,
  disabled = false,
}: TenantAssetFieldProps) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);
  const [uploadedMeta, setUploadedMeta] = useState<UploadedMeta | null>(null);

  const isFavicon = assetType === "favicon";
  const acceptAttr = isFavicon
    ? "image/png,image/x-icon,image/vnd.microsoft.icon,image/webp,.ico"
    : "image/png,image/jpeg,image/webp";

  // Clean up object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again re-triggers onChange
    e.target.value = "";
    if (!file) return;

    setUploadError(null);

    const maxBytes = isFavicon ? MAX_FAVICON_BYTES : MAX_LOGO_BYTES;
    if (file.size === 0) {
      setUploadError(t("provisionModal.assetEmptyError"));
      return;
    }
    if (file.size > maxBytes) {
      setUploadError(
        isFavicon
          ? t("provisionModal.assetFaviconMaxSizeError")
          : t("provisionModal.assetLogoMaxSizeError")
      );
      return;
    }

    const lowerName = file.name.toLowerCase();
    if (
      file.type.includes("svg") ||
      lowerName.endsWith(".svg") ||
      lowerName.endsWith(".svgz")
    ) {
      setUploadError(t("provisionModal.assetSvgRejectedError"));
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("assetType", assetType);
      if (enterpriseId) {
        formData.append("enterpriseId", String(enterpriseId));
      } else if (stagingId) {
        formData.append("stagingId", stagingId);
      }

      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const headers: Record<string, string> = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const res = await fetch(`${apiBase}admin/tenant-assets/upload`, {
        method: "POST",
        headers,
        body: formData,
        credentials: "same-origin",
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || t("provisionModal.assetUploadError"));
      }

      const data: {
        url: string;
        width: number;
        height: number;
        sizeBytes: number;
        stagingId?: string | null;
      } = await res.json();

      if (data.stagingId && onStagingIdChange) {
        onStagingIdChange(data.stagingId);
      }

      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
      const nextLocalUrl = URL.createObjectURL(file);
      setLocalPreviewUrl(nextLocalUrl);
      setFailedPreviewUrl(null);
      setUploadedMeta({
        width: data.width,
        height: data.height,
        sizeBytes: data.sizeBytes,
      });
      onChange(data.url);
    } catch (err: unknown) {
      setUploadError(
        err instanceof Error ? err.message : t("provisionModal.assetUploadError")
      );
    } finally {
      setUploading(false);
    }
  };

  const handleManualUrlChange = (nextUrl: string) => {
    setUploadError(null);
    setUploadedMeta(null);
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl(null);
    }
    onChange(nextUrl);
  };

  const handleClear = () => {
    setUploadError(null);
    setUploadedMeta(null);
    setFailedPreviewUrl(null);
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl(null);
    }
    onChange("");
  };

  const trimmedUrl = value.trim();
  const isManagedAsset = trimmedUrl.includes("/tenant-assets/");
  const previewLoadError = !localPreviewUrl && Boolean(trimmedUrl) && failedPreviewUrl === trimmedUrl;
  const previewSrc = localPreviewUrl || (trimmedUrl && !previewLoadError ? trimmedUrl : null);

  return (
    <div className="space-y-2 p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs font-mono uppercase text-muted-foreground flex items-center gap-1.5"
        >
          <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
          <span>{label}</span>
        </label>
        <span className="text-[10px] font-mono text-slate-500">
          {isFavicon
            ? t("provisionModal.assetFaviconHint")
            : t("provisionModal.assetLogoHint")}
        </span>
      </div>

      {/* URL Input + Upload Trigger */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <input
            id={id}
            type="text"
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-100 placeholder:text-slate-600 font-mono focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all"
            value={value}
            onChange={(e) => handleManualUrlChange(e.target.value)}
            placeholder={placeholder}
            disabled={disabled || uploading}
          />
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={acceptAttr}
          onChange={handleFileChange}
          className="hidden"
          disabled={disabled || uploading}
          aria-label={t("provisionModal.assetUploadBtn")}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || uploading}
          className="px-3 py-2 bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
          title={
            trimmedUrl
              ? t("provisionModal.assetReplaceTooltip")
              : t("provisionModal.assetUploadTooltip")
          }
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : trimmedUrl ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          <span>
            {uploading
              ? t("provisionModal.assetUploading")
              : trimmedUrl
                ? t("provisionModal.replaceBtn")
                : t("provisionModal.assetUploadBtn")}
          </span>
        </button>
      </div>

      {/* Upload Error */}
      {uploadError && (
        <div className="p-2 rounded-lg bg-destructive/10 border border-destructive/25 text-destructive text-[11px] font-mono flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Preview Box */}
      {trimmedUrl && (
        <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-900/90 border border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`rounded-lg bg-white/95 border border-slate-700/60 flex items-center justify-center overflow-hidden shrink-0 ${
                isFavicon ? "w-10 h-10 p-1.5" : "w-16 h-11 p-1.5"
              }`}
            >
              {previewSrc ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewSrc}
                  alt={label}
                  className="max-w-full max-h-full object-contain"
                  onError={() => setFailedPreviewUrl(trimmedUrl)}
                />
              ) : (
                <ImageIcon className="w-4 h-4 text-slate-400" />
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {isManagedAsset || localPreviewUrl ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                    <CheckCircle2 className="w-3 h-3" />
                    {t("provisionModal.assetUploadedBadge")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-sky-400 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 rounded">
                    <Link2 className="w-3 h-3" />
                    {t("provisionModal.assetExternalUrlBadge")}
                  </span>
                )}
                {uploadedMeta && (
                  <span className="text-[10px] font-mono text-slate-400">
                    {uploadedMeta.width}×{uploadedMeta.height}px •{" "}
                    {Math.max(1, Math.round(uploadedMeta.sizeBytes / 1024))} Ko
                  </span>
                )}
              </div>
              {previewLoadError ? (
                <p className="text-[10px] font-mono text-amber-400 truncate">
                  {t("provisionModal.assetPreviewUnavailable")}
                </p>
              ) : (
                <p className="text-[10px] font-mono text-slate-400 truncate" title={trimmedUrl}>
                  {trimmedUrl}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClear}
            disabled={disabled || uploading}
            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
            title={t("provisionModal.assetClearTooltip")}
            aria-label={t("provisionModal.assetClearTooltip")}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
