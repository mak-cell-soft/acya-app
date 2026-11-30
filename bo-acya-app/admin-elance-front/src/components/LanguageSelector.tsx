"use client";

import { Globe } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import type { Locale } from "@/i18n/types";

interface LanguageSelectorProps {
  compact?: boolean;
}

export default function LanguageSelector({ compact = false }: LanguageSelectorProps) {
  const { locale, setLocale, t } = useI18n();

  const options: { code: Locale; label: string }[] = [
    { code: "en", label: t("common.english") },
    { code: "fr", label: t("common.french") },
  ];

  return (
    <div
      className="inline-flex items-center gap-1.5 rounded-lg bg-secondary/70 border border-border/80 p-1 select-none"
      role="group"
      aria-label={t("common.languageSelectorLabel")}
    >
      <Globe className="w-3.5 h-3.5 text-muted-foreground ml-1.5 shrink-0" aria-hidden="true" />
      <div className="inline-flex items-center gap-0.5">
        {options.map((opt) => {
          const isActive = locale === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => setLocale(opt.code)}
              aria-pressed={isActive}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                isActive
                  ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              } ${compact ? "px-2 py-0.5 text-[11px]" : ""}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
