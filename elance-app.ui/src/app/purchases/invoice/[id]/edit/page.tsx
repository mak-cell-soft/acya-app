'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { DashboardLayout } from '@/components/shared/dashboard-layout';
import {
  ArrowLeft,
  Plus,
  Trash2,
  TreeDeciduous,
  Truck,
  CheckCircle2,
  FileText,
  Calendar,
  Layers,
  AlertTriangle,
  Lock,
  ShieldAlert,
  Coins,
  Barcode,
  LayoutGrid,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/use-auth-store';
import { usePermissionGuard } from '@/hooks/use-permission-guard';
import { useSuppliers } from '@/hooks/use-suppliers';
import { useTransporters } from '@/hooks/use-transporters';
import { useArticles } from '@/hooks/use-articles';
import { useSites } from '@/hooks/use-enterprise';
import { useAppVariables } from '@/hooks/use-app-variables';
import { useUpdateDocument } from '@/hooks/use-documents';
import { documentService } from '@/services/components/document.service';
import { articleService } from '@/services/components/article.service';
import { merchandiseService } from '@/services/components/merchandise.service';
import { exchangeRateService } from '@/services/components/exchange-rate.service';
import {
  Document,
  DocumentTypes,
  DocStatus,
  LineType,
  ListOfLength,
  Merchandise,
} from '@/types/document';
import { DEVISES } from '@/lib/constants/settings';
import { Article, ArticleType } from '@/types/article';
import { Supplier } from '@/types/customer';
import { AppVariable, Site, Transporter } from '@/types/settings';
import { toast } from 'sonner';
import { WoodLengthsDialog } from '@/components/sales/wood-lengths-dialog';
import { WoodBdLengthsDialog } from '@/components/sales/wood-bd-lengths-dialog';
import { GlassSurfaceDialog } from '@/components/shared/glass-surface-dialog';
import {
  computeSupplierInvoiceLine,
  computeSupplierInvoiceTotals,
  evaluateSupplierInvoiceEditEligibility,
  mapSupplierInvoiceUpdateError,
} from '@/lib/supplier-invoice-edit';

export interface SupplierInvoiceEditRow {
  merchandiseId?: number;
  selectedArticle: Article | null;
  unit_price_ht: number;
  quantity: number;
  listLengths: ListOfLength[];
  selldiscountpercentage: number;
  sellcostprice_discountValue: number;
  sellcostprice_net_ht: number;
  sellcostprice_taxValue: number;
  totalWithTax: number;
  line_type: LineType;
  description: string;
  isWoodArticle: boolean;
  isGlassArticle?: boolean;
  glassInputs?: { nbpieces: number; height: number; width: number };
  packagereference: string;
  isinvoicible: boolean;
  allownegativstock: boolean;
  transporter_id?: number | null;
  transporter_name?: string;
  tva_percentage: number;
}

function formatDT(val: number): string {
  return `${val.toLocaleString('fr-TN', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })} DT`;
}

function resolveSupplierLabel(supplier: Supplier | null | undefined): string {
  if (!supplier) return '';
  return supplier.name || `${supplier.firstname || ''} ${supplier.lastname || ''}`.trim();
}

export function EditSupplierInvoicePageContent() {
  const router = useRouter();
  const params = useParams();
  const invoiceId = params?.id ? parseInt(String(params.id), 10) : 0;

  const { hasPermission } = usePermissionGuard();
  const canUpdatePurchases = hasPermission('purchases', 'canUpdate');

  useEffect(() => {
    if (!canUpdatePurchases) {
      toast.error("Vous n'avez pas la permission de modifier des factures fournisseurs.");
      router.replace('/purchases');
    }
  }, [canUpdatePurchases, router]);

  const { user } = useAuthStore();
  const updateDocumentMutation = useUpdateDocument();

  // Master data hooks
  const { data: allSuppliers = [] } = useSuppliers();
  const { data: allTransporters = [] } = useTransporters();
  const { data: rawArticles = [] } = useArticles();
  const allArticles = useMemo(
    () => rawArticles.filter((art) => Number(art.type) !== ArticleType.Service),
    [rawArticles]
  );
  const { data: allSites = [] } = useSites();
  const { data: allTaxes = [] } = useAppVariables('Taxe');

  // Loaded document state
  const [loadedDoc, setLoadedDoc] = useState<Document | null>(null);
  const [isLoadingDoc, setIsLoadingDoc] = useState<boolean>(
    () => Boolean(canUpdatePurchases && invoiceId > 0)
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  // Header state (user overrides; fallback to hydrated loadedDoc + master lists)
  const [selectedSupplierOverride, setSelectedSupplier] = useState<Supplier | null>(null);
  const [supplierReference, setSupplierReference] = useState<string>('');
  const [selectedSiteOverride, setSelectedSite] = useState<Site | null>(null);
  const [docDate, setDocDate] = useState<string>(new Date().toISOString().substring(0, 10));
  const [docCurrency, setDocCurrency] = useState<string>('TND');
  const [exchangeRate, setExchangeRate] = useState<number>(1.0);
  const [selectedTaxOverride, setSelectedTax] = useState<AppVariable | null | undefined>(undefined);

  // Line items state
  const [rows, setRows] = useState<SupplierInvoiceEditRow[]>([]);

  // Quick-add line state
  const [newRowArticleId, setNewRowArticleId] = useState<string>('');
  const [newRowPriceHT, setNewRowPriceHT] = useState<number>(0);
  const [newRowQty, setNewRowQty] = useState<number>(1);
  const [newRowDiscount, setNewRowDiscount] = useState<number>(0);
  const [newRowPackageRef, setNewRowPackageRef] = useState<string>('');
  const [newRowLengths, setNewRowLengths] = useState<ListOfLength[]>([]);
  const [newRowGlassInputs, setNewRowGlassInputs] = useState<{ nbpieces: number; height: number; width: number }>({
    nbpieces: 1,
    height: 1,
    width: 1,
  });

  // Quick-add transport fee state
  const [showTransportForm, setShowTransportForm] = useState<boolean>(false);
  const [transportTransporterId, setTransportTransporterId] = useState<string>('');
  const [transportDescription, setTransportDescription] = useState<string>('Frais de transport');
  const [transportPriceHT, setTransportPriceHT] = useState<number>(0);

  // Dialogs state
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [woodDialogState, setWoodDialogState] = useState<{
    isOpen: boolean;
    rowIndex: number | null;
    article: Article | null;
    currentLengths: ListOfLength[];
  }>({
    isOpen: false,
    rowIndex: null,
    article: null,
    currentLengths: [],
  });
  const [glassDialogState, setGlassDialogState] = useState<{
    isOpen: boolean;
    rowIndex: number | null;
    article: Article | null;
    currentValue: { nbpieces: number; height: number; width: number };
  }>({
    isOpen: false,
    rowIndex: null,
    article: null,
    currentValue: { nbpieces: 1, height: 1, width: 1 },
  });

  // Load invoice by ID
  useEffect(() => {
    if (!canUpdatePurchases || !invoiceId || invoiceId <= 0) {
      return;
    }

    let cancelled = false;

    documentService
      .getById(invoiceId)
      .then((doc: Document) => {
        if (cancelled) return;
        if (doc.type !== DocumentTypes.supplierInvoice) {
          setLoadError("Ce document n'est pas une facture fournisseur.");
          return;
        }

        setLoadedDoc(doc);
        setSupplierReference(doc.supplierReference || '');

        if (doc.creationdate) {
          setDocDate(new Date(doc.creationdate).toISOString().substring(0, 10));
        }
        if (doc.currency) {
          setDocCurrency(doc.currency);
        }
        if (doc.exchangeRate && doc.exchangeRate > 0) {
          setExchangeRate(doc.exchangeRate);
        }
        if (doc.counterpart) {
          setSelectedSupplier(doc.counterpart as unknown as Supplier);
        }
        if (doc.sales_site) {
          setSelectedSite(doc.sales_site);
        }
        if (doc.taxe) {
          setSelectedTax(doc.taxe);
        }

        const mappedRows: SupplierInvoiceEditRow[] = (doc.merchandises || []).map((m: Merchandise) => {
          const lineType = m.line_type || LineType.Merchandise;
          const isWood = m.article ? !!m.article.iswood : false;
          const isGlass = m.article ? m.article.unit?.toUpperCase() === 'M2' : false;

          let tvaPct = lineType === LineType.TransportFee ? 19 : 0;
          if (lineType === LineType.Merchandise) {
            if (m.article?.tva?.value) {
              tvaPct = parseFloat(String(m.article.tva.value).replace('%', '')) || 0;
            } else if (m.tva_value && m.cost_net_ht && m.cost_net_ht > 0) {
              tvaPct = Math.round((m.tva_value / m.cost_net_ht) * 100);
            }
          }

          const qty = Number(m.quantity || 0);
          const priceHT = Number(m.unit_price_ht || 0);
          const discPct = Number(m.discount_percentage || 0);
          const calc = computeSupplierInvoiceLine(priceHT, qty, discPct, tvaPct, lineType);

          return {
            merchandiseId: m.id,
            selectedArticle: m.article || null,
            unit_price_ht: priceHT,
            quantity: qty,
            listLengths: m.lisoflengths || [],
            selldiscountpercentage: discPct,
            sellcostprice_discountValue: calc.discountValue,
            sellcostprice_net_ht: calc.netHT,
            sellcostprice_taxValue: calc.tvaValue,
            totalWithTax: calc.costTTC,
            line_type: lineType,
            description: m.description || (lineType === LineType.TransportFee ? 'Frais de transport' : ''),
            isWoodArticle: isWood,
            isGlassArticle: isGlass,
            glassInputs: { nbpieces: 1, height: qty || 1, width: 1 },
            packagereference: m.packagereference || (m.article?.categoryid === 1 ? '' : 'Standard'),
            isinvoicible: m.isinvoicible ?? true,
            allownegativstock: m.allownegativstock ?? false,
            transporter_id: m.transporter_id ?? null,
            transporter_name: m.transporter_name || 'Transporteur',
            tva_percentage: tvaPct,
          };
        });

        setRows(mappedRows);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(mapSupplierInvoiceUpdateError(err));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingDoc(false);
      });

    return () => {
      cancelled = true;
    };
  }, [invoiceId, canUpdatePurchases]);

  // Derived supplier / site / tax enriched from master lists without cascading setState-in-effect
  const selectedSupplier = useMemo<Supplier | null>(() => {
    if (selectedSupplierOverride) {
      const enriched = allSuppliers.find((s) => s.id === selectedSupplierOverride.id);
      return enriched ?? selectedSupplierOverride;
    }
    if (loadedDoc?.counterpart?.id) {
      return (
        allSuppliers.find((s) => s.id === loadedDoc.counterpart.id) ??
        (loadedDoc.counterpart as unknown as Supplier)
      );
    }
    return null;
  }, [selectedSupplierOverride, allSuppliers, loadedDoc]);

  const selectedSite = useMemo<Site | null>(() => {
    if (selectedSiteOverride) {
      const enriched = allSites.find((s) => s.id === selectedSiteOverride.id);
      return enriched ?? selectedSiteOverride;
    }
    if (loadedDoc?.sales_site?.id) {
      return allSites.find((s) => s.id === loadedDoc.sales_site.id) ?? loadedDoc.sales_site;
    }
    return null;
  }, [selectedSiteOverride, allSites, loadedDoc]);

  const selectedTax = useMemo<AppVariable | null>(() => {
    if (selectedTaxOverride !== undefined) {
      if (selectedTaxOverride === null) return null;
      return allTaxes.find((t) => t.id === selectedTaxOverride.id) ?? selectedTaxOverride;
    }
    if (loadedDoc?.taxe?.id) {
      return allTaxes.find((t) => t.id === loadedDoc.taxe?.id) ?? loadedDoc.taxe;
    }
    return null;
  }, [selectedTaxOverride, allTaxes, loadedDoc]);

  // Eligibility evaluation (mirrors Wave 1 backend rules)
  const eligibility = useMemo(
    () => evaluateSupplierInvoiceEditEligibility(loadedDoc),
    [loadedDoc]
  );

  // Stamp duty amount
  const stampAmount = useMemo(() => {
    if (!selectedTax?.value) return 0;
    const parsed = parseFloat(String(selectedTax.value).replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [selectedTax]);

  // Live totals via shared invoice-math.ts engine
  const totals = useMemo(
    () => computeSupplierInvoiceTotals(rows, stampAmount),
    [rows, stampAmount]
  );

  const oldTotalHT = Number((loadedDoc?.total_ht_net_doc ?? 0).toFixed(3));
  const oldTotalTVA = Number((loadedDoc?.total_tva_doc ?? 0).toFixed(3));
  const oldTotalTTC = Number((loadedDoc?.total_net_ttc ?? 0).toFixed(3));
  const newRemainingBalance = Math.max(
    0,
    Number((totals.totalTTC - eligibility.validPaid).toFixed(3))
  );
  const isBelowPaidAmount =
    eligibility.isPartiallyPaid && totals.totalTTC < eligibility.validPaid - 0.005;

  // Inline row field update (unit price HT, quantity, discount %, description)
  const handleInlineRowChange = (
    index: number,
    field: 'unit_price_ht' | 'quantity' | 'selldiscountpercentage' | 'description',
    rawValue: string | number
  ) => {
    setRows((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const nextRow = { ...row };

        if (field === 'description') {
          nextRow.description = String(rawValue);
          return nextRow;
        }

        const num = typeof rawValue === 'number' ? rawValue : parseFloat(rawValue);
        const safeNum = Number.isFinite(num) ? num : 0;

        if (field === 'unit_price_ht') nextRow.unit_price_ht = Math.max(0, safeNum);
        if (field === 'quantity') nextRow.quantity = Math.max(0, safeNum);
        if (field === 'selldiscountpercentage') {
          nextRow.selldiscountpercentage = Math.min(100, Math.max(0, safeNum));
        }

        const calc = computeSupplierInvoiceLine(
          nextRow.unit_price_ht,
          nextRow.quantity,
          nextRow.selldiscountpercentage,
          nextRow.tva_percentage,
          nextRow.line_type
        );

        nextRow.sellcostprice_discountValue = calc.discountValue;
        nextRow.sellcostprice_net_ht = calc.netHT;
        nextRow.sellcostprice_taxValue = calc.tvaValue;
        nextRow.totalWithTax = calc.costTTC;
        return nextRow;
      })
    );
  };

  const handleRemoveRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  // Currency change handler
  const handleCurrencyChange = async (currency: string) => {
    setDocCurrency(currency);
    if (currency === 'TND') {
      setExchangeRate(1.0);
      return;
    }
    try {
      const rate = await exchangeRateService.getExchangeRate(currency, 'TND');
      if (rate && rate > 0) setExchangeRate(rate);
    } catch {
      // Keep current exchangeRate if lookup fails
    }
  };

  // Quick-add merchandise line
  const selectedNewArticle = useMemo(
    () => allArticles.find((a) => String(a.id) === newRowArticleId) || null,
    [allArticles, newRowArticleId]
  );

  const handleSelectNewArticle = async (articleIdStr: string) => {
    setNewRowArticleId(articleIdStr);
    const art = allArticles.find((a) => String(a.id) === articleIdStr);
    if (!art) return;

    try {
      const lastPrice = await articleService.getLastPurchasePrice(art.id);
      if (lastPrice && lastPrice > 0) setNewRowPriceHT(lastPrice);
    } catch {
      // Optional prefill
    }

    if (art.iswood && art.subcategory?.reference?.toUpperCase() !== 'BB') {
      try {
        const ref = await merchandiseService.getMerchandiseReferenceAsString(art.id);
        setNewRowPackageRef(ref || '');
      } catch {
        setNewRowPackageRef('');
      }
    } else {
      setNewRowPackageRef('Standard');
    }
    setNewRowLengths([]);
  };

  const handleAddMerchandiseRow = () => {
    if (!selectedNewArticle) {
      toast.error('Veuillez sélectionner un article.');
      return;
    }
    if (newRowQty <= 0) {
      toast.error('La quantité doit être strictement positive.');
      return;
    }
    if (newRowPriceHT < 0) {
      toast.error('Le prix unitaire HT ne peut pas être négatif.');
      return;
    }

    const isWood = !!selectedNewArticle.iswood;
    const isGlass = selectedNewArticle.unit?.toUpperCase() === 'M2';
    const tvaPct = selectedNewArticle.tva?.value
      ? parseFloat(String(selectedNewArticle.tva.value).replace('%', '')) || 0
      : 19;

    const calc = computeSupplierInvoiceLine(
      newRowPriceHT,
      newRowQty,
      newRowDiscount,
      tvaPct,
      LineType.Merchandise
    );

    const newRow: SupplierInvoiceEditRow = {
      selectedArticle: selectedNewArticle,
      unit_price_ht: newRowPriceHT,
      quantity: newRowQty,
      listLengths: newRowLengths,
      selldiscountpercentage: newRowDiscount,
      sellcostprice_discountValue: calc.discountValue,
      sellcostprice_net_ht: calc.netHT,
      sellcostprice_taxValue: calc.tvaValue,
      totalWithTax: calc.costTTC,
      line_type: LineType.Merchandise,
      description: selectedNewArticle.description || '',
      isWoodArticle: isWood,
      isGlassArticle: isGlass,
      glassInputs: newRowGlassInputs,
      packagereference: newRowPackageRef.trim() || (selectedNewArticle.categoryid === 1 ? '' : 'Standard'),
      isinvoicible: true,
      allownegativstock: false,
      tva_percentage: tvaPct,
    };

    setRows((prev) => [...prev, newRow]);
    setNewRowArticleId('');
    setNewRowPriceHT(0);
    setNewRowQty(1);
    setNewRowDiscount(0);
    setNewRowPackageRef('');
    setNewRowLengths([]);
  };

  const handleAddTransportFee = () => {
    if (transportPriceHT <= 0) {
      toast.error('Le montant HT des frais de transport doit être positif.');
      return;
    }
    const transporter: Transporter | undefined = allTransporters.find(
      (t) => String(t.id) === transportTransporterId
    );
    const calc = computeSupplierInvoiceLine(transportPriceHT, 1, 0, 19, LineType.TransportFee);

    setRows((prev) => [
      ...prev,
      {
        selectedArticle: null,
        unit_price_ht: transportPriceHT,
        quantity: 1,
        listLengths: [],
        selldiscountpercentage: 0,
        sellcostprice_discountValue: calc.discountValue,
        sellcostprice_net_ht: calc.netHT,
        sellcostprice_taxValue: calc.tvaValue,
        totalWithTax: calc.costTTC,
        line_type: LineType.TransportFee,
        description: transportDescription.trim() || 'Frais de transport',
        isWoodArticle: false,
        packagereference: '',
        isinvoicible: true,
        allownegativstock: true,
        transporter_id: transporter?.id ?? null,
        transporter_name: transporter ? `${transporter.firstname} ${transporter.lastname}`.trim() : 'Transporteur',
        tva_percentage: 19,
      },
    ]);
    setTransportPriceHT(0);
    setShowTransportForm(false);
  };

  // Wood lengths dialog handlers
  const handleOpenWoodLengths = (rowIndex: number | null) => {
    if (rowIndex !== null) {
      const row = rows[rowIndex];
      if (!row?.selectedArticle) return;
      setWoodDialogState({
        isOpen: true,
        rowIndex,
        article: row.selectedArticle,
        currentLengths: row.listLengths || [],
      });
    } else if (selectedNewArticle) {
      setWoodDialogState({
        isOpen: true,
        rowIndex: null,
        article: selectedNewArticle,
        currentLengths: newRowLengths,
      });
    }
  };

  const handleSaveWoodLengths = (lengths: ListOfLength[], totalVolume: number) => {
    if (woodDialogState.rowIndex !== null) {
      const idx = woodDialogState.rowIndex;
      setRows((prev) =>
        prev.map((row, i) => {
          if (i !== idx) return row;
          const calc = computeSupplierInvoiceLine(
            row.unit_price_ht,
            totalVolume,
            row.selldiscountpercentage,
            row.tva_percentage,
            row.line_type
          );
          return {
            ...row,
            listLengths: lengths,
            quantity: totalVolume,
            sellcostprice_discountValue: calc.discountValue,
            sellcostprice_net_ht: calc.netHT,
            sellcostprice_taxValue: calc.tvaValue,
            totalWithTax: calc.costTTC,
          };
        })
      );
    } else {
      setNewRowLengths(lengths);
      setNewRowQty(totalVolume);
    }
    setWoodDialogState((prev) => ({ ...prev, isOpen: false }));
  };

  // Glass surface dialog handlers
  const handleSaveGlassSurface = (
    nbpieces: number,
    height: number,
    width: number,
    totalSurface: number
  ) => {
    if (glassDialogState.rowIndex !== null) {
      const idx = glassDialogState.rowIndex;
      setRows((prev) =>
        prev.map((row, i) => {
          if (i !== idx) return row;
          const calc = computeSupplierInvoiceLine(
            row.unit_price_ht,
            totalSurface,
            row.selldiscountpercentage,
            row.tva_percentage,
            row.line_type
          );
          return {
            ...row,
            quantity: totalSurface,
            glassInputs: { nbpieces, height, width },
            sellcostprice_discountValue: calc.discountValue,
            sellcostprice_net_ht: calc.netHT,
            sellcostprice_taxValue: calc.tvaValue,
            totalWithTax: calc.costTTC,
          };
        })
      );
    } else {
      setNewRowGlassInputs({ nbpieces, height, width });
      setNewRowQty(totalSurface);
    }
    setGlassDialogState((prev) => ({ ...prev, isOpen: false }));
  };

  const validateBeforeSubmit = (): boolean => {
    if (!loadedDoc || !eligibility.canEdit) {
      toast.error(eligibility.blockMessage || 'Cette facture ne peut pas être modifiée.');
      return false;
    }
    if (!selectedSupplier) {
      toast.error('Veuillez sélectionner un fournisseur.');
      return false;
    }
    if (!supplierReference.trim()) {
      toast.error('Veuillez saisir la référence facture fournisseur.');
      return false;
    }
    if (!selectedSite) {
      toast.error('Veuillez sélectionner un site de stockage.');
      return false;
    }
    if (rows.length === 0) {
      toast.error('La facture doit contenir au moins une ligne.');
      return false;
    }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.quantity <= 0) {
        toast.error(`La quantité de la ligne #${i + 1} doit être strictement positive.`);
        return false;
      }
      if (r.unit_price_ht < 0) {
        toast.error(`Le prix unitaire HT de la ligne #${i + 1} ne peut pas être négatif.`);
        return false;
      }
    }
    if (isBelowPaidAmount) {
      toast.error(
        `Le nouveau total TTC (${formatDT(totals.totalTTC)}) ne peut pas être inférieur au montant déjà réglé (${formatDT(eligibility.validPaid)}).`
      );
      return false;
    }
    return true;
  };

  const executeUpdate = async () => {
    if (!loadedDoc || !selectedSupplier || !selectedSite) return;

    setIsSubmitting(true);
    try {
      const merchandisesPayload = rows.map((r) => {
        const calc = computeSupplierInvoiceLine(
          r.unit_price_ht,
          r.quantity,
          r.selldiscountpercentage,
          r.tva_percentage,
          r.line_type
        );

        const baseItem: Record<string, unknown> = {
          id: r.merchandiseId ?? 0,
          line_type: r.line_type,
          description: r.description,
          quantity: r.quantity,
          unit_price_ht: r.unit_price_ht,
          cost_ht: calc.costHT,
          discount_percentage: r.selldiscountpercentage,
          cost_discount_value: calc.discountValue,
          cost_net_ht: calc.netHT,
          tva_value: calc.tvaValue,
          cost_ttc: calc.costTTC,
          updatedbyid: parseInt(user?.id || '0', 10) || loadedDoc.updatedbyid,
          creationdate: new Date(docDate),
          updatedate: new Date(),
        };

        if (r.line_type === LineType.TransportFee) {
          baseItem.transporter_id = r.transporter_id ?? null;
          baseItem.article = null;
          baseItem.packagereference = '';
        } else {
          baseItem.article = r.selectedArticle;
          baseItem.lisoflengths = r.listLengths;
          baseItem.packagereference =
            r.packagereference.trim() || (r.selectedArticle?.categoryid === 1 ? '' : 'Standard');
          baseItem.isinvoicible = r.isinvoicible;
          baseItem.allownegativstock = r.allownegativstock;
          baseItem.ismergedwith = false;
        }

        return baseItem;
      });

      const payload: Record<string, unknown> = {
        id: loadedDoc.id,
        type: DocumentTypes.supplierInvoice,
        stocktransactiontype: loadedDoc.stocktransactiontype ?? 1,
        docnumber: loadedDoc.docnumber,
        description: loadedDoc.description || 'Facture Directe Fournisseur via Portail Élancé',
        supplierReference: supplierReference.trim(),
        isinvoiced: loadedDoc.isinvoiced,
        merchandises: merchandisesPayload,
        total_ht_net_doc: totals.netHT,
        total_discount_doc: totals.discount,
        total_tva_doc: totals.tva,
        total_net_ttc: totals.totalTTC,
        total_net_payable: totals.totalTTC,
        withholdingtax: false,
        counterpart: selectedSupplier,
        sales_site: selectedSite,
        creationdate: new Date(docDate),
        updatedate: new Date(),
        updatedbyid: parseInt(user?.id || '0', 10) || loadedDoc.updatedbyid,
        isdeleted: false,
        regulationid: loadedDoc.regulationid ?? 0,
        editing: true,
        docstatus: loadedDoc.docstatus ?? DocStatus.Validated,
        isservice: false,
        isPaid: loadedDoc.isPaid,
        billingstatus: loadedDoc.billingstatus,
        currency: docCurrency,
        exchangeRate,
      };

      if (selectedTax) {
        payload.taxe = selectedTax;
      }

      await updateDocumentMutation.mutateAsync({ id: loadedDoc.id, model: payload });
      setIsConfirmModalOpen(false);
      router.push('/purchases?tab=invoice');
    } catch (err: unknown) {
      // Error toast is already surfaced by useUpdateDocument, ensure structured French fallback
      const mapped = mapSupplierInvoiceUpdateError(err);
      if (mapped) {
        toast.error(mapped);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveClick = () => {
    if (!validateBeforeSubmit()) return;
    if (eligibility.isPartiallyPaid) {
      setIsConfirmModalOpen(true);
      return;
    }
    void executeUpdate();
  };

  if (!canUpdatePurchases) {
    return null;
  }

  if (isLoadingDoc) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-amber-800 mx-auto" />
            <p className="text-sm font-medium text-slate-500">
              Chargement de la facture fournisseur...
            </p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (loadError || !loadedDoc) {
    return (
      <DashboardLayout>
        <div className="max-w-2xl mx-auto py-12 px-4">
          <Card className="border-rose-200 bg-rose-50/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-rose-800">
                <ShieldAlert className="w-5 h-5" />
                Impossible de charger la facture fournisseur
              </CardTitle>
              <CardDescription className="text-rose-700">
                {loadError || 'Facture fournisseur introuvable.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" onClick={() => router.push('/purchases?tab=invoice')}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Retour aux factures fournisseurs
              </Button>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  const paymentStatusLabel = eligibility.blockReason === 'FULLY_PAID'
    ? 'Réglée'
    : eligibility.isPartiallyPaid
      ? 'Partiellement réglée'
      : 'Non réglée';

  const paymentStatusBadgeClass = eligibility.blockReason === 'FULLY_PAID'
    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
    : eligibility.isPartiallyPaid
      ? 'bg-amber-100 text-amber-900 border-amber-300'
      : 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <DashboardLayout>
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push('/purchases?tab=invoice')}
                className="text-slate-600 hover:text-slate-900 -ml-2"
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Factures Fournisseurs
              </Button>
              <Badge variant="outline" className="font-mono font-bold text-slate-800 bg-white">
                {loadedDoc.docnumber}
              </Badge>
              <Badge variant="outline" className={cn('font-semibold', paymentStatusBadgeClass)}>
                {paymentStatusLabel}
              </Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Modification de facture fournisseur
            </h1>
            <p className="text-sm text-slate-500">
              Fournisseur : <span className="font-semibold text-slate-800">{resolveSupplierLabel(selectedSupplier)}</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => router.push('/purchases?tab=invoice')}
              disabled={isSubmitting}
            >
              Annuler
            </Button>
            <Button
              onClick={handleSaveClick}
              disabled={!eligibility.canEdit || isBelowPaidAmount || isSubmitting || rows.length === 0}
              className="bg-amber-800 hover:bg-amber-900 text-white gap-2"
            >
              <Save className="w-4 h-4" />
              {isSubmitting ? 'Enregistrement...' : 'Enregistrer les modifications'}
            </Button>
          </div>
        </div>

        {/* Blocked Invoice Banner */}
        {!eligibility.canEdit && (
          <Card className="border-rose-300 bg-rose-50/70" data-testid="blocked-invoice-banner">
            <CardContent className="pt-6 flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h2 className="font-bold text-rose-900 text-base">
                  Modification bloquée
                </h2>
                <p className="text-sm text-rose-800">{eligibility.blockMessage}</p>
                <div className="pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => router.push('/purchases?tab=invoice')}
                    className="border-rose-300 text-rose-800 hover:bg-rose-100"
                  >
                    <ArrowLeft className="w-4 h-4 mr-1.5" />
                    Retour aux factures
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Partially Paid Accounting Notice */}
        {eligibility.canEdit && eligibility.isPartiallyPaid && (
          <Card className="border-amber-300 bg-amber-50/70" data-testid="partial-payment-banner">
            <CardContent className="pt-5 pb-5 space-y-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-amber-950 text-sm">
                    Facture partiellement réglée — Modification encadrée
                  </h2>
                  <p className="text-xs text-amber-900 mt-0.5">
                    Les règlements existants seront conservés et le fournisseur est verrouillé. Le nouveau total TTC doit rester supérieur ou égal au montant déjà réglé.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
                <div className="rounded-lg bg-white/90 border border-amber-200 px-3 py-2">
                  <p className="text-[11px] font-medium text-slate-500">Déjà réglé</p>
                  <p className="text-sm font-bold text-emerald-700 tabular-nums" data-testid="summary-paid">
                    Déjà réglé : {formatDT(eligibility.validPaid)}
                  </p>
                </div>
                <div className="rounded-lg bg-white/90 border border-amber-200 px-3 py-2">
                  <p className="text-[11px] font-medium text-slate-500">Ancien total TTC</p>
                  <p className="text-sm font-bold text-slate-700 tabular-nums" data-testid="summary-old-ttc">
                    Ancien total TTC : {formatDT(oldTotalTTC)}
                  </p>
                </div>
                <div className="rounded-lg bg-white/90 border border-amber-200 px-3 py-2">
                  <p className="text-[11px] font-medium text-slate-500">Nouveau total TTC</p>
                  <p
                    className={cn(
                      'text-sm font-bold tabular-nums',
                      isBelowPaidAmount ? 'text-rose-700' : 'text-slate-900'
                    )}
                    data-testid="summary-new-ttc"
                  >
                    Nouveau total TTC : {formatDT(totals.totalTTC)}
                  </p>
                </div>
                <div className="rounded-lg bg-white/90 border border-amber-200 px-3 py-2">
                  <p className="text-[11px] font-medium text-slate-500">Nouveau reste à payer</p>
                  <p
                    className={cn(
                      'text-sm font-bold tabular-nums',
                      isBelowPaidAmount ? 'text-rose-700' : 'text-amber-900'
                    )}
                    data-testid="summary-new-remaining"
                  >
                    Nouveau reste à payer : {formatDT(newRemainingBalance)}
                  </p>
                </div>
              </div>

              {isBelowPaidAmount && (
                <div
                  className="rounded-md bg-rose-100 border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-800 flex items-center gap-2"
                  data-testid="below-paid-error"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Le nouveau total TTC ({formatDT(totals.totalTTC)}) est inférieur au montant déjà réglé ({formatDT(eligibility.validPaid)}). Veuillez ajuster les prix ou réduire le règlement avant d&apos;enregistrer.
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Header Fields */}
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-800" />
              Informations générales de la facture
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Supplier (Locked if partially paid) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  Fournisseur
                  {eligibility.isSupplierLocked && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                      <Lock className="w-3 h-3" /> Verrouillé
                    </span>
                  )}
                </label>
                {eligibility.isSupplierLocked || !eligibility.canEdit ? (
                  <Input
                    value={resolveSupplierLabel(selectedSupplier)}
                    disabled
                    readOnly
                    data-testid="supplier-locked-input"
                    className="bg-slate-100 text-slate-700 font-medium cursor-not-allowed"
                  />
                ) : (
                  <Select
                    value={selectedSupplier ? String(selectedSupplier.id) : ''}
                    onValueChange={(val) => {
                      const match = allSuppliers.find((s) => String(s.id) === val);
                      if (match) setSelectedSupplier(match);
                    }}
                  >
                    <SelectTrigger data-testid="supplier-select">
                      <SelectValue placeholder="Sélectionner un fournisseur">
                        {resolveSupplierLabel(selectedSupplier) || 'Sélectionner un fournisseur'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {allSuppliers.map((sup) => (
                        <SelectItem key={sup.id} value={String(sup.id)}>
                          {resolveSupplierLabel(sup)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Supplier Reference */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  Référence facture fournisseur *
                </label>
                <Input
                  value={supplierReference}
                  onChange={(e) => setSupplierReference(e.target.value)}
                  disabled={!eligibility.canEdit}
                  placeholder="Ex: FACT-2026-001"
                  data-testid="supplier-reference-input"
                />
              </div>

              {/* Date */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  Date de facture
                </label>
                <Input
                  type="date"
                  value={docDate}
                  onChange={(e) => setDocDate(e.target.value)}
                  disabled={!eligibility.canEdit}
                  data-testid="invoice-date-input"
                />
              </div>

              {/* Site */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Site / Dépôt</label>
                <Select
                  value={selectedSite ? String(selectedSite.id) : ''}
                  onValueChange={(val) => {
                    const match = allSites.find((s) => String(s.id) === val);
                    if (match) setSelectedSite(match);
                  }}
                  disabled={!eligibility.canEdit}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un dépôt">
                      {selectedSite?.address || 'Sélectionner un dépôt'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {allSites.map((site) => (
                      <SelectItem key={site.id} value={String(site.id)}>
                        {site.address}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Stamp Duty (Timbre Fiscal) */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Droit de timbre</label>
                <Select
                  value={selectedTax ? String(selectedTax.id) : 'none'}
                  onValueChange={(val) => {
                    if (val === 'none') {
                      setSelectedTax(null);
                    } else {
                      const match = allTaxes.find((t) => String(t.id) === val);
                      if (match) setSelectedTax(match);
                    }
                  }}
                  disabled={!eligibility.canEdit}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sans timbre">
                      {selectedTax ? `${selectedTax.name} (${selectedTax.value} DT)` : 'Sans timbre'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sans timbre</SelectItem>
                    {allTaxes.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.name} ({t.value} DT)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Currency & Exchange Rate */}
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5 text-slate-400" />
                    Devise
                  </label>
                  <Select
                    value={docCurrency}
                    onValueChange={(v) => v && void handleCurrencyChange(v)}
                    disabled={!eligibility.canEdit}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="TND">{docCurrency}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {DEVISES.map((d) => (
                        <SelectItem key={d.key} value={d.key}>
                          {d.key}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Taux</label>
                  <Input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(parseFloat(e.target.value) || 1)}
                    disabled={!eligibility.canEdit || docCurrency === 'TND'}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Lines Grid */}
        <Card className="border-slate-200/80 shadow-sm">
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Layers className="w-4 h-4 text-amber-800" />
                Lignes de la facture ({rows.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Modifiez directement le prix unitaire HT, la remise ou la quantité. Les totaux sont recalculés automatiquement (précision 3 décimales).
              </CardDescription>
            </div>
            {eligibility.canEdit && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowTransportForm((v) => !v)}
                className="gap-1.5"
              >
                <Truck className="w-4 h-4 text-amber-700" />
                Ajouter frais de transport
              </Button>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Quick-add Merchandise Row */}
            {eligibility.canEdit && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <div className="md:col-span-4 space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600">Article à ajouter</label>
                  <Select value={newRowArticleId} onValueChange={(v) => v && void handleSelectNewArticle(v)}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Choisir un article...">
                        {selectedNewArticle
                          ? `${selectedNewArticle.reference} - ${selectedNewArticle.description || ''}`
                          : 'Choisir un article...'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {allArticles.map((art) => (
                        <SelectItem key={art.id} value={String(art.id)}>
                          {art.reference} — {art.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600">PU HT</label>
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    className="bg-white"
                    value={newRowPriceHT}
                    onChange={(e) => setNewRowPriceHT(parseFloat(e.target.value) || 0)}
                  />
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600">Quantité</label>
                  <div className="flex gap-1">
                    <Input
                      type="number"
                      step="0.001"
                      min="0.001"
                      className="bg-white"
                      value={newRowQty}
                      onChange={(e) => setNewRowQty(parseFloat(e.target.value) || 0)}
                    />
                    {selectedNewArticle?.iswood && (
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        onClick={() => handleOpenWoodLengths(null)}
                        title="Longueurs bois"
                      >
                        <TreeDeciduous className="w-4 h-4 text-emerald-700" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="md:col-span-1 space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600">Rem %</label>
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    className="bg-white"
                    value={newRowDiscount}
                    onChange={(e) => setNewRowDiscount(parseFloat(e.target.value) || 0)}
                  />
                </div>

                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-semibold text-slate-600">Réf. Colis</label>
                  <Input
                    className="bg-white"
                    value={newRowPackageRef}
                    onChange={(e) => setNewRowPackageRef(e.target.value)}
                    placeholder="Standard"
                  />
                </div>

                <div className="md:col-span-1">
                  <Button
                    type="button"
                    onClick={handleAddMerchandiseRow}
                    className="w-full bg-slate-900 hover:bg-slate-800 text-white"
                  >
                    <Plus className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}

            {/* Quick-add Transport Fee */}
            {eligibility.canEdit && showTransportForm && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                <div className="md:col-span-4 space-y-1">
                  <label className="text-[11px] font-semibold text-amber-900">Transporteur</label>
                  <Select value={transportTransporterId} onValueChange={(v) => v && setTransportTransporterId(v)}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Sélectionner un transporteur">
                        {(() => {
                          const t = allTransporters.find((x) => String(x.id) === transportTransporterId);
                          return t ? `${t.firstname} ${t.lastname}`.trim() : 'Sélectionner un transporteur';
                        })()}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {allTransporters.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.firstname} {t.lastname}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-[11px] font-semibold text-amber-900">Libellé</label>
                  <Input
                    className="bg-white"
                    value={transportDescription}
                    onChange={(e) => setTransportDescription(e.target.value)}
                  />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <label className="text-[11px] font-semibold text-amber-900">Montant HT (TVA 19%)</label>
                  <Input
                    type="number"
                    step="0.001"
                    min="0"
                    className="bg-white"
                    value={transportPriceHT}
                    onChange={(e) => setTransportPriceHT(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="md:col-span-2">
                  <Button type="button" onClick={handleAddTransportFee} className="w-full bg-amber-800 hover:bg-amber-900 text-white">
                    Ajouter frais
                  </Button>
                </div>
              </div>
            )}

            {/* Editable Lines Table */}
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="text-left py-2.5 px-3">Article / Libellé</th>
                    <th className="text-left py-2.5 px-3">Colis / Dim.</th>
                    <th className="text-right py-2.5 px-3 w-32">Qté</th>
                    <th className="text-right py-2.5 px-3 w-36">PU HT (DT)</th>
                    <th className="text-right py-2.5 px-3 w-24">Rem %</th>
                    <th className="text-right py-2.5 px-3 w-20">TVA</th>
                    <th className="text-right py-2.5 px-3">Net HT</th>
                    <th className="text-right py-2.5 px-3">TTC</th>
                    {eligibility.canEdit && <th className="text-center py-2.5 px-2 w-12">Act.</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        Aucune ligne sur cette facture.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, idx) => (
                      <tr key={`${row.line_type}-${row.merchandiseId ?? 'new'}-${idx}`} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-3">
                          {row.line_type === LineType.TransportFee ? (
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-200 gap-1">
                                <Truck className="w-3 h-3" /> Transport
                              </Badge>
                              <span className="font-medium text-slate-800">{row.description}</span>
                            </div>
                          ) : (
                            <div>
                              <div className="font-semibold text-slate-900">
                                {row.selectedArticle?.reference || 'Article'}
                              </div>
                              <div className="text-xs text-slate-500">
                                {row.selectedArticle?.description || row.description}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-2.5 px-3">
                          {row.line_type === LineType.Merchandise ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {row.packagereference && (
                                <span className="inline-flex items-center gap-1 text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">
                                  <Barcode className="w-3 h-3" />
                                  {row.packagereference}
                                </span>
                              )}
                              {row.isWoodArticle && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={!eligibility.canEdit}
                                  onClick={() => handleOpenWoodLengths(idx)}
                                  className="h-6 px-2 text-[11px] gap-1"
                                  data-testid={`wood-lengths-btn-${idx}`}
                                >
                                  <TreeDeciduous className="w-3 h-3 text-emerald-700" />
                                  {row.listLengths?.length || 0} long.
                                </Button>
                              )}
                              {row.isGlassArticle && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={!eligibility.canEdit}
                                  onClick={() =>
                                    setGlassDialogState({
                                      isOpen: true,
                                      rowIndex: idx,
                                      article: row.selectedArticle,
                                      currentValue: row.glassInputs || { nbpieces: 1, height: row.quantity || 1, width: 1 },
                                    })
                                  }
                                  className="h-6 px-2 text-[11px] gap-1"
                                >
                                  <LayoutGrid className="w-3 h-3 text-sky-700" />
                                  m²
                                </Button>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">{row.transporter_name || '—'}</span>
                          )}
                        </td>

                        <td className="py-2.5 px-3 text-right">
                          <Input
                            type="number"
                            step="0.001"
                            min="0.001"
                            value={row.quantity}
                            disabled={!eligibility.canEdit || row.line_type === LineType.TransportFee}
                            onChange={(e) => handleInlineRowChange(idx, 'quantity', e.target.value)}
                            className="h-8 text-right tabular-nums"
                            data-testid={`row-qty-${idx}`}
                          />
                        </td>

                        <td className="py-2.5 px-3 text-right">
                          <Input
                            type="number"
                            step="0.001"
                            min="0"
                            value={row.unit_price_ht}
                            disabled={!eligibility.canEdit}
                            onChange={(e) => handleInlineRowChange(idx, 'unit_price_ht', e.target.value)}
                            className="h-8 text-right font-semibold tabular-nums"
                            data-testid={`row-price-${idx}`}
                          />
                        </td>

                        <td className="py-2.5 px-3 text-right">
                          <Input
                            type="number"
                            step="0.1"
                            min="0"
                            max="100"
                            value={row.selldiscountpercentage}
                            disabled={!eligibility.canEdit || row.line_type === LineType.TransportFee}
                            onChange={(e) => handleInlineRowChange(idx, 'selldiscountpercentage', e.target.value)}
                            className="h-8 text-right tabular-nums"
                            data-testid={`row-discount-${idx}`}
                          />
                        </td>

                        <td className="py-2.5 px-3 text-right text-xs font-medium text-slate-600 tabular-nums">
                          {row.tva_percentage}%
                        </td>

                        <td className="py-2.5 px-3 text-right font-medium text-slate-800 tabular-nums">
                          {row.sellcostprice_net_ht.toFixed(3)}
                        </td>

                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                          {row.totalWithTax.toFixed(3)}
                        </td>

                        {eligibility.canEdit && (
                          <td className="py-2.5 px-2 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveRow(idx)}
                              className="h-7 w-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                              title="Supprimer la ligne"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Totals Summary Footer */}
            <div className="flex justify-end pt-2">
              <div className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Total Net HT</span>
                  <span className="font-semibold text-slate-900 tabular-nums" data-testid="totals-net-ht">
                    {formatDT(totals.netHT)}
                  </span>
                </div>
                {totals.discount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Total Remises</span>
                    <span className="font-medium text-amber-800 tabular-nums">
                      -{formatDT(totals.discount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Total TVA</span>
                  <span className="font-semibold text-slate-900 tabular-nums" data-testid="totals-tva">
                    {formatDT(totals.tva)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Timbre Fiscal</span>
                  <span className="font-medium text-slate-800 tabular-nums">
                    {formatDT(totals.stampAmount)}
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between text-base font-bold text-slate-900">
                  <span>Nouveau Total TTC</span>
                  <span className="tabular-nums" data-testid="totals-ttc">
                    {formatDT(totals.totalTTC)}
                  </span>
                </div>
                {eligibility.isPartiallyPaid && (
                  <>
                    <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                      <span>Déjà réglé</span>
                      <span className="tabular-nums">{formatDT(eligibility.validPaid)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-bold text-amber-900">
                      <span>Nouveau reste à payer</span>
                      <span className="tabular-nums">{formatDT(newRemainingBalance)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialog for Partially Paid Invoices (Phase 5) */}
      <Dialog open={isConfirmModalOpen} onOpenChange={setIsConfirmModalOpen}>
        <DialogContent className="sm:max-w-lg" data-testid="partial-payment-confirm-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-950">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              Confirmer la modification ({loadedDoc.docnumber})
            </DialogTitle>
            <DialogDescription>
              Cette facture fournisseur est partiellement réglée. Vérifiez le récapitulatif avant d&apos;enregistrer.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-sm">
            <div className="grid grid-cols-3 gap-2 font-semibold text-xs uppercase text-slate-500 border-b pb-1.5">
              <span>Rubrique</span>
              <span className="text-right">Ancien</span>
              <span className="text-right">Nouveau</span>
            </div>
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              <span className="text-slate-600">Total HT</span>
              <span className="text-right text-slate-700">{formatDT(oldTotalHT)}</span>
              <span className="text-right font-semibold text-slate-900">{formatDT(totals.netHT)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 tabular-nums">
              <span className="text-slate-600">Total TVA</span>
              <span className="text-right text-slate-700">{formatDT(oldTotalTVA)}</span>
              <span className="text-right font-semibold text-slate-900">{formatDT(totals.tva)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 tabular-nums font-bold border-t pt-2">
              <span className="text-slate-900">Total TTC</span>
              <span className="text-right text-slate-700">{formatDT(oldTotalTTC)}</span>
              <span className="text-right text-amber-900">{formatDT(totals.totalTTC)}</span>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-1 text-xs">
              <div className="flex justify-between font-semibold text-emerald-800">
                <span>Déjà réglé (conservé)</span>
                <span className="tabular-nums">{formatDT(eligibility.validPaid)}</span>
              </div>
              <div className="flex justify-between font-bold text-amber-950">
                <span>Nouveau reste à payer</span>
                <span className="tabular-nums">{formatDT(newRemainingBalance)}</span>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsConfirmModalOpen(false)} disabled={isSubmitting}>
              Annuler
            </Button>
            <Button
              onClick={() => void executeUpdate()}
              disabled={isSubmitting}
              className="bg-amber-800 hover:bg-amber-900 text-white gap-1.5"
              data-testid="confirm-save-btn"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isSubmitting ? 'Enregistrement...' : 'Confirmer la modification'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Wood Lengths Dialog */}
      {woodDialogState.isOpen && woodDialogState.article && (
        woodDialogState.article.subcategory?.reference?.toUpperCase() === 'BD' ? (
          <WoodBdLengthsDialog
            isOpen={woodDialogState.isOpen}
            onClose={() => setWoodDialogState((prev) => ({ ...prev, isOpen: false }))}
            article={woodDialogState.article}
            currentLengths={woodDialogState.currentLengths}
            isPurchase={true}
            onSave={handleSaveWoodLengths}
          />
        ) : (
          <WoodLengthsDialog
            isOpen={woodDialogState.isOpen}
            onClose={() => setWoodDialogState((prev) => ({ ...prev, isOpen: false }))}
            article={woodDialogState.article}
            currentLengths={woodDialogState.currentLengths}
            availableStockDetails={[]}
            isPurchase={true}
            onSave={handleSaveWoodLengths}
          />
        )
      )}

      {/* Glass Surface Dialog */}
      {glassDialogState.isOpen && glassDialogState.article && (
        <GlassSurfaceDialog
          isOpen={glassDialogState.isOpen}
          onClose={() => setGlassDialogState((prev) => ({ ...prev, isOpen: false }))}
          article={glassDialogState.article}
          currentValue={glassDialogState.currentValue}
          onSave={handleSaveGlassSurface}
        />
      )}
    </DashboardLayout>
  );
}

export default function EditSupplierInvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-slate-50/50">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-amber-800" />
        </div>
      }
    >
      <EditSupplierInvoicePageContent />
    </Suspense>
  );
}
