'use client';

/**
 * BLToInvoiceModal — Single BL → Invoice Conversion Modal (Phase C Hierarchical Selection)
 *
 * Fetches authoritative BL line eligibility via GET /Document/invoiceable-bls?mode=single&blId=...
 * and submits explicit merchandise line & quantity allocations to POST /Document/createinvoice.
 */

import React, { useState, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  FileText,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Landmark,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { documentService } from '@/services/components/document.service';
import { useAppVariables } from '@/hooks/use-app-variables';
import {
  DocumentTypes,
  DocStatus,
  BillingStatus,
  Document,
  GenerateInvoicePayload,
} from '@/types/document';
import { useAuthStore } from '@/store/use-auth-store';
import { toast } from 'sonner';
import {
  buildDefaultBlSelection,
  computeHierarchicalEstimate,
  LineSelectionEntry,
} from '@/lib/invoice-math';
import {
  HierarchicalBlInvoiceSelector,
  HierarchicalInvoiceSummaryCard,
} from '@/components/sales/hierarchical-bl-invoice-selector';

interface BLToInvoiceModalProps {
  /** The source BL document to convert — null means modal is closed */
  bl: Document | null;
  /** Called after a successful conversion — parent must refetch the list */
  onSuccess: () => void;
  /** Called when the modal should close without action */
  onClose: () => void;
}

export function BLToInvoiceModal({ bl, onSuccess, onClose }: BLToInvoiceModalProps) {
  const { user } = useAuthStore();
  const blId = bl?.id ?? null;
  const counterpartId = bl?.counterpart?.id ?? null;

  // Stamp taxes (Taxe / Droit de timbre) from AppVariables
  const { data: stampTaxes = [] } = useAppVariables('Taxe');
  const { data: workflowVars = [] } = useAppVariables('Workflow');

  const isRSBlockingEnabled = workflowVars.some(
    (v) => v.name === 'InvoiceWithoutRSBlocking' && v.isactive
  );

  // User-selected stamp tax override; falls back cleanly to default tax without setState-in-effect
  const [selectedStampTaxId, setSelectedStampTaxId] = useState<string | null>(null);
  const defaultStampTaxId = useMemo(() => {
    if (stampTaxes.length === 0) return '';
    const defaultTax = stampTaxes.find((t) => t.isdefault === true);
    return String((defaultTax ?? stampTaxes[0]).id);
  }, [stampTaxes]);
  const stampTaxId = selectedStampTaxId ?? defaultStampTaxId;

  // Fetch authoritative invoiceable BL lines
  const {
    data: invoiceableBls = [],
    isLoading: loadingBls,
    isError: isLoadError,
    refetch: refetchBl,
  } = useQuery({
    queryKey: ['invoiceable-bls', 'single', blId],
    queryFn: () => documentService.getInvoiceableBls({ mode: 'single', blId: blId! }),
    enabled: Boolean(blId),
    staleTime: 0,
  });

  // Fetch customer invoices without RS
  const { data: invoicesWithoutRSCount = 0 } = useQuery({
    queryKey: ['customer-invoices-without-rs', counterpartId],
    queryFn: () => documentService.getCustomerInvoicesWithoutRS(counterpartId!),
    enabled: Boolean(counterpartId),
  });

  // Selection overrides keyed by blId so opening a different BL cleanly resets selection
  const [selectionState, setSelectionState] = useState<{
    key: number | null;
    overrides: Record<number, LineSelectionEntry>;
  }>({ key: null, overrides: {} });

  // Expanded state overrides keyed by blId (default: single BL auto-expanded)
  const [expandedState, setExpandedState] = useState<{
    key: number | null;
    ids: Set<number> | null;
  }>({ key: null, ids: null });

  const [isConverting, setIsConverting] = useState(false);

  const defaultSelection = useMemo(
    () => buildDefaultBlSelection(invoiceableBls),
    [invoiceableBls]
  );

  const selection = useMemo<Record<number, LineSelectionEntry>>(() => {
    if (selectionState.key !== blId) return defaultSelection;
    return { ...defaultSelection, ...selectionState.overrides };
  }, [blId, defaultSelection, selectionState]);

  const handleSelectionChange = useCallback<
    React.Dispatch<React.SetStateAction<Record<number, LineSelectionEntry>>>
  >(
    (updater) => {
      setSelectionState((prev) => {
        const base =
          prev.key === blId
            ? { ...defaultSelection, ...prev.overrides }
            : defaultSelection;
        const next = typeof updater === 'function' ? updater(base) : updater;
        return { key: blId, overrides: next };
      });
    },
    [blId, defaultSelection]
  );

  const expandedBlIds = useMemo<Set<number>>(() => {
    if (expandedState.key === blId && expandedState.ids !== null) {
      return expandedState.ids;
    }
    return new Set(invoiceableBls.map((b) => b.id));
  }, [blId, expandedState, invoiceableBls]);

  const handleToggleExpand = useCallback(
    (targetBlId: number) => {
      setExpandedState((prev) => {
        const current =
          prev.key === blId && prev.ids !== null
            ? prev.ids
            : new Set(invoiceableBls.map((b) => b.id));
        const next = new Set(current);
        if (next.has(targetBlId)) next.delete(targetBlId);
        else next.add(targetBlId);
        return { key: blId, ids: next };
      });
    },
    [blId, invoiceableBls]
  );

  const activeStamp = stampTaxes.find((t) => String(t.id) === stampTaxId);
  const stampAmount = activeStamp ? parseFloat(activeStamp.value || '0') : 0;

  const estimate = useMemo(
    () => computeHierarchicalEstimate(invoiceableBls, selection, 0, stampAmount),
    [invoiceableBls, selection, stampAmount]
  );

  // Don't render if no BL is selected
  if (!bl) return null;

  const customerName =
    bl.counterpart?.name ||
    `${bl.counterpart?.firstname || ''} ${bl.counterpart?.lastname || ''}`.trim() ||
    'Client inconnu';

  const handleConvert = async () => {
    if (!stampTaxId) {
      toast.warning('Veuillez sélectionner un droit de timbre.');
      return;
    }

    if (invoicesWithoutRSCount > 0 && isRSBlockingEnabled) {
      toast.error(
        `Conversion impossible : Ce client possède ${invoicesWithoutRSCount} ancienne(s) facture(s) sans Retenue à la Source (RS). (Mode Bloquant actif)`
      );
      return;
    }

    if (estimate.selectedLineCount === 0) {
      toast.warning('Veuillez sélectionner au moins une ligne de marchandise facturable.');
      return;
    }

    if (estimate.hasValidationErrors) {
      toast.warning('Veuillez corriger les quantités invalides avant de confirmer.');
      return;
    }

    setIsConverting(true);

    try {
      const invoiceDoc: Partial<Document> & Record<string, unknown> = {
        id: 0,
        type: DocumentTypes.customerInvoice,
        docnumber: '',
        creationdate: new Date().toISOString(),
        updatedate: new Date().toISOString(),
        updatedbyid: parseInt(user?.id || '0', 10),
        counterpart: bl.counterpart,
        sales_site: bl.sales_site ? ({ id: bl.sales_site.id } as Document['sales_site']) : undefined,
        docstatus: DocStatus.Confirmed,
        billingstatus: BillingStatus.NotBilled,
        isdeleted: false,
        isinvoiced: false,
        currency: 'TND',
        exchangeRate: 1.0,
        taxe: activeStamp
          ? ({ id: activeStamp.id, name: activeStamp.name, value: activeStamp.value } as Document['taxe'])
          : undefined,
        taxeId: activeStamp ? activeStamp.id : null,
        holdingTaxId: null,
        withholdingtax: false,
        supplierReference: bl.docnumber,
        deliveryNoteDocNumbers: [],
      };

      const payload: GenerateInvoicePayload = {
        invoiceDoc,
        docChildrenIds: estimate.selectedBlIds,
        selectedLines: estimate.selectedPayloadLines,
        groupedDiscountPercent: 0,
        allowCrossCustomer: false,
      };

      await documentService.createInvoice(payload);

      toast.success(`BL ${bl.docnumber} converti en facture avec succès !`);
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const error = err as {
        response?: { status?: number; data?: { code?: string; message?: string } | string };
      };
      console.error('Conversion error:', err);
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
        toast.error('Quantité déjà facturée ou conflit de facturation', {
          description:
            message ||
            'Les lignes sélectionnées ont été modifiées ou facturées entre-temps. Rechargement en cours.',
          duration: 6000,
        });
        setSelectionState({ key: null, overrides: {} });
        void refetchBl();
      } else {
        toast.error(message || 'Erreur lors de la conversion.');
      }
    } finally {
      setIsConverting(false);
    }
  };

  const fmt = (n: number) =>
    n.toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  const taxLabel = (t: (typeof stampTaxes)[number]) => {
    const amount = parseFloat(t.value || '0');
    const displayName = t.name && t.name.trim() ? t.name : 'Droit de timbre';
    return `${displayName} — ${fmt(amount)} DT`;
  };

  const canSubmit =
    !isConverting &&
    !loadingBls &&
    Boolean(stampTaxId) &&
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
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        />

        <motion.div
          initial={{ scale: 0.96, opacity: 0, y: 12 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0, y: 12 }}
          transition={{ type: 'spring', stiffness: 340, damping: 28 }}
          className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-corp-blue-100 z-10 flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-7 py-5 border-b border-corp-blue-100 bg-corp-blue-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-corp-blue-100 flex items-center justify-center">
                <FileText className="w-5 h-5 text-corp-blue-800" />
              </div>
              <div>
                <h2 className="text-base font-bold text-corp-blue-950 tracking-tight">
                  Convertir en Facture
                </h2>
                <p className="text-[11px] text-sand-400 font-medium">
                  Sélection des marchandises et quantités à facturer depuis {bl.docnumber}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="w-8 h-8 flex items-center justify-center text-sand-400 hover:text-corp-blue-950 hover:bg-corp-blue-100 transition-colors rounded-full"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-7 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-[#fcfbfa]">
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-corp-blue-50 border border-corp-blue-100 rounded-2xl p-4 space-y-2.5">
                <p className="text-[10px] text-sand-400 font-bold uppercase tracking-widest">
                  Document source
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold font-mono text-corp-blue-950">
                    {bl.docnumber}
                  </span>
                  <ArrowRight className="w-4 h-4 text-sand-400 shrink-0" />
                  <Badge className="text-[10px] bg-corp-blue-100 text-corp-blue-800 border-0 font-bold px-2">
                    Bon de Livraison
                  </Badge>
                  <ArrowRight className="w-3 h-3 text-sand-400 shrink-0" />
                  <Badge className="text-[10px] bg-timber-100 text-timber-600 border-0 font-bold px-2">
                    Facture Client
                  </Badge>
                </div>
                <div className="text-[12px] text-sand-500 font-medium">
                  Client :{' '}
                  <span className="text-corp-blue-950 font-bold">{customerName}</span>
                </div>
              </div>

              {invoicesWithoutRSCount > 0 && (
                <div
                  className={cn(
                    'p-3 rounded-2xl border flex items-start gap-2.5 text-xs font-semibold',
                    isRSBlockingEnabled
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  )}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold block">
                      {isRSBlockingEnabled
                        ? 'Conversion Bloquée (RS Requis)'
                        : 'Factures sans Retenue à la Source'}
                    </span>
                    <span className="block text-[11px] leading-tight">
                      Ce client possède <span className="font-extrabold">{invoicesWithoutRSCount}</span>{' '}
                      ancienne(s) facture(s) sans RS enregistrée.
                      {isRSBlockingEnabled
                        ? ' Le mode bloquant est actif : veuillez régulariser les anciennes factures.'
                        : ' Pensez à régulariser les anciennes retenues.'}
                    </span>
                  </div>
                </div>
              )}

              <HierarchicalBlInvoiceSelector
                bls={invoiceableBls}
                loading={loadingBls}
                error={
                  isLoadError
                    ? 'Impossible de charger les lignes facturables de ce bon de livraison.'
                    : null
                }
                onRetry={() => void refetchBl()}
                selection={selection}
                onSelectionChange={handleSelectionChange}
                expandedBlIds={expandedBlIds}
                onToggleExpand={handleToggleExpand}
                estimate={estimate}
                showCustomerColumn={false}
                emptyMessage="Ce bon de livraison ne contient aucune ligne facturable disponible."
              />
            </div>

            <div className="lg:col-span-4 space-y-4">
              <div className="bg-white rounded-2xl border border-sand-200 p-4 space-y-2.5">
                <label className="flex items-center gap-2 text-[11px] font-bold text-corp-blue-950 uppercase tracking-widest">
                  <Landmark className="w-3.5 h-3.5 text-corp-blue-600" />
                  Droit de timbre (Taxe)
                </label>

                <Select value={stampTaxId} onValueChange={(val) => setSelectedStampTaxId(val ?? '')}>
                  <SelectTrigger className="h-10 text-xs font-medium border-corp-blue-100 rounded-xl bg-corp-blue-50 text-corp-blue-950 w-full">
                    <SelectValue placeholder="Sélectionner une taxe...">
                      {activeStamp ? taxLabel(activeStamp) : 'Sélectionner une taxe...'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {stampTaxes.map((t) => (
                      <SelectItem
                        key={t.id}
                        value={String(t.id)}
                        className="text-xs text-corp-blue-950"
                      >
                        {taxLabel(t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <HierarchicalInvoiceSummaryCard estimate={estimate} />

              <div className="flex items-start gap-2.5 bg-amber-50/70 border border-amber-200/80 rounded-2xl px-3.5 py-3">
                <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="text-[11px] text-amber-900 font-semibold leading-snug">
                    Facturation contrôlée des quantités sélectionnées
                  </p>
                  <p className="text-[10px] text-amber-800/90 leading-snug">
                    Seules les marchandises facturables cochées seront facturées. Si un solde reste à facturer, le BL passera en statut « Partiel ».
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-3 px-7 py-4 border-t border-corp-blue-100 bg-corp-blue-50">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isConverting}
              className="h-10 px-5 border-corp-blue-100 bg-white text-corp-blue-900 hover:bg-corp-blue-100 font-semibold text-sm"
            >
              Annuler
            </Button>

            <Button
              type="button"
              onClick={handleConvert}
              disabled={!canSubmit}
              className="h-10 px-6 font-bold text-sm gap-2"
              style={{ backgroundColor: '#04100a', color: '#ffffff' }}
            >
              {isConverting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Conversion en cours...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Confirmer la facture ({estimate.selectedLineCount} ligne
                  {estimate.selectedLineCount > 1 ? 's' : ''})
                </>
              )}
            </Button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
