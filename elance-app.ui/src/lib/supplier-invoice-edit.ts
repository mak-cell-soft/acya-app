import {
  BillingStatus,
  DocStatus,
  Document,
  DocumentTypes,
  InvoiceableBlLine,
  LineType,
} from '@/types/document';
import {
  computeSingleLineEstimate,
  parseDecimalToScaled,
} from '@/lib/invoice-math';

export type SupplierInvoiceEditBlockReason =
  | 'DELETED'
  | 'LINKED_TO_RECEIPT'
  | 'HAS_CREDIT_NOTES'
  | 'HAS_RETURNS'
  | 'HAS_HOLDING_TAX'
  | 'FULLY_PAID';

export interface SupplierInvoiceEditEligibility {
  canEdit: boolean;
  isPartiallyPaid: boolean;
  isSupplierLocked: boolean;
  blockReason: SupplierInvoiceEditBlockReason | null;
  blockMessage: string | null;
  validPaid: number;
  netPayable: number;
  remainingBalance: number;
}

export interface SupplierInvoiceLineCalcResult {
  costHT: number;
  discountValue: number;
  netHT: number;
  tvaValue: number;
  costTTC: number;
}

export interface SupplierInvoiceTotalsResult {
  netHT: number;
  discount: number;
  tva: number;
  ttcLines: number;
  stampAmount: number;
  totalTTC: number;
}

const UNPAID_TOLERANCE = 0.001;
const PAID_TOLERANCE = 0.005;

function millimesToNumber(millimes: bigint): number {
  return Number(millimes) / 1000;
}

/**
 * Evaluates whether a supplier invoice is eligible for modification in Élancé,
 * mirroring the authoritative Wave 1 backend rules in SupplierInvoiceUpdateService.
 */
export function evaluateSupplierInvoiceEditEligibility(
  doc: Partial<Document> | null | undefined,
  extraRelatedDocs: Partial<Document>[] = []
): SupplierInvoiceEditEligibility {
  if (!doc) {
    return {
      canEdit: false,
      isPartiallyPaid: false,
      isSupplierLocked: false,
      blockReason: 'DELETED',
      blockMessage: 'Facture fournisseur introuvable.',
      validPaid: 0,
      netPayable: 0,
      remainingBalance: 0,
    };
  }

  const totalTtc = Number(doc.total_net_ttc ?? 0);
  const rsValue = doc.withholdingtax && doc.holdingtax ? Number(doc.holdingtax.taxvalue ?? 0) : 0;
  const creditNotes = Number(doc.total_credit_notes ?? 0);
  const netPayable = Math.max(0, Number((totalTtc - rsValue - creditNotes).toFixed(3)));
  const validPaid = Number(
    (doc.payment_summary?.effective_paid ?? doc.total_paid ?? 0).toFixed(3)
  );
  const remainingBalance = Math.max(
    0,
    Number((doc.payment_summary?.effective_remaining ?? netPayable - validPaid).toFixed(3))
  );

  // 1. Deleted invoice
  if (doc.isdeleted || doc.docstatus === DocStatus.Deleted) {
    return {
      canEdit: false,
      isPartiallyPaid: false,
      isSupplierLocked: true,
      blockReason: 'DELETED',
      blockMessage: 'Modification impossible : cette facture fournisseur est supprimée.',
      validPaid,
      netPayable,
      remainingBalance,
    };
  }

  // Collect all active related documents (childdocuments, parentdocuments, and optional hub relationships)
  const relatedDocs: Partial<Document>[] = [
    ...(doc.childdocuments ?? []),
    ...(doc.parentdocuments ?? []),
    ...extraRelatedDocs,
  ].filter((rel) => rel && !rel.isdeleted && rel.docstatus !== DocStatus.Deleted);

  const hasRelatedType = (targetType: DocumentTypes): boolean =>
    relatedDocs.some((rel) => Number(rel.type) === targetType);

  // 2. Linked goods receipts (BR)
  if (hasRelatedType(DocumentTypes.supplierReceipt)) {
    return {
      canEdit: false,
      isPartiallyPaid: validPaid > UNPAID_TOLERANCE,
      isSupplierLocked: true,
      blockReason: 'LINKED_TO_RECEIPT',
      blockMessage:
        'Modification impossible : cette facture fournisseur est liée à un ou plusieurs bons de réception.',
      validPaid,
      netPayable,
      remainingBalance,
    };
  }

  // 3. Financial credit notes (avoir fournisseur)
  if (creditNotes > UNPAID_TOLERANCE || hasRelatedType(DocumentTypes.supplierInvoiceReturn)) {
    return {
      canEdit: false,
      isPartiallyPaid: validPaid > UNPAID_TOLERANCE,
      isSupplierLocked: true,
      blockReason: 'HAS_CREDIT_NOTES',
      blockMessage:
        'Modification impossible : cette facture fournisseur possède un ou plusieurs avoirs financiers associés.',
      validPaid,
      netPayable,
      remainingBalance,
    };
  }

  // 4. Merchandise returns (retour marchandise fournisseur)
  if (hasRelatedType(DocumentTypes.supplierMerchandiseReturn)) {
    return {
      canEdit: false,
      isPartiallyPaid: validPaid > UNPAID_TOLERANCE,
      isSupplierLocked: true,
      blockReason: 'HAS_RETURNS',
      blockMessage:
        'Modification impossible : cette facture fournisseur est associée à un ou plusieurs retours de marchandises.',
      validPaid,
      netPayable,
      remainingBalance,
    };
  }

  // 5. Withholding tax (Retenue à la source - RS)
  if (doc.withholdingtax || !!doc.holdingtax) {
    return {
      canEdit: false,
      isPartiallyPaid: validPaid > UNPAID_TOLERANCE,
      isSupplierLocked: true,
      blockReason: 'HAS_HOLDING_TAX',
      blockMessage:
        'Modification impossible : une retenue à la source (RS) est appliquée à cette facture. Veuillez la retirer avant toute modification.',
      validPaid,
      netPayable,
      remainingBalance,
    };
  }

  // 6. Fully paid invoice
  const isFullyPaid =
    doc.payment_summary?.payment_status === 'PAID' ||
    (validPaid > UNPAID_TOLERANCE && validPaid >= netPayable - PAID_TOLERANCE) ||
    (doc.billingstatus === BillingStatus.Billed && validPaid > UNPAID_TOLERANCE && remainingBalance <= PAID_TOLERANCE);

  if (isFullyPaid) {
    return {
      canEdit: false,
      isPartiallyPaid: false,
      isSupplierLocked: true,
      blockReason: 'FULLY_PAID',
      blockMessage: 'Modification impossible : cette facture fournisseur est entièrement réglée.',
      validPaid,
      netPayable,
      remainingBalance,
    };
  }

  const isPartiallyPaid = validPaid > UNPAID_TOLERANCE;

  return {
    canEdit: true,
    isPartiallyPaid,
    isSupplierLocked: isPartiallyPaid,
    blockReason: null,
    blockMessage: null,
    validPaid,
    netPayable,
    remainingBalance,
  };
}

