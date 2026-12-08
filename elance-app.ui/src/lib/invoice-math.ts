import {
  InvoiceableBl,
  InvoiceableBlLine,
  LineType,
  SelectedInvoiceLinePayload,
} from '@/types/document';

/**
 * Fixed-point BigInt monetary & quantity arithmetic for frontend invoice estimates.
 * Avoids IEEE-754 floating-point drift and mirrors backend C# InvoiceCalculationEngine
 * (3-decimal Tunisian millimes, MidpointRounding.AwayFromZero).
 *
 * NOTE: Frontend totals are ESTIMATES only — backend recalculates authoritatively in C# decimal.
 */

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const THOUSAND = BigInt(1000);
const SCALE_QTY = BigInt(10000); // 4 decimal places for quantities (matches numeric(19,4))
const SCALE_PCT = BigInt(100); // 2 decimal places for percentages (0.01% = 1)
const PCT_100 = BigInt(10000); // 100.00% scaled by SCALE_PCT
const DEFAULT_TRANSPORT_TVA_RATE_SCALED = BigInt(1900); // 19.00%

const INTEGER_UNITS = new Set([
  'U',
  'UNIT',
  'UNITE',
  'UNITÉ',
  'PCE',
  'PC',
  'PCS',
  'PIECE',
  'PIÈCE',
  'FORFAIT',
  'COLIS',
  'LOT',
]);

export interface LineSelectionEntry {
  selected: boolean;
  quantityInput: string;
}

export interface VatBreakdownEntry {
  ratePercent: number;
  baseHtMillimes: bigint;
  tvaMillimes: bigint;
}

export interface LineEstimateEntry {
  costHtMillimes: bigint;
  discountMillimes: bigint;
  netHtMillimes: bigint;
  tvaMillimes: bigint;
  ttcMillimes: bigint;
  effectiveDiscountPercent: number;
}

export interface HierarchicalInvoiceEstimate {
  selectedBlIds: number[];
  selectedBlCount: number;
  selectedLineCount: number;
  totalSelectedQuantityScaled: bigint;
  originalSelectedBlsTtcMillimes: bigint;
  remainingInvoiceableBlsTtcMillimes: bigint;
  merchandiseSubtotalHtMillimes: bigint;
  transportFeeHtMillimes: bigint;
  totalDiscountMillimes: bigint;
  netHtMillimes: bigint;
  tvaByRate: VatBreakdownEntry[];
  totalTvaMillimes: bigint;
  fiscalStampMillimes: bigint;
  estimatedNetTtcMillimes: bigint;
  lineEstimates: Record<number, LineEstimateEntry>;
  lineErrors: Record<number, string>;
  hasValidationErrors: boolean;
  selectedPayloadLines: SelectedInvoiceLinePayload[];
}

/**
 * Divides numerator / denominator using exact Half-Away-From-Zero rounding (matches C# MidpointRounding.AwayFromZero).
 */
export function divRoundHalfAwayFromZero(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= ZERO) {
    throw new Error('Denominator must be positive.');
  }
  const negative = numerator < ZERO;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const rounded = remainder * TWO >= denominator ? quotient + ONE : quotient;
  return negative ? -rounded : rounded;
}

/**
 * Parses a decimal string or number into an exact scaled BigInt without binary float drift.
 */
export function parseDecimalToScaled(raw: string | number, decimals: number): bigint | null {
  const str = (typeof raw === 'number' ? raw.toString() : raw).trim().replace(/\s+/g, '').replace(',', '.');
  if (!str) return null;
  if (!/^-?\d+(\.\d+)?$/.test(str)) return null;

  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [intPart, fracPart = ''] = unsigned.split('.');

  const padded = fracPart.padEnd(decimals + 1, '0');
  const mainFrac = padded.slice(0, decimals);
  const nextDigit = Number(padded[decimals] ?? '0');

  let scaled = BigInt(`${intPart}${mainFrac}`);
  if (nextDigit >= 5) {
    scaled += ONE;
  }

  return negative ? -scaled : scaled;
}

