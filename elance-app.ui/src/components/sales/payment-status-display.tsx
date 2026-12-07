'use client';

import React from 'react';
import { AlertTriangle, FileText, Layers } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  BillingStatus,
  Document,
  LinkedInvoicePayment,
  PaymentSourceType,
  PaymentStatusType
} from '@/types/document';

export interface ResolvedDocumentPaymentDisplay {
  status: PaymentStatusType;
  source: PaymentSourceType;
  paid: number;
  remaining: number;
  creditNotes: number;
  bouncedAmount: number;
  paymentCount: number;
  linkedInvoice: LinkedInvoicePayment | null;
}

export function resolveDocumentPaymentDisplay(doc: Document): ResolvedDocumentPaymentDisplay {
  const summary = doc.payment_summary;
  if (summary) {
    return {
      status: summary.payment_status,
      source: summary.payment_source,
      paid: summary.effective_paid ?? 0,
      remaining: Math.max(0, summary.effective_remaining ?? 0),
      creditNotes:
        summary.payment_source === 'INVOICE' && summary.linked_invoice
          ? summary.linked_invoice.total_credit_notes ?? 0
          : doc.total_credit_notes ?? 0,
      bouncedAmount: summary.bounced_amount ?? 0,
      paymentCount: summary.payment_count ?? 0,
      linkedInvoice: summary.linked_invoice ?? null
    };
  }

  // Graceful fallback when payment_summary is absent
  const targetTotal =
    doc.withholdingtax && doc.total_net_payable != null
      ? doc.total_net_payable
      : doc.total_net_ttc ?? 0;
  const creditNotes = doc.total_credit_notes ?? 0;
  const paid = doc.total_paid ?? 0;
  const remaining =
    doc.remaining_balance != null
      ? Math.max(0, doc.remaining_balance)
      : Math.max(0, targetTotal - paid - creditNotes);

  let status: PaymentStatusType = 'UNPAID';
  if (doc.billingstatus === BillingStatus.Billed) {
    status = 'PAID';
  } else if (doc.billingstatus === BillingStatus.PartiallyBilled) {
    status = 'PARTIALLY_PAID';
  }

  return {
    status,
    source: 'DIRECT',
    paid,
    remaining,
    creditNotes,
    bouncedAmount: 0,
    paymentCount: 0,
    linkedInvoice: null
  };
}

function formatMoneyAmount(amount: number, currency?: string): string {
  const symbol = currency === 'EUR' ? '€' : currency === 'USD' ? '$' : 'DT';
  return `${(amount || 0).toLocaleString('fr-FR', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })} ${symbol}`;
}

interface PaymentStatusBadgeProps {
  doc: Document;
  className?: string;
}

export function PaymentStatusBadge({ doc, className }: PaymentStatusBadgeProps) {
  const info = resolveDocumentPaymentDisplay(doc);

  const label =
    info.status === 'PAID'
      ? 'Payé'
      : info.status === 'PARTIALLY_PAID'
      ? 'Partiellement Payé'
      : 'Non Payé';

  const colorClasses =
    info.status === 'PAID'
      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
      : info.status === 'PARTIALLY_PAID'
      ? 'bg-amber-50 text-amber-800 border border-amber-200'
      : 'bg-orange-50 text-orange-800 border border-orange-200';

  const tooltip =
    info.source === 'GROUPED_INVOICE' && info.linkedInvoice
      ? `Statut basé sur la facture groupée ${info.linkedInvoice.docnumber} (${info.linkedInvoice.linked_bl_count} BL)`
      : info.source === 'INVOICE' && info.linkedInvoice
      ? `Statut basé sur la facture associée ${info.linkedInvoice.docnumber}`
      : undefined;

  return (
    <div className="flex flex-col items-center gap-1">
      <Badge
        title={tooltip}
        className={cn(
          'rounded-full px-2.5 py-0.5 font-bold text-[9px] uppercase tracking-wider',
          colorClasses,
          className
        )}
      >
        {label}
      </Badge>
      {info.bouncedAmount > 0.001 && (
        <span
          title={`Instrument(s) rejeté(s) : ${formatMoneyAmount(info.bouncedAmount, doc.currency)}`}
          className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-full px-1.5 py-0"
        >
          <AlertTriangle className="w-2.5 h-2.5" />
          Rejeté
        </span>
      )}
    </div>
  );
}

