import * as React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SettingsPage from '@/app/settings/page';

// Simulated browser history & URL search-params harness for Next.js App Router hooks
let historyStack: string[] = ['/settings'];
let historyIndex = 0;

function currentUrl(): URL {
  return new URL(historyStack[historyIndex], 'http://localhost');
}

const mockPush = vi.fn((href: string) => {
  historyStack = [...historyStack.slice(0, historyIndex + 1), href];
  historyIndex = historyStack.length - 1;
});

const mockReplace = vi.fn((href: string) => {
  historyStack[historyIndex] = href;
});

const mockUseAuthStore = vi.fn();
const mockHasAnyPermission = vi.fn();
const mockToastError = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
  usePathname: () => currentUrl().pathname,
  useSearchParams: () => currentUrl().searchParams,
}));

vi.mock('@/store/use-auth-store', () => ({
  useAuthStore: () => mockUseAuthStore(),
}));

vi.mock('@/hooks/use-permission-guard', () => ({
  usePermissionGuard: () => ({
    hasAnyPermission: mockHasAnyPermission,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...props}>{children}</div>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/components/shared/dashboard-layout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/settings/enterprise-tab', () => ({
  EnterpriseTab: () => <div data-testid="tab-panel-enterprise">Enterprise Panel</div>,
}));
vi.mock('@/components/settings/params-tab', () => ({
  ParamsTab: () => <div data-testid="tab-panel-params">Params Panel</div>,
}));
vi.mock('@/components/settings/numbering-tab', () => ({
  NumberingTab: () => <div data-testid="tab-panel-numbering">Numbering Panel</div>,
}));
vi.mock('@/components/settings/audit-tab', () => ({
  AuditTab: () => <div data-testid="tab-panel-audit">Audit Panel</div>,
}));
vi.mock('@/components/settings/print-tab', () => ({
  PrintTab: () => <div data-testid="tab-panel-print">Print Panel</div>,
}));
vi.mock('@/components/settings/roles-tab', () => ({
  RolesTab: () => <div data-testid="tab-panel-roles">Roles Panel</div>,
}));
vi.mock('@/components/settings/daily-ceiling-tab', () => ({
  DailyCeilingTab: () => <div data-testid="tab-panel-ceiling">Ceiling Panel</div>,
}));
vi.mock('@/components/settings/stock-tab', () => ({
  StockTab: () => <div data-testid="tab-panel-stock">Stock Panel</div>,
}));

function resetNavigation(initialUrl = '/settings') {
  historyStack = [initialUrl];
  historyIndex = 0;
}

describe('SettingsPage URL tab synchronization (F-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetNavigation('/settings');
    mockUseAuthStore.mockReturnValue({ user: { id: 1, role: 'Admin' } });
    mockHasAnyPermission.mockReturnValue(true);
  });

  it('synchronizes URL via router.push when clicking a tab and displays its content', async () => {
    const { rerender } = render(<SettingsPage />);

    expect(screen.getByTestId('tab-panel-enterprise')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Stock/i }));

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/settings?tab=stock', { scroll: false });

    // Re-render reflecting updated App Router searchParams
    rerender(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-panel-stock')).toBeInTheDocument();
    });
  });

  it('respects client-side navigation to another ?tab= query even after clicking a tab (F-02 regression)', async () => {
    resetNavigation('/settings?tab=enterprise');
    const { rerender } = render(<SettingsPage />);

    expect(screen.getByTestId('tab-panel-enterprise')).toBeInTheDocument();

    // 1. User clicks Stock tab on /settings
    fireEvent.click(screen.getByRole('tab', { name: /Stock/i }));
    rerender(<SettingsPage />);
    await waitFor(() => {
      expect(screen.getByTestId('tab-panel-stock')).toBeInTheDocument();
    });

    // 2. Client-side navigation updates URL to /settings?tab=params&section=categories
    mockPush('/settings?tab=params&section=categories');
    rerender(<SettingsPage />);

    await waitFor(() => {
      expect(screen.getByTestId('tab-panel-params')).toBeInTheDocument();
    });

    // 3. Clicking another tab clears stale `section` parameter when leaving params
    fireEvent.click(screen.getByRole('tab', { name: /Audit/i }));
    expect(mockPush).toHaveBeenLastCalledWith('/settings?tab=audit', { scroll: false });
  });

  it('handles browser Back and Forward history navigation accurately without loops', async () => {
    resetNavigation('/settings?tab=enterprise');
    const { rerender } = render(<SettingsPage />);

    fireEvent.click(screen.getByRole('tab', { name: /Stock/i }));
    rerender(<SettingsPage />);
    expect(screen.getByTestId('tab-panel-stock')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Audit/i }));
    rerender(<SettingsPage />);
    expect(screen.getByTestId('tab-panel-audit')).toBeInTheDocument();

    const pushCallsBeforeHistoryNav = mockPush.mock.calls.length;

    // Simulate Browser Back -> /settings?tab=stock
    historyIndex -= 1;
    rerender(<SettingsPage />);
    expect(screen.getByTestId('tab-panel-stock')).toBeInTheDocument();

    // Simulate Browser Back -> /settings?tab=enterprise
    historyIndex -= 1;
    rerender(<SettingsPage />);
    expect(screen.getByTestId('tab-panel-enterprise')).toBeInTheDocument();

    // Simulate Browser Forward -> /settings?tab=stock
    historyIndex += 1;
    rerender(<SettingsPage />);
    expect(screen.getByTestId('tab-panel-stock')).toBeInTheDocument();

    // Back/Forward must NOT trigger extra router.push loops
    expect(mockPush).toHaveBeenCalledTimes(pushCallsBeforeHistoryNav);
  });

  it('falls back safely to enterprise on invalid ?tab values without navigation loops', () => {
    resetNavigation('/settings?tab=nonexistent-tab');
    render(<SettingsPage />);

    expect(screen.getByTestId('tab-panel-enterprise')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('blocks non-admin users from accessing restricted stock and ceiling tabs via URL or UI', () => {
    mockUseAuthStore.mockReturnValue({ user: { id: 9, role: 'Sales' } });
    mockHasAnyPermission.mockReturnValue(true);

    resetNavigation('/settings?tab=stock');
    const { rerender } = render(<SettingsPage />);

    expect(screen.getByTestId('tab-panel-enterprise')).toBeInTheDocument();
    expect(screen.queryByTestId('tab-panel-stock')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Stock/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Plafond Journalier/i })).not.toBeInTheDocument();

    // Also test ?tab=ceiling for non-admin
    resetNavigation('/settings?tab=ceiling');
    rerender(<SettingsPage />);
    expect(screen.getByTestId('tab-panel-enterprise')).toBeInTheDocument();
    expect(screen.queryByTestId('tab-panel-ceiling')).not.toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('renders all eight Admin tabs on a single horizontal row with compact non-wrapping layout and Base UI data-active styling (A-01 / A-02)', async () => {
    resetNavigation('/settings?tab=stock');
    render(<SettingsPage />);

    const tabsList = screen.getByTestId('settings-tabs-list');
    expect(tabsList.className).toContain('flex-nowrap');
    expect(tabsList.className).not.toContain('flex-wrap');
    expect(tabsList.parentElement?.className).toContain('overflow-x-auto');

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(8);
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      'Entreprise',
      'Paramètres',
      'Numérotation',
      'Audit',
      'Impression',
      'Fonctions / Postes',
      'Plafond Journalier',
      'Stock',
    ]);

    for (const tab of tabs) {
      expect(tab.className).toContain('flex-none');
      expect(tab.className).toContain('shrink-0');
      expect(tab.className).toContain('data-active:bg-corp-blue-600');
      expect(tab.className).toContain('data-active:text-white');
      expect(tab.className).not.toContain('data-[state=active]');
    }

    const stockTab = screen.getByRole('tab', { name: /Stock/i });
    const enterpriseTab = screen.getByRole('tab', { name: /Entreprise/i });
    await waitFor(() => {
      expect(stockTab).toHaveAttribute('data-active');
      expect(stockTab).toHaveAttribute('aria-selected', 'true');
      expect(enterpriseTab).not.toHaveAttribute('data-active');
    });
  });

  it('renders only six non-admin tabs on a single row when user is not Admin or SuperAdmin', () => {
    mockUseAuthStore.mockReturnValue({ user: { id: 9, role: 'Sales' } });
    mockHasAnyPermission.mockReturnValue(true);

    resetNavigation('/settings');
    render(<SettingsPage />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(6);
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      'Entreprise',
      'Paramètres',
      'Numérotation',
      'Audit',
      'Impression',
      'Fonctions / Postes',
    ]);
  });
});
