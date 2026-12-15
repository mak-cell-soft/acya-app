"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  X,
  Printer,
  FileDown,
  Loader2,
  AlertTriangle,
  Settings2,
  Building2,
  CheckCircle2,
} from "lucide-react";

export interface BillingIssuerProfile {
  companyName?: string | null;
  address?: string | null;
  matriculeFiscal?: string | null;
  commercialRegister?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  bankName?: string | null;
  bankRib?: string | null;
  bankIban?: string | null;
  bankBic?: string | null;
  vatRatePercent?: number | null;
  paymentTerms?: string | null;
  paymentInstructions?: string | null;
  legalNotice?: string | null;
}

interface PrintableInvoiceLine {
  description: string;
  subDescription?: string | null;
  quantity: number;
  unitPriceExclTax: number;
  totalExclTax: number;
}

interface PrintableInvoiceCustomer {
  tenantId: number;
  name: string;
  slug: string;
  address?: string | null;
  matriculeFiscal?: string | null;
  commercialRegister?: string | null;
  email?: string | null;
  phone?: string | null;
  plan: string;
  activeModules: string[];
}

interface PrintablePaymentRecord {
  id: number;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionId?: string | null;
  status: string;
}

export interface PrintableSubscriptionInvoice {
  id: number;
  tenantId: number;
  invoiceNumber: string;
  status: string;
  currency: string;
  billingDate: string;
  dueDate: string;
  createdAt: string;
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
  issuer: BillingIssuerProfile;
  missingIssuerFields: string[];
  customer: PrintableInvoiceCustomer;
  lines: PrintableInvoiceLine[];
  totalHT: number;
  vatRatePercent?: number | null;
  vatAmount?: number | null;
  totalTTC: number;
  paidAmount: number;
  remainingBalance: number;
  payments: PrintablePaymentRecord[];
}

interface SubscriptionInvoiceModalProps {
  isOpen: boolean;
  tenantId: number | null;
  invoiceId: number | null;
  onClose: () => void;
  onOpenIssuerSettings?: () => void;
  refreshKey?: number;
}

function formatFrenchDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

function formatInvoiceMoney(amount: number, currency: string): string {
  const curr = (currency || "TND").trim().toUpperCase();
  const decimals = curr === "TND" ? 3 : 2;
  const formatted = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
  return `${formatted} ${curr}`;
}

function formatFrenchStatus(status: string): { label: string; classes: string } {
  const norm = (status || "").toUpperCase();
  switch (norm) {
    case "PAID":
      return {
        label: "PAYÉE",
        classes: "bg-emerald-50 text-emerald-700 border-emerald-300",
      };
    case "PARTIALLY_PAID":
      return {
        label: "PARTIELLEMENT PAYÉE",
        classes: "bg-amber-50 text-amber-700 border-amber-300",
      };
    case "OVERDUE":
      return {
        label: "EN RETARD",
        classes: "bg-red-50 text-red-700 border-red-300",
      };
    case "CANCELLED":
      return {
        label: "ANNULÉE",
        classes: "bg-slate-100 text-slate-600 border-slate-300",
      };
    default:
      return {
        label: "NON PAYÉE",
        classes: "bg-amber-50 text-amber-800 border-amber-300",
      };
  }
}

function formatFrenchPaymentMethod(method: string): string {
  switch (method) {
    case "WireTransfer":
      return "Virement bancaire";
    case "CreditCard":
      return "Carte bancaire";
    case "Check":
      return "Chèque";
    case "Cash":
      return "Espèces";
    default:
      return method;
  }
}

