"use client";

import { useCallback, useEffect, useState, useMemo } from "react";
import {
  CreditCard,
  PlusCircle,
  History,
  Receipt,
  DollarSign,
  Loader2,
  ArrowRight,
  Search,
  Filter,
  Users,
  ShieldAlert,
  CheckCircle2,
  Download,
  Clock,
  AlertTriangle,
  Power,
  Sliders,
  FileText,
  Settings2,
} from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { SubscriptionInvoiceModal } from "@/components/SubscriptionInvoiceModal";
import { IssuerProfileModal } from "@/components/IssuerProfileModal";

interface Enterprise {
  id: number;
  slug: string;
  name: string;
  plan: string;
  status: string;
  isActive: boolean;
  currency?: string | null;
  maxConnectedUsers?: number;
  createdAt?: string;
  activatedAt?: string | null;
}

interface Subscription {
  id: number;
  plan: string;
  status: string;
  startDate: string;
  endDate: string;
  price: number;
  createdAt: string;
}

interface PaymentRecord {
  id: number;
  tenantId: number;
  invoiceId: number;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionId?: string | null;
  status: string;
  createdAt: string;
}

interface Invoice {
  id: number;
  tenantId?: number;
  invoiceNumber: string;
  amount: number;
  paidAmount?: number;
  remainingBalance?: number;
  currency: string;
  status: string;
  billingDate: string;
  dueDate: string;
  payments?: PaymentRecord[];
}

interface ActiveSessionItem {
  sessionId: string;
  userId: number;
  username: string;
  createdAt: string;
  expiresAt: string;
  lastActivityAt: string;
}

interface TenantConnectionSummary {
  tenantId: number;
  tenantSlug: string;
  tenantName: string;
  maxConnectedUsers: number;
  connectedUsers: number;
  availableSlots: number;
  isExceedingLimit: boolean;
  activeSessions: ActiveSessionItem[];
}

interface TenantBillingSummary {
  tenantId: number;
  tenantName: string;
  tenantSlug: string;
  currentPlan: string;
  subscriptionStatus: string;
  tenantConnectionStatus: string;
  isConnectionActive: boolean;
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
  outstandingBalance: number;
  currency: string;
  historicalBalancesByCurrency?: Record<string, number>;
  lastPaymentDate?: string | null;
  connectedUsers: number;
  maxConnectedUsers: number;
  availableSlots: number;
}

const OFFICIAL_CURRENCY = "TND";

function resolveRecordCurrency(currency?: string | null): string {
  const clean = (currency || "").trim().toUpperCase();
  return clean || OFFICIAL_CURRENCY;
}

/**
 * Formats a raw input string with exact integer millimes arithmetic (3 decimals for TND,
 * 2 decimals for historical EUR/USD records) for numeric form fields.
 */
function formatRawInputAmount(amount: number | undefined | null, currency?: string | null): string {
  const curr = resolveRecordCurrency(currency);
  const safeVal = typeof amount === "number" && !isNaN(amount) ? amount : 0;
  if (curr === OFFICIAL_CURRENCY) {
    const millimes = Math.round(safeVal * 1000);
    return (millimes / 1000).toFixed(3);
  }
  const cents = Math.round(safeVal * 100);
  return (cents / 100).toFixed(2);
}

function getInvoiceRemaining(inv: Invoice): number {
  if (typeof inv.remainingBalance === "number") {
    return Math.max(0, Math.round(inv.remainingBalance * 1000) / 1000);
  }
  const totalMillimes = Math.round((inv.amount || 0) * 1000);
  const paidMillimes = Math.round((inv.paidAmount || 0) * 1000);
  if (inv.status?.toUpperCase() === "PAID") return 0;
  return Math.max(0, (totalMillimes - paidMillimes) / 1000);
}

function getInvoicePaid(inv: Invoice): number {
  if (typeof inv.paidAmount === "number") {
    return Math.round(inv.paidAmount * 1000) / 1000;
  }
  if (inv.status?.toUpperCase() === "PAID") return inv.amount || 0;
  return 0;
}

function getStatusBadgeClasses(status: string): string {
  const norm = (status || "").toUpperCase();
  switch (norm) {
    case "ACTIVE":
    case "PAID":
    case "COMPLETED":
      return "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30";
    case "TRIAL":
      return "bg-sky-500/20 text-sky-400 border border-sky-500/30";
    case "PAYMENT_DUE":
    case "PARTIALLY_PAID":
    case "UNPAID":
      return "bg-amber-500/20 text-amber-400 border border-amber-500/30";
    case "OVERDUE":
    case "SUSPENDED":
    case "EXPIRED":
      return "bg-red-500/20 text-red-400 border border-red-500/30";
    case "CANCELLED":
      return "bg-slate-700/40 text-slate-400 border border-slate-700";
    default:
      return "bg-slate-800 text-slate-300 border border-slate-700";
  }
}

