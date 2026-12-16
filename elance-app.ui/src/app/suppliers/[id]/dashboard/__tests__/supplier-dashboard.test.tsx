import * as React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SupplierDashboardPage from '@/app/suppliers/[id]/dashboard/page';
import {
  formatSupplierActivityDescription,
  getSupplierTransactionTypeLabel,
} from '@/lib/supplier-activity';

const mockPush = vi.fn();
const mockReplace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
  }),
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...props}>{children}</div>
    ),
  },
}));

vi.mock('@/components/shared/dashboard-layout', () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/hooks/use-permission-guard', () => ({
  usePermissionGuard: () => ({
    hasPermission: () => true,
    hasAnyPermission: () => true,
  }),
}));

vi.mock('@/hooks/use-supplier-dashboard', () => ({
  useSupplierDashboard: () => ({
    data: {
      supplierName: 'SOCOBOIS FOURNISSEUR',
      currentBalance: 12500.5,
      totalPaid: 4200.0,
      pendingOrders: [],
      pendingReceipts: [],
      recentTransactions: [
        {
          id: 1,
          type: 'supplierInvoice',
          description: 'Updated movement for document FF-26-003',
          debit: 0,
          credit: 12500.5,
          transactionDate: '2026-03-10T10:00:00Z',
        },
        {
          id: 2,
          type: 'supplierReceipt',
          description: 'Movement - document BR-26-014',
          debit: 0,
          credit: 3100.0,
          transactionDate: '2026-03-09T10:00:00Z',
        },
        {
          id: 3,
          type: 'Payment',
          description: 'Paiement (CHEQUE) - document FF-26-003',
          debit: 4200.0,
          credit: 0,
          transactionDate: '2026-03-11T10:00:00Z',
        },
      ],
    },
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@/hooks/use-supplier-payments', () => ({
  useSupplierPayments: () => ({
    data: [
      {
        id: 101,
        paymentDate: '2026-03-11T00:00:00Z',
        paymentMethod: 'CHEQUE',
        reference: 'REF-INTERNAL-999',
        notes: 'Note interne confidentielle',
        amount: 4200.0,
        instrument: {
          instrumentNumber: 'CHK-88412',
          bank: 'BIAT',
          dueDate: '2026-04-01T00:00:00Z',
          isPaidAtBank: true,
        },
      },
    ],
    isLoading: false,
  }),
}));

describe('supplier-activity helpers', () => {
  it('translates "Updated movement for document ..." while preserving dynamic references', () => {
    expect(formatSupplierActivityDescription('Updated movement for document FF-26-003')).toBe(
      'Mise à jour du mouvement pour le document FF-26-003'
    );
    expect(formatSupplierActivityDescription('Updated movement for document BR-2026/0099')).toBe(
      'Mise à jour du mouvement pour le document BR-2026/0099'
    );
  });

  it('translates "Movement - document ..." while preserving dynamic references', () => {
    expect(formatSupplierActivityDescription('Movement - document FF-26-003')).toBe(
      'Mouvement - document FF-26-003'
    );
  });

  it('preserves already-French descriptions and strips payment method prefix', () => {
    expect(formatSupplierActivityDescription('Paiement (CHEQUE) - document FF-26-003')).toBe(
      'document FF-26-003'
    );
    expect(
      formatSupplierActivityDescription('Mise à jour du mouvement pour le document FF-26-003')
    ).toBe('Mise à jour du mouvement pour le document FF-26-003');
  });

  it('maps ledger transaction types to consistent French labels', () => {
    expect(getSupplierTransactionTypeLabel('supplierInvoice')).toBe('Facture Fournisseur');
    expect(getSupplierTransactionTypeLabel('Payment')).toBe('Paiement');
    expect(getSupplierTransactionTypeLabel('Adjustment')).toBe('Ajustement');
    expect(getSupplierTransactionTypeLabel('PAYMENT_REJECTED')).toBe('Rejet / Impayé');
  });
});

describe('SupplierDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('removes "Référence / Notes" column in the Payments tab and renders remaining columns', async () => {
    const params = Promise.resolve({ id: '12' });
    render(
      <React.Suspense fallback={<div>Loading...</div>}>
        <SupplierDashboardPage params={params} />
      </React.Suspense>
    );

    const paymentsTab = await screen.findByRole('tab', { name: 'Paiements' });
    fireEvent.mouseDown(paymentsTab);
    fireEvent.click(paymentsTab);

    expect(await screen.findByText('Détails Instrument')).toBeInTheDocument();
    expect(screen.queryByText('Référence / Notes')).not.toBeInTheDocument();
    expect(screen.queryByText('REF-INTERNAL-999')).not.toBeInTheDocument();
    expect(screen.queryByText('Note interne confidentielle')).not.toBeInTheDocument();

    expect(screen.getByText('Date')).toBeInTheDocument();
    expect(screen.getByText('Méthode')).toBeInTheDocument();
    expect(screen.getByText('Échéance')).toBeInTheDocument();
    expect(screen.getByText('Montant')).toBeInTheDocument();
    expect(screen.getByText('N° CHK-88412')).toBeInTheDocument();
    expect(screen.getByText('BIAT')).toBeInTheDocument();
  });

  it('renders localized French descriptions in the supplier activity timeline', async () => {
    const params = Promise.resolve({ id: '12' });
    render(
      <React.Suspense fallback={<div>Loading...</div>}>
        <SupplierDashboardPage params={params} />
      </React.Suspense>
    );

    expect(
      await screen.findByText('Mise à jour du mouvement pour le document FF-26-003')
    ).toBeInTheDocument();
    expect(screen.getByText('Mouvement - document BR-26-014')).toBeInTheDocument();
    expect(screen.queryByText(/Updated movement for document/i)).not.toBeInTheDocument();
  });
});
