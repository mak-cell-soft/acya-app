import { describe, it, expect } from 'vitest';
import {
  BillingStatus,
  DocStatus,
  Document,
  DocumentTypes,
  LineType,
} from '@/types/document';
import {
  computeSupplierInvoiceLine,
  computeSupplierInvoiceTotals,
  evaluateSupplierInvoiceEditEligibility,
  mapSupplierInvoiceUpdateError,
} from '@/lib/supplier-invoice-edit';

function makeInvoice(overrides: Partial<Document> = {}): Partial<Document> {
  return {
    id: 500,
    type: DocumentTypes.supplierInvoice,
    docnumber: 'FF-26-003',
    total_ht_net_doc: 101228.746,
    total_tva_doc: 19233.462,
    total_net_ttc: 120463.208,
    total_paid: 12500.0,
    total_credit_notes: 0,
    remaining_balance: 107963.208,
    withholdingtax: false,
    holdingtax: undefined,
    isdeleted: false,
    docstatus: DocStatus.Validated,
    billingstatus: BillingStatus.PartiallyBilled,
    isPaid: false,
    childdocuments: [],
    parentdocuments: [],
    payment_summary: {
      payment_status: 'PARTIALLY_PAID',
      payment_source: 'DIRECT',
      effective_paid: 12500.0,
      effective_remaining: 107963.208,
      direct_paid: 12500.0,
      bounced_amount: 0,
      payment_count: 1,
      linked_invoice: null,
    },
    ...overrides,
  };
}

describe('supplier-invoice-edit domain logic (Wave 2)', () => {
  it('allows unpaid direct supplier invoice with unlocked supplier', () => {
    const res = evaluateSupplierInvoiceEditEligibility(
      makeInvoice({
        total_paid: 0,
        remaining_balance: 120463.208,
        billingstatus: BillingStatus.NotBilled,
        payment_summary: {
          payment_status: 'UNPAID',
          payment_source: 'DIRECT',
          effective_paid: 0,
          effective_remaining: 120463.208,
          direct_paid: 0,
          bounced_amount: 0,
          payment_count: 0,
          linked_invoice: null,
        },
      })
    );
    expect(res.canEdit).toBe(true);
    expect(res.isPartiallyPaid).toBe(false);
    expect(res.isSupplierLocked).toBe(false);
    expect(res.blockReason).toBeNull();
  });

  it('allows partially paid FF-26-003 with locked supplier and exact paid/remaining figures', () => {
    const res = evaluateSupplierInvoiceEditEligibility(makeInvoice());
    expect(res.canEdit).toBe(true);
    expect(res.isPartiallyPaid).toBe(true);
    expect(res.isSupplierLocked).toBe(true);
    expect(res.validPaid).toBe(12500);
    expect(res.remainingBalance).toBe(107963.208);
  });

  it('blocks fully paid, RS, credit-noted, receipt-linked (both directions), returned, and deleted invoices', () => {
    expect(
      evaluateSupplierInvoiceEditEligibility(
        makeInvoice({
          total_paid: 120463.208,
          remaining_balance: 0,
          billingstatus: BillingStatus.Billed,
          isPaid: true,
          payment_summary: {
            payment_status: 'PAID',
            payment_source: 'DIRECT',
            effective_paid: 120463.208,
            effective_remaining: 0,
            direct_paid: 120463.208,
            bounced_amount: 0,
            payment_count: 1,
            linked_invoice: null,
          },
        })
      ).blockReason
    ).toBe('FULLY_PAID');

    expect(
      evaluateSupplierInvoiceEditEligibility(makeInvoice({ withholdingtax: true })).blockReason
    ).toBe('HAS_HOLDING_TAX');

    expect(
      evaluateSupplierInvoiceEditEligibility(makeInvoice({ total_credit_notes: 500 })).blockReason
    ).toBe('HAS_CREDIT_NOTES');

    expect(
      evaluateSupplierInvoiceEditEligibility(
        makeInvoice({
          childdocuments: [{ id: 1, type: DocumentTypes.supplierReceipt, isdeleted: false } as Document],
        })
      ).blockReason
    ).toBe('LINKED_TO_RECEIPT');

    expect(
      evaluateSupplierInvoiceEditEligibility(
        makeInvoice({
          parentdocuments: [{ id: 2, type: DocumentTypes.supplierReceipt, isdeleted: false } as Document],
        })
      ).blockReason
    ).toBe('LINKED_TO_RECEIPT');

    expect(
      evaluateSupplierInvoiceEditEligibility(
        makeInvoice({
          childdocuments: [{ id: 3, type: DocumentTypes.supplierMerchandiseReturn, isdeleted: false } as Document],
        })
      ).blockReason
    ).toBe('HAS_RETURNS');

    expect(
      evaluateSupplierInvoiceEditEligibility(makeInvoice({ isdeleted: true })).blockReason
    ).toBe('DELETED');
  });

  it('computes 3-decimal fixed-point line and header totals matching backend InvoiceCalculationEngine', () => {
    const line = computeSupplierInvoiceLine(333.333, 3, 10, 19, LineType.Merchandise);
    expect(line.costHT).toBe(999.999);
    expect(line.discountValue).toBe(100);
    expect(line.netHT).toBe(899.999);
    expect(line.tvaValue).toBe(171);
    expect(line.costTTC).toBe(1070.999);

    const totals = computeSupplierInvoiceTotals(
      [
        {
          unit_price_ht: 333.333,
          quantity: 3,
          selldiscountpercentage: 10,
          tva_percentage: 19,
          line_type: LineType.Merchandise,
        },
        {
          unit_price_ht: 100,
          quantity: 1,
          selldiscountpercentage: 0,
          tva_percentage: 0, // TransportFee defaults to 19%
          line_type: LineType.TransportFee,
        },
      ],
      1.0
    );
    expect(totals.netHT).toBe(999.999);
    expect(totals.tva).toBe(190);
    expect(totals.stampAmount).toBe(1);
    expect(totals.totalTTC).toBe(1190.999);
  });

  it('maps structured backend 409/403/400 error codes to French messages', () => {
    expect(
      mapSupplierInvoiceUpdateError({ response: { data: { code: 'NEW_TOTAL_BELOW_PAID_AMOUNT' } } })
    ).toContain('inférieur au montant déjà réglé');
    expect(
      mapSupplierInvoiceUpdateError({ response: { data: { code: 'FORBIDDEN_PURCHASES_UPDATE' } } })
    ).toContain('permission');
    expect(
      mapSupplierInvoiceUpdateError({ response: { data: { code: 'TENANT_MISMATCH' } } })
    ).toContain('locataire');
  });
});
