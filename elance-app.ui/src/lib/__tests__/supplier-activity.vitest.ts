// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  formatSupplierActivityDescription,
  getSupplierTransactionTypeLabel,
} from '@/lib/supplier-activity';

describe('supplier-activity localization helpers', () => {
  it('translates "Updated movement for document ..." while preserving dynamic document references', () => {
    expect(formatSupplierActivityDescription('Updated movement for document FF-26-003')).toBe(
      'Mise à jour du mouvement pour le document FF-26-003'
    );
    expect(formatSupplierActivityDescription('Updated movement for document BR-2026/0099')).toBe(
      'Mise à jour du mouvement pour le document BR-2026/0099'
    );
  });

  it('translates "Movement - document ..." while preserving dynamic document references', () => {
    expect(formatSupplierActivityDescription('Movement - document FF-26-003')).toBe(
      'Mouvement - document FF-26-003'
    );
  });

  it('preserves already-French descriptions and strips payment method prefix', () => {
    expect(formatSupplierActivityDescription('Paiement (CHEQUE) - document FF-26-003')).toBe(
      'document FF-26-003'
    );
    expect(
      formatSupplierActivityDescription('Mise à jour du mouvement pour le document FF-26-003')
    ).toBe('Mise à jour du mouvement pour le document FF-26-003');
    expect(formatSupplierActivityDescription(undefined)).toBe('');
  });

  it('maps ledger transaction types to consistent French labels', () => {
    expect(getSupplierTransactionTypeLabel('supplierInvoice')).toBe('Facture Fournisseur');
    expect(getSupplierTransactionTypeLabel('supplierReceipt')).toBe('Réception Fournisseur');
    expect(getSupplierTransactionTypeLabel('Payment')).toBe('Paiement');
    expect(getSupplierTransactionTypeLabel('RS')).toBe('Retenue à la source');
    expect(getSupplierTransactionTypeLabel('Adjustment')).toBe('Ajustement');
    expect(getSupplierTransactionTypeLabel('PAYMENT_REJECTED')).toBe('Rejet / Impayé');
    expect(getSupplierTransactionTypeLabel('3')).toBe('Facture Fournisseur');
  });
});
