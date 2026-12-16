import { Article, AppVariable } from './article';
import { Customer } from './customer';
import { Site } from './settings';

/**
 * Enums representing backend document types.
 * Map exactly to C# enum DocumentTypes.
 */
export enum DocumentTypes {
  supplierOrder = 1,          // Commande Fournisseur
  supplierReceipt = 2,        // Bon de réception Fournisseur
  supplierInvoice = 3,        // Facture Fournisseur
  customerOrder = 4,          // Bon de commande Client (sans impact stock)
  customerDeliveryNote = 5,   // Bon de Livraison Client (Bon de Livraison)
  customerInvoice = 6,        // Facture Client
  stockTransfer = 7,          // Transfert stock
  supplierInvoiceReturn = 8,  // Avoir Fournisseur
  customerInvoiceReturn = 9,  // Avoir Client / Retour Client (impact stock IN)
  inventory = 10,             // Inventaire
  customerQuote = 11,         // Devis Client (sans impact stock)
  supplierMerchandiseReturn = 12, // Retour Marchandise Fournisseur (impact stock OUT)
  productionConsumption = 13, // Consommation Production (impact stock OUT)
  productionOutput = 14       // Entrée Production (impact stock IN)
}

/**
 * French translations for DocumentTypes.
 */
export enum DocTypes_FR {
  supplierOrder = 'Commande Fournisseur',
  supplierReceipt = 'Réception Fournisseur',
  supplierInvoice = 'Facture Fournisseur',
  customerQuote = 'Devis Client',
  customerOrder = 'Bon de Commande Client',
  customerDeliveryNote = 'Bon de Livraison',
  customerInvoice = 'Facture Client',
  stockTransfer = 'Transfert stock',
  customerInvoiceReturn = 'Avoir Client',
  supplierInvoiceReturn = 'Avoir Financier',
  supplierMerchandiseReturn = 'Retour Marchandise',
  inventory = 'Inventaire',
  productionConsumption = 'Consommation Production',
  productionOutput = 'Entrée Production',
  Payment = 'Paiement',
  RS = 'Retenue à la source',
  customerPayment = 'Paiement Client',
  supplierPayment = 'Paiement Fournisseur',
  customerRS = 'Retenue à la source Client',
  supplierRS = 'Retenue à la source Fournisseur'
}

/**
 * Document workflow status.
 * Maps exactly to C# enum DocStatus.
 */
export enum DocStatus {
  Delivered = 1,
  Abandoned = 2,
  Created = 3,
  Deleted = 4,
  NotDelivered = 5,
  NotConfirmed = 6,
  Confirmed = 7,
  Completed = 8,
  Pending = 9,
  Sent = 10,
  PartiallyDelivered = 11,
  Validated = 12,
  Submitted = 13,
  PendingApproval = 14,
  Approved = 15,
  Rejected = 16
}

export enum DocStatus_FR {
  Delivered = 'Livrée',
  Abandoned = 'Annulé',
  Created = 'Créé',
  Deleted = 'Supprimé',
  NotDelivered = 'Non Livré',
  NotConfirmed = 'Non Confirmé',
  Confirmed = 'Confirmé',
  Pending = 'En attente',
  Sent = 'Envoyé',
  PartiallyDelivered = 'Partiellement livré',
  Validated = 'Validé',
  Completed = 'Terminé',
  Submitted = 'Soumis',
  PendingApproval = 'En attente d\'approbation',
  Approved = 'Approuvé',
  Rejected = 'Rejeté'
}

export enum BillingStatus {
  NotBilled = 1,
  Billed = 2,
  PartiallyBilled = 3
}

export enum InvoicingStatus {
  NotInvoiced = 0,
  PartiallyInvoiced = 1,
  FullyInvoiced = 2
}

export enum LineType {
  Merchandise = 1,
  TransportFee = 2
}

/**
 * ListOfLength details for wood merchandise.
 */
export interface ListOfLength {
  id?: number;
  nbpieces: number;
  length?: AppVariable; // Type: AppVariable with nature = 'Length'
  customLength?: number; // Custom length in cm for BD wood
  totalWidth?: number;   // Total width in cm for BD wood
  quantity: number;    // Calculated: pieces * length * thickness * width
  availablePieces?: number; // Current remaining pieces in stock
}

/**
 * Represents a single merchandise item or transporter fee row in the document.
 * Maps to backend Merchandise class.
 */
export interface Merchandise {
  id: number;
  packagereference: string;
  description: string;
  creationdate: string | Date;
  updatedate: string | Date;
  updatedbyid: number;
  quantity: number;
  quantity_delivered?: number;
  quantity_remaining?: number;
  unit_price_ht: number;
  cost_ht: number;
  discount_percentage: number;
  cost_discount_value: number;
  cost_net_ht: number;
  tva_value: number;
  cost_ttc: number;
  documentid: number;
  isinvoicible: boolean;
  allownegativstock: boolean;
  article: Article | null;
  lisoflengths: ListOfLength[];
  ismergedwith: boolean;
  idmergedmerchandise?: number;
  isdeleted: boolean;
  line_type: LineType;
  transporter_id?: number | null;
  transporter_name?: string;
  document_merchandise_id?: number;
  quantity_invoiced?: number;
  quantity_remaining_to_invoice?: number;
}

export type PaymentStatusType = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';
export type PaymentSourceType = 'DIRECT' | 'INVOICE' | 'GROUPED_INVOICE';

