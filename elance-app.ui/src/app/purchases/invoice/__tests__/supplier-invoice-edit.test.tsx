import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  BillingStatus,
  DocStatus,
  Document,
  DocumentTypes,
  LineType,
} from '@/types/document';
import { ArticleType } from '@/types/article';
import {
  evaluateSupplierInvoiceEditEligibility,
  mapSupplierInvoiceUpdateError,
} from '@/lib/supplier-invoice-edit';
import { useUpdateDocument } from '@/hooks/use-documents';
import { EditSupplierInvoicePageContent } from '../[id]/edit/page';

// Hoisted mocks
const mockPush = vi.fn();
const mockReplace = vi.fn();
const mockHasPermission = vi.fn();
const mockGetById = vi.fn();
const mockUpdate = vi.fn();
const mockToastError = vi.fn();
const mockToastSuccess = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useParams: () => ({ id: '500' }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: (...args: unknown[]) => mockToastSuccess(...args),
    info: vi.fn(),
  },
}));

vi.mock('@/components/shared/dashboard-layout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

vi.mock('@/store/use-auth-store', () => ({
  useAuthStore: () => ({ user: { id: '1', login: 'admin' } }),
}));

vi.mock('@/hooks/use-permission-guard', () => ({
  usePermissionGuard: () => ({
    hasPermission: mockHasPermission,
  }),
}));

vi.mock('@/hooks/use-suppliers', () => ({
  useSuppliers: () => ({
    data: [{ id: 100, name: 'FOUNDF_2' }, { id: 101, name: 'FOUNDF_OTHER' }],
  }),
}));

vi.mock('@/hooks/use-transporters', () => ({
  useTransporters: () => ({
    data: [{ id: 7, firstname: 'Ali', lastname: 'Transport' }],
  }),
}));

vi.mock('@/hooks/use-articles', () => ({
  useArticles: () => ({
    data: [
      {
        id: 10,
        reference: 'BOIS-19',
        description: 'Bois Rouge',
        type: ArticleType.Merchandise,
        iswood: true,
        tva: { id: 1, name: '19%', value: '19' },
      },
    ],
  }),
}));

vi.mock('@/hooks/use-enterprise', () => ({
  useSites: () => ({
    data: [{ id: 1, address: 'Depot Central' }],
  }),
}));

vi.mock('@/hooks/use-app-variables', () => ({
  useAppVariables: () => ({
    data: [{ id: 3, name: 'Timbre Fiscal', value: '1', isdefault: true }],
  }),
}));

vi.mock('@/services/components/document.service', () => ({
  documentService: {
    getById: (...args: unknown[]) => mockGetById(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
  },
}));

vi.mock('@/services/components/article.service', () => ({
  articleService: { getLastPurchasePrice: vi.fn().mockResolvedValue(0) },
}));

vi.mock('@/services/components/merchandise.service', () => ({
  merchandiseService: { getMerchandiseReferenceAsString: vi.fn().mockResolvedValue('PKG-02') },
}));

vi.mock('@/services/components/exchange-rate.service', () => ({
  exchangeRateService: { getExchangeRate: vi.fn().mockResolvedValue(1) },
}));

function buildBaseInvoice(overrides: Partial<Document> = {}): Document {
  return {
    id: 500,
    type: DocumentTypes.supplierInvoice,
    stocktransactiontype: 1,
    docnumber: 'FF-26-003',
    description: 'Facture Directe Fournisseur via Portail Élancé',
    supplierReference: 'SUP-FF-26-003',
    isinvoiced: true,
    total_ht_net_doc: 101228.746,
    total_discount_doc: 0,
    total_tva_doc: 19233.462,
    total_net_ttc: 120463.208,
    total_paid: 12500.0,
    total_credit_notes: 0,
    remaining_balance: 107963.208,
    payment_summary: {
      payment_status: 'PARTIALLY_PAID',
      payment_source: 'DIRECT',
      effective_paid: 12500.0,
      effective_remaining: 107963.208,
      direct_paid: 12500.0,
      bounced_amount: 0,
      payment_count: 1,
      linked_invoice: null,
    },
    withholdingtax: false,
    holdingtax: undefined,
    taxe: { id: 3, nature: 'Taxe', name: 'Timbre Fiscal', value: '1', taxvalue: 1 } as unknown as Document['taxe'],
    counterpart: { id: 100, name: 'FOUNDF_2' } as unknown as Document['counterpart'],
    sales_site: { id: 1, address: 'Depot Central' } as unknown as Document['sales_site'],
    creationdate: '2026-12-09T00:00:00Z',
    updatedate: '2026-12-09T00:00:00Z',
    updatedbyid: 1,
    isdeleted: false,
    regulationid: 0,
    editing: false,
    docstatus: DocStatus.Validated,
    billingstatus: BillingStatus.PartiallyBilled,
    isPaid: false,
    isservice: false,
    currency: 'TND',
    exchangeRate: 1,
    childdocuments: [],
    parentdocuments: [],
    merchandises: [
      {
        id: 20,
        line_type: LineType.Merchandise,
        packagereference: 'PKG-01',
        description: 'Bois Rouge',
        isinvoicible: true,
        allownegativstock: false,
        quantity: 10,
        unit_price_ht: 10100,
        cost_ht: 101000,
        discount_percentage: 0,
        cost_net_ht: 101000,
        cost_discount_value: 0,
        tva_value: 19190,
        cost_ttc: 120190,
        article: {
          id: 10,
          reference: 'BOIS-19',
          description: 'Bois Rouge',
          type: ArticleType.Merchandise,
          iswood: true,
          tva: { id: 1, name: '19%', value: '19' },
        },
        lisoflengths: [
          {
            id: 1,
            nbpieces: 25,
            quantity: 10,
            length: { id: 50, nature: 'Length', name: '400', value: '4.0' },
          },
        ],
      } as unknown as Document['merchandises'][number],
      {
        id: 0,
        line_type: LineType.TransportFee,
        packagereference: '',
        description: 'Transport camion',
        transporter_id: 7,
        transporter_name: 'Ali Transport',
        quantity: 1,
        unit_price_ht: 228.746,
        cost_ht: 228.746,
        discount_percentage: 0,
        cost_net_ht: 228.746,
        cost_discount_value: 0,
        tva_value: 43.462,
        cost_ttc: 272.208,
      } as unknown as Document['merchandises'][number],
    ],
    ...overrides,
  };
}

function renderWithQuery(ui: React.ReactElement, queryClient?: QueryClient) {
  const qc =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  return {
    qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

describe('Wave 2 — Supplier Invoice Edit UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPermission.mockReturnValue(true);
    mockUpdate.mockResolvedValue({ message: 'Document updated successfully' });
  });

  // 1, 2, 3, 4, 5, 10: Load existing invoice, hydrate lines, preserve wood lengths & transport fees, lock supplier, partial payment preview
  it('loads FF-26-003, hydrates lines/wood lengths/transport fees, locks supplier, and renders partial payment preview', async () => {
    mockGetById.mockResolvedValue(buildBaseInvoice());

    renderWithQuery(<EditSupplierInvoicePageContent />);

    await waitFor(() => {
      expect(mockGetById).toHaveBeenCalledWith(500);
      expect(screen.getByText('FF-26-003')).toBeInTheDocument();
    });

    // Hydrated lines: merchandise + transport fee
    expect(screen.getByText('BOIS-19')).toBeInTheDocument();
    expect(screen.getByText('Transport camion')).toBeInTheDocument();

    // Wood lengths preserved (1 length entry)
    expect(screen.getByTestId('wood-lengths-btn-0')).toHaveTextContent('1 long.');

    // Supplier locked because 12,500 DT payment exists
    const lockedSupplier = screen.getByTestId('supplier-locked-input') as HTMLInputElement;
    expect(lockedSupplier).toBeDisabled();
    expect(lockedSupplier.value).toBe('FOUNDF_2');

    // Partial payment preview banner
    expect(screen.getByTestId('partial-payment-banner')).toBeInTheDocument();
    expect(screen.getByTestId('summary-paid')).toHaveTextContent(/12[\s\u00a0\u202f]500,000 DT/);
    expect(screen.getByTestId('summary-old-ttc')).toHaveTextContent(/120[\s\u00a0\u202f]463,208 DT/);
    expect(screen.getByTestId('summary-new-remaining')).toHaveTextContent(/107[\s\u00a0\u202f]963,208 DT/);
  });

  // 6. Fully paid invoice cannot be edited
  it('blocks editing for a fully paid supplier invoice', async () => {
    mockGetById.mockResolvedValue(
      buildBaseInvoice({
        total_paid: 120463.208,
        remaining_balance: 0,
        billingstatus: BillingStatus.Billed,
        isPaid: true,
        payment_summary: {
          payment_status: 'PAID',
          payment_source: 'DIRECT',
          effective_paid: 120463.208,
          effective_remaining: 0,
          direct_paid: 120463.208,
          bounced_amount: 0,
          payment_count: 2,
          linked_invoice: null,
        },
      })
    );

    renderWithQuery(<EditSupplierInvoicePageContent />);

    await waitFor(() => {
      expect(screen.getByTestId('blocked-invoice-banner')).toBeInTheDocument();
    });
    expect(screen.getByTestId('blocked-invoice-banner')).toHaveTextContent('entièrement réglée');
    expect(screen.getByRole('button', { name: /Enregistrer les modifications/i })).toBeDisabled();
  });

  // 7. RS invoice cannot be edited
  it('blocks editing for a supplier invoice with withholding tax (RS)', async () => {
    mockGetById.mockResolvedValue(
      buildBaseInvoice({
        withholdingtax: true,
        holdingtax: {
          id: 70,
          description: 'RS 1%',
          taxpercentage: 1,
          taxvalue: 1204.632,
          issigned: false,
          newamountdocvalue: 119258.576,
          isdeleted: false,
          updatedbyid: 1,
        },
      })
    );

    renderWithQuery(<EditSupplierInvoicePageContent />);

    await waitFor(() => {
      expect(screen.getByTestId('blocked-invoice-banner')).toBeInTheDocument();
    });
    expect(screen.getByTestId('blocked-invoice-banner')).toHaveTextContent('retenue à la source (RS)');
  });

  // 8. Credit-noted invoice cannot be edited
  it('blocks editing for a supplier invoice with financial credit notes', async () => {
    mockGetById.mockResolvedValue(
      buildBaseInvoice({
        total_credit_notes: 500,
      })
    );

    renderWithQuery(<EditSupplierInvoicePageContent />);

    await waitFor(() => {
      expect(screen.getByTestId('blocked-invoice-banner')).toBeInTheDocument();
    });
    expect(screen.getByTestId('blocked-invoice-banner')).toHaveTextContent('avoirs financiers');
  });

  // 9. Receipt-linked invoice cannot be edited
  it('blocks editing for a supplier invoice linked to goods receipts', async () => {
    mockGetById.mockResolvedValue(
      buildBaseInvoice({
        childdocuments: [
          {
            id: 610,
            type: DocumentTypes.supplierReceipt,
            docnumber: 'BR-26-001',
            isdeleted: false,
          } as unknown as Document,
        ],
      })
    );

    renderWithQuery(<EditSupplierInvoicePageContent />);

    await waitFor(() => {
      expect(screen.getByTestId('blocked-invoice-banner')).toBeInTheDocument();
    });
    expect(screen.getByTestId('blocked-invoice-banner')).toHaveTextContent('bons de réception');
  });

  // 11. New TTC below paid amount prevents submission
  it('prevents submission when new TTC drops below the already paid amount', async () => {
    mockGetById.mockResolvedValue(buildBaseInvoice());

    renderWithQuery(<EditSupplierInvoicePageContent />);

    await waitFor(() => {
      expect(screen.getByTestId('row-price-0')).toBeInTheDocument();
    });

    // Lower unit price from 10,100 to 500 -> new TTC ~ 6,223 DT < 12,500 DT paid
    fireEvent.change(screen.getByTestId('row-price-0'), { target: { value: '500' } });

    await waitFor(() => {
      expect(screen.getByTestId('below-paid-error')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Enregistrer les modifications/i })).toBeDisabled();
  });

  // 12. Successful update invalidates all 6 required React Query caches
  it('invalidates documents, stocks, profit-margins, analytics, articles, and payments on successful update', async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');

    function TestHarness() {
      const mutation = useUpdateDocument();
      return (
        <button
          type="button"
          onClick={() => mutation.mutate({ id: 500, model: { id: 500 } })}
        >
          TriggerUpdate
        </button>
      );
    }

    renderWithQuery(<TestHarness />, qc);
    fireEvent.click(screen.getByText('TriggerUpdate'));

    await waitFor(() => {
      expect(mockUpdate).toHaveBeenCalledWith(500, { id: 500 });
    });

    const invalidatedKeys = invalidateSpy.mock.calls.map(
      (call) => (call[0] as { queryKey?: unknown[] })?.queryKey?.[0]
    );
    expect(invalidatedKeys).toEqual(
      expect.arrayContaining([
        'documents',
        'stocks',
        'profit-margins',
        'analytics',
        'articles',
        'payments',
      ])
    );
  });

  // 13. Backend 409 error codes map to appropriate French messages
  it('maps structured backend 409 error codes to clear French messages', () => {
    expect(
      mapSupplierInvoiceUpdateError({ response: { data: { code: 'SUPPLIER_INVOICE_FULLY_PAID' } } })
    ).toContain('entièrement réglée');

    expect(
      mapSupplierInvoiceUpdateError({ response: { data: { code: 'NEW_TOTAL_BELOW_PAID_AMOUNT' } } })
    ).toContain('inférieur au montant déjà réglé');

    expect(
      mapSupplierInvoiceUpdateError({ response: { data: { code: 'SUPPLIER_INVOICE_LINKED_TO_RECEIPT' } } })
    ).toContain('bons de réception');

    expect(
      mapSupplierInvoiceUpdateError({
        response: { data: { code: 'INSUFFICIENT_STOCK_FOR_UPDATE', message: 'Stock insuffisant personnalisé' } },
      })
    ).toBe('Stock insuffisant personnalisé');
  });

  // 14. Unauthorized users cannot access the edit route
  it('redirects unauthorized users without purchases.canUpdate away from the edit route', async () => {
    mockHasPermission.mockReturnValue(false);
    mockGetById.mockResolvedValue(buildBaseInvoice());

    renderWithQuery(<EditSupplierInvoicePageContent />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/purchases');
    });
    expect(mockGetById).not.toHaveBeenCalled();
  });

  // Extra: Merchandise return eligibility rule
  it('blocks invoices associated with merchandise returns in eligibility utility', () => {
    const res = evaluateSupplierInvoiceEditEligibility(
      buildBaseInvoice({
        childdocuments: [
          {
            id: 620,
            type: DocumentTypes.supplierMerchandiseReturn,
            docnumber: 'RF-26-001',
            isdeleted: false,
          } as unknown as Document,
        ],
      })
    );
    expect(res.canEdit).toBe(false);
    expect(res.blockReason).toBe('HAS_RETURNS');
  });
});
