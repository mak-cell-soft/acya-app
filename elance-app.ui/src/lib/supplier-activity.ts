import { DocumentTypes, DocTypes_FR } from '@/types/document';

const EXTRA_LEDGER_TYPE_LABELS_FR: Record<string, string> = {
  Adjustment: 'Ajustement',
  adjustment: 'Ajustement',
  PAYMENT_REJECTED: 'Rejet / Impayé',
};

/**
 * Formats and localizes supplier account ledger descriptions to French while
 * preserving dynamic document references and identifiers verbatim.
 */
export function formatSupplierActivityDescription(description: string | undefined): string {
  if (!description) return '';

  const cleaned = description.replace(/Paiement \(.*?\)\s*-\s*/, '').trim();
  if (!cleaned) return '';

  const updatedMovementMatch = cleaned.match(/^Updated movement for document\s+(.+)$/i);
  if (updatedMovementMatch) {
    return `Mise à jour du mouvement pour le document ${updatedMovementMatch[1]}`;
  }

  const movementMatch = cleaned.match(/^Movement\s*-\s*document\s+(.+)$/i);
  if (movementMatch) {
    return `Mouvement - document ${movementMatch[1]}`;
  }

  return cleaned;
}

/**
 * Converts a supplier ledger transaction type (string or numeric DocumentTypes enum)
 * to its French label using the existing DocTypes_FR conventions.
 */
export function getSupplierTransactionTypeLabel(type: string): string {
  if (!type) return '—';

  if (type in DocTypes_FR) {
    return DocTypes_FR[type as keyof typeof DocTypes_FR];
  }

  if (type in EXTRA_LEDGER_TYPE_LABELS_FR) {
    return EXTRA_LEDGER_TYPE_LABELS_FR[type];
  }

  const num = parseInt(type, 10);
  if (!isNaN(num)) {
    const typeKey = DocumentTypes[num] as keyof typeof DocTypes_FR;
    return DocTypes_FR[typeKey] || type;
  }

  return type;
}
