// @vitest-environment node
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { ProductionOrderStandard } from '../production-order-standard';
import { getProductionOrderPrintStyles } from '../print-styles';
import { ProductionOrder, ProductionStatus } from '@/types/production';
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

const sampleOrder: ProductionOrder = {
  id: 101,
  guid: 'po-guid-101',
  reference: 'OF-1223-CUIS-MARSA',
  description: 'Cuisine sur mesure — Villa La Marsa',
  notes: 'Vérifier le sens du fil du chêne avant découpe.',
  salesSiteId: 2,
  salesSiteName: 'Atelier Charguia',
  status: 'InProgress',
  plannedStartDate: '2026-12-01T08:00:00Z',
  plannedEndDate: '2026-12-20T17:00:00Z',
  actualStartDate: '2026-12-02T09:00:00Z',
  totalMaterialCost: 1450.5,
  totalLaborCost: 420.0,
  totalOtherCost: 85.25,
  totalProductionCost: 1955.75,
  unitProductionCost: 977.875,
  plannedOutputQuantity: 2,
  actualOutputQuantity: 1,
  createdById: 5,
  createdByName: 'Karim Mansouri',
  creationDate: '2026-11-28T10:15:00Z',
  steps: [
    {
      id: 1,
      guid: 'step-1',
      productionOrderId: 101,
      stepNumber: 1,
      name: 'Découpe panneaux',
      description: 'Découpe CNC des caissons MDF',
      status: 'Completed',
      startDate: '2026-12-02T09:00:00Z',
      endDate: '2026-12-05T16:00:00Z',
      laborCost: 120,
      employeeLaborCost: 180,
      otherCost: 35.25,
      materialCost: 950.5,
      totalStepCost: 1285.75,
      outputMerchandiseId: 50,
      outputMerchandiseRef: 'CAIS-MDF-18',
      outputMerchandiseDesignation: 'Caisson MDF 18mm découpé',
      plannedOutputQuantity: 2,
      actualOutputQuantity: 2,
      inputs: [
        {
          id: 11,
          guid: 'in-11',
          productionStepId: 1,
          merchandiseId: 201,
          merchandiseRef: 'MDF-18-BL',
          merchandiseDesignation: 'Panneau MDF 18mm Blanc',
          unit: 'M2',
          plannedQuantity: 12.5,
          actualQuantity: 13.0,
          unitCost: 73.115,
          totalCost: 950.5,
        },
      ],
      workers: [
        {
          id: 21,
          guid: 'w-21',
          productionStepId: 1,
          personId: 7,
          employeeFullName: 'Sami Trabelsi',
          plannedHours: 10,
          defaultHourlyRate: 18,
          estimatedLaborAmount: 180,
          createdById: 5,
          creationDate: '2026-12-01T08:00:00Z',
        },
      ],
      workLogs: [
        {
          id: 31,
          guid: 'wl-31',
          stepWorkerId: 21,
          productionStepId: 1,
          personId: 7,
          employeeFullName: 'Sami Trabelsi',
          workDate: '2026-12-03',
          actualHours: 10,
          hourlyRate: 18,
          calculatedLaborAmount: 180,
          createdById: 5,
          creationDate: '2026-12-03T18:00:00Z',
        },
      ],
    },
    {
      id: 2,
      guid: 'step-2',
      productionOrderId: 101,
      stepNumber: 2,
      name: 'Assemblage & Finition',
      description: 'Montage charnières et vernissage',
      status: 'InProgress',
      startDate: '2026-12-06T08:00:00Z',
      laborCost: 120,
      employeeLaborCost: 0,
      otherCost: 50,
      materialCost: 500,
      totalStepCost: 670,
      outputMerchandiseId: 51,
      outputMerchandiseRef: 'CUIS-FIN-01',
      outputMerchandiseDesignation: 'Ensemble Cuisine La Marsa',
      plannedOutputQuantity: 2,
      inputs: [
        {
          id: 12,
          guid: 'in-12',
          productionStepId: 2,
          merchandiseId: 202,
          merchandiseRef: 'CHAR-INOX',
          merchandiseDesignation: 'Charnière Inox Soft-Close',
          unit: 'PCS',
          plannedQuantity: 24,
          unitCost: 20.833,
          totalCost: 500,
        },
      ],
      workers: [],
      workLogs: [],
    },
  ],
};

