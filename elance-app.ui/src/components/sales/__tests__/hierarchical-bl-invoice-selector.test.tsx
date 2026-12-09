import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  HierarchicalBlInvoiceSelector,
  HierarchicalInvoiceSummaryCard,
} from '@/components/sales/hierarchical-bl-invoice-selector';
import {
  buildDefaultBlSelection,
  computeHierarchicalEstimate,
  LineSelectionEntry,
} from '@/lib/invoice-math';
import { InvoiceableBl, InvoicingStatus, LineType } from '@/types/document';

const mockBls: InvoiceableBl[] = [
  {
    id: 1,
    docnumber: 'BL-2026-0001',
    creationdate: '2026-12-08T09:00:00Z',
    counterpart_id: 10,
    counterpart_name: 'Client Alpha',
    sales_site_id: 1,
    invoicing_status: InvoicingStatus.PartiallyInvoiced,
    isinvoiced: false,
    original_total_ht: 1500,
    original_total_tva: 285,
    original_total_ttc: 1785,
    remaining_invoiceable_ht: 900,
    remaining_invoiceable_tva: 171,
    remaining_invoiceable_ttc: 1071,
    total_line_count: 3,
    eligible_line_count: 2,
    has_eligible_lines: true,
    lines: [
      {
        document_merchandise_id: 101,
        source_bl_document_id: 1,
        merchandise_id: 501,
        line_type: LineType.Merchandise,
        article_reference: 'BOIS-19',
        package_reference: 'LOT-A',
        description: 'Bois Rouge 19%',
        unit: 'M3',
        is_wood: true,
        is_service: false,
        is_invoicible: true,
        is_deleted_merchandise: false,
        original_quantity: 10,
        quantity_invoiced: 2,
        remaining_quantity: 8,
        unit_price_ht: 100,
        discount_percentage: 0,
        tva_rate: 19,
        remaining_net_ht: 800,
        remaining_tva: 152,
        remaining_ttc: 952,
        is_selectable: true,
        eligibility_status: 'ELIGIBLE',
        invoiced_by_doc_numbers: ['FAC-2026-0001'],
      },
      {
        document_merchandise_id: 102,
        source_bl_document_id: 1,
        merchandise_id: 502,
        line_type: LineType.Merchandise,
        article_reference: 'CHUTE-00',
        package_reference: 'LOT-NI',
        description: 'Chute non facturable',
        unit: 'U',
        is_wood: false,
        is_service: false,
        is_invoicible: false,
        is_deleted_merchandise: false,
        original_quantity: 5,
        quantity_invoiced: 0,
        remaining_quantity: 5,
        unit_price_ht: 120,
        discount_percentage: 0,
        tva_rate: 19,
        remaining_net_ht: 600,
        remaining_tva: 114,
        remaining_ttc: 714,
        is_selectable: false,
        eligibility_status: 'NON_INVOICIBLE',
        invoiced_by_doc_numbers: [],
      },
      {
        document_merchandise_id: 103,
        source_bl_document_id: 1,
        merchandise_id: 503,
        line_type: LineType.Merchandise,
        article_reference: 'PAN-U',
        package_reference: 'LOT-U',
        description: 'Panneau Unitaire',
        unit: 'U',
        is_wood: false,
        is_service: false,
        is_invoicible: true,
        is_deleted_merchandise: false,
        original_quantity: 2,
        quantity_invoiced: 0,
        remaining_quantity: 2,
        unit_price_ht: 50,
        discount_percentage: 0,
        tva_rate: 7,
        remaining_net_ht: 100,
        remaining_tva: 7,
        remaining_ttc: 107,
        is_selectable: true,
        eligibility_status: 'ELIGIBLE',
        invoiced_by_doc_numbers: [],
      },
    ],
  },
  {
    id: 2,
    docnumber: 'BL-2026-0002',
    creationdate: '2026-12-08T10:00:00Z',
    counterpart_id: 11,
    counterpart_name: 'Client Beta',
    sales_site_id: 1,
    invoicing_status: InvoicingStatus.NotInvoiced,
    isinvoiced: false,
    original_total_ht: 300,
    original_total_tva: 57,
    original_total_ttc: 357,
    remaining_invoiceable_ht: 0,
    remaining_invoiceable_tva: 0,
    remaining_invoiceable_ttc: 0,
    total_line_count: 1,
    eligible_line_count: 0,
    has_eligible_lines: false,
    lines: [
      {
        document_merchandise_id: 201,
        source_bl_document_id: 2,
        merchandise_id: 502,
        line_type: LineType.Merchandise,
        article_reference: 'CHUTE-00',
        package_reference: 'LOT-NI',
        description: 'Chute uniquement',
        unit: 'U',
        is_wood: false,
        is_service: false,
        is_invoicible: false,
        is_deleted_merchandise: false,
        original_quantity: 3,
        quantity_invoiced: 0,
        remaining_quantity: 3,
        unit_price_ht: 100,
        discount_percentage: 0,
        tva_rate: 19,
        remaining_net_ht: 300,
        remaining_tva: 57,
        remaining_ttc: 357,
        is_selectable: false,
        eligibility_status: 'NON_INVOICIBLE',
        invoiced_by_doc_numbers: [],
      },
    ],
  },
];