export function isIntegerUnit(unit?: string | null): boolean {
  if (!unit) return false;
  return INTEGER_UNITS.has(unit.trim().toUpperCase());
}

export function formatQuantityInput(quantity: number, unit?: string | null): string {
  const scaled = parseDecimalToScaled(quantity, 4) ?? ZERO;
  if (scaled <= ZERO) return '0';
  const intPart = scaled / SCALE_QTY;
  const fracPart = scaled % SCALE_QTY;
  if (fracPart === ZERO || isIntegerUnit(unit)) {
    return intPart.toString();
  }
  const fracStr = fracPart.toString().padStart(4, '0').replace(/0+$/, '');
  return `${intPart}.${fracStr}`;
}

export function formatScaledQuantity(scaledQty: bigint): string {
  const negative = scaledQty < ZERO;
  const abs = negative ? -scaledQty : scaledQty;
  const intPart = abs / SCALE_QTY;
  const fracPart = abs % SCALE_QTY;
  const intFormatted = intPart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  if (fracPart === ZERO) {
    return `${negative ? '-' : ''}${intFormatted}`;
  }
  const fracStr = fracPart.toString().padStart(4, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${intFormatted},${fracStr}`;
}

export function formatMillimes(millimes: bigint): string {
  const negative = millimes < ZERO;
  const abs = negative ? -millimes : millimes;
  const dinars = abs / THOUSAND;
  const frac = (abs % THOUSAND).toString().padStart(3, '0');
  const dinarsFormatted = dinars.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
  return `${negative ? '-' : ''}${dinarsFormatted},${frac}`;
}

export function millimesToNumber(millimes: bigint): number {
  const negative = millimes < ZERO;
  const abs = negative ? -millimes : millimes;
  const dinars = abs / THOUSAND;
  const frac = (abs % THOUSAND).toString().padStart(3, '0');
  return Number(`${negative ? '-' : ''}${dinars}.${frac}`);
}

export function scaledQtyToNumber(scaledQty: bigint): number {
  const intPart = scaledQty / SCALE_QTY;
  const fracPart = (scaledQty % SCALE_QTY).toString().padStart(4, '0');
  return Number(`${intPart}.${fracPart}`);
}

export interface QuantityValidationResult {
  valid: boolean;
  scaledQty: bigint;
  error?: string;
}

export function validateLineQuantityInput(
  rawInput: string,
  remainingQuantity: number,
  unit?: string | null,
  requirePositive = true
): QuantityValidationResult {
  const trimmed = rawInput.trim().replace(',', '.');
  if (!trimmed) {
    return { valid: false, scaledQty: ZERO, error: 'Quantité requise.' };
  }

  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, scaledQty: ZERO, error: 'Quantité invalide.' };
  }

  if (trimmed.startsWith('-')) {
    return { valid: false, scaledQty: ZERO, error: 'La quantité ne peut pas être négative.' };
  }

  const [, fracPart = ''] = trimmed.split('.');
  const integerOnly = isIntegerUnit(unit);
  if (integerOnly && fracPart.length > 0 && /[1-9]/.test(fracPart)) {
    return {
      valid: false,
      scaledQty: ZERO,
      error: `Quantité entière requise (${unit?.trim()}).`,
    };
  }
  if (!integerOnly && fracPart.length > 4) {
    return {
      valid: false,
      scaledQty: ZERO,
      error: 'Maximum 4 décimales autorisées.',
    };
  }

  const parsedScaled = parseDecimalToScaled(trimmed, 4);
  if (parsedScaled === null) {
    return { valid: false, scaledQty: ZERO, error: 'Quantité invalide.' };
  }

  const remainingScaled = parseDecimalToScaled(remainingQuantity, 4) ?? ZERO;

  if (requirePositive && parsedScaled <= ZERO) {
    return { valid: false, scaledQty: ZERO, error: 'Doit être supérieure à 0.' };
  }

  if (parsedScaled > remainingScaled) {
    return {
      valid: false,
      scaledQty: parsedScaled,
      error: `Max disponible : ${formatScaledQuantity(remainingScaled)}.`,
    };
  }

  return { valid: true, scaledQty: parsedScaled };
}

export function buildDefaultBlSelection(
  bls: InvoiceableBl[]
): Record<number, LineSelectionEntry> {
  const map: Record<number, LineSelectionEntry> = {};
  for (const bl of bls) {
    for (const line of bl.lines) {
      if (line.is_selectable) {
        map[line.document_merchandise_id] = {
          selected: true,
          quantityInput: formatQuantityInput(line.remaining_quantity, line.unit),
        };
      } else {
        map[line.document_merchandise_id] = {
          selected: false,
          quantityInput: '0',
        };
      }
    }
  }
  return map;
}

export function computeSingleLineEstimate(
  line: InvoiceableBlLine,
  qtyScaled: bigint,
  groupedDiscountPercent: number
): LineEstimateEntry {
  const unitPriceMillimes = parseDecimalToScaled(line.unit_price_ht, 3) ?? ZERO;
  // costHt (millimes) = round((qtyScaled * unitPriceMillimes) / SCALE_QTY)
  const costHtMillimes = divRoundHalfAwayFromZero(qtyScaled * unitPriceMillimes, SCALE_QTY);

  const lineDiscScaled = parseDecimalToScaled(line.discount_percentage, 2) ?? ZERO;
  const groupDiscScaled =
    parseDecimalToScaled(Math.min(100, Math.max(0, groupedDiscountPercent || 0)), 2) ?? ZERO;

  // effectiveDiscountPct = Round2(100 - (100 - lineDisc) * (100 - groupDisc) / 100)
  // Direct numerator matches C# InvoiceCalculationEngine (MidpointRounding.AwayFromZero) even on exact .5 midpoints (F5-06).
  const effectiveDiscScaled =
    groupDiscScaled > ZERO
      ? divRoundHalfAwayFromZero(
          PCT_100 * PCT_100 - (PCT_100 - lineDiscScaled) * (PCT_100 - groupDiscScaled),
          PCT_100
        )
      : lineDiscScaled;

  const discountMillimes = divRoundHalfAwayFromZero(
    costHtMillimes * effectiveDiscScaled,
    PCT_100
  );
  const netHtMillimes = costHtMillimes - discountMillimes;

  let tvaRateScaled = parseDecimalToScaled(line.tva_rate, 2) ?? ZERO;
  if (line.line_type === LineType.TransportFee && tvaRateScaled <= ZERO) {
    tvaRateScaled = DEFAULT_TRANSPORT_TVA_RATE_SCALED;
  }

  const tvaMillimes = divRoundHalfAwayFromZero(netHtMillimes * tvaRateScaled, PCT_100);
  const ttcMillimes = netHtMillimes + tvaMillimes;

  return {
    costHtMillimes,
    discountMillimes,
    netHtMillimes,
    tvaMillimes,
    ttcMillimes,
    effectiveDiscountPercent: Number(effectiveDiscScaled) / Number(SCALE_PCT),
  };
}

export function computeHierarchicalEstimate(
  bls: InvoiceableBl[],
  selection: Record<number, LineSelectionEntry>,
  groupedDiscountPercent = 0,
  fiscalStampAmount = 0
): HierarchicalInvoiceEstimate {
  const selectedBlIdSet = new Set<number>();
  const lineEstimates: Record<number, LineEstimateEntry> = {};
  const lineErrors: Record<number, string> = {};
  const selectedPayloadLines: SelectedInvoiceLinePayload[] = [];
  const tvaBuckets = new Map<number, { baseHt: bigint; tva: bigint }>();

  let selectedLineCount = 0;
  let totalSelectedQuantityScaled = ZERO;
  let originalSelectedBlsTtcMillimes = ZERO;
  let remainingInvoiceableBlsTtcMillimes = ZERO;
  let merchandiseSubtotalHtMillimes = ZERO;
  let transportFeeHtMillimes = ZERO;
  let totalDiscountMillimes = ZERO;
  let netHtMillimes = ZERO;
  let totalTvaMillimes = ZERO;

  for (const bl of bls) {
    let blHasAnySelectedLine = false;

    for (const line of bl.lines) {
      const entry = selection[line.document_merchandise_id];
      if (!line.is_selectable || !entry || !entry.selected) {
        continue;
      }

      const validation = validateLineQuantityInput(
        entry.quantityInput,
        line.remaining_quantity,
        line.unit,
        true
      );

      if (!validation.valid) {
        lineErrors[line.document_merchandise_id] = validation.error ?? 'Quantité invalide.';
        blHasAnySelectedLine = true;
        continue;
      }

      blHasAnySelectedLine = true;
      selectedLineCount += 1;
      totalSelectedQuantityScaled += validation.scaledQty;

      const lineEst = computeSingleLineEstimate(line, validation.scaledQty, groupedDiscountPercent);
      lineEstimates[line.document_merchandise_id] = lineEst;

      if (line.line_type === LineType.TransportFee) {
        transportFeeHtMillimes += lineEst.costHtMillimes;
      } else {
        merchandiseSubtotalHtMillimes += lineEst.costHtMillimes;
      }

      totalDiscountMillimes += lineEst.discountMillimes;
      netHtMillimes += lineEst.netHtMillimes;
      totalTvaMillimes += lineEst.tvaMillimes;

      const effectiveRate =
        line.line_type === LineType.TransportFee && line.tva_rate <= 0 ? 19 : line.tva_rate;
      const prevBucket = tvaBuckets.get(effectiveRate) ?? { baseHt: ZERO, tva: ZERO };
      tvaBuckets.set(effectiveRate, {
        baseHt: prevBucket.baseHt + lineEst.netHtMillimes,
        tva: prevBucket.tva + lineEst.tvaMillimes,
      });

      selectedPayloadLines.push({
        source_bl_document_id: bl.id,
        source_bl_line_id: line.document_merchandise_id,
        quantity: scaledQtyToNumber(validation.scaledQty),
      });
    }

    if (blHasAnySelectedLine) {
      selectedBlIdSet.add(bl.id);
      originalSelectedBlsTtcMillimes += parseDecimalToScaled(bl.original_total_ttc, 3) ?? ZERO;
      remainingInvoiceableBlsTtcMillimes +=
        parseDecimalToScaled(bl.remaining_invoiceable_ttc, 3) ?? ZERO;
    }
  }

  const fiscalStampMillimes =
    selectedLineCount > 0 ? (parseDecimalToScaled(fiscalStampAmount, 3) ?? ZERO) : ZERO;
  const estimatedNetTtcMillimes = netHtMillimes + totalTvaMillimes + fiscalStampMillimes;

  const tvaByRate: VatBreakdownEntry[] = Array.from(tvaBuckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([ratePercent, bucket]) => ({
      ratePercent,
      baseHtMillimes: bucket.baseHt,
      tvaMillimes: bucket.tva,
    }));

  return {
    selectedBlIds: Array.from(selectedBlIdSet),
    selectedBlCount: selectedBlIdSet.size,
    selectedLineCount,
    totalSelectedQuantityScaled,
    originalSelectedBlsTtcMillimes,
    remainingInvoiceableBlsTtcMillimes,
    merchandiseSubtotalHtMillimes,
    transportFeeHtMillimes,
    totalDiscountMillimes,
    netHtMillimes,
    tvaByRate,
    totalTvaMillimes,
    fiscalStampMillimes,
    estimatedNetTtcMillimes,
    lineEstimates,
    lineErrors,
    hasValidationErrors: Object.keys(lineErrors).length > 0,
    selectedPayloadLines,
  };
}
