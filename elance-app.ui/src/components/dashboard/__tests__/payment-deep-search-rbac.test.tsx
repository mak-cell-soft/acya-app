import * as React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PaymentDeepSearchCard } from '@/components/dashboard/payment-deep-search-card';
import { DashboardContent } from '@/components/dashboard/dashboard-content';
import { useAuthStore } from '@/store/use-auth-store';
import type { AppPermissionsMap } from '@/types/permissions';

const mockDeepSearch = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...props}>{children}</div>
    ),
    h1: ({ children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
      <h1 {...props}>{children}</h1>
    ),
    p: ({ children, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
      <p {...props}>{children}</p>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/services/components/payment.service', () => ({
  paymentService: {
    deepSearch: (...args: unknown[]) => mockDeepSearch(...args),
    getDashboardPayments: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/hooks/use-caisse', () => ({
  useCaisseBalance: () => ({ data: { currentBalance: 1250 }, isLoading: false }),
  useCaisseMovements: () => ({ data: [], isLoading: false }),
  useCaisseApproLimit: () => ({ data: { remaining: 500 } }),
  useAddCaisseMovement: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteCaisseMovement: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/use-dashboard-payments', () => ({
  useDashboardPayments: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/hooks/use-analytics-kpis', () => ({
  useStockHealthBySubCategory: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/hooks/use-documents', () => ({
  useDocumentsByType: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/components/dashboard/instruments-table', () => ({
  InstrumentsTable: () => <div data-testid="instruments-table">Instruments</div>,
}));

vi.mock('@/components/customers/customer-recouvrement-dialog', () => ({
  CustomerRecouvrementDialog: () => null,
}));

vi.mock('@/components/print/print-trigger-button', () => ({
  PrintVariantDialog: () => null,
}));

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  PieChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Pie: () => null,
  Cell: () => null,
  Tooltip: () => null,
  Legend: () => null,
  BarChart: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

function setAuthUser(role: string | null, isAuthenticated = true) {
  if (!role || !isAuthenticated) {
    useAuthStore.setState({
      user: null,
      token: null,
      isAuthenticated: false,
    });
    return;
  }

  useAuthStore.setState({
    user: {
      id: '10',
      email: `${role.toLowerCase()}@socobois.acya.site`,
      fullname: `Test ${role}`,
      role,
      defaultSiteId: '1',
      defaultSite: 'Point de Vente Principal',
      defaultSiteIsForSale: true,
      permissions: {
        sales: { canRead: true, canAdd: true, canUpdate: false, canDelete: false },
        customers: { canRead: true, canAdd: true, canUpdate: false, canDelete: false },
      } as unknown as AppPermissionsMap,
    },
    token: 'mock-jwt-token',
    isAuthenticated: true,
  });
}

describe('PaymentDeepSearchCard RBAC restriction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDeepSearch.mockResolvedValue({
      items: [
        {
          paymentId: 101,
          paymentDate: '2026-12-10T00:00:00Z',
          documentNumber: 'FF-2026-001',
          reference: 'REG-SUP-001',
          customerName: 'Fournisseur Bois SA',
          counterpartType: 'Supplier',
          nature: 'PAIEMENT_DOC',
          paymentMethod: 'CHEQUE',
          amount: 4500.5,
        },
      ],
      totalCount: 1,
      pageNumber: 1,
      pageSize: 5,
    });
  });

  it('renders the card and fetches advanced payment search for Admin', async () => {
    setAuthUser('Admin');

    render(<PaymentDeepSearchCard />, { wrapper: createWrapper() });

    expect(screen.getByText('Recherche Approfondie des Règlements')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockDeepSearch).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Fournisseur Bois SA')).toBeInTheDocument();
  });

  it('renders the card and fetches advanced payment search for SuperAdmin', async () => {
    setAuthUser('SuperAdmin');

    render(<PaymentDeepSearchCard />, { wrapper: createWrapper() });

    expect(screen.getByText('Recherche Approfondie des Règlements')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockDeepSearch).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Fournisseur Bois SA')).toBeInTheDocument();
  });

  it('hides the entire card and makes zero API requests for Agent de Facturation (InvoiceAgent)', () => {
    setAuthUser('InvoiceAgent');

    const { container } = render(<PaymentDeepSearchCard />, { wrapper: createWrapper() });

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Recherche Approfondie des Règlements')).not.toBeInTheDocument();
    expect(screen.queryByText('Fournisseur Bois SA')).not.toBeInTheDocument();
    expect(mockDeepSearch).not.toHaveBeenCalled();
  });

  it('hides the entire card and makes zero API requests for Standard User (User)', () => {
    setAuthUser('User');

    const { container } = render(<PaymentDeepSearchCard />, { wrapper: createWrapper() });

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Recherche Approfondie des Règlements')).not.toBeInTheDocument();
    expect(mockDeepSearch).not.toHaveBeenCalled();
  });

  it('hides the card for other non-admin roles (Seller, StoreManager, Driver, Conductor)', () => {
    for (const role of ['Seller', 'StoreManager', 'Driver', 'Conductor']) {
      vi.clearAllMocks();
      setAuthUser(role);

      const { container, unmount } = render(<PaymentDeepSearchCard />, { wrapper: createWrapper() });

      expect(container).toBeEmptyDOMElement();
      expect(mockDeepSearch).not.toHaveBeenCalled();
      unmount();
    }
  });

  it('does not flash or fetch while authentication state is unauthenticated/loading', () => {
    setAuthUser(null, false);

    const { container } = render(<PaymentDeepSearchCard />, { wrapper: createWrapper() });

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText('Recherche Approfondie des Règlements')).not.toBeInTheDocument();
    expect(mockDeepSearch).not.toHaveBeenCalled();
  });

  it('DashboardContent hides PaymentDeepSearchCard for InvoiceAgent while preserving dashboard KPIs', () => {
    setAuthUser('InvoiceAgent');

    render(<DashboardContent />, { wrapper: createWrapper() });

    // Existing dashboard functionality remains visible
    expect(screen.getByText('Santé du Stock')).toBeInTheDocument();
    // Advanced payment search card is completely absent
    expect(screen.queryByText('Recherche Approfondie des Règlements')).not.toBeInTheDocument();
    expect(mockDeepSearch).not.toHaveBeenCalled();
  });

  it('DashboardContent renders PaymentDeepSearchCard for Admin', async () => {
    setAuthUser('Admin');

    render(<DashboardContent />, { wrapper: createWrapper() });

    expect(screen.getByText('Santé du Stock')).toBeInTheDocument();
    expect(screen.getByText('Recherche Approfondie des Règlements')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockDeepSearch).toHaveBeenCalledTimes(1);
    });
  });

  it('DashboardContent renders PaymentDeepSearchCard for SuperAdmin', async () => {
    setAuthUser('SuperAdmin');

    render(<DashboardContent />, { wrapper: createWrapper() });

    expect(screen.getByText('Recherche Approfondie des Règlements')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockDeepSearch).toHaveBeenCalledTimes(1);
    });
  });
});