function SelectorTestHarness({
  bls = mockBls,
  initialExpanded = [1],
  groupedDiscountPercent = 0,
  stampAmount = 1,
}: {
  bls?: InvoiceableBl[];
  initialExpanded?: number[];
  groupedDiscountPercent?: number;
  stampAmount?: number;
}) {
  const [selection, setSelection] = React.useState<Record<number, LineSelectionEntry>>(() =>
    buildDefaultBlSelection(bls)
  );
  const [expanded, setExpanded] = React.useState<Set<number>>(() => new Set(initialExpanded));

  const estimate = React.useMemo(
    () => computeHierarchicalEstimate(bls, selection, groupedDiscountPercent, stampAmount),
    [bls, selection, groupedDiscountPercent, stampAmount]
  );

  const toggleExpand = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div>
      <HierarchicalBlInvoiceSelector
        bls={bls}
        loading={false}
        selection={selection}
        onSelectionChange={setSelection}
        expandedBlIds={expanded}
        onToggleExpand={toggleExpand}
        onExpandAll={() => setExpanded(new Set(bls.map((b) => b.id)))}
        onCollapseAll={() => setExpanded(new Set())}
        estimate={estimate}
        showCustomerColumn={true}
      />
      <HierarchicalInvoiceSummaryCard
        estimate={estimate}
        groupedDiscountPercent={groupedDiscountPercent}
      />
      <div data-testid="validation-flag">{String(estimate.hasValidationErrors)}</div>
    </div>
  );
}

