"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { dictionaries, type TranslationKey } from "./dictionaries";
import {
  formatCurrency as formatCurrencyHelper,
  formatDate as formatDateHelper,
  formatDateTime as formatDateTimeHelper,
  formatFileSize as formatFileSizeHelper,
  formatMoneyAmount as formatMoneyAmountHelper,
  formatNumber as formatNumberHelper,
  formatTime as formatTimeHelper,
  getIntlLocale,
} from "./formatters";
import type { IntlLocale, Locale, TranslationParams } from "./types";

const STORAGE_KEY = "acya_admin_locale";
const DEFAULT_LOCALE: Locale = "en";

const listeners = new Set<() => void>();

function normalizeLocale(raw: string | null | undefined): Locale {
  if (raw === "fr" || raw === "en") return raw;
  return DEFAULT_LOCALE;
}

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    return normalizeLocale(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_LOCALE;
  }
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      callback();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getServerSnapshot(): Locale {
  return DEFAULT_LOCALE;
}

function resolveKey(dict: Record<string, unknown>, key: string): string | undefined {
  const segments = key.split(".");
  let current: unknown = dict;
  for (const segment of segments) {
    if (current && typeof current === "object" && segment in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" ? current : undefined;
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, token: string) => {
    if (Object.prototype.hasOwnProperty.call(params, token)) {
      return String(params[token]);
    }
    return match;
  });
}

const STATUS_KEY_MAP: Record<string, TranslationKey> = {
  ACTIVE: "statuses.active",
  INACTIVE: "statuses.inactive",
  DEACTIVATED: "statuses.deactivated",
  SUSPENDED: "statuses.suspended",
  PENDING: "statuses.pending",
  PAID: "statuses.paid",
  PARTIALLY_PAID: "statuses.partiallyPaid",
  UNPAID: "statuses.unpaid",
  PAYMENT_DUE: "statuses.paymentDue",
  OVERDUE: "statuses.overdue",
  CANCELLED: "statuses.cancelled",
  CANCELED: "statuses.cancelled",
  EXPIRED: "statuses.expired",
  TRIAL: "statuses.trial",
  RESOLVED: "statuses.resolved",
  CLOSED: "statuses.closed",
  COMPLETED: "statuses.completed",
  FAILED: "statuses.failed",
  SUCCEEDED: "statuses.succeeded",
  BUILDING: "statuses.building",
  HEALTHY: "statuses.healthy",
  UP: "statuses.up",
  DEGRADED: "statuses.degraded",
  DOWN: "statuses.down",
  DELIVERED: "statuses.delivered",
  BOUNCED: "statuses.bounced",
  REJECTED: "statuses.rejected",
  ACCEPTED: "statuses.accepted",
  FAILED_SEND: "statuses.sendFailed",
  NOT_REGISTERED: "statuses.notRegistered",
  NOTREGISTERED: "statuses.notRegistered",
  NEW: "statuses.new",
  IN_PROGRESS: "statuses.inProgress",
  INPROGRESS: "statuses.inProgress",
  WAITING_CUSTOMER: "statuses.waitingCustomer",
  WAITINGCUSTOMER: "statuses.waitingCustomer",
  CRITICAL: "statuses.critical",
  HIGH: "statuses.high",
  NORMAL: "statuses.normal",
  SENT: "statuses.sent",
  VERIFIED: "statuses.verified",
  ELIGIBLE: "statuses.eligible",
  INELIGIBLE: "statuses.ineligible",
  UNAVAILABLE: "statuses.unavailable",
  ROLLINGBACK: "statuses.rollingBack",
  ROLLING_BACK: "statuses.rollingBack",
  ROLLEDBACK: "statuses.rolledBack",
  ROLLED_BACK: "statuses.rolledBack",
  ROLLBACKFAILED: "statuses.rollbackFailed",
  ROLLBACK_FAILED: "statuses.rollbackFailed",
  ALL: "common.all",
};

export interface I18nContextValue {
  locale: Locale;
  intlLocale: IntlLocale;
  setLocale: (next: Locale) => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  tStatus: (rawStatus: string | null | undefined) => string;
  formatDate: (value: string | Date | null | undefined, options?: Intl.DateTimeFormatOptions) => string;
  formatDateTime: (value: string | Date | null | undefined, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (value: string | Date | null | undefined, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number | undefined | null, options?: Intl.NumberFormatOptions) => string;
  formatMoneyAmount: (amount: number | undefined | null, currency?: string | null) => string;
  formatCurrency: (amount: number | undefined | null, currency?: string | null) => string;
  formatFileSize: (bytes: number | null | undefined) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore(subscribe, readStoredLocale, getServerSnapshot);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    const normalized = normalizeLocale(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(STORAGE_KEY, normalized);
      } catch {
        // Ignore storage write errors in restricted browsing modes
      }
    }
    listeners.forEach((listener) => listener());
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: TranslationParams): string => {
      const activeDict = dictionaries[locale] as unknown as Record<string, unknown>;
      const fallbackDict = dictionaries.en as unknown as Record<string, unknown>;
      const template = resolveKey(activeDict, key) ?? resolveKey(fallbackDict, key) ?? key;
      return interpolate(template, params);
    },
    [locale]
  );

  const tStatus = useCallback(
    (rawStatus: string | null | undefined): string => {
      if (!rawStatus) return t("statuses.undefinedStatus");
      const normalized = rawStatus.trim().toUpperCase().replace(/[\s-]+/g, "_");
      const mappedKey = STATUS_KEY_MAP[normalized];
      if (mappedKey) return t(mappedKey);
      return rawStatus;
    },
    [t]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      intlLocale: getIntlLocale(locale),
      setLocale,
      t,
      tStatus,
      formatDate: (v, opts) => formatDateHelper(v, locale, opts),
      formatDateTime: (v, opts) => formatDateTimeHelper(v, locale, opts),
      formatTime: (v, opts) => formatTimeHelper(v, locale, opts),
      formatNumber: (v, opts) => formatNumberHelper(v, locale, opts),
      formatMoneyAmount: (v, curr) => formatMoneyAmountHelper(v, locale, curr),
      formatCurrency: (v, curr) => formatCurrencyHelper(v, locale, curr),
      formatFileSize: (b) => formatFileSizeHelper(b, locale),
    }),
    [locale, setLocale, t, tStatus]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return ctx;
}
