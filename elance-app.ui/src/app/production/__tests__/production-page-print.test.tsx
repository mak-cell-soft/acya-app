import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ProductionPage from '../page';
import { ProductionOrder } from '@/types/production';

const mockGetOrderById = vi.fn();

const orderA: ProductionOrder = {
  id: 1,
  guid: 'guid-1',
  reference: 'OF-1223-CUIS-MARSA',
  description: 'Cuisine La Marsa',
  salesSiteId: 1,
  salesSiteName: 'Atelier Charguia',
  status: 'InProgress',
  plannedStartDate: '2026-12-01T08:00:00Z',
  plannedOutputQuantity: 2,
  totalProductionCost: 1500,
  createdById: 1,
  creationDate: '2026-12-01T08:00:00Z',
  steps: [],
};

const orderB: ProductionOrder = {
  id: 2,
  guid: 'guid-2',
  reference: 'OF-1224-DRESS-LAC',
  description: 'Dressing Les Berges du Lac',
  salesSiteId: 2,
  salesSiteName: 'Atelier Ben Arous',
  status: 'Planned',
  plannedStartDate: '2026-12-10T08:00:00Z',
  plannedOutputQuantity: 1,
  totalProductionCost: 800,
  createdById: 1,
  creationDate: '2026-12-05T08:00:00Z',
  steps: [],
};

vi.mock('@/components/shared/dashboard-layout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-layout">{children}</div>
  ),
}));

vi.mock('@/hooks/use-tenant-features', () => ({
  useTenantFeatures: () => ({ isManagingProduction: true }),
}));

vi.mock('@/hooks/use-permission-guard', () => ({
  usePermissionGuard: () => ({
    hasPermission: () => true,
    hasAnyPermission: () => true,
  }),
}));

vi.mock('@/store/use-auth-store', () => ({
  useAuthStore: () => ({ user: { id: '1', role: 'Admin', fullname: 'Admin Test' } }),
}));

vi.mock('@/hooks/use-enterprise', () => ({
  useSites: () => ({ data: [{ id: 1, address: 'Charguia' }], isLoading: false, isError: false }),
}));

vi.mock('@/hooks/use-articles', () => ({
  useArticles: () => ({ data: [{ id: 1, description: 'MDF' }], isLoading: false, isError: false }),
}));

vi.mock('@/hooks/use-team', () => ({
  usePersons: () => ({ data: [{ id: 1, firstname: 'Sami' }], isLoading: false, isError: false }),
}));

vi.mock('@/hooks/use-production', () => ({
  useProductionOrdersList: () => ({ data: [orderA, orderB], isLoading: false }),
  useProductionOrderDetail: (id?: number) => ({
    data: id === 2 ? orderB : orderA,
    isLoading: false,
  }),
  useStartProductionOrder: () => ({ mutate: vi.fn(), isPending: false }),
  useValidateProductionOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelProductionOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteProductionOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateProductionOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@tanstack/react-query', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  return {
    ...actual,
    useQuery: () => ({ data: [], isLoading: false }),
  };
});

vi.mock('@/services/production/production.service', () => ({
  productionService: {
    getOrderById: (...args: unknown[]) => mockGetOrderById(...args),
  },
}));

vi.mock('@/components/print/print-trigger-button', () => ({
  PrintVariantDialog: ({
    isOpen,
    docType,
    productionOrder,
    onClose,
  }: {
    isOpen: boolean;
    docType?: string | null;
    productionOrder?: ProductionOrder | null;
    onClose: () => void;
  }) =>
    isOpen && productionOrder ? (
      <div data-testid="print-dialog" data-doctype={docType}>
        Printing: {productionOrder.reference}
        <button type="button" onClick={onClose}>
          Close Print
        </button>
      </div>
    ) : null,
}));

vi.mock('../components/CreateProductionModal', () => ({
  CreateProductionModal: () => null,
}));

vi.mock('../tabs/StepsTab', () => ({ StepsTab: () => null }));
vi.mock('../tabs/MaterialsTab', () => ({ MaterialsTab: () => null }));
vi.mock('../tabs/CostAnalysisTab', () => ({ CostAnalysisTab: () => null }));
vi.mock('../tabs/PersonnelTab', () => ({ PersonnelTab: () => null }));

describe('ProductionPage — Production Order Printing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetOrderById.mockResolvedValue(orderB);
  });

  it('displays an Imprimer button on every production order in the list and prints only the chosen order', async () => {
    render(<ProductionPage />);

    const printOrderABtn = screen.getByRole('button', {
      name: `Imprimer ${orderA.reference}`,
    });
    const printOrderBBtn = screen.getByRole('button', {
      name: `Imprimer ${orderB.reference}`,
    });

    expect(printOrderABtn).toBeInTheDocument();
    expect(printOrderBBtn).toBeInTheDocument();

    // Clicking print on non-selected order B fetches fresh detail and prints ONLY order B
    fireEvent.click(printOrderBBtn);

    await waitFor(() => {
      expect(mockGetOrderById).toHaveBeenCalledWith(orderB.id);
    });

    const dialog = await screen.findByTestId('print-dialog');
    expect(dialog).toHaveAttribute('data-doctype', 'production-order');
    expect(dialog).toHaveTextContent(`Printing: ${orderB.reference}`);
    expect(dialog).not.toHaveTextContent(orderA.reference);
  });

  it('prints the selected order directly when clicking its Imprimer button', async () => {
    render(<ProductionPage />);

    const printOrderABtn = screen.getByRole('button', {
      name: `Imprimer ${orderA.reference}`,
    });

    fireEvent.click(printOrderABtn);

    const dialog = await screen.findByTestId('print-dialog');
    expect(dialog).toHaveAttribute('data-doctype', 'production-order');
    expect(dialog).toHaveTextContent(`Printing: ${orderA.reference}`);
    expect(mockGetOrderById).not.toHaveBeenCalled();
  });
});
