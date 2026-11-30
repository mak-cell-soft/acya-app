import type { IntlLocale, Locale } from "./types";

export const OFFICIAL_CURRENCY = "TND";

export function getIntlLocale(locale: Locale): IntlLocale {
  return locale === "fr" ? "fr-FR" : "en-US";
}

export function resolveCurrencyCode(currency?: string | null): string {
  const clean = (currency || "").trim().toUpperCase();
  return clean || OFFICIAL_CURRENCY;
}

/**
 * Formats a monetary value using exact integer millimes arithmetic (3 decimals for TND,
 * 2 decimals for historical EUR/USD records) with locale-appropriate grouping and decimal separators.
 * Does not alter underlying financial calculations.
 */
export function formatMoneyAmount(
  amount: number | undefined | null,
  locale: Locale,
  currency?: string | null
): string {
  const curr = resolveCurrencyCode(currency);
  const safeVal = typeof amount === "number" && !Number.isNaN(amount) ? amount : 0;
  const intlLocale = getIntlLocale(locale);

  if (curr === OFFICIAL_CURRENCY) {
    const millimes = Math.round(safeVal * 1000);
    const normalized = millimes / 1000;
    return new Intl.NumberFormat(intlLocale, {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(normalized);
  }

  const cents = Math.round(safeVal * 100);
  const normalized = cents / 100;
  return new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(normalized);
}

/**
 * Formats a monetary amount with its currency suffix (e.g. "1 299,000 TND" in fr-FR, "1,299.000 TND" in en-US).
 */
export function formatCurrency(
  amount: number | undefined | null,
  locale: Locale,
  currency?: string | null
): string {
  const curr = resolveCurrencyCode(currency);
  return `${formatMoneyAmount(amount, locale, curr)} ${curr}`;
}

export function formatNumber(
  value: number | undefined | null,
  locale: Locale,
  options?: Intl.NumberFormatOptions
): string {
  const safeVal = typeof value === "number" && !Number.isNaN(value) ? value : 0;
  return new Intl.NumberFormat(getIntlLocale(locale), options).format(safeVal);
}

export function formatDate(
  value: string | Date | null | undefined,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "—";
  }
  return new Intl.DateTimeFormat(
    getIntlLocale(locale),
    options ?? {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }
  ).format(date);
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "—";
  }
  return new Intl.DateTimeFormat(
    getIntlLocale(locale),
    options ?? {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }
  ).format(date);
}

export function formatTime(
  value: string | Date | null | undefined,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "—";
  }
  return new Intl.DateTimeFormat(
    getIntlLocale(locale),
    options ?? {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }
  ).format(date);
}

export function formatFileSize(bytes: number | null | undefined, locale: Locale): string {
  if (bytes == null || bytes < 0 || Number.isNaN(bytes)) return "—";
  const units = locale === "fr" ? ["o", "Ko", "Mo", "Go", "To"] : ["B", "KB", "MB", "GB", "TB"];
  if (bytes === 0) return `0 ${units[0]}`;
  const k = 1024;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const val = bytes / Math.pow(k, i);
  const formatted = new Intl.NumberFormat(getIntlLocale(locale), {
    minimumFractionDigits: i === 0 ? 0 : 2,
    maximumFractionDigits: i === 0 ? 0 : 2,
  }).format(val);
  return `${formatted} ${units[i]}`;
}
