import { describe, expect, it } from 'vitest';
import {
  buildDefaultBlSelection,
  computeHierarchicalEstimate,
  divRoundHalfAwayFromZero,
  formatMillimes,
  millimesToNumber,
  parseDecimalToScaled,
  validateLineQuantityInput,
} from '@/lib/invoice-math';
import { InvoiceableBl, InvoicingStatus, LineType } from '@/types/document';

const sampleBl: InvoiceableBl = {
  id: 100,
  docnumber: 'BL-2026-0100',
  creationdate: '2026-12-08T10:00:00Z',
  counterpart_id: 10,
  counterpart_name: 'Client Alpha',
  sales_site_id: 1,
  invoicing_status: InvoicingStatus.NotInvoiced,
  isinvoiced: false,
  original_total_ht: 2050,
  original_total_tva: 389.5,
  original_total_ttc: 2439.5,
  remaining_invoiceable_ht: 1050,
  remaining_invoiceable_tva: 199.5,
  remaining_invoiceable_ttc: 1249.5,
  total_line_count: 3,
  eligible_line_count: 2,
  has_eligible_lines: true,
  lines: [
    {
      document_merchandise_id: 1001,
      source_bl_document_id: 100,
      merchandise_id: 500,
      line_type: LineType.Merchandise,
      article_reference: 'BOIS-19',
      package_reference: 'LOT-1',
      description: 'Bois Rouge 19%',
      unit: 'M3',
      is_wood: true,
      is_service: false,
      is_invoicible: true,
      is_deleted_merchandise: false,
      original_quantity: 10,
      quantity_invoiced: 0,
      remaining_quantity: 10,
      unit_price_ht: 125.335,
      discount_percentage: 0,
      tva_rate: 19,
      remaining_net_ht: 1253.35,
      remaining_tva: 238.137,
      remaining_ttc: 1491.487,
      is_selectable: true,
      eligibility_status: 'ELIGIBLE',
      invoiced_by_doc_numbers: [],
    },
    {
      document_merchandise_id: 1002,
      source_bl_document_id: 100,
      merchandise_id: 501,
      line_type: LineType.Merchandise,
      article_reference: 'NON-INV',
      package_reference: 'LOT-2',
      description: 'Chute non facturable',
      unit: 'U',
      is_wood: false,
      is_service: false,
      is_invoicible: false,
      is_deleted_merchandise: false,
      original_quantity: 5,
      quantity_invoiced: 0,
      remaining_quantity: 5,
      unit_price_ht: 200,
      discount_percentage: 0,
      tva_rate: 19,
      remaining_net_ht: 1000,
      remaining_tva: 190,
      remaining_ttc: 1190,
      is_selectable: false,
      eligibility_status: 'NON_INVOICIBLE',
      invoiced_by_doc_numbers: [],
    },
    {
      document_merchandise_id: 1003,
      source_bl_document_id: 100,
      merchandise_id: null,
      line_type: LineType.TransportFee,
      article_reference: 'TRANSPORT',
      package_reference: '',
      description: 'Frais de transport',
      unit: 'Forfait',
      is_wood: false,
      is_service: true,
      is_invoicible: true,
      is_deleted_merchandise: false,
      original_quantity: 1,
      quantity_invoiced: 0,
      remaining_quantity: 1,
      unit_price_ht: 50,
      discount_percentage: 0,
      tva_rate: 19,
      remaining_net_ht: 50,
      remaining_tva: 9.5,
      remaining_ttc: 59.5,
      is_selectable: true,
      eligibility_status: 'ELIGIBLE',
      invoiced_by_doc_numbers: [],
    },
  ],
};

