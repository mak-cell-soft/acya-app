import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  MERCHANDISE_UNITS,
  SERVICE_UNITS,
  MERCHANDISE_UNIT_GROUPS,
  normalizeUnitCode,
  isIntegerUnit,
  isDecimalUnit,
  getUnitDefinition,
  getUnitDisplay,
  getUnitOptionLabel,
  formatQuantity,
} from '@/lib/measurement-units';

const ALL_16_MERCHANDISE_CODES = [
  'PCS', 'M3', 'M2', 'ML', 'T', 'KG', 'Q',
  'SAC', 'BIGBAG', 'PALETTE', 'BOITE', 'CARTON',
  'L', 'BIDON', 'SEAU', 'ROULEAU',
];

const ALL_7_SERVICE_CODES = [
  'FORFAIT', 'HEURE', 'JOUR', 'PCS', 'PRESTATION', 'MOIS', 'KM',
];

const STRICT_INTEGER_MERCHANDISE_UNITS = [
  'PCS', 'SAC', 'BIGBAG', 'PALETTE', 'BOITE', 'CARTON', 'BIDON', 'SEAU', 'ROULEAU',
];

const STRICT_DECIMAL_MERCHANDISE_UNITS = [
  'M3', 'M2', 'ML', 'T', 'KG', 'Q', 'L',
];

