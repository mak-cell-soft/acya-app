export type MeasurementUnitCategory =
  | 'Unitaire'
  | 'Dimensions'
  | 'Poids'
  | 'Conditionnement'
  | 'Liquides'
  | 'Services';

export interface MeasurementUnitDefinition {
  code: string;
  label: string;
  displaySymbol: string;
  category: MeasurementUnitCategory;
  allowsDecimals: boolean;
  isServiceUnit?: boolean;
}

/**
 * Centralized source of truth for all 16 merchandise units.
 * Keep strictly aligned with backend MeasurementUnits.cs.
 */
export const MERCHANDISE_UNITS: readonly MeasurementUnitDefinition[] = [
  // Unitaire
  { code: 'PCS', label: 'Pièce', displaySymbol: 'PCS', category: 'Unitaire', allowsDecimals: false },

  // Dimensions
  { code: 'M3', label: 'Mètre cube', displaySymbol: 'M³', category: 'Dimensions', allowsDecimals: true },
  { code: 'M2', label: 'Mètre carré', displaySymbol: 'M²', category: 'Dimensions', allowsDecimals: true },
  { code: 'ML', label: 'Mètre linéaire', displaySymbol: 'ML', category: 'Dimensions', allowsDecimals: true },

  // Poids
  { code: 'T', label: 'Tonne', displaySymbol: 'T', category: 'Poids', allowsDecimals: true },
  { code: 'KG', label: 'Kilogramme', displaySymbol: 'KG', category: 'Poids', allowsDecimals: true },
  { code: 'Q', label: 'Quintal', displaySymbol: 'Q', category: 'Poids', allowsDecimals: true },

  // Conditionnement
  { code: 'SAC', label: 'Sac', displaySymbol: 'SAC', category: 'Conditionnement', allowsDecimals: false },
  { code: 'BIGBAG', label: 'Big Bag', displaySymbol: 'BIGBAG', category: 'Conditionnement', allowsDecimals: false },
  { code: 'PALETTE', label: 'Palette', displaySymbol: 'PALETTE', category: 'Conditionnement', allowsDecimals: false },
  { code: 'BOITE', label: 'Boîte', displaySymbol: 'BOITE', category: 'Conditionnement', allowsDecimals: false },
  { code: 'CARTON', label: 'Carton', displaySymbol: 'CARTON', category: 'Conditionnement', allowsDecimals: false },
  { code: 'BIDON', label: 'Bidon', displaySymbol: 'BIDON', category: 'Conditionnement', allowsDecimals: false },
  { code: 'SEAU', label: 'Seau', displaySymbol: 'SEAU', category: 'Conditionnement', allowsDecimals: false },
  { code: 'ROULEAU', label: 'Rouleau', displaySymbol: 'ROULEAU', category: 'Conditionnement', allowsDecimals: false },

  // Liquides
  { code: 'L', label: 'Litre', displaySymbol: 'L', category: 'Liquides', allowsDecimals: true },
] as const;

/**
 * Centralized source of truth for all 7 service units.
 * Keep strictly aligned with backend MeasurementUnits.cs.
 */
export const SERVICE_UNITS: readonly MeasurementUnitDefinition[] = [
  { code: 'FORFAIT', label: 'Forfait', displaySymbol: 'FORFAIT', category: 'Services', allowsDecimals: false, isServiceUnit: true },
  { code: 'HEURE', label: 'Heure', displaySymbol: 'HEURE', category: 'Services', allowsDecimals: true, isServiceUnit: true },
  { code: 'JOUR', label: 'Jour', displaySymbol: 'JOUR', category: 'Services', allowsDecimals: true, isServiceUnit: true },
  { code: 'PCS', label: 'Pièce', displaySymbol: 'PCS', category: 'Services', allowsDecimals: false, isServiceUnit: true },
  { code: 'PRESTATION', label: 'Prestation', displaySymbol: 'PRESTATION', category: 'Services', allowsDecimals: false, isServiceUnit: true },
  { code: 'MOIS', label: 'Mois', displaySymbol: 'MOIS', category: 'Services', allowsDecimals: true, isServiceUnit: true },
  { code: 'KM', label: 'Kilomètre', displaySymbol: 'KM', category: 'Services', allowsDecimals: true, isServiceUnit: true },
] as const;