describe('HierarchicalBlInvoiceSelector & HierarchicalInvoiceSummaryCard', () => {
  it('checks eligible lines by default, disables non-invoiceable lines and BLs with 0 eligible lines', () => {
    render(<SelectorTestHarness />);

    const bl1Checkbox = screen.getByLabelText('Sélectionner le BL BL-2026-0001') as HTMLInputElement;
    const bl2Checkbox = screen.getByLabelText('Sélectionner le BL BL-2026-0002') as HTMLInputElement;

    expect(bl1Checkbox.checked).toBe(true);
    expect(bl1Checkbox.indeterminate).toBe(false);
    expect(bl1Checkbox.disabled).toBe(false);

    // BL-2 has 0 eligible lines -> unchecked & disabled
    expect(bl2Checkbox.checked).toBe(false);
    expect(bl2Checkbox.disabled).toBe(true);

    // Eligible lines 101 & 103 checked; non-invoiceable line 102 unchecked & disabled with badge
    const line101Cb = screen.getByLabelText('Sélectionner BOIS-19 ligne 101') as HTMLInputElement;
    const line102Cb = screen.getByLabelText('Sélectionner CHUTE-00 ligne 102') as HTMLInputElement;
    const line103Cb = screen.getByLabelText('Sélectionner PAN-U ligne 103') as HTMLInputElement;

    expect(line101Cb.checked).toBe(true);
    expect(line102Cb.checked).toBe(false);
    expect(line102Cb.disabled).toBe(true);
    expect(line103Cb.checked).toBe(true);
    expect(screen.getAllByText('Non facturable').length).toBeGreaterThan(0);

    // Initial estimate: line 101 (8*100=800 + 152 TVA = 952) + line 103 (2*50=100 + 7 TVA = 107) + 1 DT stamp = 1,060.000 DT
    expect(screen.getByTestId('summary-final-ttc').textContent).toContain('1\u202f060,000 DT');
  });

  it('transitions parent BL checkbox to indeterminate when one eligible line is unchecked', () => {
    render(<SelectorTestHarness />);

    const bl1Checkbox = screen.getByLabelText('Sélectionner le BL BL-2026-0001') as HTMLInputElement;
    const line103Cb = screen.getByLabelText('Sélectionner PAN-U ligne 103') as HTMLInputElement;

    fireEvent.click(line103Cb);

    expect(line103Cb.checked).toBe(false);
    expect(bl1Checkbox.indeterminate).toBe(true);
    expect(bl1Checkbox.getAttribute('aria-checked')).toBe('mixed');
    // Estimate drops by 107 DT -> 952 + 1 stamp = 953,000 DT
    expect(screen.getByTestId('summary-final-ttc').textContent).toContain('953,000 DT');
  });

  it('persists custom partial quantity and selection state across collapse and re-expand', () => {
    render(<SelectorTestHarness />);

    const qty101 = screen.getByLabelText(
      'Quantité à facturer pour BOIS-19 ligne 101'
    ) as HTMLInputElement;
    fireEvent.change(qty101, { target: { value: '3.5' } });

    // 3.5*100 = 350 HT + 66.500 TVA = 416.500 TTC; + line 103 (107.000) + 1.000 stamp = 524.500 DT
    expect(screen.getByTestId('summary-final-ttc').textContent).toContain('524,500 DT');

    // Collapse BL 1
    fireEvent.click(screen.getByLabelText('Replier BL-2026-0001'));
    expect(screen.queryByTestId('bl-lines-1')).toBeNull();
    // Estimate remains identical while collapsed!
    expect(screen.getByTestId('summary-final-ttc').textContent).toContain('524,500 DT');

    // Re-expand BL 1 -> custom qty 3.5 is preserved
    fireEvent.click(screen.getByLabelText('Déplier BL-2026-0001'));
    const restoredInput = screen.getByLabelText(
      'Quantité à facturer pour BOIS-19 ligne 101'
    ) as HTMLInputElement;
    expect(restoredInput.value).toBe('3.5');
  });

  it('reducing quantity to 0 unchecks the line and updates parent to indeterminate', () => {
    render(<SelectorTestHarness />);

    const qty101 = screen.getByLabelText(
      'Quantité à facturer pour BOIS-19 ligne 101'
    ) as HTMLInputElement;
    const line101Cb = screen.getByLabelText('Sélectionner BOIS-19 ligne 101') as HTMLInputElement;
    const bl1Checkbox = screen.getByLabelText('Sélectionner le BL BL-2026-0001') as HTMLInputElement;

    fireEvent.change(qty101, { target: { value: '0' } });

    expect(line101Cb.checked).toBe(false);
    expect(bl1Checkbox.indeterminate).toBe(true);
    // Remaining selected: line 103 (107) + 1 stamp = 108,000 DT
    expect(screen.getByTestId('summary-final-ttc').textContent).toContain('108,000 DT');
  });

  it('flags inline validation errors for over-remaining, negative, and fractional-on-integer-unit quantities', () => {
    render(<SelectorTestHarness />);

    const qty101 = screen.getByLabelText(
      'Quantité à facturer pour BOIS-19 ligne 101'
    ) as HTMLInputElement;
    const qty103 = screen.getByLabelText(
      'Quantité à facturer pour PAN-U ligne 103'
    ) as HTMLInputElement;

    // Exceeds remaining (8)
    fireEvent.change(qty101, { target: { value: '9' } });
    expect(screen.getByTestId('validation-flag').textContent).toBe('true');
    expect(screen.getByText(/Max disponible/i)).toBeTruthy();

    // Restore valid 101, enter decimal on integer unit 'U' for 103
    fireEvent.change(qty101, { target: { value: '4' } });
    fireEvent.change(qty103, { target: { value: '1.5' } });
    expect(screen.getByTestId('validation-flag').textContent).toBe('true');
    expect(screen.getByText(/Quantité entière requise/i)).toBeTruthy();

    // Negative quantity
    fireEvent.change(qty103, { target: { value: '-1' } });
    expect(screen.getByText(/ne peut pas être négative/i)).toBeTruthy();
  });

  it('displays 3-level totals clearly distinguishing Original BLs, Remaining Eligible, and Selected Estimate', () => {
    render(<SelectorTestHarness />);

    expect(screen.getByTestId('summary-original-ttc').textContent).toContain('1\u202f785,000 DT');
    expect(screen.getByTestId('summary-remaining-ttc').textContent).toContain('1\u202f071,000 DT');
    expect(screen.getByTestId('summary-selected-ttc').textContent).toContain('1\u202f060,000 DT');
    expect(screen.getByText('TVA 7% :')).toBeTruthy();
    expect(screen.getByText('TVA 19% :')).toBeTruthy();
    expect(screen.queryByText(/Estimation serveur/i)).toBeNull();
  });
});