describe('ProductionOrderStandard printable document', () => {
  it('renders header, order details, progress, stages, raw materials, labor, costs, notes, and signatures without app UI', () => {
    const html = renderToStaticMarkup(
      <ProductionOrderStandard
        order={sampleOrder}
        enterprise={sampleEnterprise}
        generatedAt="2026-12-23T09:00:00Z"
      />
    );

    // Header & branding
    expect(html).toContain('SOCOBOIS');
    expect(html).toContain('ORDRE DE FABRICATION');
    expect(html).toContain('OF-1223-CUIS-MARSA');
    expect(html).toContain('https://socobois.acya.site/logo.png');
    expect(html).toContain('1234567/A/M/000');

    // Order info
    expect(html).toContain('Cuisine sur mesure — Villa La Marsa');
    expect(html).toContain('Atelier Charguia');
    expect(html).toContain('Karim Mansouri');
    expect(html).toContain('2 unités');
    expect(html).toContain('1 unités');

    // Progress (1 of 2 steps completed = 50%)
    expect(html).toContain('50%');
    expect(html).toContain('1 sur 2 étapes achevée');

    // Stages (completed & incomplete)
    expect(html).toContain('Découpe panneaux');
    expect(html).toContain('Achevé');
    expect(html).toContain('Assemblage &amp; Finition');
    expect(html).toContain('En cours');

    // Raw materials
    expect(html).toContain('MDF-18-BL');
    expect(html).toContain('Panneau MDF 18mm Blanc');
    expect(html).toContain('CHAR-INOX');
    expect(html).toContain('Charnière Inox Soft-Close');

    // Labor & work logs
    expect(html).toContain('Sami Trabelsi');
    expect(html).toContain('10,00 h');

    // Persisted financial costs
    expect(html).toContain('1450,500 TND');
    expect(html).toContain('420,000 TND');
    expect(html).toContain('85,250 TND');
    expect(html).toContain('1955,750 TND');
    expect(html).toContain('977,875 TND / U');

    // Remarks & signatures
    expect(html).toContain('Vérifier le sens du fil du chêne avant découpe.');
    expect(html).toContain('Chef d&#x27;Atelier / Production');
    expect(html).toContain('Magasinier / Contrôle Qualité');
    expect(html).toContain('Direction / Validation');

    // Must not contain navigation, sidebars, or interactive buttons
    expect(html).not.toContain('<nav');
    expect(html).not.toContain('<aside');
    expect(html).not.toContain('<button');
  });

  it('represents all production order statuses with correct French labels', () => {
    const expectedLabels: Record<ProductionStatus, string> = {
      Planned: 'Planifié',
      InProgress: 'En cours',
      Completed: 'Terminé',
      Validated: 'Validé (Stock à jour)',
      Cancelled: 'Annulé',
    };

    (Object.keys(expectedLabels) as ProductionStatus[]).forEach((status) => {
      const html = renderToStaticMarkup(
        <ProductionOrderStandard
          order={{ ...sampleOrder, status }}
          enterprise={sampleEnterprise}
        />
      );
      expect(html).toContain(expectedLabels[status]);
    });
  });

  it('handles orders with no stages, no materials, no financial data, and blocks unsafe logo URLs', () => {
    const minimalOrder: ProductionOrder = {
      id: 202,
      guid: 'po-guid-202',
      reference: 'OF-MIN-001',
      description: '<script>alert("xss")</script> Porte chêne',
      salesSiteId: 1,
      status: 'Planned',
      plannedStartDate: '2026-12-23T08:00:00Z',
      plannedOutputQuantity: 5,
      createdById: 1,
      creationDate: '2026-12-23T08:00:00Z',
      steps: [],
    };

    const html = renderToStaticMarkup(
      <ProductionOrderStandard
        order={minimalOrder}
        enterprise={{ ...sampleEnterprise, logoUrl: 'javascript:alert(1)' }}
      />
    );

    expect(html).toContain('OF-MIN-001');
    expect(html).toContain('0%');
    expect(html).toContain('Aucune étape de fabrication définie pour cet ordre.');
    expect(html).toContain('Aucune matière première renseignée pour cet ordre.');
    expect(html).not.toContain('Synthèse Financière');
    expect(html).not.toContain('javascript:alert(1)');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('generates A4 portrait multi-page print CSS with light ink-friendly styling, page numbering, and repeating table headers', () => {
    const css = getProductionOrderPrintStyles('OF-1223-CUIS-MARSA');

    expect(css).toContain('size: A4 portrait;');
    expect(css).toContain('counter(page)');
    expect(css).toContain('counter(pages)');
    expect(css).toContain('display: table-header-group');
    expect(css).toContain('break-inside: avoid');
    expect(css).toContain('OF-1223-CUIS-MARSA');

    // Light, printer-friendly industrial palette (no dark navy background blocks)
    expect(css).toContain('#EFF6FF');
    expect(css).toContain('#2563EB');
    expect(css).not.toContain('background: #0f172a');
  });
});
