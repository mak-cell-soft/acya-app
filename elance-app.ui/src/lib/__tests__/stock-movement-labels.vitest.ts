// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { getStockMovementTypeLabel } from '@/lib/stock-movement-labels';

describe('stock-movement-labels French localization', () => {
  it('translates required core enum strings to exact French labels (case-insensitive)', () => {
    expect(getStockMovementTypeLabel('CUSTOMERDELIVERYNOTE')).toBe('Bon de livraison client');
    expect(getStockMovementTypeLabel('customerDeliveryNote')).toBe('Bon de livraison client');
    expect(getStockMovementTypeLabel('SUPPLIERRECEIPT')).toBe('Bon de réception fournisseur');
    expect(getStockMovementTypeLabel('supplierReceipt')).toBe('Bon de réception fournisseur');
    expect(getStockMovementTypeLabel('Adjustment')).toBe('Ajustement');
    expect(getStockMovementTypeLabel('SupplierInvoiceReturn')).toBe('Retour fournisseur');
  });

  it('translates all other movement types consistently to French', () => {
    expect(getStockMovementTypeLabel('supplierInvoice')).toBe('Facture fournisseur');
    expect(getStockMovementTypeLabel('customerInvoice')).toBe('Facture client');
    expect(getStockMovementTypeLabel('stockTransfer')).toBe('Transfert de stock');
    expect(getStockMovementTypeLabel('customerInvoiceReturn')).toBe('Retour client');
    expect(getStockMovementTypeLabel('supplierMerchandiseReturn')).toBe('Retour marchandise fournisseur');
    expect(getStockMovementTypeLabel('inventory')).toBe('Inventaire physique');
    expect(getStockMovementTypeLabel('productionConsumption')).toBe('Consommation production');
    expect(getStockMovementTypeLabel('productionOutput')).toBe('Entrée production');
  });

  it('supports numeric DocumentTypes enum values', () => {
    expect(getStockMovementTypeLabel('2')).toBe('Bon de réception fournisseur');
    expect(getStockMovementTypeLabel('5')).toBe('Bon de livraison client');
    expect(getStockMovementTypeLabel('10')).toBe('Inventaire physique');
    expect(getStockMovementTypeLabel('12')).toBe('Retour marchandise fournisseur');
  });

  it('never exposes raw unknown backend enum names in the UI', () => {
    expect(getStockMovementTypeLabel('Unknown', { quantityDelta: 10 })).toBe('Entrée de stock');
    expect(getStockMovementTypeLabel('Unknown', { quantityDelta: -5 })).toBe('Sortie de stock');
    expect(getStockMovementTypeLabel('SomeFutureEnum', { isTransfer: true })).toBe('Transfert de stock');
    expect(getStockMovementTypeLabel(undefined, { quantityDelta: 1 })).toBe('Entrée de stock');
  });
});
