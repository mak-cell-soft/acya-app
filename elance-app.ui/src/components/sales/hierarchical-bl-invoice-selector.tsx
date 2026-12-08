'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  Loader2,
  Package,
  RefreshCw,
  Truck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { InvoiceableBl, InvoiceableBlLine, LineType } from '@/types/document';
import {
  formatMillimes,
  formatQuantityInput,
  formatScaledQuantity,
  HierarchicalInvoiceEstimate,
  LineSelectionEntry,
  parseDecimalToScaled,
} from '@/lib/invoice-math';

const ZERO = BigInt(0);

interface IndeterminateCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (checked: boolean) => void;
}

function IndeterminateCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  ariaLabel,
  onChange,
}: IndeterminateCheckboxProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = indeterminate;
    }
  }, [indeterminate]);

  return (
    <input
      ref={inputRef}
      type="checkbox"
      aria-label={ariaLabel}
      aria-checked={indeterminate ? 'mixed' : checked}
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className={cn(
        'h-4 w-4 rounded border-sand-300 text-corp-blue-700 accent-corp-blue-700 focus:ring-corp-blue-600 transition-colors',
        disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
      )}
    />
  );
}

export interface HierarchicalBlInvoiceSelectorProps {
  bls: InvoiceableBl[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  selection: Record<number, LineSelectionEntry>;
  onSelectionChange: React.Dispatch<React.SetStateAction<Record<number, LineSelectionEntry>>>;
  expandedBlIds: Set<number>;
  onToggleExpand: (blId: number) => void;
  onExpandAll?: () => void;
  onCollapseAll?: () => void;
  estimate: HierarchicalInvoiceEstimate;
  emptyMessage?: string;
  showCustomerColumn?: boolean;
}

export function HierarchicalBlInvoiceSelector({
  bls,
  loading,
  error,
  onRetry,
  selection,
  onSelectionChange,
  expandedBlIds,
  onToggleExpand,
  onExpandAll,
  onCollapseAll,
  estimate,
  emptyMessage = 'Aucun bon de livraison éligible trouvé.',
  showCustomerColumn = true,
}: HierarchicalBlInvoiceSelectorProps) {
  const allEligibleLines = React.useMemo(
    () => bls.flatMap((bl) => bl.lines.filter((l) => l.is_selectable)),
    [bls]
  );

  const allEligibleSelected =
    allEligibleLines.length > 0 &&
    allEligibleLines.every((l) => selection[l.document_merchandise_id]?.selected);

  const handleToggleAllGlobal = () => {
    const nextChecked = !allEligibleSelected;
    onSelectionChange((prev) => {
      const next = { ...prev };
      for (const line of allEligibleLines) {
        const currentQty = prev[line.document_merchandise_id]?.quantityInput;
        const parsed = parseDecimalToScaled(currentQty ?? '', 4);
        const restoredQty =
          nextChecked && (parsed === null || parsed <= ZERO)
            ? formatQuantityInput(line.remaining_quantity, line.unit)
            : (currentQty ?? formatQuantityInput(line.remaining_quantity, line.unit));

        next[line.document_merchandise_id] = {
          selected: nextChecked,
          quantityInput: restoredQty,
        };
      }
      return next;
    });
  };

  const handleToggleBl = (bl: InvoiceableBl, checked: boolean) => {
    const eligible = bl.lines.filter((l) => l.is_selectable);
    if (eligible.length === 0) return;

    onSelectionChange((prev) => {
      const next = { ...prev };
      for (const line of eligible) {
        const currentQty = prev[line.document_merchandise_id]?.quantityInput;
        const parsed = parseDecimalToScaled(currentQty ?? '', 4);
        const restoredQty =
          checked && (parsed === null || parsed <= ZERO)
            ? formatQuantityInput(line.remaining_quantity, line.unit)
            : (currentQty ?? formatQuantityInput(line.remaining_quantity, line.unit));

        next[line.document_merchandise_id] = {
          selected: checked,
          quantityInput: restoredQty,
        };
      }
      return next;
    });
  };

  const handleToggleLine = (line: InvoiceableBlLine, checked: boolean) => {
    if (!line.is_selectable) return;
    onSelectionChange((prev) => {
      const current = prev[line.document_merchandise_id];
      const parsed = parseDecimalToScaled(current?.quantityInput ?? '', 4);
      const nextQty =
        checked && (parsed === null || parsed <= ZERO)
          ? formatQuantityInput(line.remaining_quantity, line.unit)
          : (current?.quantityInput ?? formatQuantityInput(line.remaining_quantity, line.unit));

      return {
        ...prev,
        [line.document_merchandise_id]: {
          selected: checked,
          quantityInput: nextQty,
        },
      };
    });
  };

  const handleQuantityChange = (line: InvoiceableBlLine, rawValue: string) => {
    if (!line.is_selectable) return;
    const trimmed = rawValue.trim().replace(',', '.');
    const parsed = parseDecimalToScaled(trimmed, 4);

    // Reducing quantity to exact 0 cleanly deselects the line; positive value selects it.
    const nextSelected =
      trimmed === '0' || (parsed !== null && parsed === ZERO) ? false : true;

    onSelectionChange((prev) => ({
      ...prev,
      [line.document_merchandise_id]: {
        selected: nextSelected,
        quantityInput: rawValue,
      },
    }));
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-2.5 border border-sand-200/80 rounded-2xl bg-white">
        <Loader2 className="w-6 h-6 animate-spin text-corp-blue-600" />
        <p className="text-xs text-sand-500 font-medium">
          Chargement des bons de livraison et de l&apos;éligibilité des marchandises...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center py-12 px-6 space-y-3 border border-rose-200 rounded-2xl bg-rose-50/40 text-center"
      >
        <AlertTriangle className="w-6 h-6 text-rose-600" />
        <p className="text-xs font-semibold text-rose-800">{error}</p>
        {onRetry && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetry}
            className="h-8 rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 gap-1.5 text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Réessayer
          </Button>
        )}
      </div>
    );
  }

  if (bls.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-14 px-6 space-y-2 border border-sand-200/80 rounded-2xl bg-white text-center">
        <Package className="w-7 h-7 text-sand-300" />
        <p className="text-xs font-medium text-sand-500">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="hierarchical-bl-selector">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-sm text-corp-blue-950">
            Bons de livraison &amp; lignes de marchandises
          </h3>
          <Badge
            variant="outline"
            className="text-[10px] font-bold bg-corp-blue-50 text-corp-blue-800 border-corp-blue-100 tabular-nums"
          >
            {bls.length} BL
          </Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {bls.length > 1 && onExpandAll && onCollapseAll && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={expandedBlIds.size === bls.length ? onCollapseAll : onExpandAll}
              className="h-7 px-2.5 text-[11px] font-semibold text-sand-600 hover:text-corp-blue-900"
            >
              {expandedBlIds.size === bls.length ? 'Tout replier' : 'Tout déplier'}
            </Button>
          )}
          {allEligibleLines.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleToggleAllGlobal}
              className="h-7 px-2.5 text-[11px] font-bold text-corp-blue-700 hover:bg-corp-blue-50"
            >
              {allEligibleSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
            </Button>
          )}
        </div>
      </div>

      {/* Hierarchical BL list */}
      <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
        {bls.map((bl) => {
          const eligibleLines = bl.lines.filter((l) => l.is_selectable);
          const selectedEligibleCount = eligibleLines.filter(
            (l) => selection[l.document_merchandise_id]?.selected
          ).length;

          const isDisabled = eligibleLines.length === 0;
          const isChecked = !isDisabled && selectedEligibleCount === eligibleLines.length;
          const isIndeterminate =
            !isDisabled && selectedEligibleCount > 0 && selectedEligibleCount < eligibleLines.length;
          const isExpanded = expandedBlIds.has(bl.id);

          const nonInvoicibleCount = bl.lines.filter(
            (l) => l.eligibility_status === 'NON_INVOICIBLE'
          ).length;

          const originalTtcScaled = parseDecimalToScaled(bl.original_total_ttc, 3) ?? ZERO;
          const eligibleTtcScaled = parseDecimalToScaled(bl.remaining_invoiceable_ttc, 3) ?? ZERO;

          return (
            <div
              key={bl.id}
              data-testid={`bl-row-${bl.id}`}
              className={cn(
                'rounded-2xl border bg-white shadow-2xs overflow-hidden transition-colors',
                isDisabled
                  ? 'border-amber-200/80 bg-amber-50/20'
                  : isChecked || isIndeterminate
                    ? 'border-corp-blue-200'
                    : 'border-sand-200/80'
              )}
            >
              {/* Parent BL Header Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 bg-sand-50/40 hover:bg-sand-50/80 transition-colors">
                <div className="flex items-center gap-2.5 min-w-0">
                  <IndeterminateCheckbox
                    checked={isChecked}
                    indeterminate={isIndeterminate}
                    disabled={isDisabled}
                    ariaLabel={`Sélectionner le BL ${bl.docnumber}`}
                    onChange={(checked) => handleToggleBl(bl, checked)}
                  />

                  <button
                    type="button"
                    aria-label={isExpanded ? `Replier ${bl.docnumber}` : `Déplier ${bl.docnumber}`}
                    aria-expanded={isExpanded}
                    onClick={() => onToggleExpand(bl.id)}
                    className="p-1 rounded-lg text-sand-500 hover:text-corp-blue-900 hover:bg-white transition-colors"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-corp-blue-950">
                        {bl.docnumber}
                      </span>
                      {showCustomerColumn && (
                        <span className="text-xs font-semibold text-sand-700 truncate max-w-[180px]">
                          {bl.counterpart_name}
                        </span>
                      )}
                      {bl.creationdate && (
                        <span className="text-[11px] text-sand-500">
                          {new Date(bl.creationdate).toLocaleDateString('fr-FR')}
                        </span>
                      )}
                      <Badge
                        variant="outline"
                        className="text-[10px] font-semibold bg-white border-sand-200 text-sand-600 tabular-nums"
                      >
                        {bl.eligible_line_count}/{bl.total_line_count} ligne(s) facturable(s)
                      </Badge>
                      {nonInvoicibleCount > 0 && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 gap-1"
                        >
                          <Ban className="w-2.5 h-2.5" />
                          {nonInvoicibleCount} non facturable(s)
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-right font-mono tabular-nums ml-auto">
                  <div>
                    <p className="text-[9px] font-sans font-bold uppercase tracking-wider text-sand-400">
                      Original BL
                    </p>
                    <p className="text-[11px] font-semibold text-sand-600">
                      {formatMillimes(originalTtcScaled)} DT
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-sans font-bold uppercase tracking-wider text-corp-blue-500">
                      Facturable restant
                    </p>
                    <p
                      className={cn(
                        'text-xs font-bold',
                        isDisabled ? 'text-amber-700' : 'text-corp-blue-900'
                      )}
                    >
                      {formatMillimes(eligibleTtcScaled)} DT
                    </p>
                  </div>
                </div>
              </div>

              {/* Expanded Child Merchandise Table */}
              {isExpanded && (
                <div
                  data-testid={`bl-lines-${bl.id}`}
                  className="border-t border-sand-100 overflow-x-auto bg-white"
                >
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-corp-blue-50/30 border-b border-sand-100 text-[10px] font-bold uppercase tracking-wider text-sand-500">
                        <th className="w-9 px-3 py-2 text-center">Sél.</th>
                        <th className="px-2.5 py-2">Article &amp; Désignation</th>
                        <th className="px-2 py-2 text-right">Qté BL</th>
                        <th className="px-2 py-2 text-right">Déjà fact.</th>
                        <th className="px-2 py-2 text-right">Restant</th>
                        <th className="px-2 py-2 text-right w-28">Qté à facturer</th>
                        <th className="px-2 py-2 text-right">PU HT</th>
                        <th className="px-2 py-2 text-right">TVA</th>
                        <th className="px-2.5 py-2 text-right">Montant TTC</th>
                        <th className="px-2.5 py-2 text-center">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sand-100">
                      {bl.lines.map((line) => {
                        const entry = selection[line.document_merchandise_id] ?? {
                          selected: false,
                          quantityInput: '0',
                        };
                        const lineError = estimate.lineErrors[line.document_merchandise_id];
                        const lineEst = estimate.lineEstimates[line.document_merchandise_id];
                        const displayTtcMillimes =
                          line.is_selectable && entry.selected && lineEst
                            ? lineEst.ttcMillimes
                            : (parseDecimalToScaled(line.remaining_ttc, 3) ?? ZERO);

                        const origQtyScaled = parseDecimalToScaled(line.original_quantity, 4) ?? ZERO;
                        const invQtyScaled = parseDecimalToScaled(line.quantity_invoiced, 4) ?? ZERO;
                        const remQtyScaled = parseDecimalToScaled(line.remaining_quantity, 4) ?? ZERO;
                        const puHtMillimes = parseDecimalToScaled(line.unit_price_ht, 3) ?? ZERO;

                        return (
                          <tr
                            key={line.document_merchandise_id}
                            data-testid={`bl-line-${line.document_merchandise_id}`}
                            className={cn(
                              'transition-colors',
                              !line.is_selectable
                                ? 'bg-sand-50/60 text-sand-400'
                                : entry.selected
                                  ? 'bg-corp-blue-50/15'
                                  : 'hover:bg-sand-50/40'
                            )}
                          >
                            <td className="px-3 py-2 text-center">
                              <IndeterminateCheckbox
                                checked={line.is_selectable && entry.selected}
                                disabled={!line.is_selectable}
                                ariaLabel={`Sélectionner ${line.article_reference} ligne ${line.document_merchandise_id}`}
                                onChange={(checked) => handleToggleLine(line, checked)}
                              />
                            </td>

                            <td className="px-2.5 py-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {line.line_type === LineType.TransportFee ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-sky-800">
                                    <Truck className="w-3 h-3" />
                                    {line.article_reference}
                                  </span>
                                ) : (
                                  <span
                                    className={cn(
                                      'font-bold',
                                      line.is_selectable ? 'text-corp-blue-950' : 'text-sand-500'
                                    )}
                                  >
                                    {line.article_reference}
                                  </span>
                                )}
                                {line.package_reference && (
                                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sand-100 text-sand-600">
                                    {line.package_reference}
                                  </span>
                                )}
                                {line.category_name && (
                                  <span className="text-[10px] text-sand-400">
                                    · {line.category_name}
                                  </span>
                                )}
                              </div>
                              {line.description && (
                                <p className="text-[10px] text-sand-500 line-clamp-1 mt-0.5">
                                  {line.description}
                                </p>
                              )}
                            </td>

                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {formatScaledQuantity(origQtyScaled)}
                              {line.unit ? (
                                <span className="ml-0.5 text-[10px] text-sand-400">{line.unit}</span>
                              ) : null}
                            </td>

                            <td className="px-2 py-2 text-right font-mono tabular-nums text-sand-500">
                              {formatScaledQuantity(invQtyScaled)}
                            </td>

                            <td className="px-2 py-2 text-right font-mono font-bold tabular-nums text-corp-blue-900">
                              {formatScaledQuantity(remQtyScaled)}
                            </td>

                            <td className="px-2 py-2 text-right">
                              {line.is_selectable ? (
                                <div className="space-y-0.5">
                                  <Input
                                    type="text"
                                    inputMode="decimal"
                                    aria-label={`Quantité à facturer pour ${line.article_reference} ligne ${line.document_merchandise_id}`}
                                    value={entry.quantityInput}
                                    onChange={(e) => handleQuantityChange(line, e.target.value)}
                                    className={cn(
                                      'h-7 px-2 text-right font-mono text-xs rounded-lg tabular-nums',
                                      lineError
                                        ? 'border-rose-500 bg-rose-50/40 focus-visible:ring-rose-500/20'
                                        : 'border-sand-200 bg-white'
                                    )}
                                  />
                                  {lineError && (
                                    <p
                                      role="alert"
                                      className="text-[10px] font-semibold text-rose-600 text-right leading-tight"
                                    >
                                      {lineError}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="font-mono text-sand-400">—</span>
                              )}
                            </td>

                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {formatMillimes(puHtMillimes)}
                            </td>

                            <td className="px-2 py-2 text-right font-mono tabular-nums">
                              {line.tva_rate}%
                            </td>

                            <td className="px-2.5 py-2 text-right font-mono font-bold tabular-nums">
                              {line.is_selectable ? (
                                <span className={entry.selected ? 'text-corp-blue-900' : 'text-sand-400'}>
                                  {formatMillimes(displayTtcMillimes)} DT
                                </span>
                              ) : (
                                <span className="text-sand-400 line-through">0,000 DT</span>
                              )}
                            </td>

                            <td className="px-2.5 py-2 text-center">
                              {line.eligibility_status === 'NON_INVOICIBLE' ? (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap"
                                >
                                  Non facturable
                                </Badge>
                              ) : line.eligibility_status === 'FULLY_INVOICED' ? (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap"
                                  title={
                                    line.invoiced_by_doc_numbers.length > 0
                                      ? `Facturé sur : ${line.invoiced_by_doc_numbers.join(', ')}`
                                      : 'Ligne entièrement facturée'
                                  }
                                >
                                  Déjà facturé
                                  {line.invoiced_by_doc_numbers.length > 0
                                    ? ` (${line.invoiced_by_doc_numbers[0]})`
                                    : ''}
                                </Badge>
                              ) : line.eligibility_status === 'DELETED_MERCHANDISE' ? (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap"
                                >
                                  Supprimé
                                </Badge>
                              ) : line.line_type === LineType.TransportFee ? (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 whitespace-nowrap"
                                >
                                  Transport (19%)
                                </Badge>
                              ) : (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap gap-1"
                                >
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Facturable
                                </Badge>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface HierarchicalInvoiceSummaryCardProps {
  estimate: HierarchicalInvoiceEstimate;
  groupedDiscountPercent?: number;
}

export function HierarchicalInvoiceSummaryCard({
  estimate,
  groupedDiscountPercent = 0,
}: HierarchicalInvoiceSummaryCardProps) {
  return (
    <Card
      data-testid="hierarchical-invoice-summary"
      className="rounded-2xl border-sand-200 shadow-2xs bg-white p-4 space-y-3 text-xs"
    >
      <div className="flex items-center justify-between border-b border-sand-100 pb-2">
        <h4 className="font-bold text-sm text-corp-blue-950">Synthèse Estimée de la Facture</h4>
        <Badge
          variant="outline"
          className="text-[10px] font-semibold bg-corp-blue-50 text-corp-blue-700 border-corp-blue-100"
        >
          Estimation serveur
        </Badge>
      </div>

      {/* Clear 3-level financial comparison */}
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-sand-50/70 p-2.5 border border-sand-100 text-center font-mono tabular-nums">
        <div>
          <p className="font-sans text-[9px] font-bold uppercase tracking-wider text-sand-400">
            Original BLs
          </p>
          <p className="text-[11px] font-semibold text-sand-600 mt-0.5" data-testid="summary-original-ttc">
            {formatMillimes(estimate.originalSelectedBlsTtcMillimes)} DT
          </p>
        </div>
        <div>
          <p className="font-sans text-[9px] font-bold uppercase tracking-wider text-sand-500">
            Facturable restant
          </p>
          <p className="text-[11px] font-bold text-sand-800 mt-0.5" data-testid="summary-remaining-ttc">
            {formatMillimes(estimate.remainingInvoiceableBlsTtcMillimes)} DT
          </p>
        </div>
        <div>
          <p className="font-sans text-[9px] font-bold uppercase tracking-wider text-corp-blue-600">
            Sélectionné TTC
          </p>
          <p className="text-[11px] font-extrabold text-corp-blue-900 mt-0.5" data-testid="summary-selected-ttc">
            {formatMillimes(estimate.estimatedNetTtcMillimes)} DT
          </p>
        </div>
      </div>

      {/* Selection counters */}
      <div className="flex items-center justify-between text-[11px] text-sand-600 font-medium px-0.5">
        <span data-testid="summary-counts">
          <strong className="text-corp-blue-900 tabular-nums">{estimate.selectedBlCount}</strong> BL ·{' '}
          <strong className="text-corp-blue-900 tabular-nums">{estimate.selectedLineCount}</strong> ligne(s)
        </span>
        <span className="font-mono tabular-nums" data-testid="summary-qty">
          Qté : <strong className="text-corp-blue-900">{formatScaledQuantity(estimate.totalSelectedQuantityScaled)}</strong>
        </span>
      </div>

      {/* Detailed monetary breakdown */}
      <div className="space-y-1.5 font-mono tabular-nums text-sand-600">
        <div className="flex justify-between">
          <span className="font-sans">Sous-total marchandises HT :</span>
          <span>{formatMillimes(estimate.merchandiseSubtotalHtMillimes)} DT</span>
        </div>

        {estimate.transportFeeHtMillimes > ZERO && (
          <div className="flex justify-between text-sky-800">
            <span className="font-sans">Frais de transport HT :</span>
            <span>{formatMillimes(estimate.transportFeeHtMillimes)} DT</span>
          </div>
        )}

        {estimate.totalDiscountMillimes > ZERO && (
          <div className="flex justify-between text-rose-600">
            <span className="font-sans">
              Remises{groupedDiscountPercent > 0 ? ` (incl. ${groupedDiscountPercent}% groupée)` : ''} :
            </span>
            <span>-{formatMillimes(estimate.totalDiscountMillimes)} DT</span>
          </div>
        )}

        <div className="flex justify-between font-bold text-sand-800">
          <span className="font-sans">Total Net HT :</span>
          <span data-testid="summary-net-ht">{formatMillimes(estimate.netHtMillimes)} DT</span>
        </div>

        {estimate.tvaByRate.map((bucket) => (
          <div key={bucket.ratePercent} className="flex justify-between text-[11px] text-sand-500">
            <span className="font-sans">TVA {bucket.ratePercent}% :</span>
            <span>{formatMillimes(bucket.tvaMillimes)} DT</span>
          </div>
        ))}

        <div className="flex justify-between">
          <span className="font-sans">Total TVA :</span>
          <span data-testid="summary-total-tva">{formatMillimes(estimate.totalTvaMillimes)} DT</span>
        </div>

        {estimate.fiscalStampMillimes > ZERO && (
          <div className="flex justify-between text-sand-700">
            <span className="font-sans">Timbre Fiscal :</span>
            <span>+{formatMillimes(estimate.fiscalStampMillimes)} DT</span>
          </div>
        )}

        <Separator className="bg-sand-100 my-1" />

        <div className="flex justify-between items-center text-corp-blue-950 text-sm pt-0.5">
          <span className="font-sans font-bold">Total Estimé TTC :</span>
          <span className="text-base font-bold text-corp-blue-800" data-testid="summary-final-ttc">
            {formatMillimes(estimate.estimatedNetTtcMillimes)} DT
          </span>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-corp-blue-50/50 border border-corp-blue-100/70 px-2.5 py-2 text-[10px] text-corp-blue-800">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-corp-blue-600" />
        <span>
          Les montants définitifs (HT, remises, TVA et TTC) sont recalculés et validés de manière
          autoritaire côté serveur à partir de la base de données.
        </span>
      </div>
    </Card>
  );
}