/**
 * Computes single-line monetary values using the shared fixed-point BigInt engine
 * in src/lib/invoice-math.ts (3-decimal Tunisian millimes, Half-Away-From-Zero).
 */
export function computeSupplierInvoiceLine(
  unitPriceHt: number,
  quantity: number,
  discountPercentage: number,
  tvaRate: number,
  lineType: LineType = LineType.Merchandise
): SupplierInvoiceLineCalcResult {
  const safeQty = Math.max(0, Number.isFinite(quantity) ? quantity : 0);
  const safePrice = Math.max(0, Number.isFinite(unitPriceHt) ? unitPriceHt : 0);
  const safeDisc = Math.min(100, Math.max(0, Number.isFinite(discountPercentage) ? discountPercentage : 0));
  const safeTva = lineType === LineType.TransportFee ? 19 : Math.max(0, Number.isFinite(tvaRate) ? tvaRate : 0);

  const qtyScaled = parseDecimalToScaled(safeQty, 4) ?? BigInt(0);
  const pseudoLine = {
    unit_price_ht: safePrice,
    discount_percentage: safeDisc,
    tva_rate: safeTva,
    line_type: lineType,
  } as InvoiceableBlLine;

  const est = computeSingleLineEstimate(pseudoLine, qtyScaled, 0);

  return {
    costHT: millimesToNumber(est.costHtMillimes),
    discountValue: millimesToNumber(est.discountMillimes),
    netHT: millimesToNumber(est.netHtMillimes),
    tvaValue: millimesToNumber(est.tvaMillimes),
    costTTC: millimesToNumber(est.ttcMillimes),
  };
}

/**
 * Aggregates supplier invoice header totals using fixed-point millime addition
 * to mirror backend InvoiceCalculationEngine.Calculate exactly.
 */
