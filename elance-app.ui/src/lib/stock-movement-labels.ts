import { DocumentTypes } from '@/types/document';

const STOCK_MOVEMENT_TYPE_LABELS_FR: Record<string, string> = {
  supplierorder: 'Commande fournisseur',
  supplierreceipt: 'Bon de réception fournisseur',
  supplierinvoice: 'Facture fournisseur',
  customerorder: 'Bon de commande client',
  customerdeliverynote: 'Bon de livraison client',
  customerinvoice: 'Facture client',
  stocktransfer: 'Transfert de stock',
  supplierinvoicereturn: 'Retour fournisseur',
  customerinvoicereturn: 'Retour client',
  inventory: 'Inventaire physique',
  customerquote: 'Devis client',
  suppliermerchandisereturn: 'Retour marchandise fournisseur',
  productionconsumption: 'Consommation production',
  productionoutput: 'Entrée production',
  adjustment: 'Ajustement',
};

/**
 * Maps raw backend stock movement documentType enum strings (or numeric enum values)
 * to consistent French business labels. Never returns raw backend enum names.
 */
export function getStockMovementTypeLabel(
  documentType: string | undefined,
  options?: { isTransfer?: boolean; quantityDelta?: number }
): string {
  const fallback = options?.isTransfer
    ? 'Transfert de stock'
    : (options?.quantityDelta ?? 0) > 0
      ? 'Entrée de stock'
      : 'Sortie de stock';

  if (!documentType) return fallback;

  const trimmed = documentType.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') {
    return fallback;
  }

  const normalized = trimmed.toLowerCase();
  if (normalized in STOCK_MOVEMENT_TYPE_LABELS_FR) {
    return STOCK_MOVEMENT_TYPE_LABELS_FR[normalized];
  }

  const numeric = Number.parseInt(trimmed, 10);
  if (!Number.isNaN(numeric)) {
    const enumKey = DocumentTypes[numeric];
    if (enumKey) {
      const keyNormalized = enumKey.toLowerCase();
      if (keyNormalized in STOCK_MOVEMENT_TYPE_LABELS_FR) {
        return STOCK_MOVEMENT_TYPE_LABELS_FR[keyNormalized];
      }
    }
  }

  return fallback;
}