describe('invoice-math fixed-point BigInt engine', () => {
  it('avoids floating-point drift on 0.1 + 0.2 and rounds half-away-from-zero like C# decimal', () => {
    const a = parseDecimalToScaled('0.1', 3)!;
    const b = parseDecimalToScaled('0.2', 3)!;
    expect(millimesToNumber(a + b)).toBe(0.3);

    expect(divRoundHalfAwayFromZero(BigInt(5), BigInt(2))).toBe(BigInt(3));
    expect(divRoundHalfAwayFromZero(BigInt(-5), BigInt(2))).toBe(BigInt(-3));
    expect(formatMillimes(BigInt(448446))).toBe('448,446');
  });

  it('builds default selection checking only eligible lines and unchecking non-invoiceable lines', () => {
    const sel = buildDefaultBlSelection([sampleBl]);
    expect(sel[1001]).toEqual({ selected: true, quantityInput: '10' });
    expect(sel[1002]).toEqual({ selected: false, quantityInput: '0' });
    expect(sel[1003]).toEqual({ selected: true, quantityInput: '1' });
  });

  it('matches backend C# InvoiceCalculationEngine to exact millime for partial quantity + stamp', () => {
    const sel = {
      1001: { selected: true, quantityInput: '3' },
      1002: { selected: true, quantityInput: '5' }, // Ignored because is_selectable = false
      1003: { selected: false, quantityInput: '1' },
    };

    const est = computeHierarchicalEstimate([sampleBl], sel, 0, 1.0);
    // 3 * 125.335 = 376.005 HT; TVA 19% = 71.44095 -> 71.441; TTC = 447.446 + 1.000 stamp = 448.446
    expect(est.selectedLineCount).toBe(1);
    expect(millimesToNumber(est.netHtMillimes)).toBe(376.005);
    expect(millimesToNumber(est.totalTvaMillimes)).toBe(71.441);
    expect(millimesToNumber(est.fiscalStampMillimes)).toBe(1);
    expect(millimesToNumber(est.estimatedNetTtcMillimes)).toBe(448.446);
    expect(est.selectedPayloadLines).toEqual([
      { source_bl_document_id: 100, source_bl_line_id: 1001, quantity: 3 },
    ]);
  });

  it('validates negative, over-remaining, decimal-on-integer-unit, and valid decimal quantities', () => {
    expect(validateLineQuantityInput('-1', 10, 'M3').valid).toBe(false);
    expect(validateLineQuantityInput('10.5', 10, 'M3').valid).toBe(false);
    expect(validateLineQuantityInput('2.5', 10, 'U').valid).toBe(false);
    expect(validateLineQuantityInput('2.5', 10, 'M3').valid).toBe(true);
    expect(validateLineQuantityInput('0', 10, 'M3', true).valid).toBe(false);
  });

  it('composes line discount and grouped discount with multi-rate VAT buckets', () => {
    const multiVatBl: InvoiceableBl = {
      ...sampleBl,
      lines: [
        {
          ...sampleBl.lines[0],
          document_merchandise_id: 2001,
          remaining_quantity: 5,
          unit_price_ht: 100,
          discount_percentage: 10,
          tva_rate: 19,
        },
        {
          ...sampleBl.lines[0],
          document_merchandise_id: 2002,
          remaining_quantity: 3,
          unit_price_ht: 200,
          discount_percentage: 0,
          tva_rate: 7,
        },
      ],
    };

    const sel = buildDefaultBlSelection([multiVatBl]);
    const est = computeHierarchicalEstimate([multiVatBl], sel, 5, 1.0);

    // Line 1: 500 HT, eff disc = 14.50% -> disc 72.500 -> netHt 427.500 -> TVA 19% = 81.225
    // Line 2: 600 HT, eff disc = 5% -> disc 30.000 -> netHt 570.000 -> TVA 7% = 39.900
    // Total netHt = 997.500, Total TVA = 121.125, Stamp = 1.000, TTC = 1119.625
    expect(millimesToNumber(est.netHtMillimes)).toBe(997.5);
    expect(millimesToNumber(est.totalDiscountMillimes)).toBe(102.5);
    expect(millimesToNumber(est.totalTvaMillimes)).toBe(121.125);
    expect(millimesToNumber(est.estimatedNetTtcMillimes)).toBe(1119.625);
    expect(est.tvaByRate).toHaveLength(2);
    expect(est.tvaByRate[0].ratePercent).toBe(7);
    expect(est.tvaByRate[1].ratePercent).toBe(19);
  });

  it('matches C# MidpointRounding.AwayFromZero on exact .5 combined discount midpoints, zero, and 100% (F5-06)', () => {
    const line3Pct: InvoiceableBl = {
      ...sampleBl,
      lines: [
        {
          ...sampleBl.lines[0],
          document_merchandise_id: 3001,
          remaining_quantity: 1,
          unit_price_ht: 1000,
          discount_percentage: 3,
          tva_rate: 19,
        },
      ],
    };

    // Exact midpoint: 100 - (97 * 0.945) = 8.335 -> C# Round2 = 8.34%
    const estMid1 = computeHierarchicalEstimate([line3Pct], buildDefaultBlSelection([line3Pct]), 5.5, 0);
    expect(estMid1.lineEstimates[3001].effectiveDiscountPercent).toBe(8.34);
    expect(millimesToNumber(estMid1.totalDiscountMillimes)).toBe(83.4);
    expect(millimesToNumber(estMid1.netHtMillimes)).toBe(916.6);

    // Exact midpoint #2: lineDisc=5%, groupDisc=5.5% -> 100 - (95 * 0.945) = 10.225 -> C# Round2 = 10.23%
    const line5Pct: InvoiceableBl = {
      ...line3Pct,
      lines: [{ ...line3Pct.lines[0], document_merchandise_id: 3002, discount_percentage: 5 }],
    };
    const estMid2 = computeHierarchicalEstimate([line5Pct], buildDefaultBlSelection([line5Pct]), 5.5, 0);
    expect(estMid2.lineEstimates[3002].effectiveDiscountPercent).toBe(10.23);

    // Zero discount
    const line0Pct: InvoiceableBl = {
      ...line3Pct,
      lines: [{ ...line3Pct.lines[0], document_merchandise_id: 3003, discount_percentage: 0 }],
    };
    const estZero = computeHierarchicalEstimate([line0Pct], buildDefaultBlSelection([line0Pct]), 0, 0);
    expect(estZero.lineEstimates[3003].effectiveDiscountPercent).toBe(0);
    expect(millimesToNumber(estZero.netHtMillimes)).toBe(1000);

    // Maximum 100% discount
    const estMax = computeHierarchicalEstimate([line3Pct], buildDefaultBlSelection([line3Pct]), 100, 0);
    expect(estMax.lineEstimates[3001].effectiveDiscountPercent).toBe(100);
    expect(millimesToNumber(estMax.netHtMillimes)).toBe(0);
    expect(millimesToNumber(estMax.estimatedNetTtcMillimes)).toBe(0);
  });

  it('enforces integer-only partial BL invoicing for all 9 integer units and allows decimals for all 7 decimal units', () => {
    const integerUnits = ['PCS', 'SAC', 'BIGBAG', 'PALETTE', 'BOITE', 'CARTON', 'BIDON', 'SEAU', 'ROULEAU'];
    const decimalUnits = ['T', 'KG', 'Q', 'M3', 'M2', 'ML', 'L'];

    for (const unit of integerUnits) {
      // Fractional quantity must be rejected
      expect(validateLineQuantityInput('1.5', 10, unit).valid).toBe(false);
      // Whole quantity must be accepted
      expect(validateLineQuantityInput('3', 10, unit).valid).toBe(true);
    }

    for (const unit of decimalUnits) {
      // Fractional quantity must be accepted
      expect(validateLineQuantityInput('12.5', 25, unit).valid).toBe(true);
      expect(validateLineQuantityInput('0.25', 25, unit).valid).toBe(true);
      // Over-remaining still rejected
      expect(validateLineQuantityInput('25.5', 25, unit).valid).toBe(false);
    }
  });
});