export function SubscriptionInvoiceModal({
  isOpen,
  tenantId,
  invoiceId,
  onClose,
  onOpenIssuerSettings,
  refreshKey = 0,
}: SubscriptionInvoiceModalProps) {
  const [data, setData] = useState<PrintableSubscriptionInvoice | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInvoice = useCallback(async () => {
    if (!tenantId || !invoiceId) return;
    setLoading(true);
    setError(null);
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "/api/";
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(
        `${apiBase}admin/billing/invoices/${tenantId}/${invoiceId}/printable`,
        {
          headers,
          credentials: "same-origin",
        }
      );

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(txt || "Impossible de charger la facture.");
      }

      const json: PrintableSubscriptionInvoice = await res.json();
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Impossible de charger la facture.");
    } finally {
      setLoading(false);
    }
  }, [tenantId, invoiceId]);

  useEffect(() => {
    if (!isOpen || !tenantId || !invoiceId) return;
    const timer = setTimeout(() => {
      void loadInvoice();
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, tenantId, invoiceId, refreshKey, loadInvoice]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  // Mark body with printing class when modal is open so @media print isolates #acya-printable-invoice
  useEffect(() => {
    if (isOpen) {
      document.body.classList.add("printing-subscription-invoice");
    }
    return () => {
      document.body.classList.remove("printing-subscription-invoice");
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePrintOrPdf = () => {
    if (!data) return;
    const prevTitle = document.title;
    const safeNumber = data.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeSlug = data.customer.slug.replace(/[^a-zA-Z0-9_-]/g, "_");
    document.title = `Facture_${safeNumber}_${safeSlug}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 300);
  };

  const statusMeta = data ? formatFrenchStatus(data.status) : null;
  const hasBankDetails = Boolean(
    data?.issuer.bankName ||
      data?.issuer.bankRib ||
      data?.issuer.bankIban ||
      data?.issuer.bankBic
  );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/80 backdrop-blur-sm overflow-hidden invoice-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Aperçu facture d'abonnement ACYA"
    >
      {/* Top Action Bar (Hidden when printing) */}
      <div className="no-print shrink-0 px-4 sm:px-6 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="text-sm font-mono font-bold text-slate-100">
            Facture d&apos;abonnement ACYA
            {data ? ` — ${data.invoiceNumber}` : ""}
          </span>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
            Format A4
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenIssuerSettings && (
            <button
              type="button"
              onClick={onOpenIssuerSettings}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Émetteur ACYA</span>
            </button>
          )}
          <button
            type="button"
            onClick={handlePrintOrPdf}
            disabled={!data || loading}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimer</span>
          </button>
          <button
            type="button"
            onClick={handlePrintOrPdf}
            disabled={!data || loading}
            className="px-3.5 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40"
            title="Enregistrer au format PDF A4 via la boîte d'impression du navigateur"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Télécharger PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Scrollable Preview Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex flex-col items-center gap-4 invoice-preview-scroll">
        {/* Missing Issuer Config Admin Banner (Non-printable) */}
        {data && data.missingIssuerFields.length > 0 && (
          <div className="no-print w-full max-w-[210mm] p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs font-mono flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-amber-300">
                  Informations émetteur ACYA incomplètes (non imprimé)
                </p>
                <p className="text-[11px] text-amber-200/85">
                  Champs à configurer : {data.missingIssuerFields.join(" • ")}
                </p>
              </div>
            </div>
            {onOpenIssuerSettings && (
              <button
                type="button"
                onClick={onOpenIssuerSettings}
                className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                Configurer
              </button>
            )}
          </div>
        )}

        {loading && (
          <div className="no-print flex items-center gap-2 text-slate-300 font-mono text-sm py-20">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Chargement de la facture...</span>
          </div>
        )}

        {error && (
          <div className="no-print w-full max-w-[210mm] p-4 rounded-xl bg-destructive/15 border border-destructive/30 text-destructive font-mono text-sm">
            {error}
          </div>
        )}

        {/* A4 PRINTABLE INVOICE SHEET */}
        {data && !loading && (
          <article
            id="acya-printable-invoice"
            className="w-full max-w-[210mm] min-h-[273mm] bg-white text-slate-900 rounded-lg shadow-2xl p-8 sm:p-10 flex flex-col justify-between print:shadow-none print:rounded-none print:p-0 print:max-w-none print:min-h-0"
          >
            <div className="space-y-7">
              {/* 1. HEADER */}
              <header className="flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-6">
                <div className="space-y-3 max-w-[58%]">
                  {/* Élancé / ACYA Official Branding Logo */}
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/images/logo-reva-navbar.png"
                      alt="Élancé — ACYA"
                      className="h-11 w-auto object-contain"
                    />
                  </div>

                  {/* ACYA Issuer Information (Configured fields only — never fabricated) */}
                  <div className="text-[11px] leading-relaxed text-slate-600 space-y-0.5">
                    <p className="text-sm font-bold text-slate-900">
                      {data.issuer.companyName || "ACYA — Plateforme Élancé"}
                    </p>
                    {data.issuer.address && <p>{data.issuer.address}</p>}
                    {data.issuer.matriculeFiscal && (
                      <p>
                        <span className="font-semibold text-slate-700">Matricule Fiscal :</span>{" "}
                        {data.issuer.matriculeFiscal}
                      </p>
                    )}
                    {data.issuer.commercialRegister && (
                      <p>
                        <span className="font-semibold text-slate-700">RNE / RC :</span>{" "}
                        {data.issuer.commercialRegister}
                      </p>
                    )}
                    {(data.issuer.email || data.issuer.phone) && (
                      <p>
                        {[data.issuer.email, data.issuer.phone].filter(Boolean).join(" • ")}
                      </p>
                    )}
                    {data.issuer.website && <p>{data.issuer.website}</p>}
                  </div>
                </div>

                {/* Invoice Identity & Dates */}
                <div className="text-right space-y-2 shrink-0">
                  <div className="inline-block">
                    <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 uppercase">
                      FACTURE
                    </h1>
                    <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                      Abonnement SaaS Élancé
                    </p>
                  </div>

                  <div className="pt-1 space-y-1 text-xs">
                    <div className="flex justify-end gap-2">
                      <span className="text-slate-500">N° Facture :</span>
                      <span className="font-mono font-bold text-slate-900">
                        {data.invoiceNumber}
                      </span>
                    </div>
                    <div className="flex justify-end gap-2">
                      <span className="text-slate-500">Date d&apos;émission :</span>
                      <span className="font-mono font-medium text-slate-800">
                        {formatFrenchDate(data.billingDate)}
                      </span>
                    </div>
                    <div className="flex justify-end gap-2">
                      <span className="text-slate-500">Date d&apos;échéance :</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {formatFrenchDate(data.dueDate)}
                      </span>
                    </div>
                  </div>

                  {statusMeta && (
                    <div className="pt-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${statusMeta.classes}`}
                      >
                        {data.status.toUpperCase() === "PAID" && (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {statusMeta.label}
                      </span>
                    </div>
                  )}
                </div>
              </header>

              {/* 2. CUSTOMER BLOCK */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>Facturé à</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{data.customer.name}</p>
                  <div className="text-xs text-slate-600 space-y-0.5 leading-relaxed">
                    {data.customer.address && <p>{data.customer.address}</p>}
                    {data.customer.matriculeFiscal && (
                      <p>
                        <span className="font-semibold text-slate-700">Matricule Fiscal :</span>{" "}
                        <span className="font-mono">{data.customer.matriculeFiscal}</span>
                      </p>
                    )}
                    {data.customer.commercialRegister && (
                      <p>
                        <span className="font-semibold text-slate-700">RC / RNE :</span>{" "}
                        <span className="font-mono">{data.customer.commercialRegister}</span>
                      </p>
                    )}
                    {data.customer.email && (
                      <p>
                        <span className="font-semibold text-slate-700">Email :</span>{" "}
                        {data.customer.email}
                      </p>
                    )}
                    {data.customer.phone && (
                      <p>
                        <span className="font-semibold text-slate-700">Téléphone :</span>{" "}
                        {data.customer.phone}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-slate-50/70 border border-slate-200 space-y-1.5 text-xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Références du compte
                  </div>
                  <div className="grid grid-cols-2 gap-y-1.5 pt-0.5">
                    <span className="text-slate-500">Espace client :</span>
                    <span className="font-mono font-semibold text-slate-800 text-right">
                      {data.customer.slug}.acya.site
                    </span>
                    <span className="text-slate-500">Forfait :</span>
                    <span className="font-semibold text-slate-800 text-right uppercase">
                      {data.customer.plan}
                    </span>
                    <span className="text-slate-500">Devise :</span>
                    <span className="font-mono font-semibold text-slate-800 text-right">
                      {data.currency}
                    </span>
                    {data.subscriptionStartDate && data.subscriptionEndDate && (
                      <>
                        <span className="text-slate-500">Période :</span>
                        <span className="font-mono text-slate-800 text-right">
                          {formatFrenchDate(data.subscriptionStartDate)} –{" "}
                          {formatFrenchDate(data.subscriptionEndDate)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </section>

              {/* 3. INVOICE LINES TABLE */}
              <section>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                      <th className="py-2.5 px-3 text-left font-semibold rounded-tl-md">
                        Désignation
                      </th>
                      <th className="py-2.5 px-3 text-center font-semibold w-16">Qté</th>
                      <th className="py-2.5 px-3 text-right font-semibold w-36">
                        Prix unitaire HT
                      </th>
                      <th className="py-2.5 px-3 text-right font-semibold w-36 rounded-tr-md">
                        Total HT
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 border-x border-b border-slate-200">
                    {data.lines.map((line, idx) => (
                      <tr key={idx} className="invoice-keep-together">
                        <td className="py-3.5 px-3 align-top">
                          <div className="font-semibold text-slate-900">{line.description}</div>
                          {line.subDescription && (
                            <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                              {line.subDescription}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center font-mono tabular-nums align-top text-slate-700">
                          {line.quantity}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums align-top text-slate-700 whitespace-nowrap">
                          {formatInvoiceMoney(line.unitPriceExclTax, data.currency)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold align-top text-slate-900 whitespace-nowrap">
                          {formatInvoiceMoney(line.totalExclTax, data.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {/* 4. TOTALS SUMMARY (Never split across pages) */}
              <section className="invoice-keep-together flex justify-end">
                <div className="w-full sm:w-80 border border-slate-200 rounded-lg overflow-hidden text-xs">
                  <div className="divide-y divide-slate-200 bg-white">
                    <div className="flex justify-between items-center px-4 py-2">
                      <span className="text-slate-600">Total HT</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {formatInvoiceMoney(data.totalHT, data.currency)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center px-4 py-2">
                      <span className="text-slate-600">
                        {data.vatRatePercent !== null && data.vatRatePercent !== undefined
                          ? `TVA (${data.vatRatePercent} %)`
                          : "TVA applicable"}
                      </span>
                      <span className="font-mono tabular-nums font-medium text-slate-700">
                        {data.vatAmount !== null && data.vatAmount !== undefined
                          ? formatInvoiceMoney(data.vatAmount, data.currency)
                          : "Non configurée"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center px-4 py-2.5 bg-slate-100 font-bold text-slate-900">
                      <span>Total TTC</span>
                      <span className="font-mono tabular-nums text-sm">
                        {formatInvoiceMoney(data.totalTTC, data.currency)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center px-4 py-2 text-emerald-700">
                      <span>Montant déjà payé</span>
                      <span className="font-mono tabular-nums font-semibold">
                        - {formatInvoiceMoney(data.paidAmount, data.currency)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center px-4 py-3 bg-slate-900 text-white font-bold">
                      <span className="uppercase tracking-wide text-[11px]">Reste à payer</span>
                      <span className="font-mono tabular-nums text-base">
                        {formatInvoiceMoney(data.remainingBalance, data.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 5. PAYMENTS RECORDED (if any) */}
              {data.payments && data.payments.length > 0 && (
                <section className="invoice-keep-together space-y-2">
                  <h2 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Règlements enregistrés sur cette facture
                  </h2>
                  <table className="w-full border-collapse text-[11px] border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <th className="py-1.5 px-3 text-left font-semibold">Date</th>
                        <th className="py-1.5 px-3 text-left font-semibold">Mode de règlement</th>
                        <th className="py-1.5 px-3 text-left font-semibold">Référence</th>
                        <th className="py-1.5 px-3 text-right font-semibold">Montant</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-1.5 px-3 font-mono text-slate-700">
                            {formatFrenchDate(p.paymentDate)}
                          </td>
                          <td className="py-1.5 px-3 text-slate-700">
                            {formatFrenchPaymentMethod(p.paymentMethod)}
                          </td>
                          <td className="py-1.5 px-3 font-mono text-slate-600">
                            {p.transactionId || "—"}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            {formatInvoiceMoney(p.amount, data.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
            </div>

            {/* 6. FOOTER (Payment Instructions, Bank Details, Terms & Legal Info) */}
            <footer className="invoice-keep-together mt-10 pt-5 border-t border-slate-300 space-y-3 text-[10.5px] text-slate-600 leading-relaxed">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="font-bold uppercase tracking-wider text-[10px] text-slate-800">
                    Modalités &amp; instructions de paiement
                  </p>
                  {data.issuer.paymentInstructions ? (
                    <p className="whitespace-pre-line">{data.issuer.paymentInstructions}</p>
                  ) : (
                    <p className="italic text-slate-400">
                      Instructions de paiement à configurer dans le profil émetteur ACYA.
                    </p>
                  )}
                  {data.issuer.paymentTerms && (
                    <p>
                      <span className="font-semibold text-slate-700">Conditions :</span>{" "}
                      {data.issuer.paymentTerms}
                    </p>
                  )}
                </div>

                {hasBankDetails && (
                  <div className="space-y-1">
                    <p className="font-bold uppercase tracking-wider text-[10px] text-slate-800">
                      Coordonnées bancaires
                    </p>
                    {data.issuer.bankName && (
                      <p>
                        <span className="font-semibold text-slate-700">Banque :</span>{" "}
                        {data.issuer.bankName}
                      </p>
                    )}
                    {data.issuer.bankRib && (
                      <p>
                        <span className="font-semibold text-slate-700">RIB :</span>{" "}
                        <span className="font-mono">{data.issuer.bankRib}</span>
                      </p>
                    )}
                    {data.issuer.bankIban && (
                      <p>
                        <span className="font-semibold text-slate-700">IBAN :</span>{" "}
                        <span className="font-mono">{data.issuer.bankIban}</span>
                      </p>
                    )}
                    {data.issuer.bankBic && (
                      <p>
                        <span className="font-semibold text-slate-700">BIC / SWIFT :</span>{" "}
                        <span className="font-mono">{data.issuer.bankBic}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {data.issuer.legalNotice && (
                <div className="pt-2 border-t border-slate-200 text-[10px] text-slate-500 whitespace-pre-line">
                  {data.issuer.legalNotice}
                </div>
              )}
            </footer>
          </article>
        )}
      </div>
    </div>
  );
}
