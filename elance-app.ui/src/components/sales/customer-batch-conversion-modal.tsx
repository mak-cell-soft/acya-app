'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, TrendingDown, Search, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { documentService } from '@/services/components/document.service';
import { useCustomers } from '@/hooks/use-customers';
import { getCustomerDisplayName } from '@/types/customer';
import { useSites } from '@/hooks/use-enterprise';
import { useAppVariables } from '@/hooks/use-app-variables';
import {
  DocumentTypes,
  DocStatus,
  BillingStatus,
  Document,
  GenerateInvoicePayload,
} from '@/types/document';
import { useAuthStore } from '@/store/use-auth-store';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import {
  buildDefaultBlSelection,
  computeHierarchicalEstimate,
  LineSelectionEntry,
} from '@/lib/invoice-math';
import {
  HierarchicalBlInvoiceSelector,
  HierarchicalInvoiceSummaryCard,
} from '@/components/sales/hierarchical-bl-invoice-selector';

interface CustomerBatchConversionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const getLocalDateString = (d: Date = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export function CustomerBatchConversionModal({
  isOpen,
  onClose,
  onSuccess,
}: CustomerBatchConversionModalProps) {
  if (!isOpen) return null;
  return <CustomerBatchConversionModalContent onClose={onClose} onSuccess={onSuccess} />;
}

function CustomerBatchConversionModalContent({
  onClose,
  onSuccess,
}: Omit<CustomerBatchConversionModalProps, 'isOpen'>) {
  const { user } = useAuthStore();
  const { data: customers } = useCustomers('Customer');
  const { data: sites } = useSites();
  const { data: stampTaxesData } = useAppVariables('Taxe');
  const { data: workflowVars = [] } = useAppVariables('Workflow');

  const isRSBlockingEnabled = workflowVars.some(
    (v) => v.name === 'InvoiceWithoutRSBlocking' && v.isactive
  );

  // Selected target customer (preserves cross-customer daily grouped invoicing)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString());
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [selectedSiteIdOverride, setSelectedSiteIdOverride] = useState<string | null>(null);
  const [stampTaxIdOverride, setStampTaxIdOverride] = useState<string | null>(null);
  const [description, setDescription] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const stampTaxes = useMemo(
    () => stampTaxesData?.filter((v) => !v.isdeleted) || [],
    [stampTaxesData]
  );

  const defaultSiteId = useMemo(() => {
    if (!sites || sites.length === 0) return '';
    const activeSite = sites.find((s) => s.isForsale) || sites[0];
    return activeSite ? activeSite.id.toString() : '';
  }, [sites]);
  const selectedSiteId = selectedSiteIdOverride ?? defaultSiteId;

  const defaultStampTaxId = useMemo(() => {
    if (stampTaxes.length === 0) return '';
    const defaultStamp =
      stampTaxes.find((t) => t.isdefault === true) ||
      stampTaxes.find(
        (t) => parseFloat(t.value || '0') === 1.0 || parseFloat(t.value || '0') === 0.6
      ) ||
      stampTaxes[0];
    return defaultStamp ? defaultStamp.id.toString() : '';
  }, [stampTaxes]);
  const stampTaxId = stampTaxIdOverride ?? defaultStampTaxId;

  const { data: invoicesWithoutRSCount = 0 } = useQuery({
    queryKey: ['customer-invoices-without-rs', selectedCustomerId],
    queryFn: () => documentService.getCustomerInvoicesWithoutRS(parseInt(selectedCustomerId, 10)),
    enabled: Boolean(selectedCustomerId),
  });

  const {
    data: invoiceableBls = [],
    isLoading: loadingBls,
    isError: isLoadError,
    refetch: refetchBls,
  } = useQuery({
    queryKey: ['invoiceable-bls', 'daily', selectedDate],
    queryFn: () =>
      documentService.getInvoiceableBls({
        mode: 'daily',
        date: selectedDate,
      }),
    enabled: Boolean(selectedDate),
    staleTime: 0,
  });

  const [selectionState, setSelectionState] = useState<{
    date: string;
    overrides: Record<number, LineSelectionEntry>;
  }>({ date: '', overrides: {} });

  const [expandedState, setExpandedState] = useState<{
    date: string;
    ids: Set<number> | null;
  }>({ date: '', ids: null });

  const defaultSelection = useMemo(
    () => buildDefaultBlSelection(invoiceableBls),
    [invoiceableBls]
  );

  const selection = useMemo<Record<number, LineSelectionEntry>>(() => {
    if (selectionState.date !== selectedDate) return defaultSelection;
    return { ...defaultSelection, ...selectionState.overrides };
  }, [selectedDate, defaultSelection, selectionState]);

  const handleSelectionChange = useCallback<
    React.Dispatch<React.SetStateAction<Record<number, LineSelectionEntry>>>
  >(
    (updater) => {
      setSelectionState((prev) => {
        const base =
          prev.date === selectedDate
            ? { ...defaultSelection, ...prev.overrides }
            : defaultSelection;
        const next = typeof updater === 'function' ? updater(base) : updater;
        return { date: selectedDate, overrides: next };
      });
    },
    [selectedDate, defaultSelection]
  );

  const expandedBlIds = useMemo<Set<number>>(() => {
    if (expandedState.date === selectedDate && expandedState.ids !== null) {
      return expandedState.ids;
    }
    return invoiceableBls.length === 1 ? new Set([invoiceableBls[0].id]) : new Set();
  }, [selectedDate, expandedState, invoiceableBls]);

  const handleToggleExpand = useCallback(
    (blId: number) => {
      setExpandedState((prev) => {
        const current =
          prev.date === selectedDate && prev.ids !== null
            ? prev.ids
            : invoiceableBls.length === 1
              ? new Set([invoiceableBls[0].id])
              : new Set<number>();
        const next = new Set(current);
        if (next.has(blId)) next.delete(blId);
        else next.add(blId);
        return { date: selectedDate, ids: next };
      });
    },
    [selectedDate, invoiceableBls]
  );

  const handleExpandAll = useCallback(() => {
    setExpandedState({ date: selectedDate, ids: new Set(invoiceableBls.map((b) => b.id)) });
  }, [selectedDate, invoiceableBls]);

  const handleCollapseAll = useCallback(() => {
    setExpandedState({ date: selectedDate, ids: new Set() });
  }, [selectedDate]);

  const filteredCustomers = (customers || []).filter((cust) => {
    const name = getCustomerDisplayName(cust).toLowerCase();
    const query = customerSearchQuery.toLowerCase();
    return name.includes(query);
  });

  const activeStamp = stampTaxes.find((t) => t.id === parseInt(stampTaxId, 10));
  const stampAmount = activeStamp ? parseFloat(activeStamp.value || '0') : 0;

  const estimate = useMemo(
    () => computeHierarchicalEstimate(invoiceableBls, selection, discountPercent, stampAmount),
    [invoiceableBls, selection, discountPercent, stampAmount]
  );

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) {
      toast.warning('Veuillez sélectionner un client destinataire.');
      return;
    }

    if (invoicesWithoutRSCount > 0 && isRSBlockingEnabled) {
      toast.error(
        `Facturation groupée impossible : Ce client possède ${invoicesWithoutRSCount} ancienne(s) facture(s) sans Retenue à la Source (RS). (Mode Bloquant actif)`
      );
      return;
    }

    if (estimate.selectedLineCount === 0) {
      toast.warning('Veuillez sélectionner au moins une ligne de marchandise facturable.');
      return;
    }

    if (estimate.hasValidationErrors) {
      toast.warning('Veuillez corriger les quantités invalides avant de générer la facture.');
      return;
    }

    setSubmitting(true);

    try {
      const selectedCustObj = customers?.find((c) => c.id === parseInt(selectedCustomerId, 10));
      const selectedSiteObj = sites?.find((s) => s.id.toString() === selectedSiteId);
      const selectedDocNumbers = invoiceableBls
        .filter((b) => estimate.selectedBlIds.includes(b.id))
        .map((b) => b.docnumber);

      // Authoritative totals are recalculated on the backend from selectedLines + groupedDiscountPercent + stamp.
      // Q1 note: Silent client-only TTC rounding (isRounded) is omitted so invoice Header == Sum(Lines) + Stamp
      // remains strictly invariant for fiscal/TEJ compliance.
      const invoiceDoc: Partial<Document> & Record<string, unknown> = {
        id: 0,
        type: DocumentTypes.customerInvoice,
        counterpart: selectedCustObj,
        creationdate: new Date().toISOString(),
        sales_site: selectedSiteObj
          ? ({ id: selectedSiteObj.id } as Document['sales_site'])
          : undefined,
        docstatus: DocStatus.Validated,
        billingstatus: BillingStatus.NotBilled,
        description:
          description || `Facturation groupée des BLs: ${selectedDocNumbers.join(', ')}`,
        currency: 'TND',
        exchangeRate: 1.0,
        taxeId: stampTaxId ? parseInt(stampTaxId, 10) : null,
        taxe: activeStamp ? ({ id: activeStamp.id } as Document['taxe']) : undefined,
        holdingTaxId: null,
        withholdingtax: false,
        isservice: true,
        updatedbyid: parseInt(user?.id || '0', 10),
      };

      const payload: GenerateInvoicePayload = {
        invoiceDoc,
        docChildrenIds: estimate.selectedBlIds,
        selectedLines: estimate.selectedPayloadLines,
        groupedDiscountPercent: discountPercent,
        allowCrossCustomer: true,
      };

      await documentService.createInvoice(payload);
      toast.success('Facture groupée générée avec succès.');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const error = err as {
        response?: { status?: number; data?: { code?: string; message?: string } | string };
      };
      console.error('Failed to create batch invoice:', err);
      const status = error.response?.status;
      const data = error.response?.data;
      const code = typeof data === 'object' && data !== null ? data.code : undefined;
      const message =
        typeof data === 'object' && data !== null
          ? data.message
          : typeof data === 'string'
            ? data
            : undefined;

      if (status === 422 && code === 'DAILY_CEILING_EXCEEDED') {
        toast.error('Plafond journalier de facturation dépassé', {
          description:
            message || "L'opération est annulée car elle dépasse le plafond journalier.",
          duration: 7000,
        });
      } else if (status === 409) {
        toast.error('Conflit de facturation', {
          description:
            message ||
            'Une ou plusieurs lignes ont déjà été facturées entre-temps. Liste actualisée.',
          duration: 6000,
        });
        setSelectionState({ date: '', overrides: {} });
        void refetchBls();
      } else {
        toast.error(message || 'Erreur lors de la génération de la facture.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    !submitting &&
    !loadingBls &&
    Boolean(selectedCustomerId) &&
    estimate.selectedLineCount > 0 &&
    !estimate.hasValidationErrors &&
    !(invoicesWithoutRSCount > 0 && isRSBlockingEnabled);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 lg:p-6">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/40 backdrop-blur-xs"
        />

        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.96, opacity: 0 }}
          className="relative w-full max-w-[1360px] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/80 z-10 flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="shrink-0 px-6 py-4 bg-white border-b border-slate-200/80 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-[11px] font-bold tracking-widest uppercase text-corp-blue-600">
                Facturation Groupée
              </span>
              <h2 className="text-lg sm:text-xl text-corp-blue-950 font-bold tracking-tight">
                Générer Facture Groupée de la Journée
              </h2>
            </div>
            <Button
              type="button"
              onClick={onClose}
              variant="ghost"
              size="icon"
              aria-label="Fermer"
              className="text-slate-400 hover:bg-slate-100 hover:text-corp-blue-950 rounded-full"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_370px] gap-6 bg-[#fcfbfa]">
            <div className="min-w-0 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Journée de Facturation
                  </label>
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setDiscountPercent(0);
                    }}
                    className="h-10 rounded-xl border-slate-200 focus:ring-corp-blue-800 bg-white text-xs font-medium text-slate-800"
                  />
                </div>

                <div className="space-y-1.5 relative">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Client Destinataire
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <Input
                      value={customerSearchQuery}
                      onChange={(e) => {
                        setCustomerSearchQuery(e.target.value);
                        setIsCustomerDropdownOpen(true);
                        if (!e.target.value) {
                          setSelectedCustomerId('');
                        }
                      }}
                      onFocus={() => setIsCustomerDropdownOpen(true)}
                      placeholder="Choisir ou rechercher le client à facturer..."
                      className="pl-9 pr-8 h-10 rounded-xl border-slate-200 focus:ring-corp-blue-800 bg-white text-xs font-medium text-slate-800"
                    />
                    {(selectedCustomerId || customerSearchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId('');
                          setCustomerSearchQuery('');
                          setDiscountPercent(0);
                          setIsCustomerDropdownOpen(false);
                        }}
                        className="absolute rounded-full right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-red-500 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {isCustomerDropdownOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsCustomerDropdownOpen(false)}
                      />
                      <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto z-20 rounded-xl border border-slate-200 bg-white shadow-lg p-1.5 space-y-0.5 animate-in fade-in slide-in-from-top-1 duration-200">
                        {filteredCustomers.map((cust) => {
                          const fullName = getCustomerDisplayName(cust);
                          const isSelected = selectedCustomerId === cust.id.toString();
                          return (
                            <button
                              key={cust.id}
                              type="button"
                              className={cn(
                                'w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors flex items-center justify-between',
                                isSelected
                                  ? 'bg-corp-blue-800 text-white'
                                  : 'text-slate-800 hover:bg-slate-50'
                              )}
                              onClick={() => {
                                setSelectedCustomerId(cust.id.toString());
                                setCustomerSearchQuery(fullName);
                                setDiscountPercent(0);
                                setIsCustomerDropdownOpen(false);
                              }}
                            >
                              <span>{fullName}</span>
                              {cust.phonenumberone && (
                                <span
                                  className={cn(
                                    'text-[10px]',
                                    isSelected ? 'text-corp-blue-200' : 'text-slate-400'
                                  )}
                                >
                                  {cust.phonenumberone}
                                </span>
                              )}
                            </button>
                          );
                        })}
                        {filteredCustomers.length === 0 && (
                          <div className="text-center py-4 text-xs text-slate-400 italic">
                            Aucun client trouvé
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {invoicesWithoutRSCount > 0 && (
                <div
                  className={cn(
                    'p-2.5 rounded-xl border flex items-start gap-2 text-xs font-semibold',
                    isRSBlockingEnabled
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  )}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Ce client destinataire possède {invoicesWithoutRSCount} ancienne(s) facture(s) sans RS.
                    {isRSBlockingEnabled ? ' (Mode bloquant actif)' : ''}
                  </span>
                </div>
              )}

              <HierarchicalBlInvoiceSelector
                bls={invoiceableBls}
                loading={loadingBls}
                error={
                  isLoadError
                    ? 'Erreur lors du chargement des bons de livraison de la journée.'
                    : null
                }
                onRetry={() => void refetchBls()}
                selection={selection}
                onSelectionChange={handleSelectionChange}
                expandedBlIds={expandedBlIds}
                onToggleExpand={handleToggleExpand}
                onExpandAll={handleExpandAll}
                onCollapseAll={handleCollapseAll}
                estimate={estimate}
                showCustomerColumn={true}
                emptyMessage="Aucun bon de livraison non-facturé pour cette journée."
              />
            </div>

            <div className="min-w-0 space-y-4 lg:border-l lg:border-slate-200/80 lg:pl-6">
              <h3 className="font-bold text-sm text-corp-blue-950 border-b border-slate-200/80 pb-2 tracking-tight">
                Paramètres de la Facture
              </h3>

              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block font-sans">
                    Dépôt de facturation
                  </label>
                  <Select
                    value={selectedSiteId}
                    onValueChange={(val) => setSelectedSiteIdOverride(val || '')}
                  >
                    <SelectTrigger className="border-slate-200 rounded-xl bg-white text-xs w-full">
                      <SelectValue placeholder="Choisir le dépôt">
                        {selectedSiteId && sites
                          ? (() => {
                              const s = sites.find((site) => site.id.toString() === selectedSiteId);
                              return s ? `${s.gov} - ${s.address}` : undefined;
                            })()
                          : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {sites?.map((s) => (
                        <SelectItem key={s.id} value={s.id.toString()}>
                          {s.gov} - {s.address}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    Timbre Fiscal
                  </label>
                  <Select
                    value={stampTaxId}
                    onValueChange={(val) => setStampTaxIdOverride(val || '')}
                  >
                    <SelectTrigger className="border-slate-200 rounded-xl bg-white text-xs w-full">
                      <SelectValue placeholder="Aucun">
                        {stampTaxId && stampTaxes
                          ? (() => {
                              const t = stampTaxes.find((tax) => tax.id.toString() === stampTaxId);
                              return t
                                ? `${t.name} (${parseFloat(t.value || '0')?.toFixed(3)} DT)`
                                : undefined;
                            })()
                          : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {stampTaxes.map((t) => (
                        <SelectItem key={t.id} value={t.id.toString()}>
                          {t.name} ({parseFloat(t.value || '0')?.toFixed(3)} DT)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block font-sans">
                    Remise groupée (%)
                  </label>
                  <div className="relative font-sans">
                    <TrendingDown className="absolute rounded-full left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={discountPercent || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setDiscountPercent(Number.isNaN(val) ? 0 : Math.min(100, Math.max(0, val)));
                      }}
                      placeholder="0.0%"
                      className="pl-9 text-right font-mono tabular-nums h-10 rounded-xl border-slate-200 focus:ring-corp-blue-800 bg-white text-xs font-medium text-slate-800"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block font-sans">
                    Observations
                  </label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="border-slate-200 rounded-xl text-xs bg-white"
                    placeholder="Observations imprimées sur la facture"
                  />
                </div>
              </div>

              <HierarchicalInvoiceSummaryCard
                estimate={estimate}
                groupedDiscountPercent={discountPercent}
              />
            </div>
          </div>

          {/* Footer */}
          <div className="shrink-0 px-6 py-4 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="border-slate-300 text-slate-700 hover:bg-slate-100 text-xs"
            >
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              onClick={handleConvert}
              className="bg-corp-blue-950 hover:bg-corp-blue-900 text-white shadow-md min-w-[200px] text-xs font-bold active:scale-[0.96] transition-transform"
            >
              {submitting
                ? 'Génération...'
                : `Générer Facture (${estimate.selectedBlCount} BL · ${estimate.selectedLineCount} ligne${estimate.selectedLineCount > 1 ? 's' : ''})`}
            </Button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
