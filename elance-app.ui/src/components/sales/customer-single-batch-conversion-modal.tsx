'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, Search, AlertTriangle } from 'lucide-react';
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
import { CustomerSolvencyBadge } from '@/components/customers/customer-solvency-badge';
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

interface CustomerSingleBatchConversionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const getStartOfMonthString = (d: Date = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
};

const getEndOfMonthString = (d: Date = new Date()) => {
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const monthStr = String(month).padStart(2, '0');
  return `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
};

export function CustomerSingleBatchConversionModal({
  isOpen,
  onClose,
  onSuccess,
}: CustomerSingleBatchConversionModalProps) {
  if (!isOpen) return null;
  return <CustomerSingleBatchConversionModalContent onClose={onClose} onSuccess={onSuccess} />;
}

function CustomerSingleBatchConversionModalContent({
  onClose,
  onSuccess,
}: Omit<CustomerSingleBatchConversionModalProps, 'isOpen'>) {
  const { user } = useAuthStore();
  const { data: customers } = useCustomers('Customer');
  const { data: sites } = useSites();
  const { data: stampTaxesData } = useAppVariables('Taxe');
  const { data: workflowVars = [] } = useAppVariables('Workflow');

  const isRSBlockingEnabled = workflowVars.some(
    (v) => v.name === 'InvoiceWithoutRSBlocking' && v.isactive
  );

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [startDate, setStartDate] = useState<string>(() => getStartOfMonthString());
  const [endDate, setEndDate] = useState<string>(() => getEndOfMonthString());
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

  const filterKey = `${selectedCustomerId}|${startDate}|${endDate}`;

  const {
    data: invoiceableBls = [],
    isLoading: loadingBls,
    isError: isLoadError,
    refetch: refetchBls,
  } = useQuery({
    queryKey: ['invoiceable-bls', 'customer', selectedCustomerId, startDate, endDate],
    queryFn: () =>
      documentService.getInvoiceableBls({
        mode: 'customer',
        customerId: parseInt(selectedCustomerId, 10),
        startDate,
        endDate,
      }),
    enabled: Boolean(selectedCustomerId && startDate && endDate),
    staleTime: 0,
  });

  const [selectionState, setSelectionState] = useState<{
    key: string;
    overrides: Record<number, LineSelectionEntry>;
  }>({ key: '', overrides: {} });

  const [expandedState, setExpandedState] = useState<{
    key: string;
    ids: Set<number> | null;
  }>({ key: '', ids: null });

  const defaultSelection = useMemo(
    () => buildDefaultBlSelection(invoiceableBls),
    [invoiceableBls]
  );

  const selection = useMemo<Record<number, LineSelectionEntry>>(() => {
    if (selectionState.key !== filterKey) return defaultSelection;
    return { ...defaultSelection, ...selectionState.overrides };
  }, [filterKey, defaultSelection, selectionState]);

  const handleSelectionChange = useCallback<
    React.Dispatch<React.SetStateAction<Record<number, LineSelectionEntry>>>
  >(
    (updater) => {
      setSelectionState((prev) => {
        const base =
          prev.key === filterKey
            ? { ...defaultSelection, ...prev.overrides }
            : defaultSelection;
        const next = typeof updater === 'function' ? updater(base) : updater;
        return { key: filterKey, overrides: next };
      });
    },
    [filterKey, defaultSelection]
  );

  const expandedBlIds = useMemo<Set<number>>(() => {
    if (expandedState.key === filterKey && expandedState.ids !== null) {
      return expandedState.ids;
    }
    return invoiceableBls.length === 1 ? new Set([invoiceableBls[0].id]) : new Set();
  }, [filterKey, expandedState, invoiceableBls]);

  const handleToggleExpand = useCallback(
    (blId: number) => {
      setExpandedState((prev) => {
        const current =
          prev.key === filterKey && prev.ids !== null
            ? prev.ids
            : invoiceableBls.length === 1
              ? new Set([invoiceableBls[0].id])
              : new Set<number>();
        const next = new Set(current);
        if (next.has(blId)) next.delete(blId);
        else next.add(blId);
        return { key: filterKey, ids: next };
      });
    },
    [filterKey, invoiceableBls]
  );

  const handleExpandAll = useCallback(() => {
    setExpandedState({ key: filterKey, ids: new Set(invoiceableBls.map((b) => b.id)) });
  }, [filterKey, invoiceableBls]);

  const handleCollapseAll = useCallback(() => {
    setExpandedState({ key: filterKey, ids: new Set() });
  }, [filterKey]);

  const filteredCustomers = (customers || []).filter((cust) => {
    const name = getCustomerDisplayName(cust).toLowerCase();
    const query = customerSearchQuery.toLowerCase();
    return name.includes(query);
  });

  const activeStamp = stampTaxes.find((t) => t.id === parseInt(stampTaxId, 10));
  const stampAmount = activeStamp ? parseFloat(activeStamp.value || '0') : 0;

  const estimate = useMemo(
    () => computeHierarchicalEstimate(invoiceableBls, selection, 0, stampAmount),
    [invoiceableBls, selection, stampAmount]
  );

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) {
      toast.warning('Veuillez sélectionner un client.');
      return;
    }

    if (invoicesWithoutRSCount > 0 && isRSBlockingEnabled) {
      toast.error(
        `Facturation pour ce client impossible : Ce client possède ${invoicesWithoutRSCount} ancienne(s) facture(s) sans Retenue à la Source (RS). (Mode Bloquant actif)`
      );
      return;
    }

    if (estimate.selectedLineCount === 0) {
      toast.warning('Veuillez sélectionner au moins une ligne facturable.');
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
          description || `Facturation client des BLs: ${selectedDocNumbers.join(', ')}`,
        currency: 'TND',
        exchangeRate: 1.0,
        taxeId: stampTaxId ? parseInt(stampTaxId, 10) : null,
        taxe: activeStamp ? ({ id: activeStamp.id } as Document['taxe']) : undefined,
        holdingTaxId: null,
        withholdingtax: false,
        isservice: false,
        updatedbyid: parseInt(user?.id || '0', 10),
      };

      const payload: GenerateInvoicePayload = {
        invoiceDoc,
        docChildrenIds: estimate.selectedBlIds,
        selectedLines: estimate.selectedPayloadLines,
        groupedDiscountPercent: 0,
        allowCrossCustomer: false,
      };

      await documentService.createInvoice(payload);
      toast.success('Facture client générée avec succès.');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const error = err as {
        response?: { status?: number; data?: { code?: string; message?: string } | string };
      };
      console.error('Failed to create customer batch invoice:', err);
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
        setSelectionState({ key: '', overrides: {} });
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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/40 backdrop-blur-xs"
        />

        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="relative w-full max-w-6xl bg-white rounded-xl shadow-2xl overflow-hidden border border-sand-100 z-10 flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="px-6 py-5 bg-white border-b border-sand-100 flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-[10px] font-bold tracking-widest uppercase text-corp-blue-600">
                Facturation pour un Client
              </span>
              <h2 className="text-xl text-corp-blue-950 font-bold">
                Générer Facture Client (Regroupement par Marchandises)
              </h2>
            </div>
            <Button
              type="button"
              onClick={onClose}
              variant="ghost"
              size="icon"
              aria-label="Fermer"
              className="text-sand-400 hover:bg-sand-100 hover:text-corp-blue-950 rounded-full"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#fcfbfa]">
            <div className="lg:col-span-8 space-y-5">
              <div className="space-y-1.5 relative">
                <label className="text-xs font-bold text-sand-500 uppercase tracking-wider block">
                  Client à facturer
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sand-400 pointer-events-none" />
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
                    placeholder="Rechercher et sélectionner le client..."
                    className="pl-9 pr-8 h-10 rounded-xl border-sand-200 focus:ring-corp-blue-800 bg-white text-xs font-medium text-sand-800"
                  />
                  {(selectedCustomerId || customerSearchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId('');
                        setCustomerSearchQuery('');
                        setIsCustomerDropdownOpen(false);
                      }}
                      className="absolute rounded-full right-3 top-1/2 -translate-y-1/2 p-1 text-sand-400 hover:text-red-500 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {selectedCustomerId && (
                  <div className="pt-1 animate-in fade-in slide-in-from-top-1 duration-200">
                    <CustomerSolvencyBadge
                      customerId={parseInt(selectedCustomerId, 10)}
                      creditLimit={
                        customers?.find((c) => c.id.toString() === selectedCustomerId)
                          ?.maximumsalesbar
                      }
                    />
                  </div>
                )}

                {invoicesWithoutRSCount > 0 && (
                  <div
                    className={cn(
                      'mt-2 p-2.5 rounded-xl border flex items-start gap-2 text-xs font-semibold',
                      isRSBlockingEnabled
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    )}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Ce client possède {invoicesWithoutRSCount} ancienne(s) facture(s) sans RS.
                      {isRSBlockingEnabled ? ' (Mode bloquant actif)' : ''}
                    </span>
                  </div>
                )}

                {isCustomerDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setIsCustomerDropdownOpen(false)}
                    />
                    <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto z-20 rounded-xl border border-sand-200 bg-white shadow-lg p-1.5 space-y-0.5 animate-in fade-in slide-in-from-top-1 duration-200">
                      {filteredCustomers.map((cust) => {
                        const fullName = getCustomerDisplayName(cust);
                        const isSelected = selectedCustomerId === cust.id.toString();
                        return (
                          <button
                            key={cust.id}
                            type="button"
                            className={cn(
                              'w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-all flex items-center justify-between',
                              isSelected
                                ? 'bg-corp-blue-800 text-white'
                                : 'text-sand-800 hover:bg-sand-50'
                            )}
                            onClick={() => {
                              setSelectedCustomerId(cust.id.toString());
                              setCustomerSearchQuery(fullName);
                              setIsCustomerDropdownOpen(false);
                            }}
                          >
                            <span>{fullName}</span>
                            {cust.phonenumberone && (
                              <span
                                className={cn(
                                  'text-[10px]',
                                  isSelected ? 'text-corp-blue-200' : 'text-sand-400'
                                )}
                              >
                                {cust.phonenumberone}
                              </span>
                            )}
                          </button>
                        );
                      })}
                      {filteredCustomers.length === 0 && (
                        <div className="text-center py-4 text-xs text-sand-400 italic">
                          Aucun client trouvé
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-sand-500 uppercase tracking-wider block">
                    Date de début
                  </label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-10 rounded-xl border-sand-200 focus:ring-corp-blue-800 bg-white text-xs font-medium text-sand-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-sand-500 uppercase tracking-wider block">
                    Date de fin
                  </label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-10 rounded-xl border-sand-200 focus:ring-corp-blue-800 bg-white text-xs font-medium text-sand-800"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-bold text-sm text-corp-blue-950">
                  Bons de livraison et marchandises éligibles
                </h3>

                {!selectedCustomerId ? (
                  <div className="border border-sand-200/80 rounded-2xl bg-white py-16 text-center text-xs text-sand-400 italic">
                    Veuillez sélectionner un client pour afficher ses bons de livraison et leurs marchandises.
                  </div>
                ) : (
                  <HierarchicalBlInvoiceSelector
                    bls={invoiceableBls}
                    loading={loadingBls}
                    error={
                      isLoadError
                        ? 'Erreur lors du chargement des bons de livraison facturables.'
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
                    showCustomerColumn={false}
                    emptyMessage="Aucun bon de livraison non-facturé pour ce client dans la période sélectionnée."
                  />
                )}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-5 lg:border-l lg:border-sand-100 lg:pl-6">
              <h3 className="font-bold text-base text-corp-blue-950 border-b border-sand-100 pb-1.5">
                Paramètres de la Facture
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-sand-500 uppercase tracking-wider">
                  Dépôt de facturation
                </label>
                <Select
                  value={selectedSiteId}
                  onValueChange={(val) => setSelectedSiteIdOverride(val || '')}
                >
                  <SelectTrigger className="border-sand-200 rounded-xl bg-white text-xs w-full">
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
                <label className="text-xs font-bold text-sand-500 uppercase tracking-wider">
                  Timbre Fiscal
                </label>
                <Select
                  value={stampTaxId}
                  onValueChange={(val) => setStampTaxIdOverride(val || '')}
                >
                  <SelectTrigger className="border-sand-200 rounded-xl bg-white text-xs w-full">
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
                <label className="text-xs font-bold text-sand-500 uppercase tracking-wider block">
                  Observations
                </label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="border-sand-200 rounded-xl text-xs bg-white"
                  placeholder="Observations imprimées sur la facture"
                />
              </div>

              <HierarchicalInvoiceSummaryCard estimate={estimate} />
            </div>
          </div>

          {/* Action buttons footer */}
          <div className="px-6 py-4 bg-sand-50 border-t border-sand-100 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="border-sand-300 text-sand-700 hover:bg-sand-100 text-xs"
            >
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit}
              onClick={handleConvert}
              className="bg-corp-blue-950 hover:bg-corp-blue-900 text-white shadow-md min-w-[180px] text-xs font-bold"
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