export const MERCHANDISE_UNIT_GROUPS: readonly {
  category: MeasurementUnitCategory;
  units: readonly MeasurementUnitDefinition[];
}[] = (['Unitaire', 'Dimensions', 'Poids', 'Conditionnement', 'Liquides'] as const).map(
  (category) => ({
    category,
    units: MERCHANDISE_UNITS.filter((u) => u.category === category),
  })
);

const ALL_UNITS_BY_CODE = new Map<string, MeasurementUnitDefinition>();
for (const u of [...MERCHANDISE_UNITS, ...SERVICE_UNITS]) {
  if (!ALL_UNITS_BY_CODE.has(u.code)) {
    ALL_UNITS_BY_CODE.set(u.code, u);
  }
}

/**
 * Strict integer-only units (reject fractional quantities):
 * - Validated business list: PCS, SAC, BIGBAG, PALETTE, BOITE, CARTON, BIDON, SEAU, ROULEAU
 * - Service integer units: FORFAIT, PRESTATION
 * - Legacy aliases: U, UNIT, UNITE, UNITÉ, PCE, PC, PIECE, PIÈCE, COLIS, LOT
 */
export const INTEGER_UNIT_CODES = new Set<string>([
  'PCS',
  'SAC',
  'BIGBAG',
  'PALETTE',
  'BOITE',
  'CARTON',
  'BIDON',
  'SEAU',
  'ROULEAU',
  'FORFAIT',
  'PRESTATION',
  'U',
  'UNIT',
  'UNITE',
  'UNITÉ',
  'PCE',
  'PC',
  'PIECE',
  'PIÈCE',
  'COLIS',
  'LOT',
]);

export function normalizeUnitCode(unit?: string | null): string {
  if (!unit) return '';
  return unit.trim().toUpperCase();
}

export function isIntegerUnit(unit?: string | null): boolean {
  const normalized = normalizeUnitCode(unit);
  if (!normalized) return false;
  return INTEGER_UNIT_CODES.has(normalized);
}

export function isDecimalUnit(unit?: string | null): boolean {
  return !isIntegerUnit(unit);
}

export function getUnitDefinition(unit?: string | null): MeasurementUnitDefinition | undefined {
  const normalized = normalizeUnitCode(unit);
  return ALL_UNITS_BY_CODE.get(normalized);
}

export function getUnitDisplay(unit?: string | null, fallback = 'PCS'): string {
  const normalized = normalizeUnitCode(unit);
  if (!normalized) return fallback;
  return ALL_UNITS_BY_CODE.get(normalized)?.displaySymbol ?? unit!.trim();
}

export function getUnitOptionLabel(unit: MeasurementUnitDefinition): string {
  return `${unit.code} - ${unit.label}`;
}

/**
 * Centralized quantity formatter used across tables, drawers, summaries, and print views.
 * - M3 / M2: fixed 3 decimal places
 * - Integer units (PCS, SAC, BIGBAG, ...): 0 decimals when whole, up to 3 otherwise
 * - Other decimal units (ML, T, KG, Q, L, ...): up to 3 decimals
 */
export function formatQuantity(quantity: number | null | undefined, unit?: string | null): string {
  const value = typeof quantity === 'number' && Number.isFinite(quantity) ? quantity : 0;
  const normalized = normalizeUnitCode(unit);
  const isFixedThreeDecimals =
    normalized === 'M3' ||
    normalized === 'M2' ||
    normalized.includes('M3') ||
    normalized.includes('MÈTRE 3') ||
    normalized.includes('METRE 3');

  if (isFixedThreeDecimals) {
    return value.toLocaleString('fr-FR', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    });
  }

  if (isIntegerUnit(normalized) && Number.isInteger(value)) {
    return value.toLocaleString('fr-FR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    });
  }

  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}
