import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DashboardContent } from '../dashboard-content';

const mockPush = vi.fn();
const mockToastError = vi.fn();
const mockHasPermission = vi.fn();
const mockGetInvoiceableBls = vi.fn();
const mockGetCustomerInvoicesWithoutRS = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/hooks/use-permission-guard', () => ({
  usePermissionGuard: () => ({
    hasPermission: (...args: unknown[]) => mockHasPermission(...args),
    hasAnyPermission: () => true,
    isAdmin: false,
  }),
}));

vi.mock('@/store/use-auth-store', () => ({
  useAuthStore: () => ({
    user: {
      id: '10',
      fullname: 'Test Operator',
      role: 'User',
      defaultSiteId: 1,
      defaultSite: 'Charguia I',
      permissions: {},
    },
  }),
}));

vi.mock('@/hooks/use-caisse', () => ({
  useCaisseBalance: () => ({ data: 1200, isLoading: false, refetch: vi.fn() }),
  useCaisseMovements: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
  useCaisseExpenses: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
  useAddCaisseMovement: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useReverseCaisseMovement: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/use-dashboard-payments', () => ({
  useDashboardPayments: () => ({
    data: [],
    isLoading: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/hooks/use-analytics-kpis', () => ({
  useStockHealthBySubCategory: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/hooks/use-documents', () => ({
  useDocumentsByType: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/hooks/use-customers', () => ({
  useCustomers: () => ({
    data: [
      {
        id: 42,
        name: 'Menuiserie Atlas',
        firstname: '',
        lastname: '',
      },
    ],
    isLoading: false,
  }),
}));

vi.mock('@/hooks/use-enterprise', () => ({
  useSites: () => ({
    data: [{ id: 1, address: 'Charguia I', gov: 'Tunis', isForsale: true }],
    isLoading: false,
  }),
  useEnterprise: () => ({ data: { name: 'SOCOBOIS' }, isLoading: false }),
}));

vi.mock('@/hooks/use-app-variables', () => ({
  useAppVariables: (nature: string) => {
    if (nature === 'Taxe') {
      return {
        data: [{ id: 1, name: 'Timbre', value: '1.000', isdefault: true, isdeleted: false }],
      };
    }
    return { data: [] };
  },
}));

vi.mock('@/services/components/document.service', () => ({
  documentService: {
    getInvoiceableBls: (...args: unknown[]) => mockGetInvoiceableBls(...args),
    getCustomerInvoicesWithoutRS: (...args: unknown[]) =>
      mockGetCustomerInvoicesWithoutRS(...args),
    createInvoice: vi.fn(),
  },
}));

vi.mock('@/components/dashboard/instruments-table', () => ({
  InstrumentsTable: () => <div data-testid="instruments-table" />,
}));

vi.mock('@/components/dashboard/payment-deep-search-card', () => ({
  PaymentDeepSearchCard: () => <div data-testid="payment-deep-search" />,
}));

vi.mock('@/components/customers/customer-recouvrement-dialog', () => ({
  CustomerRecouvrementDialog: () => null,
}));

vi.mock('@/components/customers/customer-solvency-badge', () => ({
  CustomerSolvencyBadge: () => <div data-testid="solvency-badge" />,
}));

vi.mock('@/components/print/print-trigger-button', () => ({
  PrintVariantDialog: () => null,
}));

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <DashboardContent />
    </QueryClientProvider>
  );
}

describe('DashboardContent — Facturer button opens existing customer invoicing modal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasPermission.mockReturnValue(true);
    mockGetInvoiceableBls.mockResolvedValue([]);
    mockGetCustomerInvoicesWithoutRS.mockResolvedValue(0);
  });

  it('opens CustomerSingleBatchConversionModal without navigating to /sales/customer-invoice-modal, allows customer selection, and closes cleanly', async () => {
    renderDashboard();

    const facturerBtn = screen.getByRole('button', { name: 'Facturer' });
    fireEvent.click(facturerBtn);

    // Must NOT navigate to the broken 404 route
    expect(mockPush).not.toHaveBeenCalledWith('/sales/customer-invoice-modal');
    expect(mockPush).not.toHaveBeenCalled();

    // Opens the exact existing customer invoicing modal with its preserved French title
    expect(
      await screen.findByText('Générer Facture Client (Regroupement par Marchandises)')
    ).toBeInTheDocument();

    // Customer selection works inside the reused modal
    const searchInput = screen.getByPlaceholderText('Rechercher et sélectionner le client...');
    fireEvent.focus(searchInput);
    const customerOption = await screen.findByText('Menuiserie Atlas');
    fireEvent.click(customerOption);

    await waitFor(() => {
      expect(mockGetInvoiceableBls).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'customer',
          customerId: 42,
        })
      );
    });

    // Closing the modal returns cleanly to dashboard state
    const closeBtn = screen.getByRole('button', { name: 'Fermer' });
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(
        screen.queryByText('Générer Facture Client (Regroupement par Marchandises)')
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText('Tableau de bord')).toBeInTheDocument();
  });

  it('respects sales.canAdd permission and does not open the modal when denied', () => {
    mockHasPermission.mockImplementation((module: string, perm: string) => {
      if (module === 'sales' && perm === 'canAdd') return false;
      return true;
    });

    renderDashboard();

    const facturerBtn = screen.getByRole('button', { name: 'Facturer' });
    fireEvent.click(facturerBtn);

    expect(mockToastError).toHaveBeenCalledWith(
      "Vous n'avez pas la permission de créer des factures."
    );
    expect(mockPush).not.toHaveBeenCalled();
    expect(
      screen.queryByText('Générer Facture Client (Regroupement par Marchandises)')
    ).not.toBeInTheDocument();
  });
});