export interface LinkedInvoicePayment {
  id: number;
  docnumber: string;
  counterpart_id?: number | null;
  counterpart_name?: string | null;
  is_grouped: boolean;
  linked_bl_count: number;
  net_payable: number;
  total_paid: number;
  total_credit_notes: number;
  remaining_balance: number;
  payment_status: PaymentStatusType;
}

export interface DocumentPaymentSummary {
  payment_status: PaymentStatusType;
  payment_source: PaymentSourceType;
  effective_paid: number;
  effective_remaining: number;
  direct_paid: number;
  bounced_amount: number;
  payment_count: number;
  linked_invoice?: LinkedInvoicePayment | null;
}

/**
 * Represents a full Document payload sent to / received from the backend.
 * Maps to backend Document class.
 */
export interface Document {
  id: number;
  type: DocumentTypes;
  stocktransactiontype: number; // TransactionType: e.g. 1 = Retrieve, 2 = Store
  docnumber: string;
  description: string;
  supplierReference: string;
  isinvoiced: boolean;
  invoicing_status?: InvoicingStatus;
  merchandises: Merchandise[];
  total_ht_net_doc: number;
  total_discount_doc: number;
  total_tva_doc: number;
  total_net_ttc: number;
  total_net_payable?: number;
  total_paid?: number;
  total_credit_notes?: number;
  remaining_balance?: number;
  payment_summary?: DocumentPaymentSummary | null;
  currency?: string;
  exchangeRate?: number;
  taxe?: (AppVariable & { taxvalue: number }) | null;
  holdingtax?: HoldingTax;
  withholdingtax: boolean;
  counterpart: Customer; // maps to Customer in target app (since counterpart type is Customer)
  sales_site: Site;
  creationdate: string | Date;
  updatedate: string | Date;
  updatedbyid: number;
  isdeleted: boolean;
  regulationid: number;
  editing: boolean;
  docstatus: DocStatus;
  billingstatus: BillingStatus;
  isPaid: boolean;
  isservice: boolean;
  validity_duration?: number;
  validity_unit?: string;
  commercial_conditions?: string;
  deliveryNoteDocNumbers?: string[];
  transporter?: (Customer & { fullname?: string }) | null;
  parentdocuments?: Document[];
  childdocuments?: Document[];
  appuser?: {
    id: number;
    login: string;
    person?: {
      firstname: string;
      lastname: string;
    };
  };
}

/**
 * Filter model for date-based document filtering (matches Angular typeDocsToFilter)
 */
export interface TypeDocsFilter {
  typeDoc: DocumentTypes;
  month: number;   // 1–12
  year: number;
  day?: number;
}

/**
 * Invoice-specific: Stamp Tax + Retenue à la source
 */
export interface HoldingTax {
  id?: number;
  description: string;
  reference?: string;
  taxpercentage: number;
  taxvalue: number;
  newamountdocvalue: number;
  issigned: boolean;
  isdeleted: boolean;
  updatedbyid: number;
  documentid?: number;
  creationdate?: string | Date;
  updatedate?: string | Date;
}

/**
 * Generic Paged Result matching backend PagedResult<T>
 */
export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Filter criteria for Deep / Advanced Search in purchases
 */
export interface PurchaseSearchFilter {
  reference?: string;
  supplierReference?: string;
  supplierId?: number;
  articleId?: number;
  merchandiseId?: number;
  startDate?: string;
  endDate?: string;
  documentType?: DocumentTypes;
  page?: number;
  pageSize?: number;
}

export type LineEligibilityStatus =
  | 'ELIGIBLE'
  | 'NON_INVOICIBLE'
  | 'FULLY_INVOICED'
  | 'DELETED_MERCHANDISE';

export interface InvoiceableBlQuery {
  mode: 'daily' | 'customer' | 'single';
  date?: string;
  startDate?: string;
  endDate?: string;
  customerId?: number;
  blId?: number;
  siteId?: number;
}

export interface InvoiceableBlLine {
  document_merchandise_id: number;
  source_bl_document_id: number;
  merchandise_id: number | null;
  line_type: LineType;
  article_reference: string;
  package_reference: string;
  description: string;
  category_name?: string | null;
  unit?: string | null;
  is_wood: boolean;
  is_service: boolean;
  is_invoicible: boolean;
  is_deleted_merchandise: boolean;
  original_quantity: number;
  quantity_invoiced: number;
  remaining_quantity: number;
  unit_price_ht: number;
  discount_percentage: number;
  tva_rate: number;
  remaining_net_ht: number;
  remaining_tva: number;
  remaining_ttc: number;
  is_selectable: boolean;
  eligibility_status: LineEligibilityStatus;
  invoiced_by_doc_numbers: string[];
}

export interface InvoiceableBl {
  id: number;
  docnumber: string;
  creationdate?: string | null;
  counterpart_id?: number | null;
  counterpart_name: string;
  sales_site_id: number;
  invoicing_status: InvoicingStatus;
  isinvoiced: boolean;
  original_total_ht: number;
  original_total_tva: number;
  original_total_ttc: number;
  remaining_invoiceable_ht: number;
  remaining_invoiceable_tva: number;
  remaining_invoiceable_ttc: number;
  total_line_count: number;
  eligible_line_count: number;
  has_eligible_lines: boolean;
  lines: InvoiceableBlLine[];
}

export interface SelectedInvoiceLinePayload {
  source_bl_document_id: number;
  source_bl_line_id: number;
  quantity: number;
}

export interface GenerateInvoicePayload {
  invoiceDoc: Record<string, unknown>;
  docChildrenIds: number[];
  selectedLines?: SelectedInvoiceLinePayload[];
  groupedDiscountPercent?: number;
  allowCrossCustomer?: boolean;
}