describe('measurement-units centralized repository', () => {
  it('defines all 16 merchandise units and all 7 service units with complete metadata', () => {
    expect(MERCHANDISE_UNITS).toHaveLength(16);
    expect(SERVICE_UNITS).toHaveLength(7);

    const merchCodes = MERCHANDISE_UNITS.map((u) => u.code);
    for (const code of ALL_16_MERCHANDISE_CODES) {
      expect(merchCodes).toContain(code);
      const def = getUnitDefinition(code);
      expect(def).toBeDefined();
      expect(def!.label.length).toBeGreaterThan(0);
      expect(getUnitOptionLabel(def!)).toBe(`${def!.code} - ${def!.label}`);
    }

    const serviceCodes = SERVICE_UNITS.map((u) => u.code);
    for (const code of ALL_7_SERVICE_CODES) {
      expect(serviceCodes).toContain(code);
    }

    // Grouped selector must contain all 16 merchandise units without duplicates
    const groupedCodes = MERCHANDISE_UNIT_GROUPS.flatMap((g) => g.units.map((u) => u.code));
    expect(groupedCodes).toHaveLength(16);
    expect(new Set(groupedCodes).size).toBe(16);
  });

  it('normalizes casing and whitespace', () => {
    expect(normalizeUnitCode('  m3  ')).toBe('M3');
    expect(normalizeUnitCode(' bigbag ')).toBe('BIGBAG');
    expect(normalizeUnitCode('t')).toBe('T');
    expect(normalizeUnitCode('')).toBe('');
    expect(normalizeUnitCode(null)).toBe('');
    expect(normalizeUnitCode(undefined)).toBe('');
  });

  it('enforces validated integer vs decimal unit rules', () => {
    for (const u of STRICT_INTEGER_MERCHANDISE_UNITS) {
      expect(isIntegerUnit(u)).toBe(true);
      expect(isIntegerUnit(u.toLowerCase())).toBe(true);
      expect(isDecimalUnit(u)).toBe(false);
    }

    for (const u of STRICT_DECIMAL_MERCHANDISE_UNITS) {
      expect(isIntegerUnit(u)).toBe(false);
      expect(isDecimalUnit(u)).toBe(true);
    }

    // Service units
    expect(isIntegerUnit('FORFAIT')).toBe(true);
    expect(isIntegerUnit('PRESTATION')).toBe(true);
    expect(isDecimalUnit('HEURE')).toBe(true);
    expect(isDecimalUnit('JOUR')).toBe(true);
    expect(isDecimalUnit('MOIS')).toBe(true);
    expect(isDecimalUnit('KM')).toBe(true);
  });

  it('formats display labels and quantities consistently', () => {
    expect(getUnitDisplay('M3')).toBe('M³');
    expect(getUnitDisplay('M2')).toBe('M²');
    expect(getUnitDisplay('BIGBAG')).toBe('BIGBAG');
    expect(getUnitDisplay('PALETTE')).toBe('PALETTE');
    expect(getUnitDisplay(null)).toBe('PCS');
    expect(getUnitDisplay('LEGACY_CUSTOM')).toBe('LEGACY_CUSTOM');

    // M3 and M2 always use 3 decimal places
    expect(formatQuantity(12, 'M3')).toBe('12,000');
    expect(formatQuantity(12.5, 'M2')).toBe('12,500');
    // Integer units print without unnecessary decimals when whole
    expect(formatQuantity(20, 'SAC')).toBe('20');
    expect(formatQuantity(5, 'BIGBAG')).toBe('5');
    expect(formatQuantity(100, 'PCS')).toBe('100');
    // Decimal units preserve decimals cleanly
    expect(formatQuantity(12.5, 'T')).toBe('12,5');
    expect(formatQuantity(2.75, 'KG')).toBe('2,75');
    expect(formatQuantity(null, 'PCS')).toBe('0');
  });

  it('guarantees M2 direct quantity entry is never blocked and GlassSurfaceDialog stays optional', () => {
    // M2 is a decimal unit (direct fractional entry allowed)
    expect(isDecimalUnit('M2')).toBe(true);
    expect(isIntegerUnit('M2')).toBe(false);

    // Static regression guards across key forms: direct quantity inputs must never disable on row.isGlassArticle
    const srcRoot = path.resolve(__dirname, '../..');
    const guardedForms = [
      'app/inventory/new/page.tsx',
      'app/inventory/[id]/edit/page.tsx',
      'app/stock/transfer/new/page.tsx',
    ];
    for (const rel of guardedForms) {
      const content = fs.readFileSync(path.join(srcRoot, rel), 'utf8');
      expect(content).not.toContain('|| row.isGlassArticle');
    }

    // Sales form must keep GlassSurfaceDialog optional alongside the editable Input
    const salesShell = fs.readFileSync(
      path.join(srcRoot, 'components/sales/document-form-shell.tsx'),
      'utf8'
    );
    expect(salesShell).toContain('Calculateur de surface (optionnel)');
  });

  it('multi-tenant regression: zero hardcoded categoryid === 1 wood detection shortcuts remain in src/', () => {
    const srcRoot = path.resolve(__dirname, '../..');
    const violations: string[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
          walk(full);
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          const text = fs.readFileSync(full, 'utf8');
          if (text.includes('categoryid === 1')) {
            violations.push(path.relative(srcRoot, full));
          }
        }
      }
    };

    walk(srcRoot);
    expect(violations).toEqual([]);
  });

  it('aggregates inventory and transfer non-wood totals grouped by unit without mixing units', () => {
    const rows = [
      { isWoodArticle: true, quantity: 3.5, unit: 'M3' },
      { isWoodArticle: false, quantity: 12, unit: 'M3' }, // Quarry M3
      { isWoodArticle: false, quantity: 10.5, unit: 'T' },
      { isWoodArticle: false, quantity: 20, unit: 'SAC' },
      { isWoodArticle: false, quantity: 5, unit: 'BIGBAG' },
      { isWoodArticle: false, quantity: 2.5, unit: 'T' },
    ];

    const totals = rows.reduce(
      (acc, r) => {
        if (r.isWoodArticle) {
          acc.woodVolume += r.quantity;
        } else {
          const key = normalizeUnitCode(r.unit) || 'PCS';
          acc.byUnit[key] = (acc.byUnit[key] || 0) + r.quantity;
        }
        return acc;
      },
      { woodVolume: 0, byUnit: {} as Record<string, number> }
    );

    expect(totals.woodVolume).toBe(3.5);
    expect(totals.byUnit).toEqual({
      M3: 12,
      T: 13,
      SAC: 20,
      BIGBAG: 5,
    });
  });
});