interface PaymentAmountsCellProps {
  doc: Document;
}

export function PaymentAmountsCell({ doc }: PaymentAmountsCellProps) {
  if (doc.isdeleted) {
    return <span className="text-[10px] italic text-sand-400">—</span>;
  }

  const info = resolveDocumentPaymentDisplay(doc);

  // Grouped Invoice: show linked invoice reference + invoice-level settlement progress
  // without fabricating arbitrary per-BL partial allocations.
  if (info.source === 'GROUPED_INVOICE' && info.linkedInvoice) {
    const inv = info.linkedInvoice;
    return (
      <div
        className="flex flex-col items-center justify-center text-[10px] gap-1 font-sans"
        title={`Facture groupée ${inv.docnumber} (${inv.linked_bl_count} BL) — Payé : ${formatMoneyAmount(inv.total_paid, doc.currency)} / Net à payer : ${formatMoneyAmount(inv.net_payable, doc.currency)} — Reste : ${formatMoneyAmount(inv.remaining_balance, doc.currency)}`}
      >
        <Badge
          variant="outline"
          className="font-mono text-[9px] bg-corp-blue-50/70 border-corp-blue-200 text-corp-blue-800 gap-1 px-1.5 py-0.5"
        >
          <Layers className="w-2.5 h-2.5 text-corp-blue-600" />
          {inv.docnumber} ({inv.linked_bl_count} BL)
        </Badge>
        <div className="flex items-center gap-1 text-[9px] text-sand-600 font-mono tabular-nums">
          <span className="text-emerald-700 font-bold">
            {formatMoneyAmount(inv.total_paid, doc.currency)}
          </span>
          <span className="text-sand-400">/</span>
          <span className="font-semibold text-sand-700">
            {formatMoneyAmount(inv.net_payable, doc.currency)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center text-[10px] gap-1 font-sans">
      <div className="flex items-center gap-1">
        <span className="font-bold text-emerald-800 text-[9px] uppercase tracking-wider">Payé:</span>
        <span className="font-mono tabular-nums text-emerald-700 bg-emerald-50 border border-emerald-100 rounded px-1.5 py-0.5 font-bold">
          {formatMoneyAmount(info.paid, doc.currency)}
        </span>
      </div>
      {info.creditNotes > 0.001 && (
        <div className="flex items-center gap-1">
          <span className="font-bold text-amber-800 text-[9px] uppercase tracking-wider">Avoir:</span>
          <span className="font-mono tabular-nums text-amber-700 bg-amber-50 border border-amber-100 rounded px-1.5 py-0.5 font-bold">
            -{formatMoneyAmount(info.creditNotes, doc.currency)}
          </span>
        </div>
      )}
      <div className="flex items-center gap-1">
        <span className="font-bold text-rose-800 text-[9px] uppercase tracking-wider">Reste:</span>
        <span
          className={cn(
            'font-mono tabular-nums border rounded px-1.5 py-0.5 font-bold',
            info.remaining <= 0.005
              ? 'text-emerald-700 bg-emerald-50 border-emerald-100'
              : 'text-rose-700 bg-rose-50 border-rose-100'
          )}
        >
          {formatMoneyAmount(info.remaining, doc.currency)}
        </span>
      </div>
      {info.source === 'INVOICE' && info.linkedInvoice && (
        <span className="inline-flex items-center gap-1 text-[9px] font-mono text-corp-blue-700">
          <FileText className="w-2.5 h-2.5" />
          via {info.linkedInvoice.docnumber}
        </span>
      )}
    </div>
  );
}
