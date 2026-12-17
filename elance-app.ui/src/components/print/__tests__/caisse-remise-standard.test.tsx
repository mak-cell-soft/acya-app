// @vitest-environment node
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { CaisseRemiseStandard } from '../caisse-remise-standard';
import { resolveOperatorDisplayName } from '@/lib/user-display';

describe('Printed Bordereau d’envoi (CaisseRemiseStandard) — Operator Full Name Regression', () => {
  const sampleDeposit = {
    id: 42,
    reference: 'REM-20261217-001',
    amount: 1250.5,
    depositDate: '2026-12-17T10:30:00Z',
    notes: 'Remise de caisse vers caisse principale',
    depositType: 'ESPECE',
  };

  it('displays operator full name (Nom et prénom) and NEVER displays email address', () => {
    const operatorName = resolveOperatorDisplayName({
      fullname: 'Amine Ben Salah',
      email: 'amine.bensalah@socobois.tn',
    });

    const html = renderToStaticMarkup(
      <CaisseRemiseStandard
        deposit={sampleDeposit}
        caisseName="Charguia I"
        userName={operatorName}
        enterprise={{ name: 'SOCOBOIS' }}
      />
    );

    expect(operatorName).toBe('Amine Ben Salah');
    expect(html).toContain('Amine Ben Salah');
    expect(html).not.toContain('amine.bensalah@socobois.tn');
  });

  it('falls back safely to Utilisateur when fullname is unavailable instead of leaking email', () => {
    const operatorName = resolveOperatorDisplayName({
      fullname: '   ',
      email: 'cashier@socobois.tn',
    });

    const html = renderToStaticMarkup(
      <CaisseRemiseStandard
        deposit={sampleDeposit}
        caisseName="Charguia I"
        userName={operatorName}
        enterprise={{ name: 'SOCOBOIS' }}
      />
    );

    expect(operatorName).toBe('Utilisateur');
    expect(html).toContain('Utilisateur');
    expect(html).not.toContain('cashier@socobois.tn');
  });

  it('prioritizes historical movement operator full name on reprints and ignores email overrides', () => {
    expect(
      resolveOperatorDisplayName(
        { fullname: 'Admin Current', email: 'admin@socobois.tn' },
        'Sami Trabelsi'
      )
    ).toBe('Sami Trabelsi');

    expect(
      resolveOperatorDisplayName(
        { fullname: 'Admin Current', email: 'admin@socobois.tn' },
        'legacy@socobois.tn'
      )
    ).toBe('Admin Current');
  });
});
