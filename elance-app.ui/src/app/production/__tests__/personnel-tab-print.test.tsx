import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PersonnelTab } from '../tabs/PersonnelTab';
import { MonthlyEmployeePayableSummary } from '@/types/production';

const mockUseMonthlyPayableSummary = vi.fn();

const dec2026Summary: MonthlyEmployeePayableSummary = {
  year: 2026,
  month: 12,
  totalManufacturingHours: 78.0,
  totalManufacturingAmount: 890.0,
  totalOtherHours: 20.0,
  totalOtherAmount: 200.0,
  totalPayableHours: 98.0,
  totalPayableAmount: 1090.0,
  employees: [
    {
      personId: 1,
      employeeFullName: 'Sadok OUVRIER 1',
      manufacturingHours: 38.0,
      manufacturingAmount: 570.0,
      otherHours: 20.0,
      otherAmount: 200.0,
      totalPayableHours: 58.0,
      totalPayableAmount: 770.0,
    },
  ],
};

const nov2026Summary: MonthlyEmployeePayableSummary = {
  year: 2026,
  month: 11,
  totalManufacturingHours: 40.0,
  totalManufacturingAmount: 400.0,
  totalOtherHours: 5.0,
  totalOtherAmount: 50.0,
  totalPayableHours: 45.0,
  totalPayableAmount: 450.0,
  employees: [
    {
      personId: 2,
      employeeFullName: 'Said HAMMAMI',
      manufacturingHours: 40.0,
      manufacturingAmount: 400.0,
      otherHours: 5.0,
      otherAmount: 50.0,
      totalPayableHours: 45.0,
      totalPayableAmount: 450.0,
    },
  ],
};

vi.mock('@/hooks/use-production', () => ({
  useMonthlyPayableSummary: (year: number, month: number) =>
    mockUseMonthlyPayableSummary(year, month),
  useOtherWorkEntries: () => ({ data: [], isLoading: false }),
  useCreateOtherWorkEntry: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateOtherWorkEntry: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteOtherWorkEntry: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/use-team', () => ({
  usePersons: () => ({ data: [], isLoading: false }),
}));

vi.mock('@/components/print/print-trigger-button', () => ({
  PrintVariantDialog: ({
    isOpen,
    docType,
    monthlyPayrollSummary,
    onClose,
  }: {
    isOpen: boolean;
    docType?: string | null;
    monthlyPayrollSummary?: MonthlyEmployeePayableSummary | null;
    onClose: () => void;
  }) =>
    isOpen && monthlyPayrollSummary ? (
      <div
        data-testid="monthly-payroll-print-dialog"
        data-doctype={docType}
        data-period={`${monthlyPayrollSummary.year}-${monthlyPayrollSummary.month}`}
      >
        Total: {monthlyPayrollSummary.totalPayableAmount.toFixed(3)} | Workers:{' '}
        {monthlyPayrollSummary.employees.map((e) => e.employeeFullName).join(', ')}
        <button type="button" onClick={onClose}>
          Close Print
        </button>
      </div>
    ) : null,
}));

describe('PersonnelTab — Monthly Payroll Summary Printing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseMonthlyPayableSummary.mockImplementation((year: number, month: number) => {
      if (month === 11) {
        return { data: { ...nov2026Summary, year, month }, isLoading: false, error: null };
      }
      return { data: { ...dec2026Summary, year, month }, isLoading: false, error: null };
    });
  });

  it('displays Imprimer button and prints the exact summary for the currently selected month/year', () => {
    render(<PersonnelTab />);

    const printBtn = screen.getByRole('button', { name: 'Imprimer' });
    expect(printBtn).toBeInTheDocument();

    fireEvent.click(printBtn);

    const dialog = screen.getByTestId('monthly-payroll-print-dialog');
    expect(dialog).toHaveAttribute('data-doctype', 'production-monthly-payroll');
    expect(dialog).toHaveTextContent('Total: 1090.000');
    expect(dialog).toHaveTextContent('Sadok OUVRIER 1');

    // Close dialog, switch month to Novembre (11), and re-print
    fireEvent.click(screen.getByRole('button', { name: 'Close Print' }));

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: '11' } });

    fireEvent.click(screen.getByRole('button', { name: 'Imprimer' }));

    const updatedDialog = screen.getByTestId('monthly-payroll-print-dialog');
    expect(updatedDialog).toHaveAttribute('data-doctype', 'production-monthly-payroll');
    expect(updatedDialog).toHaveAttribute('data-period', `${new Date().getFullYear()}-11`);
    expect(updatedDialog).toHaveTextContent('Total: 450.000');
    expect(updatedDialog).toHaveTextContent('Said HAMMAMI');
  });
});
