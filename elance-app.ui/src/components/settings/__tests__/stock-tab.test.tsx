import * as React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StockTab } from '@/components/settings/stock-tab';
import type {
  BulkUpdateMerchandiseFlagsResult,
  MerchandiseSettingsItem,
  PagedMerchandiseSettings,
} from '@/types/merchandise';

const mockUseAuthStore = vi.fn();
const mockGetPagedSettings = vi.fn();
const mockUpdateFlags = vi.fn();
const mockBulkUpdateFlags = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('@/store/use-auth-store', () => ({
  useAuthStore: () => mockUseAuthStore(),
}));

vi.mock('@/hooks/use-categories', () => ({
  useCategories: () => ({
    data: [
      { id: 1, reference: 'BOIS', description: 'Bois & Dérivés' },
      { id: 2, reference: 'FER', description: 'Ferraille & Acier' },
    ],
  }),
}));

vi.mock('@/services/components/merchandise.service', () => ({
  merchandiseService: {
    getPagedSettings: (...args: unknown[]) => mockGetPagedSettings(...args),
    updateFlags: (...args: unknown[]) => mockUpdateFlags(...args),
    bulkUpdateFlags: (...args: unknown[]) => mockBulkUpdateFlags(...args),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

const SAMPLE_ITEMS: MerchandiseSettingsItem[] = [
  {
    id: 101,
    packageReference: 'BR-2601-1',
    description: 'Lot Sapin A',
    articleId: 10,
    articleReference: 'BOIS-SAP-01',
    articleDescription: 'Sapin Rouge 38x115',
    unit: 'M3',
    categoryId: 1,
    categoryName: 'Bois & Dérivés',
    isWood: true,
    articleType: 0,
    isService: false,
    isInvoicible: true,
    allowNegativStock: false,
    totalStockQuantity: 20,
    updatedById: 42,
  },
  {
    id: 102,
    packageReference: 'FER-2601-1',
    description: 'Lot Fer B',
    articleId: 20,
    articleReference: 'FER-12',
    articleDescription: 'Fer à béton 12mm',
    unit: 'U',
    categoryId: 2,
    categoryName: 'Ferraille & Acier',
    isWood: false,
    articleType: 0,
    isService: false,
    isInvoicible: false,
    allowNegativStock: true,
    totalStockQuantity: 50,
    updatedById: 42,
  },
  {
    id: 103,
    packageReference: 'SERVICE',
    description: 'Découpe atelier',
    articleId: 30,
    articleReference: 'SRV-COUPE',
    articleDescription: 'Prestation de découpe',
    unit: 'FORFAIT',
    categoryId: 2,
    categoryName: 'Ferraille & Acier',
    isWood: false,
    articleType: 1,
    isService: true,
    isInvoicible: true,
    allowNegativStock: true,
    totalStockQuantity: 0,
    updatedById: 42,
  },
];

function createPagedResponse(
  items: MerchandiseSettingsItem[] = SAMPLE_ITEMS
): PagedMerchandiseSettings {
  const invoicibleCount = items.filter((i) => i.isInvoicible).length;
  const negativeStockAllowedCount = items.filter((i) => i.allowNegativStock).length;
  return {
    items,
    totalCount: items.length,
    page: 1,
    pageSize: 25,
    summary: {
      total: items.length,
      invoicibleCount,
      nonInvoicibleCount: items.length - invoicibleCount,
      negativeStockAllowedCount,
    },
  };
}

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

async function selectBaseUiOption(trigger: HTMLElement, optionName: string) {
  fireEvent.click(trigger);
  const option = await screen.findByRole('option', { name: optionName });
  fireEvent.pointerMove(option);
  fireEvent.mouseMove(option);
  fireEvent.pointerDown(option);
  fireEvent.click(option);
}

describe('StockTab (Settings -> Stock)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuthStore.mockReturnValue({ user: { id: 42, role: 'Admin' } });
    mockGetPagedSettings.mockResolvedValue(createPagedResponse());
  });

  it('blocks ordinary tenant users and never fetches settings API', () => {
    mockUseAuthStore.mockReturnValue({ user: { id: 9, role: 'Sales' } });

    renderWithQueryClient(<StockTab />);

    expect(screen.getByRole('alert')).toHaveTextContent('Accès réservé aux administrateurs');
    expect(mockGetPagedSettings).not.toHaveBeenCalled();
  });

  it('renders KPI counters, merchandise rows, and disables switches for service articles for Admin/SuperAdmin', async () => {
    mockUseAuthStore.mockReturnValue({ user: { id: 1, role: 'SuperAdmin' } });

    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(screen.getByText('BOIS-SAP-01')).toBeInTheDocument();
    });

    expect(screen.getByTestId('kpi-total')).toHaveTextContent('3');
    expect(screen.getByTestId('kpi-invoicible')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-non-invoicible')).toHaveTextContent('1');
    expect(screen.getByTestId('kpi-negative-allowed')).toHaveTextContent('2');

    // Service switches & row checkbox must be disabled
    const serviceInvSwitch = screen.getByRole('switch', { name: /Facturable pour SRV-COUPE/i });
    const serviceNegSwitch = screen.getByRole('switch', { name: /Stock négatif pour SRV-COUPE/i });
    const serviceCheckbox = screen.getByRole('checkbox', { name: /Sélectionner SRV-COUPE/i });
    expect(serviceInvSwitch).toHaveAttribute('aria-disabled', 'true');
    expect(serviceNegSwitch).toHaveAttribute('aria-disabled', 'true');
    expect(serviceCheckbox).toHaveAttribute('aria-disabled', 'true');
  });

  it('sends debounced search query to merchandiseService.getPagedSettings', async () => {
    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(mockGetPagedSettings).toHaveBeenCalledTimes(1);
    });

    const searchInput = screen.getByLabelText('Rechercher une marchandise');
    fireEvent.change(searchInput, { target: { value: 'FER-12' } });

    await waitFor(
      () => {
        expect(mockGetPagedSettings).toHaveBeenLastCalledWith(
          expect.objectContaining({
            search: 'FER-12',
            page: 1,
            pageSize: 25,
          })
        );
      },
      { timeout: 1500 }
    );
  });

  it('updates individual merchandise flag via PATCH and shows success toast', async () => {
    mockUpdateFlags.mockResolvedValue({
      ...SAMPLE_ITEMS[1],
      isInvoicible: true,
    });

    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(screen.getByText('FER-12')).toBeInTheDocument();
    });

    const ferInvSwitch = screen.getByRole('switch', { name: /Facturable pour FER-12/i });
    expect(ferInvSwitch).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(ferInvSwitch);

    await waitFor(() => {
      expect(mockUpdateFlags).toHaveBeenCalledWith(102, { isInvoicible: true });
    });

    await waitFor(() => {
      expect(mockToastSuccess).toHaveBeenCalled();
    });
  });

  it('applies optimistic update immediately and rolls back cleanly on API error', async () => {
    let rejectRequest: (reason: Error) => void = () => {};
    mockUpdateFlags.mockImplementation(
      () =>
        new Promise<MerchandiseSettingsItem>((_resolve, reject) => {
          rejectRequest = reject;
        })
    );

    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(screen.getByText('BOIS-SAP-01')).toBeInTheDocument();
    });

    const sapinInvSwitch = screen.getByRole('switch', { name: /Facturable pour BOIS-SAP-01/i });
    expect(sapinInvSwitch).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('kpi-invoicible')).toHaveTextContent('2');

    // Click triggers optimistic flip before server rejects
    fireEvent.click(sapinInvSwitch);

    await waitFor(() => {
      expect(sapinInvSwitch).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByTestId('kpi-invoicible')).toHaveTextContent('1');
    });

    // Reject API call -> must roll back switch and KPI counter
    rejectRequest(new Error('Erreur serveur simulée'));

    await waitFor(() => {
      expect(sapinInvSwitch).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByTestId('kpi-invoicible')).toHaveTextContent('2');
      expect(mockToastError).toHaveBeenCalledWith('Erreur serveur simulée');
    });
  });

  it('selects multiple non-service rows and dispatches bulk flag update', async () => {
    const bulkResponse: BulkUpdateMerchandiseFlagsResult = {
      updatedCount: 2,
      skippedServiceCount: 0,
      notFoundCount: 0,
    };
    mockBulkUpdateFlags.mockResolvedValue(bulkResponse);

    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(screen.getByText('BOIS-SAP-01')).toBeInTheDocument();
    });

    const selectAllCheckbox = screen.getByRole('checkbox', {
      name: /Sélectionner toutes les marchandises de la page/i,
    });
    fireEvent.click(selectAllCheckbox);

    const bulkBar = await screen.findByTestId('bulk-action-bar');
    expect(bulkBar).toHaveTextContent('2');

    const allowNegativeBtn = screen.getByRole('button', { name: /Autoriser stock négatif/i });
    fireEvent.click(allowNegativeBtn);

    await waitFor(() => {
      expect(mockBulkUpdateFlags).toHaveBeenCalledWith({
        merchandiseIds: [101, 102],
        allowNegativStock: true,
      });
    });

    await waitFor(() => {
      expect(screen.queryByTestId('bulk-action-bar')).not.toBeInTheDocument();
      expect(mockToastSuccess).toHaveBeenCalled();
    });
  });

  it('renders error state on API failure and retries when clicking Réessayer', async () => {
    mockGetPagedSettings.mockRejectedValueOnce(new Error('Network down'));

    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(
        screen.getByText('Impossible de charger la liste des marchandises.')
      ).toBeInTheDocument();
    });

    mockGetPagedSettings.mockResolvedValueOnce(createPagedResponse());
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    await waitFor(() => {
      expect(screen.getByText('BOIS-SAP-01')).toBeInTheDocument();
    });
  });

  it('resets active search filter when clicking Réinitialiser', async () => {
    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(mockGetPagedSettings).toHaveBeenCalledTimes(1);
    });

    const searchInput = screen.getByLabelText('Rechercher une marchandise');
    fireEvent.change(searchInput, { target: { value: 'SAPIN' } });

    await waitFor(
      () => {
        expect(mockGetPagedSettings).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: 'SAPIN' })
        );
      },
      { timeout: 1500 }
    );

    fireEvent.click(screen.getByRole('button', { name: /Réinitialiser/i }));

    await waitFor(() => {
      expect(searchInput).toHaveValue('');
      expect(mockGetPagedSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: undefined,
          page: 1,
        })
      );
    });
  });

  it('displays French default filter labels instead of raw internal "all" values (B-01)', async () => {
    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(screen.getByText('BOIS-SAP-01')).toBeInTheDocument();
    });

    const categoryTrigger = screen.getByRole('combobox', { name: 'Filtrer par catégorie' });
    const woodTrigger = screen.getByRole('combobox', { name: 'Filtrer par type bois' });
    const invoicibleTrigger = screen.getByRole('combobox', { name: 'Filtrer par facturabilité' });
    const negativeStockTrigger = screen.getByRole('combobox', { name: 'Filtrer par stock négatif' });

    expect(categoryTrigger).toHaveTextContent('Toutes catégories');
    expect(woodTrigger).toHaveTextContent('Tous types');
    expect(invoicibleTrigger).toHaveTextContent('Facturation : Tous');
    expect(negativeStockTrigger).toHaveTextContent('Stock négatif : Tous');

    for (const trigger of [categoryTrigger, woodTrigger, invoicibleTrigger, negativeStockTrigger]) {
      expect(trigger.textContent?.trim()).not.toBe('all');
    }

    // Initial API call preserves undefined values for all default "all" filters
    expect(mockGetPagedSettings).toHaveBeenCalledWith({
      search: undefined,
      categoryId: undefined,
      isWood: undefined,
      isInvoicible: undefined,
      allowNegativStock: undefined,
      page: 1,
      pageSize: 25,
    });
  });

  it('displays French labels for selected category/true/false options while preserving API query parameters (B-01)', async () => {
    renderWithQueryClient(<StockTab />);

    await waitFor(() => {
      expect(screen.getByText('BOIS-SAP-01')).toBeInTheDocument();
    });

    const categoryTrigger = screen.getByRole('combobox', { name: 'Filtrer par catégorie' });
    const woodTrigger = screen.getByRole('combobox', { name: 'Filtrer par type bois' });
    const invoicibleTrigger = screen.getByRole('combobox', { name: 'Filtrer par facturabilité' });
    const negativeStockTrigger = screen.getByRole('combobox', { name: 'Filtrer par stock négatif' });

    // 1. Category -> Ferraille & Acier (id = 2)
    await selectBaseUiOption(categoryTrigger, 'Ferraille & Acier');
    await waitFor(() => {
      expect(categoryTrigger).toHaveTextContent('Ferraille & Acier');
      expect(categoryTrigger.textContent?.trim()).not.toBe('2');
    });

    // 2. Wood -> Articles bois (true), then Hors bois (false)
    await selectBaseUiOption(woodTrigger, 'Articles bois');
    await waitFor(() => {
      expect(woodTrigger).toHaveTextContent('Articles bois');
      expect(woodTrigger.textContent?.trim()).not.toBe('true');
    });

    await selectBaseUiOption(woodTrigger, 'Hors bois');
    await waitFor(() => {
      expect(woodTrigger).toHaveTextContent('Hors bois');
      expect(woodTrigger.textContent?.trim()).not.toBe('false');
    });

    // 3. Invoicible -> Non facturable (false), then Facturable (true)
    await selectBaseUiOption(invoicibleTrigger, 'Non facturable');
    await waitFor(() => {
      expect(invoicibleTrigger).toHaveTextContent('Non facturable');
      expect(invoicibleTrigger.textContent?.trim()).not.toBe('false');
    });

    // 4. Negative stock -> Autorisé (true), then Bloqué (false)
    await selectBaseUiOption(negativeStockTrigger, 'Autorisé');
    await waitFor(() => {
      expect(negativeStockTrigger).toHaveTextContent('Autorisé');
      expect(negativeStockTrigger.textContent?.trim()).not.toBe('true');
    });

    // Verify exact API query contract remained preserved
    await waitFor(() => {
      expect(mockGetPagedSettings).toHaveBeenLastCalledWith({
        search: undefined,
        categoryId: 2,
        isWood: false,
        isInvoicible: false,
        allowNegativStock: true,
        page: 1,
        pageSize: 25,
      });
    });

    // Verify remaining selected labels: Facturable & Bloqué
    await selectBaseUiOption(invoicibleTrigger, 'Facturable');
    await waitFor(() => {
      expect(invoicibleTrigger).toHaveTextContent('Facturable');
    });

    await selectBaseUiOption(negativeStockTrigger, 'Bloqué');
    await waitFor(() => {
      expect(negativeStockTrigger).toHaveTextContent('Bloqué');
    });

    await waitFor(() => {
      expect(mockGetPagedSettings).toHaveBeenLastCalledWith({
        search: undefined,
        categoryId: 2,
        isWood: false,
        isInvoicible: true,
        allowNegativStock: false,
        page: 1,
        pageSize: 25,
      });
    });

    // Resetting restores all four default French labels and undefined API params
    fireEvent.click(screen.getByRole('button', { name: /Réinitialiser/i }));
    await waitFor(() => {
      expect(categoryTrigger).toHaveTextContent('Toutes catégories');
      expect(woodTrigger).toHaveTextContent('Tous types');
      expect(invoicibleTrigger).toHaveTextContent('Facturation : Tous');
      expect(negativeStockTrigger).toHaveTextContent('Stock négatif : Tous');
      expect(mockGetPagedSettings).toHaveBeenLastCalledWith({
        search: undefined,
        categoryId: undefined,
        isWood: undefined,
        isInvoicible: undefined,
        allowNegativStock: undefined,
        page: 1,
        pageSize: 25,
      });
    });
  });
});