export function computeSupplierInvoiceTotals(
  rows: Array<{
    unit_price_ht: number;
    quantity: number;
    selldiscountpercentage: number;
    tva_percentage: number;
    line_type: LineType;
  }>,
  stampAmount: number
): SupplierInvoiceTotalsResult {
  let netHtMillimes = BigInt(0);
  let discountMillimes = BigInt(0);
  let tvaMillimes = BigInt(0);
  let ttcLinesMillimes = BigInt(0);

  for (const row of rows) {
    const qtyScaled = parseDecimalToScaled(Math.max(0, row.quantity || 0), 4) ?? BigInt(0);
    const pseudoLine = {
      unit_price_ht: Math.max(0, row.unit_price_ht || 0),
      discount_percentage: Math.min(100, Math.max(0, row.selldiscountpercentage || 0)),
      tva_rate: row.line_type === LineType.TransportFee ? 19 : Math.max(0, row.tva_percentage || 0),
      line_type: row.line_type,
    } as InvoiceableBlLine;

    const est = computeSingleLineEstimate(pseudoLine, qtyScaled, 0);
    netHtMillimes += est.netHtMillimes;
    discountMillimes += est.discountMillimes;
    tvaMillimes += est.tvaMillimes;
    ttcLinesMillimes += est.ttcMillimes;
  }

  const stampMillimes = parseDecimalToScaled(Math.max(0, stampAmount || 0), 3) ?? BigInt(0);
  const totalTtcMillimes = netHtMillimes + tvaMillimes + stampMillimes;

  return {
    netHT: millimesToNumber(netHtMillimes),
    discount: millimesToNumber(discountMillimes),
    tva: millimesToNumber(tvaMillimes),
    ttcLines: millimesToNumber(ttcLinesMillimes),
    stampAmount: millimesToNumber(stampMillimes),
    totalTTC: millimesToNumber(totalTtcMillimes),
  };
}

const BACKEND_ERROR_MESSAGES: Record<string, string> = {
  SUPPLIER_INVOICE_DELETED:
    'Modification impossible : cette facture fournisseur est supprimée.',
  SUPPLIER_INVOICE_LINKED_TO_RECEIPT:
    'Modification impossible : cette facture fournisseur est liée à un ou plusieurs bons de réception.',
  SUPPLIER_INVOICE_HAS_CREDIT_NOTES:
    'Modification impossible : cette facture fournisseur possède un ou plusieurs avoirs financiers associés.',
  SUPPLIER_INVOICE_HAS_RETURNS:
    'Modification impossible : cette facture fournisseur est associée à un ou plusieurs retours de marchandises.',
  SUPPLIER_INVOICE_HAS_HOLDING_TAX:
    'Modification impossible : une retenue à la source (RS) est appliquée à cette facture fournisseur. Veuillez la retirer avant toute modification.',
  SUPPLIER_INVOICE_FULLY_PAID:
    'Modification impossible : cette facture fournisseur est entièrement réglée.',
  SUPPLIER_CHANGE_FORBIDDEN_WITH_PAYMENTS:
    "Modification impossible : le fournisseur ne peut pas être changé lorsqu'un règlement existe déjà sur la facture.",
  NEW_TOTAL_BELOW_PAID_AMOUNT:
    'Modification impossible : le nouveau net à payer est inférieur au montant déjà réglé.',
  INSUFFICIENT_STOCK_FOR_UPDATE:
    'Modification impossible : la réduction de quantité entraînerait un stock négatif non autorisé.',
  DUPLICATE_SUPPLIER_REFERENCE:
    'La référence fournisseur est déjà utilisée par une autre facture fournisseur.',
  FORBIDDEN_PURCHASES_UPDATE:
    "Accès refusé : vous n'avez pas la permission de modifier des factures fournisseurs.",
  TENANT_MISMATCH:
    'Accès refusé : incohérence de locataire détectée. Veuillez vous reconnecter.',
  DOCUMENT_TYPE_MISMATCH:
    'Le type du document ne peut pas être modifié lors de la mise à jour.',
};

interface AxiosLikeError {
  response?: {
    data?: {
      code?: string;
      message?: string;
    };
  };
  message?: string;
}

/**
 * Maps Wave 1 backend structured error responses (409 / 403 / 400) to clear French UI messages.
 */
export function mapSupplierInvoiceUpdateError(error: unknown): string {
  const err = error as AxiosLikeError | null | undefined;
  const data = err?.response?.data;

  if (data?.message && typeof data.message === 'string' && data.message.trim().length > 0) {
    return data.message;
  }

  if (data?.code && BACKEND_ERROR_MESSAGES[data.code]) {
    return BACKEND_ERROR_MESSAGES[data.code];
  }

  return 'Erreur lors de la mise à jour de la facture fournisseur.';
}
