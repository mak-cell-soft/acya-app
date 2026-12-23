// @vitest-environment node
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import {
  ProductionMonthlyPayrollStandard,
  formatPayrollPeriodLabel,
} from '../production-monthly-payroll-standard';
import { getProductionMonthlyPayrollPrintStyles } from '../print-styles';
import { MonthlyEmployeePayableSummary } from '@/types/production';
import { Enterprise } from '@/types/settings';

const sampleEnterprise: Enterprise = {
  id: 1,
  name: 'SOCOBOIS',
  description: 'Négoce et transformation de bois',
  guid: 'ent-guid-1',
  email: 'contact@socobois.tn',
  phone: '+216 71 000 000',
  mobileOne: '+216 98 000 000',
  mobileTwo: '',
  matriculeFiscal: '1234567/A/M/000',
  devise: 'TND',
  nameResponsable: 'Amine',
  surnameResponsable: 'Ben Salah',
  positionResponsable: 'DG',
  siegeAddress: 'Zone Industrielle Charguia I - Tunis',
  commercialregister: 'B0123452020',
  capital: '500 000 TND',
  issalingwood: true,
  isManagingProduction: true,
  auditRetentionMonths: 12,
  logoUrl: 'https://socobois.acya.site/logo.png',
};

const decemberSummary: MonthlyEmployeePayableSummary = {
  year: 2026,
  month: 12,
  totalManufacturingHours: 78.0,
  totalManufacturingAmount: 890.0,
  totalOtherHours: 20.0,
  totalOtherAmount: 200.0,
  totalPayableHours: 98.0,
  totalPayableAmount: 1090.0,
  employees: [
    {
      personId: 1,
      employeeFullName: 'Sadok OUVRIER 1',
      manufacturingHours: 38.0,
      manufacturingAmount: 570.0,
      otherHours: 20.0,
      otherAmount: 200.0,
      totalPayableHours: 58.0,
      totalPayableAmount: 770.0,
    },
    {
      personId: 2,
      employeeFullName: 'Said HAMMAMI',
      manufacturingHours: 8.0,
      manufacturingAmount: 64.0,
      otherHours: 0.0,
      otherAmount: 0.0,
      totalPayableHours: 8.0,
      totalPayableAmount: 64.0,
    },
    {
      personId: 3,
      employeeFullName: 'Walid OUVRIER 2',
      manufacturingHours: 32.0,
      manufacturingAmount: 256.0,
      otherHours: 0.0,
      otherAmount: 0.0,
      totalPayableHours: 32.0,
      totalPayableAmount: 256.0,
    },
  ],
};

describe('ProductionMonthlyPayrollStandard printable document', () => {
  it('renders header, 4 KPI cards, 7-column worker breakdown, grand total, 3 signature blocks, and footer without app UI', () => {
    const html = renderToStaticMarkup(
      <ProductionMonthlyPayrollStandard
        summary={decemberSummary}
        enterprise={sampleEnterprise}
        generatedAt="2026-12-23T09:15:00Z"
      />
    );

    // Header & branding
    expect(html).toContain('SOCOBOIS');
    expect(html).toContain('https://socobois.acya.site/logo.png');
    expect(html).toContain('1234567/A/M/000');
    expect(html).toContain('RÉCAPITULATIF MENSUEL DES RÉMUNÉRATIONS');
    expect(html).toContain('Décembre 2026');

    // 4 KPI summary cards
    expect(html).toContain('FABRICATION (ORDRES)');
    expect(html).toContain('890.000');
    expect(html).toContain('78.0 heures pointées');
    expect(html).toContain('PRESTATIONS HORS ORDRES');
    expect(html).toContain('200.000');
    expect(html).toContain('20.0 heures diverses');
    expect(html).toContain('TOTAL HEURES TRAVAILLÉES');
    expect(html).toContain('98.0');
    expect(html).toContain('3 ouvrier(s) actif(s)');
    expect(html).toContain('MONTANT TOTAL CALCULÉ À PAYER');
    expect(html).toContain('1090.000');

    // 7 table columns & all workers
    expect(html).toContain('Ouvrier');
    expect(html).toContain('Heures Fab.');
    expect(html).toContain('Montant Fab. (TND)');
    expect(html).toContain('Heures Hors Ordres');
    expect(html).toContain('Montant Hors Ordres (TND)');
    expect(html).toContain('Total Heures');
    expect(html).toContain('Montant Calculé à Payer (TND)');

    expect(html).toContain('Sadok OUVRIER 1');
    expect(html).toContain('570.000');
    expect(html).toContain('770.000');
    expect(html).toContain('Said HAMMAMI');
    expect(html).toContain('64.000');
    expect(html).toContain('Walid OUVRIER 2');
    expect(html).toContain('256.000');

    // Grand total row
    expect(html).toContain('Total Général');

    // 3 signature blocks
    expect(html).toContain('RESPONSABLE PRODUCTION');
    expect(html).toContain('RESPONSABLE RH / ADMINISTRATION');
    expect(html).toContain('DIRECTION');

    // No app chrome or interactive UI
    expect(html).not.toContain('<nav');
    expect(html).not.toContain('<aside');
    expect(html).not.toContain('<button');
  });

  it('handles empty periods cleanly and blocks unsafe logo URLs', () => {
    const emptySummary: MonthlyEmployeePayableSummary = {
      year: 2026,
      month: 11,
      totalManufacturingHours: 0,
      totalManufacturingAmount: 0,
      totalOtherHours: 0,
      totalOtherAmount: 0,
      totalPayableHours: 0,
      totalPayableAmount: 0,
      employees: [],
    };

    const html = renderToStaticMarkup(
      <ProductionMonthlyPayrollStandard
        summary={emptySummary}
        enterprise={{ ...sampleEnterprise, logoUrl: 'javascript:alert(1)' }}
      />
    );

    expect(formatPayrollPeriodLabel(2026, 11)).toBe('Novembre 2026');
    expect(html).toContain('Novembre 2026');
    expect(html).toContain('Aucune activité enregistrée pour la période Novembre 2026');
    expect(html).toContain('0 ouvrier(s) actif(s)');
    expect(html).not.toContain('javascript:alert(1)');
  });

  it('generates light-theme A4 portrait multi-page print CSS with page numbering and repeating headers', () => {
    const css = getProductionMonthlyPayrollPrintStyles('Décembre 2026');

    expect(css).toContain('size: A4 portrait;');
    expect(css).toContain('counter(page)');
    expect(css).toContain('counter(pages)');
    expect(css).toContain('display: table-header-group');
    expect(css).toContain('break-inside: avoid');
    expect(css).toContain('Décembre 2026');

    // Light industrial theme (ink-friendly, no solid dark backgrounds)
    expect(css).toContain('#EFF6FF');
    expect(css).toContain('#2563EB');
    expect(css).toContain('#ECFDF5');
    expect(css).not.toContain('background: #0f172a');
    expect(css).not.toContain('background: #0F172A');
  });
});