export default function BillingPage() {
  const { t, tStatus, formatCurrency, formatDate, formatNumber } = useI18n();
  const [enterprises, setEnterprises] = useState<Enterprise[]>([]);
  const [selectedEnt, setSelectedEnt] = useState<Enterprise | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [planFilter, setPlanFilter] = useState("ALL");

  // Subscriptions, Invoices, Summary & Connections data
  const [summary, setSummary] = useState<TenantBillingSummary | null>(null);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [connections, setConnections] = useState<TenantConnectionSummary | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Plan Transition Form State
  const [newPlan, setNewPlan] = useState("Starter");
  const [planPrice, setPlanPrice] = useState("90.000");
  const [durationDays, setDurationDays] = useState("30");
  const [planStatus, setPlanStatus] = useState("ACTIVE");
  const [planSubmitting, setPlanSubmitting] = useState(false);

  // Invoice Form State (Standardized to TND)
  const [invoiceAmount, setInvoiceAmount] = useState("100.000");
  const [invoiceDueDays, setInvoiceDueDays] = useState("30");
  const [invoiceSubmitting, setInvoiceSubmitting] = useState(false);

  // Payment Recording Modal State
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("WireTransfer");
  const [transactionId, setTransactionId] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);

  // Connection Limit Management State & Confirmation Modal
  const [connectionLimitInput, setConnectionLimitInput] = useState("5");
  const [showConnectionConfirmModal, setShowConnectionConfirmModal] = useState(false);
  const [connectionSubmitting, setConnectionSubmitting] = useState(false);

  // Manual Suspend / Reactivate Confirmation Modal
  const [showAccessConfirmModal, setShowAccessConfirmModal] = useState(false);
  const [accessActionSubmitting, setAccessActionSubmitting] = useState(false);

  // Printable A4 Subscription Invoice & ACYA Issuer Profile Modals
  const [previewInvoiceId, setPreviewInvoiceId] = useState<number | null>(null);
  const [showIssuerModal, setShowIssuerModal] = useState(false);
  const [issuerRefreshKey, setIssuerRefreshKey] = useState(0);

  const getHeaders = useCallback(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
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
        setSelectedEnt((prev) => (prev ? prev : data.length > 0 ? data[0] : null));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("billing.fetchEnterprisesError"));
    } finally {
      setLoading(false);
    }
  }, [getHeaders, t]);

  const fetchDetails = useCallback(async (entId: number) => {
    setDetailLoading(true);
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";

      const [summaryRes, subsRes, invRes, payRes, connRes] = await Promise.all([
        fetch(`${apiBase}admin/billing/summary/${entId}`, { headers: getHeaders() }).catch(() => null),
        fetch(`${apiBase}admin/billing/subscriptions/${entId}`, { headers: getHeaders() }).catch(() => null),
        fetch(`${apiBase}admin/billing/invoices/${entId}`, { headers: getHeaders() }).catch(() => null),
        fetch(`${apiBase}admin/billing/payments/${entId}`, { headers: getHeaders() }).catch(() => null),
        fetch(`${apiBase}admin/billing/connections/${entId}`, { headers: getHeaders() }).catch(() => null),
      ]);

      if (summaryRes && summaryRes.ok) {
        const summaryData: TenantBillingSummary = await summaryRes.json();
        setSummary(summaryData);
      } else {
        setSummary(null);
      }

      if (subsRes && subsRes.ok) {
        const subsData: Subscription[] = await subsRes.json();
        setSubs(subsData);
      }

      if (invRes && invRes.ok) {
        const invData: Invoice[] = await invRes.json();
        setInvoices(invData);
      }

      if (payRes && payRes.ok) {
        const payData: PaymentRecord[] = await payRes.json();
        setPayments(payData);
      }

      if (connRes && connRes.ok) {
        const connData: TenantConnectionSummary = await connRes.json();
        setConnections(connData);
        setConnectionLimitInput(String(connData.maxConnectedUsers || 5));
      } else {
        setConnections(null);
        setConnectionLimitInput("5");
      }
    } catch {
      // Handled gracefully
    } finally {
      setDetailLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchEnterprises();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchEnterprises]);

  const selectedEntId = selectedEnt?.id;
  useEffect(() => {
    if (selectedEntId) {
      const timer = setTimeout(() => {
        setError("");
        setSuccessMessage("");
        void fetchDetails(selectedEntId);
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [selectedEntId, fetchDetails]);

  const formatPaymentMethod = (method: string) => {
    switch (method) {
      case "WireTransfer":
        return t("billing.methodWireTransfer");
      case "CreditCard":
        return t("billing.methodCreditCard");
      case "Check":
        return t("billing.methodCheck");
      case "Cash":
        return t("billing.methodCash");
      default:
        return method;
    }
  };

  // Computed summary metrics (fallbacks when summary endpoint is not populated yet)
  // Never combine different currencies into the TND outstanding balance.
  const computedOutstandingTndMillimes = useMemo(() => {
    return invoices.reduce((acc, inv) => {
      if ((inv.status || "").toUpperCase() === "CANCELLED") return acc;
      const invCurr = resolveRecordCurrency(inv.currency);
      if (invCurr !== OFFICIAL_CURRENCY) return acc;
      return acc + Math.round(getInvoiceRemaining(inv) * 1000);
    }, 0);
  }, [invoices]);

  const historicalCurrencyBalances = useMemo(() => {
    if (summary?.historicalBalancesByCurrency && Object.keys(summary.historicalBalancesByCurrency).length > 0) {
      return summary.historicalBalancesByCurrency;
    }
    const map: Record<string, number> = {};
    for (const inv of invoices) {
      if ((inv.status || "").toUpperCase() === "CANCELLED") continue;
      const invCurr = resolveRecordCurrency(inv.currency);
      if (invCurr === OFFICIAL_CURRENCY) continue;
      const rem = getInvoiceRemaining(inv);
      if (rem > 0) {
        map[invCurr] = Math.round(((map[invCurr] || 0) + rem) * 1000) / 1000;
      }
    }
    return map;
  }, [summary, invoices]);

  const effectiveOutstandingBalance =
    summary !== null ? summary.outstandingBalance : computedOutstandingTndMillimes / 1000;

  const effectiveConnectedUsers = connections?.connectedUsers ?? summary?.connectedUsers ?? 0;
  const effectiveMaxUsers =
    connections?.maxConnectedUsers ?? summary?.maxConnectedUsers ?? selectedEnt?.maxConnectedUsers ?? 5;
  const effectiveAvailableSlots = Math.max(0, effectiveMaxUsers - effectiveConnectedUsers);

  const latestSubscription = subs.length > 0 ? subs[0] : null;
  const effectiveSubStatus =
    summary?.subscriptionStatus ??
    latestSubscription?.status?.toUpperCase() ??
    (selectedEnt?.plan?.toUpperCase() === "TRIAL" ? "TRIAL" : "ACTIVE");

  const effectiveLastPaymentDate = useMemo(() => {
    if (summary?.lastPaymentDate) return summary.lastPaymentDate;
    if (payments.length > 0) return payments[0].paymentDate;
    for (const inv of invoices) {
      if (inv.payments && inv.payments.length > 0) {
        return inv.payments[0].paymentDate;
      }
    }
    return null;
  }, [summary, payments, invoices]);

  const handleUpdatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnt) return;

    const parsedPrice = Number(planPrice.replace(",", "."));
    const parsedDays = parseInt(durationDays, 10);
    if (isNaN(parsedPrice) || parsedPrice < 0) {
      setError(t("billing.priceValidationError"));
      return;
    }
    if (isNaN(parsedDays) || parsedDays <= 0) {
      setError(t("billing.durationValidationError"));
      return;
    }

    setPlanSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/billing/subscriptions/${selectedEnt.id}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          plan: newPlan,
          price: Math.round(parsedPrice * 1000) / 1000,
          durationDays: parsedDays,
          status: planStatus,
        }),
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || t("billing.planTransitionFailed"));
      }

      setEnterprises(
        enterprises.map((ent) =>
          ent.id === selectedEnt.id ? { ...ent, plan: newPlan, currency: OFFICIAL_CURRENCY } : ent
        )
      );
      setSelectedEnt({ ...selectedEnt, plan: newPlan, currency: OFFICIAL_CURRENCY });
      setSuccessMessage(
        t("billing.planUpdateSuccess", {
          plan: newPlan.toUpperCase(),
          amount: formatCurrency(parsedPrice, OFFICIAL_CURRENCY),
        })
      );
      await fetchDetails(selectedEnt.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("billing.planUpdateFailed"));
    } finally {
      setPlanSubmitting(false);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnt) return;

    const parsedAmount = Number(invoiceAmount.replace(",", "."));
    const parsedDueDays = parseInt(invoiceDueDays, 10);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError(t("billing.invoiceAmountValidationError"));
      return;
    }
    if (isNaN(parsedDueDays) || parsedDueDays < 0) {
      setError(t("billing.invoiceDueDaysValidationError"));
      return;
    }

    setInvoiceSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/billing/invoices/${selectedEnt.id}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          amount: Math.round(parsedAmount * 1000) / 1000,
          currency: OFFICIAL_CURRENCY,
          dueDays: parsedDueDays,
        }),
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || t("billing.invoiceCreateFailed"));
      }

      const createdInv: Invoice = await res.json();
      setInvoiceAmount("100.000");
      setSuccessMessage(
        t("billing.invoiceGeneratedSuccess", {
          number: createdInv.invoiceNumber,
          amount: formatCurrency(createdInv.amount, OFFICIAL_CURRENCY),
        })
      );
      await fetchDetails(selectedEnt.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("billing.invoiceGenerateFailed"));
    } finally {
      setInvoiceSubmitting(false);
    }
  };

  const handleExportInvoice = (inv: Invoice) => {
    if (typeof window === "undefined" || !selectedEnt) return;
    const paid = getInvoicePaid(inv);
    const remaining = getInvoiceRemaining(inv);
    const invCurrency = resolveRecordCurrency(inv.currency);
    const currencySuffix =
      invCurrency === OFFICIAL_CURRENCY
        ? ` (${t("common.tunisianDinar")})`
        : t("billing.exportHistoricalRecord");

    const content = [
      "============================================================",
      t("billing.exportHeader"),
      "============================================================",
      t("billing.exportTenantName", { value: selectedEnt.name }),
      t("billing.exportTenantId", { slug: selectedEnt.slug, id: selectedEnt.id }),
      t("billing.exportPackageTier", { value: (selectedEnt.plan || "").toUpperCase() }),
      "------------------------------------------------------------",
      t("billing.exportInvoiceRef", { value: inv.invoiceNumber }),
      t("billing.exportBillingDate", { value: formatDate(inv.billingDate) }),
      t("billing.exportDueDate", { value: formatDate(inv.dueDate) }),
      t("billing.exportPaymentStatus", { value: tStatus(inv.status || "UNPAID").toUpperCase() }),
      "------------------------------------------------------------",
      t("billing.exportTotalAmount", { value: formatCurrency(inv.amount, invCurrency) }),
      t("billing.exportAmountPaid", { value: formatCurrency(paid, invCurrency) }),
      t("billing.exportRemainingBalance", { value: formatCurrency(remaining, invCurrency) }),
      t("billing.exportInvoiceCurrency", { value: `${invCurrency}${currencySuffix}` }),
      "============================================================",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${inv.invoiceNumber}_${selectedEnt.slug}_${invCurrency}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRegisterPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;

    const invCurrency = resolveRecordCurrency(selectedInvoice.currency);
    const remaining = getInvoiceRemaining(selectedInvoice);
    const parsedPayment = Number((paymentAmount || String(remaining)).replace(",", "."));
    if (isNaN(parsedPayment) || parsedPayment <= 0) {
      setError(t("billing.paymentAmountValidationError"));
      return;
    }
    if (Math.round(parsedPayment * 1000) > Math.round(remaining * 1000)) {
      setError(
        t("billing.paymentExceedsBalanceError", {
          amount: formatCurrency(parsedPayment, invCurrency),
          remaining: formatCurrency(remaining, invCurrency),
        })
      );
      return;
    }

    setPaymentSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/billing/payments/${selectedInvoice.id}`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          amount: Math.round(parsedPayment * 1000) / 1000,
          paymentMethod,
          transactionId: transactionId.trim(),
        }),
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || t("billing.paymentRecordFailed"));
      }

      setSelectedInvoice(null);
      setPaymentAmount("");
      setTransactionId("");
      setSuccessMessage(
        t("billing.paymentRecordedSuccess", {
          amount: formatCurrency(parsedPayment, invCurrency),
          number: selectedInvoice.invoiceNumber,
        })
      );

      if (selectedEnt) await fetchDetails(selectedEnt.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("billing.paymentRegisterFailed"));
    } finally {
      setPaymentSubmitting(false);
    }
  };

  const handleConfirmUpdateConnectionLimit = async () => {
    if (!selectedEnt) return;
    const parsedLimit = parseInt(connectionLimitInput, 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > 1000) {
      setError(t("billing.connectionLimitRangeError"));
      setShowConnectionConfirmModal(false);
      return;
    }

    setConnectionSubmitting(true);
    setError("");
    setSuccessMessage("");

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/billing/connections/${selectedEnt.id}`, {
        method: "PUT",
        headers: getHeaders(),
        body: JSON.stringify({ maxConnectedUsers: parsedLimit }),
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || t("billing.connectionLimitUpdateFailed"));
      }

      const updated: TenantConnectionSummary = await res.json();
      setConnections((prev) => ({
        ...updated,
        activeSessions: prev?.activeSessions || [],
      }));
      setEnterprises(
        enterprises.map((ent) =>
          ent.id === selectedEnt.id ? { ...ent, maxConnectedUsers: parsedLimit } : ent
        )
      );
      setSelectedEnt({ ...selectedEnt, maxConnectedUsers: parsedLimit });
      setShowConnectionConfirmModal(false);
      setSuccessMessage(
        t("billing.connectionLimitUpdatedSuccess", {
          limit: formatNumber(parsedLimit),
          name: selectedEnt.name,
        })
      );
      await fetchDetails(selectedEnt.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("billing.connectionLimitTenantUpdateFailed"));
      setShowConnectionConfirmModal(false);
    } finally {
      setConnectionSubmitting(false);
    }
  };

  const handleConfirmToggleTenantAccess = async () => {
    if (!selectedEnt) return;
    setAccessActionSubmitting(true);
    setError("");
    setSuccessMessage("");

    const isCurrentlyActive = selectedEnt.isActive && selectedEnt.status !== "Suspended";
    const actionEndpoint = isCurrentlyActive ? "suspend" : "activate";

    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const res = await fetch(`${apiBase}admin/enterprise/${selectedEnt.id}/${actionEndpoint}`, {
        method: "PUT",
        headers: getHeaders(),
      });

      if (!res.ok) {
        const msg = await res.text();
        throw new Error(
          msg || (isCurrentlyActive ? t("billing.suspendTenantFailed") : t("billing.activateTenantFailed"))
        );
      }

      const nextIsActive = !isCurrentlyActive;
      const nextStatus = nextIsActive ? "Active" : "Suspended";

      setEnterprises(
        enterprises.map((ent) =>
          ent.id === selectedEnt.id ? { ...ent, isActive: nextIsActive, status: nextStatus } : ent
        )
      );
      setSelectedEnt({ ...selectedEnt, isActive: nextIsActive, status: nextStatus });
      setShowAccessConfirmModal(false);
      setSuccessMessage(
        nextIsActive
          ? t("billing.tenantReactivatedSuccess", { name: selectedEnt.name })
          : t("billing.tenantSuspendedSuccess", { name: selectedEnt.name })
      );
      await fetchDetails(selectedEnt.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("billing.tenantAccessUpdateFailed"));
      setShowAccessConfirmModal(false);
    } finally {
      setAccessActionSubmitting(false);
    }
  };

  const formatPlanPill = (p: string) => {
    if (p === "ALL") return t("common.all").toUpperCase();
    if (p === "TRIAL") return t("statuses.trial").toUpperCase();
    return p;
  };

  return (
    <>
    <div className="no-print space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            {t("billing.title")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t("billing.subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setShowIssuerModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200 cursor-pointer transition-colors"
          >
            <Settings2 className="w-3.5 h-3.5 text-primary" />
            <span>{t("billing.issuerProfileBtn")}</span>
          </button>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono text-slate-300 shrink-0">
            <span>{t("billing.officialCurrencyLabel")}</span>
            <span className="text-primary font-bold">
              {OFFICIAL_CURRENCY} ({t("common.tunisianDinar")})
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl font-mono text-sm">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl font-mono text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="glass-panel p-12 text-center text-muted-foreground font-mono">
          {t("billing.loadingModules")}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Controls Bar: Search & Plan Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-card/50 p-4 rounded-2xl border border-border">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={t("billing.searchPlaceholder")}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <Filter className="w-4 h-4 text-muted-foreground mr-1 shrink-0" />
              {["ALL", "TRIAL", "STARTER", "PRO", "ENTERPRISE"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlanFilter(p)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-transform active:scale-[0.96] cursor-pointer whitespace-nowrap ${
                    planFilter === p
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary"
                  }`}
                >
                  {formatPlanPill(p)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid lg:grid-cols-4 gap-8">
            {/* Enterprises Selector */}
            <div className="lg:col-span-1 space-y-4">
              <h3 className="text-xs uppercase font-mono tracking-wider text-muted-foreground">
                {t("billing.selectTenant")}
              </h3>
              <div className="glass-panel p-2 rounded-2xl bg-card/25 border border-border/50 space-y-1 max-h-[700px] overflow-y-auto">
                {enterprises
                  .filter((ent) => {
                    if (planFilter !== "ALL" && (ent.plan || "").toUpperCase() !== planFilter)
                      return false;
                    if (searchTerm) {
                      const s = searchTerm.toLowerCase();
                      return (
                        ent.name?.toLowerCase().includes(s) || ent.slug?.toLowerCase().includes(s)
                      );
                    }
                    return true;
                  })
                  .map((ent) => (
                    <button
                      key={ent.id}
                      type="button"
                      onClick={() => setSelectedEnt(ent)}
                      className={`w-full text-left px-4 py-3 rounded-xl text-sm transition-colors flex items-center justify-between cursor-pointer ${
                        selectedEnt?.id === ent.id
                          ? "bg-primary text-primary-foreground font-medium"
                          : "text-slate-300 hover:bg-slate-800/40"
                      }`}
                    >
                      <div className="truncate pr-2">
                        <div>{ent.name}</div>
                        <div
                          className={`text-[10px] font-mono mt-0.5 ${
                            selectedEnt?.id === ent.id
                              ? "text-primary-foreground/75"
                              : "text-muted-foreground"
                          }`}
                        >
                          {ent.slug}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded-lg shrink-0 ${
                          selectedEnt?.id === ent.id
                            ? "bg-white/20 text-white"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {ent.plan === "Trial" ? t("statuses.trial") : ent.plan}
                      </span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Billing Control Center */}
            <div className="lg:col-span-3 space-y-8">
              {selectedEnt ? (
                <>
                  {/* TENANT SUMMARY HEADER */}
                  <div className="glass-panel p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-6">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                      <div>
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="text-2xl font-bold text-slate-100">{selectedEnt.name}</h2>
                          <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300">
                            {selectedEnt.slug} (#{selectedEnt.id})
                          </span>
                          <span
                            className={`text-xs font-mono font-bold uppercase px-2.5 py-1 rounded-lg ${getStatusBadgeClasses(
                              effectiveSubStatus
                            )}`}
                          >
                            {(selectedEnt.plan || "TRIAL").toUpperCase()} — {tStatus(effectiveSubStatus)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2 font-mono">
                          {t("billing.paymentIndependenceNotice")}
                        </p>
                      </div>

                      {/* Manual Administrative Suspension / Reactivation Control */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right font-mono">
                          <div className="text-[10px] uppercase text-muted-foreground">
                            {t("billing.connectionAccessLabel")}
                          </div>
                          <div
                            className={`text-xs font-bold ${
                              selectedEnt.isActive && selectedEnt.status !== "Suspended"
                                ? "text-emerald-400"
                                : "text-red-400"
                            }`}
                          >
                            {selectedEnt.isActive && selectedEnt.status !== "Suspended"
                              ? t("billing.accessAuthorized")
                              : t("billing.accessSuspended")}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAccessConfirmModal(true)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer transition-transform active:scale-[0.96] ${
                            selectedEnt.isActive && selectedEnt.status !== "Suspended"
                              ? "bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25"
                              : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25"
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          {selectedEnt.isActive && selectedEnt.status !== "Suspended"
                            ? t("billing.suspendTenantBtn")
                            : t("billing.reactivateTenantBtn")}
                        </button>
                      </div>
                    </div>

                    {/* Key Summary Metrics Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="p-4 bg-slate-950/90 border border-slate-800/90 rounded-xl">
                        <div className="text-[10px] font-mono text-muted-foreground uppercase">
                          {t("billing.connectedUsersTitle")}
                        </div>
                        <div className="text-lg font-bold text-slate-100 font-mono mt-1 tabular-nums">
                          {formatNumber(effectiveConnectedUsers)} / {formatNumber(effectiveMaxUsers)}
                        </div>
                        <div className="text-[11px] font-mono text-emerald-400 mt-0.5 tabular-nums">
                          {t("billing.availableSlotsLabel", { count: formatNumber(effectiveAvailableSlots) })}
                        </div>
                      </div>

                      <div className="p-4 bg-slate-950/90 border border-slate-800/90 rounded-xl">
                        <div className="text-[10px] font-mono text-muted-foreground uppercase">
                          {t("billing.outstandingBalanceTitle", { currency: OFFICIAL_CURRENCY })}
                        </div>
                        <div
                          className={`text-lg font-bold font-mono mt-1 tabular-nums ${
                            effectiveOutstandingBalance > 0 ? "text-amber-400" : "text-emerald-400"
                          }`}
                        >
                          {formatCurrency(effectiveOutstandingBalance, OFFICIAL_CURRENCY)}
                        </div>
                        {Object.keys(historicalCurrencyBalances).length > 0 ? (
                          <div className="text-[10px] font-mono text-amber-300/90 mt-0.5 tabular-nums">
                            {t("billing.historicalPrefix")}{" "}
                            {Object.entries(historicalCurrencyBalances)
                              .map(([curr, amt]) => formatCurrency(amt, curr))
                              .join(" • ")}
                          </div>
                        ) : (
                          <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                            {t("billing.officialBillingCurrency")}
                          </div>
                        )}
                      </div>

                      <div className="p-4 bg-slate-950/90 border border-slate-800/90 rounded-xl">
                        <div className="text-[10px] font-mono text-muted-foreground uppercase">
                          {t("billing.subscriptionPeriodTitle")}
                        </div>
                        <div className="text-xs font-semibold text-slate-200 font-mono mt-1.5">
                          {latestSubscription
                            ? `${formatDate(latestSubscription.startDate)} → ${formatDate(latestSubscription.endDate)}`
                            : summary?.subscriptionStartDate
                              ? formatDate(summary.subscriptionStartDate)
                              : t("billing.noActivePeriod")}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground mt-1">
                          {t("billing.statusPrefix", { status: tStatus(effectiveSubStatus) })}
                        </div>
                      </div>

                      <div className="p-4 bg-slate-950/90 border border-slate-800/90 rounded-xl">
                        <div className="text-[10px] font-mono text-muted-foreground uppercase">
                          {t("billing.lastPaymentDateTitle")}
                        </div>
                        <div className="text-sm font-semibold text-slate-200 font-mono mt-1.5">
                          {effectiveLastPaymentDate
                            ? formatDate(effectiveLastPaymentDate)
                            : t("billing.noPaymentsRecordedShort")}
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                          {t("billing.paymentRecordsCount", { count: formatNumber(payments.length) })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* TENANT CONNECTION MANAGEMENT SECTION */}
                  <div className="glass-panel p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                          <Users className="w-5 h-5 text-primary" />
                          {t("billing.connectionManagementTitle")}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {t("billing.connectionManagementSubtitle", { name: selectedEnt.name })}
                        </p>
                      </div>
                      <span className="text-xs font-mono px-3 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 tabular-nums">
                        {t("billing.connectedUsersSummary", {
                          connected: formatNumber(effectiveConnectedUsers),
                          max: formatNumber(effectiveMaxUsers),
                          available: formatNumber(effectiveAvailableSlots),
                        })}
                      </span>
                    </div>

                    {effectiveConnectedUsers > effectiveMaxUsers && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-mono flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {t("billing.exceedingLimitWarning", {
                            connected: formatNumber(effectiveConnectedUsers),
                            max: formatNumber(effectiveMaxUsers),
                          })}
                        </span>
                      </div>
                    )}

                    <div className="grid md:grid-cols-3 gap-6 items-end">
                      <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-1">
                        <div className="text-[10px] font-mono uppercase text-muted-foreground">
                          {t("billing.concurrentStatusTitle")}
                        </div>
                        <div className="text-sm font-mono text-slate-200 tabular-nums">
                          {t("billing.connectedUsersRow")}{" "}
                          <span className="font-bold text-white">
                            {formatNumber(effectiveConnectedUsers)} / {formatNumber(effectiveMaxUsers)}
                          </span>
                        </div>
                        <div className="text-xs font-mono text-emerald-400 tabular-nums">
                          {t("billing.availableSlotsRow", { count: formatNumber(effectiveAvailableSlots) })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-mono text-muted-foreground block">
                          {t("billing.maxConcurrentUsersLabel")}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={1000}
                          value={connectionLimitInput}
                          onChange={(e) => setConnectionLimitInput(e.target.value)}
                          className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 font-mono tabular-nums focus:outline-none focus:border-primary"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowConnectionConfirmModal(true)}
                        disabled={connectionSubmitting}
                        className="w-full py-2.5 px-4 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/95 transition-transform active:scale-[0.96] text-xs font-mono cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Sliders className="w-4 h-4" />
                        {t("billing.updateConnectionLimitBtn")}
                      </button>
                    </div>
                  </div>

                  {/* SUBSCRIPTION & MANUAL INVOICE FORMS */}
                  <div className="grid md:grid-cols-2 gap-8">
                    {/* Upgrade / Change Plan Form */}
                    <div className="glass-panel p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                      <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                        <CreditCard className="w-5 h-5 text-primary" />
                        {t("billing.upgradeSubscriptionTitle", { currency: OFFICIAL_CURRENCY })}
                      </h3>

                      <form onSubmit={handleUpdatePlan} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.selectPackageLabel")}
                            </label>
                            <select
                              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-primary"
                              value={newPlan}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNewPlan(val);
                                if (val === "Starter") {
                                  setPlanPrice("90.000");
                                  setPlanStatus("ACTIVE");
                                } else if (val === "Pro") {
                                  setPlanPrice("99.000");
                                  setPlanStatus("ACTIVE");
                                } else if (val === "Enterprise") {
                                  setPlanPrice("299.000");
                                  setPlanStatus("ACTIVE");
                                } else {
                                  setPlanPrice("0.000");
                                  setPlanStatus("TRIAL");
                                }
                              }}
                            >
                              <option value="Trial">
                                {t("billing.packageTrial", { price: formatCurrency(0, OFFICIAL_CURRENCY) })}
                              </option>
                              <option value="Starter">
                                {t("billing.packageStarter", { price: formatCurrency(90, OFFICIAL_CURRENCY) })}
                              </option>
                              <option value="Pro">
                                {t("billing.packagePro", { price: formatCurrency(99, OFFICIAL_CURRENCY) })}
                              </option>
                              <option value="Enterprise">
                                {t("billing.packageEnterprise", { price: formatCurrency(299, OFFICIAL_CURRENCY) })}
                              </option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.subscriptionStatusLabel")}
                            </label>
                            <select
                              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-primary font-mono"
                              value={planStatus}
                              onChange={(e) => setPlanStatus(e.target.value)}
                            >
                              <option value="TRIAL">{t("statuses.trial")}</option>
                              <option value="ACTIVE">{t("statuses.active")}</option>
                              <option value="PAYMENT_DUE">{t("statuses.paymentDue")}</option>
                              <option value="OVERDUE">{t("statuses.overdue")}</option>
                              <option value="SUSPENDED">{t("statuses.suspended")}</option>
                              <option value="CANCELLED">{t("statuses.cancelled")}</option>
                              <option value="EXPIRED">{t("statuses.expired")}</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.priceLabel", { currency: OFFICIAL_CURRENCY })}
                            </label>
                            <input
                              type="text"
                              required
                              className="w-full px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 font-mono tabular-nums"
                              value={planPrice}
                              onChange={(e) => setPlanPrice(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.durationDaysLabel")}
                            </label>
                            <input
                              type="number"
                              required
                              min={1}
                              className="w-full px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 font-mono tabular-nums"
                              value={durationDays}
                              onChange={(e) => setDurationDays(e.target.value)}
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={planSubmitting}
                          className="w-full py-2.5 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/95 transition-transform active:scale-[0.96] text-xs font-mono cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          {planSubmitting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <ArrowRight className="w-4 h-4" />
                          )}
                          {t("billing.executePlanTransitionBtn")}
                        </button>
                      </form>
                    </div>

                    {/* Generate Invoice Form */}
                    <div className="glass-panel p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                      <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                        <PlusCircle className="w-5 h-5 text-primary" />
                        {t("billing.generateManualInvoiceTitle", { currency: OFFICIAL_CURRENCY })}
                      </h3>

                      <form onSubmit={handleCreateInvoice} className="space-y-4">
                        <div className="space-y-1">
                          <label className="text-xs font-mono text-muted-foreground">
                            {t("billing.invoiceAmountLabel", { currency: OFFICIAL_CURRENCY })}
                          </label>
                          <input
                            type="text"
                            required
                            className="w-full px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 font-mono tabular-nums"
                            value={invoiceAmount}
                            onChange={(e) => setInvoiceAmount(e.target.value)}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.officialCurrencyField")}
                            </label>
                            <input
                              type="text"
                              readOnly
                              value={OFFICIAL_CURRENCY}
                              className="w-full px-4 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-sm text-primary font-mono font-bold cursor-not-allowed"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.duePeriodDaysLabel")}
                            </label>
                            <input
                              type="number"
                              required
                              min={0}
                              className="w-full px-4 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-100 font-mono tabular-nums"
                              value={invoiceDueDays}
                              onChange={(e) => setInvoiceDueDays(e.target.value)}
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={invoiceSubmitting}
                          className="w-full py-2.5 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/95 transition-transform active:scale-[0.96] text-xs font-mono cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          {invoiceSubmitting ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Receipt className="w-4 h-4" />
                          )}
                          {t("billing.generateInvoiceBtn", { currency: OFFICIAL_CURRENCY })}
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* SUBSCRIPTION HISTORY & INVOICES / PAYMENTS */}
                  <div className="grid md:grid-cols-2 gap-8">
                    {/* Subscription History Logs */}
                    <div className="glass-panel p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                      <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                        <History className="w-5 h-5 text-muted-foreground" />
                        {t("billing.subscriptionHistoryTitle")}
                      </h3>

                      {detailLoading ? (
                        <div className="text-center py-6 text-xs text-muted-foreground font-mono">
                          {t("billing.loadingSubscriptions")}
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                          {subs.length === 0 ? (
                            <div className="text-center py-6 text-xs text-muted-foreground font-mono">
                              {t("billing.noSubscriptionRecords")}
                            </div>
                          ) : (
                            subs.map((s) => (
                              <div
                                key={s.id}
                                className="p-3.5 bg-slate-950/80 border border-slate-800/80 rounded-xl text-xs flex justify-between items-center font-mono"
                              >
                                <div>
                                  <div className="font-bold text-slate-200 uppercase">
                                    {s.plan === "Trial" ? t("statuses.trial") : s.plan}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground mt-0.5">
                                    {formatDate(s.startDate)} → {formatDate(s.endDate)}
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className="font-semibold text-primary tabular-nums">
                                    {formatCurrency(s.price, OFFICIAL_CURRENCY)}
                                  </div>
                                  <span
                                    className={`inline-block text-[9px] uppercase px-2 py-0.5 rounded-md mt-1 ${getStatusBadgeClasses(
                                      s.status
                                    )}`}
                                  >
                                    {tStatus(s.status)}
                                  </span>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    {/* Invoices List with Remaining Balance & Export */}
                    <div className="glass-panel p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                      <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                        <Receipt className="w-5 h-5 text-muted-foreground" />
                        {t("billing.invoicesTitle", { currency: OFFICIAL_CURRENCY })}
                      </h3>

                      {detailLoading ? (
                        <div className="text-center py-6 text-xs text-muted-foreground font-mono">
                          {t("billing.loadingInvoices")}
                        </div>
                      ) : (
                        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                          {invoices.length === 0 ? (
                            <div className="text-center py-6 text-xs text-muted-foreground font-mono">
                              {t("billing.noInvoicesIssued")}
                            </div>
                          ) : (
                            invoices.map((inv) => {
                              const paid = getInvoicePaid(inv);
                              const remaining = getInvoiceRemaining(inv);
                              const invCurrency = resolveRecordCurrency(inv.currency);
                              const isFullyPaid =
                                remaining <= 0 || (inv.status || "").toUpperCase() === "PAID";

                              return (
                                <div
                                  key={inv.id}
                                  className="p-3.5 bg-slate-950/80 border border-slate-800/80 rounded-xl text-xs space-y-2 font-mono"
                                >
                                  <div className="flex justify-between items-start gap-2">
                                    <div>
                                      <div className="font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                                        <span>{inv.invoiceNumber}</span>
                                        <span
                                          className={`text-[9px] uppercase px-2 py-0.5 rounded-md ${getStatusBadgeClasses(
                                            inv.status
                                          )}`}
                                        >
                                          {tStatus(inv.status)}
                                        </span>
                                        {invCurrency !== OFFICIAL_CURRENCY && (
                                          <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-amber-500/30">
                                            {t("billing.historicalBadge", { currency: invCurrency })}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10px] text-muted-foreground mt-1">
                                        {t("billing.issuedAndDue", {
                                          issued: formatDate(inv.billingDate),
                                          due: formatDate(inv.dueDate),
                                        })}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setPreviewInvoiceId(inv.id)}
                                        className="px-2.5 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded-lg transition-colors cursor-pointer flex items-center gap-1 font-semibold"
                                        title={t("billing.previewInvoiceTooltip")}
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        <span>{t("billing.invoiceA4Btn")}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleExportInvoice(inv)}
                                        className="p-2 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                                        title={t("billing.exportInvoiceTooltip", { currency: invCurrency })}
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </button>
                                      {!isFullyPaid && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedInvoice(inv);
                                            setPaymentAmount(formatRawInputAmount(remaining, invCurrency));
                                            setTransactionId("");
                                          }}
                                          className="px-2.5 py-1.5 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg transition-transform active:scale-[0.96] cursor-pointer flex items-center gap-1 font-semibold"
                                          title={t("billing.recordPaymentTooltip")}
                                        >
                                          <DollarSign className="w-3.5 h-3.5" />
                                          <span>{t("billing.payBtn")}</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/60 text-[11px] tabular-nums">
                                    <div>
                                      <span className="text-muted-foreground block text-[9px]">
                                        {t("billing.totalAmountHeader")}
                                      </span>
                                      <span className="text-slate-200 font-semibold">
                                        {formatCurrency(inv.amount, invCurrency)}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-muted-foreground block text-[9px]">
                                        {t("billing.paidHeader")}
                                      </span>
                                      <span className="text-emerald-400 font-semibold">
                                        {formatCurrency(paid, invCurrency)}
                                      </span>
                                    </div>
                                    <div className="text-right">
                                      <span className="text-muted-foreground block text-[9px]">
                                        {t("billing.remainingHeader")}
                                      </span>
                                      <span
                                        className={`font-bold ${
                                          remaining > 0 ? "text-amber-400" : "text-slate-400"
                                        }`}
                                      >
                                        {formatCurrency(remaining, invCurrency)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* PAYMENT HISTORY TABLE */}
                  <div className="glass-panel p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
                    <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                      <Clock className="w-5 h-5 text-primary" />
                      {t("billing.paymentHistoryTitle", { currency: OFFICIAL_CURRENCY })}
                    </h3>

                    {payments.length === 0 ? (
                      <div className="text-center py-6 text-xs text-muted-foreground font-mono">
                        {t("billing.noPaymentsForTenant")}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse font-mono text-xs">
                          <thead>
                            <tr className="border-b border-slate-800 text-[10px] text-muted-foreground uppercase">
                              <th className="py-2.5 px-3">{t("billing.colDate")}</th>
                              <th className="py-2.5 px-3">{t("billing.colInvoice")}</th>
                              <th className="py-2.5 px-3">{t("billing.colMethod")}</th>
                              <th className="py-2.5 px-3">{t("billing.colReference")}</th>
                              <th className="py-2.5 px-3">{t("billing.colStatus")}</th>
                              <th className="py-2.5 px-3 text-right">{t("billing.colAmount")}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/60">
                            {payments.map((p) => {
                              const matchedInv = invoices.find((i) => i.id === p.invoiceId);
                              const payCurrency = resolveRecordCurrency(matchedInv?.currency);
                              return (
                                <tr key={p.id} className="hover:bg-slate-950/50">
                                  <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                                    {formatDate(p.paymentDate)}
                                  </td>
                                  <td className="py-2.5 px-3 font-semibold text-slate-200">
                                    {matchedInv ? matchedInv.invoiceNumber : `#${p.invoiceId}`}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-300">{formatPaymentMethod(p.paymentMethod)}</td>
                                  <td className="py-2.5 px-3 text-muted-foreground">
                                    {p.transactionId || "—"}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`text-[9px] uppercase px-2 py-0.5 rounded-md ${getStatusBadgeClasses(
                                        p.status
                                      )}`}
                                    >
                                      {tStatus(p.status)}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                                    {formatCurrency(p.amount, payCurrency)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* RECORD PAYMENT DIALOG MODAL */}
                  {selectedInvoice && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                      <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4 shadow-2xl">
                        <div className="flex justify-between items-center">
                          <h3 className="text-sm font-bold font-mono text-slate-100 flex items-center gap-1.5">
                            <DollarSign className="w-4 h-4 text-primary" />
                            {t("billing.recordPaymentModalTitle", {
                              currency: resolveRecordCurrency(selectedInvoice.currency),
                            })}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(null)}
                            aria-label={t("common.close")}
                            className="text-muted-foreground hover:text-foreground text-lg font-bold cursor-pointer px-2"
                          >
                            &times;
                          </button>
                        </div>

                        <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs font-mono space-y-1">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">{t("billing.invoiceColon")}</span>
                            <span className="text-slate-100 font-bold">
                              {selectedInvoice.invoiceNumber}
                            </span>
                          </div>
                          <div className="flex justify-between tabular-nums">
                            <span className="text-muted-foreground">{t("billing.totalAmountColon")}</span>
                            <span className="text-slate-200">
                              {formatCurrency(selectedInvoice.amount, selectedInvoice.currency)}
                            </span>
                          </div>
                          <div className="flex justify-between tabular-nums">
                            <span className="text-muted-foreground">{t("billing.remainingBalanceColon")}</span>
                            <span className="text-amber-400 font-bold">
                              {formatCurrency(getInvoiceRemaining(selectedInvoice), selectedInvoice.currency)}
                            </span>
                          </div>
                        </div>

                        <form onSubmit={handleRegisterPayment} className="space-y-4">
                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.paymentAmountLabel", {
                                currency: resolveRecordCurrency(selectedInvoice.currency),
                              })}
                            </label>
                            <input
                              type="text"
                              required
                              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 font-mono tabular-nums"
                              value={paymentAmount}
                              onChange={(e) => setPaymentAmount(e.target.value)}
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.paymentMethodLabel")}
                            </label>
                            <select
                              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100"
                              value={paymentMethod}
                              onChange={(e) => setPaymentMethod(e.target.value)}
                            >
                              <option value="WireTransfer">{t("billing.methodWireTransfer")}</option>
                              <option value="CreditCard">{t("billing.methodCreditCard")}</option>
                              <option value="Check">{t("billing.methodCheck")}</option>
                              <option value="Cash">{t("billing.methodCash")}</option>
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-mono text-muted-foreground">
                              {t("billing.transactionRefLabel")}
                            </label>
                            <input
                              type="text"
                              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 font-mono"
                              value={transactionId}
                              onChange={(e) => setTransactionId(e.target.value)}
                              placeholder="TXN-9988554"
                            />
                          </div>

                          <div className="flex gap-3 pt-2">
                            <button
                              type="button"
                              onClick={() => setSelectedInvoice(null)}
                              className="flex-1 py-2 bg-slate-800 text-slate-300 font-semibold uppercase rounded-xl hover:bg-slate-700 text-xs font-mono cursor-pointer"
                            >
                              {t("common.cancel")}
                            </button>
                            <button
                              type="submit"
                              disabled={paymentSubmitting}
                              className="flex-1 py-2 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/95 transition-transform active:scale-[0.96] text-xs font-mono cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              {paymentSubmitting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <DollarSign className="w-4 h-4" />
                              )}
                              {t("billing.recordPaymentBtn")}
                            </button>
                          </div>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* CONFIRM CONNECTION LIMIT UPDATE MODAL */}
                  {showConnectionConfirmModal && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                      <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4 shadow-2xl">
                        <div className="flex items-center gap-2 text-slate-100 font-mono font-bold text-sm">
                          <Users className="w-4 h-4 text-primary" />
                          <span>{t("billing.confirmConnectionModalTitle")}</span>
                        </div>
                        <p className="text-xs text-slate-300 font-mono leading-relaxed">
                          {t("billing.confirmConnectionBodyBefore")}{" "}
                          <b className="text-white">{selectedEnt.name}</b>{" "}
                          {t("billing.confirmConnectionBodyFrom")} <b>{formatNumber(effectiveMaxUsers)}</b>{" "}
                          {t("billing.confirmConnectionBodyTo")} <b>{connectionLimitInput}</b>?
                        </p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {t("billing.confirmConnectionNote", {
                            connected: formatNumber(effectiveConnectedUsers),
                          })}
                        </p>
                        <div className="flex gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowConnectionConfirmModal(false)}
                            className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-mono font-semibold uppercase hover:bg-slate-700 cursor-pointer"
                          >
                            {t("common.cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={connectionSubmitting}
                            onClick={() => void handleConfirmUpdateConnectionLimit()}
                            className="flex-1 py-2 bg-primary text-primary-foreground rounded-xl text-xs font-mono font-semibold hover:bg-primary/95 cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            {connectionSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {t("billing.confirmLimitBtn")}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CONFIRM MANUAL SUSPEND / REACTIVATE MODAL */}
                  {showAccessConfirmModal && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                      <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4 shadow-2xl">
                        <div className="flex items-center gap-2 text-slate-100 font-mono font-bold text-sm">
                          <ShieldAlert className="w-4 h-4 text-amber-400" />
                          <span>
                            {selectedEnt.isActive && selectedEnt.status !== "Suspended"
                              ? t("billing.confirmSuspendTitle")
                              : t("billing.confirmReactivateTitle")}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 font-mono leading-relaxed">
                          {selectedEnt.isActive && selectedEnt.status !== "Suspended"
                            ? t("billing.confirmSuspendBody", { name: selectedEnt.name })
                            : t("billing.confirmReactivateBody", { name: selectedEnt.name })}
                        </p>
                        <div className="flex gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowAccessConfirmModal(false)}
                            className="flex-1 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-mono font-semibold uppercase hover:bg-slate-700 cursor-pointer"
                          >
                            {t("common.cancel")}
                          </button>
                          <button
                            type="button"
                            disabled={accessActionSubmitting}
                            onClick={() => void handleConfirmToggleTenantAccess()}
                            className={`flex-1 py-2 rounded-xl text-xs font-mono font-semibold uppercase cursor-pointer flex items-center justify-center gap-1.5 ${
                              selectedEnt.isActive && selectedEnt.status !== "Suspended"
                                ? "bg-red-600 text-white hover:bg-red-500"
                                : "bg-emerald-600 text-white hover:bg-emerald-500"
                            }`}
                          >
                            {accessActionSubmitting && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            {t("common.confirm")}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="glass-panel p-12 text-center text-muted-foreground font-mono">
                  {t("billing.noTenantsMessage")}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>

    <SubscriptionInvoiceModal
      isOpen={previewInvoiceId !== null}
      tenantId={selectedEnt?.id ?? null}
      invoiceId={previewInvoiceId}
      onClose={() => setPreviewInvoiceId(null)}
      onOpenIssuerSettings={() => setShowIssuerModal(true)}
      refreshKey={issuerRefreshKey}
    />

    <IssuerProfileModal
      isOpen={showIssuerModal}
      onClose={() => setShowIssuerModal(false)}
      onSaved={() => setIssuerRefreshKey((k) => k + 1)}
    />
    </>
  );
}
