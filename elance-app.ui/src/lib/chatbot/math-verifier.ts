/**
 * Deterministic server-side math verification helper for wood M³ volume calculations.
 * Strictly avoids eval/Function and uses explicit numeric parsing + unit conversion.
 */

export interface VerifiedWoodVolumeCalculation {
  pieces: number;
  dimensionsMeters: [number, number, number];
  dimensionsLabels: [string, string, string];
  unitVolumeM3: number;
  totalVolumeM3: number;
  summaryBlock: string;
}

const WOOD_OR_VOLUME_HINT_REGEX =
  /\b(m3|m³|metre[s]?\s*cube[s]?|mètre[s]?\s*cube[s]?|volume|planche[s]?|madrier[s]?|chevron[s]?|poutre[s]?|bastaing[s]?|bois|wood|board[s]?|plank[s]?|timber|colis|خشب|متر\s*مكعب)\b/i;

function parseLocaleNumber(raw: string): number {
  return Number(raw.replace(',', '.'));
}

function toMeters(value: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u === 'mm') return value / 1000;
  if (u === 'cm') return value / 100;
  return value;
}

function formatCleanNumber(value: number, maxDecimals = 4): string {
  const fixed = Number(value.toFixed(maxDecimals));
  return fixed.toString().replace('.', ',');
}

function extractPieceCount(message: string): number {
  // Match patterns like "20 planches", "15 pièces", "quantité 12", "qty: 10", "x 25 pièces"
  const beforeNoun = message.match(
    /(?:^|[^\d.,])(\d+)\s*(?:planches?|pi[eè]ces?|madriers?|chevrons?|poutres?|bastaings?|planks?|boards?|pcs|unités?|unites?|لوحة|قطعة)\b/i
  );
  if (beforeNoun) {
    const n = parseInt(beforeNoun[1], 10);
    if (n > 0 && n <= 1_000_000) return n;
  }

  const afterKeyword = message.match(
    /\b(?:quantit[eé]|nombre\s+de\s+pi[eè]ces?|nb|qty|count)\s*[:=]?\s*(\d+)\b/i
  );
  if (afterKeyword) {
    const n = parseInt(afterKeyword[1], 10);
    if (n > 0 && n <= 1_000_000) return n;
  }

  return 1;
}

/**
 * Detects and deterministically computes wood volume in cubic meters (M³) from a user query.
 * Returns null if the query does not contain a clear 3-dimension wood volume calculation.
 */
export function verifyWoodVolumeCalculation(
  message: string
): VerifiedWoodVolumeCalculation | null {
  if (!WOOD_OR_VOLUME_HINT_REGEX.test(message)) {
    return null;
  }

  // Extract measurements with explicit length units (mm, cm, m) — exclude m2/m3
  const dimRegex = /(\d+(?:[.,]\d+)?)\s*(mm|cm|m)(?![23²³a-zA-Z])/gi;
  const matches: Array<{ raw: string; value: number; unit: string; meters: number }> = [];

  let m: RegExpExecArray | null;
  while ((m = dimRegex.exec(message)) !== null) {
    const value = parseLocaleNumber(m[1]);
    const unit = m[2].toLowerCase();
    if (!Number.isFinite(value) || value <= 0) continue;
    matches.push({
      raw: `${m[1]} ${unit}`,
      value,
      unit,
      meters: toMeters(value, unit),
    });
  }

  // Also support compact "50x225mm" or "50 x 225 mm" where the first number omits the unit
  if (matches.length === 2) {
    const compactPair = message.match(
      /(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)(?![23²³a-zA-Z])/i
    );
    if (compactPair) {
      const firstVal = parseLocaleNumber(compactPair[1]);
      const sharedUnit = compactPair[3].toLowerCase();
      if (Number.isFinite(firstVal) && firstVal > 0) {
        matches.unshift({
          raw: `${compactPair[1]} ${sharedUnit}`,
          value: firstVal,
          unit: sharedUnit,
          meters: toMeters(firstVal, sharedUnit),
        });
      }
    }
  }

  if (matches.length !== 3) {
    return null;
  }

  const pieces = extractPieceCount(message);
  const [d1, d2, d3] = matches;

  // Guard against nonsensical astronomical values
  if (d1.meters > 1000 || d2.meters > 1000 || d3.meters > 1000) {
    return null;
  }

  const unitVolumeM3 = Number((d1.meters * d2.meters * d3.meters).toFixed(6));
  const totalVolumeM3 = Number((unitVolumeM3 * pieces).toFixed(6));

  const lines = [
    `[CALCUL VÉRIFIÉ PAR LE SERVEUR — À UTILISER EXACTEMENT SANS MODIFIER LES CHIFFRES]`,
    `- Formule : Volume (m³) = Pièces × Dimension 1 (m) × Dimension 2 (m) × Dimension 3 (m)`,
    `- Conversions en mètres :`,
    `  • ${d1.raw} = ${formatCleanNumber(d1.meters, 4)} m`,
    `  • ${d2.raw} = ${formatCleanNumber(d2.meters, 4)} m`,
    `  • ${d3.raw} = ${formatCleanNumber(d3.meters, 4)} m`,
    `- Volume unitaire (1 pièce) : ${formatCleanNumber(d1.meters, 4)} × ${formatCleanNumber(d2.meters, 4)} × ${formatCleanNumber(d3.meters, 4)} = ${formatCleanNumber(unitVolumeM3, 4)} m³`,
  ];

  if (pieces > 1) {
    lines.push(
      `- Nombre de pièces : ${pieces}`,
      `- Volume total (${pieces} pièces) : ${pieces} × ${formatCleanNumber(unitVolumeM3, 4)} = ${formatCleanNumber(totalVolumeM3, 4)} m³ (arrondi à 3 décimales : ${totalVolumeM3.toFixed(3).replace('.', ',')} m³)`
    );
  } else {
    lines.push(
      `- Volume total : ${formatCleanNumber(totalVolumeM3, 4)} m³ (arrondi à 3 décimales : ${totalVolumeM3.toFixed(3).replace('.', ',')} m³)`
    );
  }

  return {
    pieces,
    dimensionsMeters: [d1.meters, d2.meters, d3.meters],
    dimensionsLabels: [d1.raw, d2.raw, d3.raw],
    unitVolumeM3,
    totalVolumeM3,
    summaryBlock: lines.join('\n'),
  };
}
