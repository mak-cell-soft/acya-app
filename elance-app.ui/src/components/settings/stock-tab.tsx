'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  Loader2,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trees,
  X,
  XCircle,
} from 'lucide-react';
import { useAuthStore } from '@/store/use-auth-store';
import { useCategories } from '@/hooks/use-categories';
import {
  useBulkUpdateMerchandiseFlags,
  useMerchandiseSettings,
  useUpdateMerchandiseFlags,
} from '@/hooks/use-merchandise';
import type { MerchandiseSettingsQuery } from '@/types/merchandise';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { TablePagination } from '@/components/shared/table-pagination';

type TriStateFilter = 'all' | 'true' | 'false';

const SERVICE_LOCK_TOOLTIP =
  'Les articles de type Service doivent rester facturables et autoriser le stock négatif.';

const WOOD_FILTER_LABELS: Record<TriStateFilter, string> = {
  all: 'Tous types',
  true: 'Articles bois',
  false: 'Hors bois',
};

const INVOICIBLE_FILTER_LABELS: Record<TriStateFilter, string> = {
  all: 'Facturation : Tous',
  true: 'Facturable',
  false: 'Non facturable',
};

const NEGATIVE_STOCK_FILTER_LABELS: Record<TriStateFilter, string> = {
  all: 'Stock négatif : Tous',
  true: 'Autorisé',
  false: 'Bloqué',
};

function parseTriState(value: TriStateFilter): boolean | undefined {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

export function StockTab() {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'Admin' || user?.role === 'SuperAdmin';

  // Filter & Pagination state
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [woodFilter, setWoodFilter] = React.useState<TriStateFilter>('all');
  const [invoicibleFilter, setInvoicibleFilter] = React.useState<TriStateFilter>('all');
  const [negativeStockFilter, setNegativeStockFilter] = React.useState<TriStateFilter>('all');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(new Set());

  // Debounce search input
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
      setSelectedIds(new Set());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const query = React.useMemo<MerchandiseSettingsQuery>(
    () => ({
      search: debouncedSearch || undefined,
      categoryId: categoryFilter !== 'all' ? Number(categoryFilter) : undefined,
      isWood: parseTriState(woodFilter),
      isInvoicible: parseTriState(invoicibleFilter),
      allowNegativStock: parseTriState(negativeStockFilter),
      page,
      pageSize,
    }),
    [
      debouncedSearch,
      categoryFilter,
      woodFilter,
      invoicibleFilter,
      negativeStockFilter,
      page,
      pageSize,
    ]
  );

  const { data, isLoading, isFetching, isError, refetch } = useMerchandiseSettings(query, isAdmin);
  const { data: categories = [] } = useCategories();
  const updateFlagsMutation = useUpdateMerchandiseFlags();
  const bulkUpdateMutation = useBulkUpdateMerchandiseFlags();

  const selectedCategoryLabel = React.useMemo(() => {
    if (categoryFilter === 'all') {
      return 'Toutes catégories';
    }
    const matched = categories.find((cat) => String(cat.id) === categoryFilter);
    return matched ? matched.description || matched.reference || 'Catégorie' : 'Toutes catégories';
  }, [categories, categoryFilter]);

  const items = React.useMemo(() => data?.items ?? [], [data?.items]);
  const summary = data?.summary ?? {
    total: 0,
    invoicibleCount: 0,
    nonInvoicibleCount: 0,
    negativeStockAllowedCount: 0,
  };
  const totalCount = data?.totalCount ?? 0;

  const selectableItems = React.useMemo(
    () => items.filter((item) => !item.isService),
    [items]
  );

  const allPageSelected =
    selectableItems.length > 0 &&
    selectableItems.every((item) => selectedIds.has(item.id));

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    categoryFilter !== 'all' ||
    woodFilter !== 'all' ||
    invoicibleFilter !== 'all' ||
    negativeStockFilter !== 'all';

  if (!isAdmin) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-amber-200 bg-amber-50/70 p-8 text-center space-y-3"
      >
        <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-bold text-corp-blue-900 text-balance">
          Accès réservé aux administrateurs
        </h3>
        <p className="text-sm text-sand-600 max-w-md mx-auto">
          La configuration des règles de facturation et de stock négatif par marchandise est
          strictement réservée aux rôles Admin et SuperAdmin.
        </p>
      </div>
    );
  }

  const handleToggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(new Set(selectableItems.map((item) => item.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleToggleRow = (id: number, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const handleSingleFlagChange = (
    id: number,
    field: 'isInvoicible' | 'allowNegativStock',
    value: boolean
  ) => {
    updateFlagsMutation.mutate({
      id,
      payload: { [field]: value },
    });
  };

  const handleBulkAction = (payload: {
    isInvoicible?: boolean;
    allowNegativStock?: boolean;
  }) => {
    if (selectedIds.size === 0) return;
    bulkUpdateMutation.mutate(
      {
        merchandiseIds: Array.from(selectedIds),
        ...payload,
      },
      {
        onSuccess: () => {
          setSelectedIds(new Set());
        },
      }
    );
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setCategoryFilter('all');
    setWoodFilter('all');
    setInvoicibleFilter('all');
    setNegativeStockFilter('all');
    setPage(1);
    setSelectedIds(new Set());
  };

  const isMutating = updateFlagsMutation.isPending || bulkUpdateMutation.isPending;

  return (
    <TooltipProvider>
      <div className="space-y-6 animate-in fade-in duration-300">
        {/* Header & Info Banner */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-corp-blue-900 text-balance">
              Paramètres de Stock &amp; Facturation des Marchandises
            </h2>
            <p className="text-sm text-sand-500 mt-1">
              Configurez la facturabilité et l&apos;autorisation de stock négatif par marchandise.
              Chaque modification est enregistrée dans le journal d&apos;audit.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-10 px-4 rounded-xl border-corp-blue-100 text-corp-blue-800 hover:bg-corp-blue-50 font-semibold gap-2 active:scale-[0.96] transition-transform self-start md:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            Actualiser
          </Button>
        </div>

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-corp-blue-50 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-corp-blue-50 text-corp-blue-600 flex items-center justify-center shrink-0">
              <Package className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sand-400">
                Total Marchandises
              </p>
              <p
                data-testid="kpi-total"
                className="text-2xl font-bold text-corp-blue-900 tabular-nums mt-0.5"
              >
                {summary.total}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-emerald-100/80 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sand-400">
                Facturables
              </p>
              <p
                data-testid="kpi-invoicible"
                className="text-2xl font-bold text-emerald-700 tabular-nums mt-0.5"
              >
                {summary.invoicibleCount}
              </p>
            </div>
          </div>

          <div
            className={`bg-white rounded-2xl p-5 shadow-sm border flex items-center gap-4 ${
              summary.nonInvoicibleCount > 0 ? 'border-amber-200' : 'border-corp-blue-50'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                summary.nonInvoicibleCount > 0
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-sand-50 text-sand-400'
              }`}
            >
              <XCircle className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sand-400">
                Non Facturables
              </p>
              <p
                data-testid="kpi-non-invoicible"
                className={`text-2xl font-bold tabular-nums mt-0.5 ${
                  summary.nonInvoicibleCount > 0 ? 'text-amber-700' : 'text-corp-blue-900'
                }`}
              >
                {summary.nonInvoicibleCount}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-corp-blue-50 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sand-400">
                Stock Négatif Autorisé
              </p>
              <p
                data-testid="kpi-negative-allowed"
                className="text-2xl font-bold text-sky-700 tabular-nums mt-0.5"
              >
                {summary.negativeStockAllowedCount}
              </p>
            </div>
          </div>
        </div>

        {/* Filters Card */}
        <div className="bg-white rounded-2xl border border-corp-blue-50 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-corp-blue-900">
              <Filter className="w-4 h-4 text-corp-blue-600" />
              Filtres &amp; Recherche
            </div>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="h-8 px-3 rounded-lg text-xs font-semibold text-corp-blue-600 hover:bg-corp-blue-50 gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Réinitialiser
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
            {/* Search */}
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-sand-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                aria-label="Rechercher une marchandise"
                placeholder="Réf. article, colis ou désignation..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-10 h-10 rounded-xl bg-sand-50/60 border-corp-blue-100 focus:border-corp-blue-600"
              />
            </div>

            {/* Category filter */}
            <Select
              value={categoryFilter}
              onValueChange={(value) => {
                setCategoryFilter(value ?? 'all');
                setPage(1);
                setSelectedIds(new Set());
              }}
            >
              <SelectTrigger
                aria-label="Filtrer par catégorie"
                className="h-10 rounded-xl border-corp-blue-100 bg-sand-50/60"
              >
                <SelectValue placeholder="Catégorie">{selectedCategoryLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">Toutes catégories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={String(cat.id)}>
                    {cat.description || cat.reference}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Wood filter */}
            <Select
              value={woodFilter}
              onValueChange={(value) => {
                setWoodFilter((value as TriStateFilter) ?? 'all');
                setPage(1);
                setSelectedIds(new Set());
              }}
            >
              <SelectTrigger
                aria-label="Filtrer par type bois"
                className="h-10 rounded-xl border-corp-blue-100 bg-sand-50/60"
              >
                <SelectValue placeholder="Type article">{WOOD_FILTER_LABELS[woodFilter]}</SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">{WOOD_FILTER_LABELS.all}</SelectItem>
                <SelectItem value="true">{WOOD_FILTER_LABELS.true}</SelectItem>
                <SelectItem value="false">{WOOD_FILTER_LABELS.false}</SelectItem>
              </SelectContent>
            </Select>

            {/* Invoicible filter */}
            <Select
              value={invoicibleFilter}
              onValueChange={(value) => {
                setInvoicibleFilter((value as TriStateFilter) ?? 'all');
                setPage(1);
                setSelectedIds(new Set());
              }}
            >
              <SelectTrigger
                aria-label="Filtrer par facturabilité"
                className="h-10 rounded-xl border-corp-blue-100 bg-sand-50/60"
              >
                <SelectValue placeholder="Facturabilité">
                  {INVOICIBLE_FILTER_LABELS[invoicibleFilter]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">{INVOICIBLE_FILTER_LABELS.all}</SelectItem>
                <SelectItem value="true">{INVOICIBLE_FILTER_LABELS.true}</SelectItem>
                <SelectItem value="false">{INVOICIBLE_FILTER_LABELS.false}</SelectItem>
              </SelectContent>
            </Select>

            {/* Negative stock filter */}
            <Select
              value={negativeStockFilter}
              onValueChange={(value) => {
                setNegativeStockFilter((value as TriStateFilter) ?? 'all');
                setPage(1);
                setSelectedIds(new Set());
              }}
            >
              <SelectTrigger
                aria-label="Filtrer par stock négatif"
                className="h-10 rounded-xl border-corp-blue-100 bg-sand-50/60"
              >
                <SelectValue placeholder="Stock négatif">
                  {NEGATIVE_STOCK_FILTER_LABELS[negativeStockFilter]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="all">{NEGATIVE_STOCK_FILTER_LABELS.all}</SelectItem>
                <SelectItem value="true">{NEGATIVE_STOCK_FILTER_LABELS.true}</SelectItem>
                <SelectItem value="false">{NEGATIVE_STOCK_FILTER_LABELS.false}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Bulk Selection Action Bar */}
        {selectedIds.size > 0 && (
          <div
            data-testid="bulk-action-bar"
            className="rounded-2xl bg-corp-blue-900 text-white px-5 py-3.5 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center min-w-[28px] h-7 px-2 rounded-lg bg-corp-blue-600 text-xs font-bold tabular-nums">
                {selectedIds.size}
              </span>
              <span className="text-sm font-semibold">
                marchandise(s) sélectionnée(s)
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds(new Set())}
                className="h-8 px-2 text-xs text-corp-blue-200 hover:text-white hover:bg-white/10 rounded-lg gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Annuler
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={isMutating}
                onClick={() => handleBulkAction({ isInvoicible: true })}
                className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold active:scale-[0.96] transition-transform"
              >
                Rendre facturable
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isMutating}
                onClick={() => handleBulkAction({ isInvoicible: false })}
                className="h-9 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold active:scale-[0.96] transition-transform"
              >
                Marquer non facturable
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isMutating}
                onClick={() => handleBulkAction({ allowNegativStock: true })}
                className="h-9 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold active:scale-[0.96] transition-transform"
              >
                Autoriser stock négatif
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isMutating}
                onClick={() => handleBulkAction({ allowNegativStock: false })}
                className="h-9 px-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold active:scale-[0.96] transition-transform"
              >
                Bloquer stock négatif
              </Button>
            </div>
          </div>
        )}

        {/* Data Table */}
        <div className="rounded-2xl border border-corp-blue-50 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-corp-blue-50/30 hover:bg-corp-blue-50/30 border-corp-blue-50">
                  <TableHead className="w-12 text-center">
                    <Checkbox
                      aria-label="Sélectionner toutes les marchandises de la page"
                      checked={allPageSelected}
                      disabled={selectableItems.length === 0 || isMutating}
                      onCheckedChange={(checked) => handleToggleSelectAll(Boolean(checked))}
                    />
                  </TableHead>
                  <TableHead className="text-corp-blue-900 font-bold">Article &amp; Colis</TableHead>
                  <TableHead className="text-corp-blue-900 font-bold">Catégorie</TableHead>
                  <TableHead className="text-corp-blue-900 font-bold text-right">Stock Total</TableHead>
                  <TableHead className="text-corp-blue-900 font-bold text-center">Facturable</TableHead>
                  <TableHead className="text-corp-blue-900 font-bold text-center">Stock Négatif</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-3 text-sand-400">
                        <Loader2 className="w-7 h-7 animate-spin text-corp-blue-600" />
                        <span className="text-sm font-medium">
                          Chargement des paramètres de marchandises...
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : isError ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <AlertTriangle className="w-7 h-7 text-rose-500" />
                        <p className="text-sm font-semibold text-corp-blue-900">
                          Impossible de charger la liste des marchandises.
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => refetch()}
                          className="rounded-xl border-corp-blue-200 text-corp-blue-700"
                        >
                          Réessayer
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-44 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-sand-400">
                        <Package className="w-8 h-8 text-sand-300" />
                        <p className="text-sm font-semibold text-corp-blue-900">
                          {hasActiveFilters
                            ? 'Aucune marchandise ne correspond aux filtres appliqués.'
                            : 'Aucune marchandise enregistrée.'}
                        </p>
                        {hasActiveFilters && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={handleResetFilters}
                            className="text-xs text-corp-blue-600"
                          >
                            Effacer les filtres
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    const formattedStock = item.totalStockQuantity.toLocaleString('fr-FR', {
                      maximumFractionDigits: 3,
                    });

                    return (
                      <TableRow
                        key={item.id}
                        className={`border-corp-blue-50 transition-colors ${
                          isSelected ? 'bg-corp-blue-50/40' : 'hover:bg-sand-50/40'
                        }`}
                      >
                        <TableCell className="text-center">
                          <Checkbox
                            aria-label={`Sélectionner ${item.articleReference} ${item.packageReference}`}
                            checked={isSelected}
                            disabled={item.isService || isMutating}
                            onCheckedChange={(checked) => handleToggleRow(item.id, Boolean(checked))}
                          />
                        </TableCell>

                        <TableCell>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-corp-blue-900">
                                {item.articleReference || `#${item.articleId}`}
                              </span>
                              {item.packageReference && (
                                <Badge
                                  variant="outline"
                                  className="text-[11px] font-mono bg-sand-50 border-corp-blue-100 text-corp-blue-700"
                                >
                                  {item.packageReference}
                                </Badge>
                              )}
                              {item.isWood && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] bg-amber-50 text-amber-800 border border-amber-200 gap-1"
                                >
                                  <Trees className="w-3 h-3" />
                                  Bois
                                </Badge>
                              )}
                              {item.isService && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 gap-1"
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  Service
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-sand-500 line-clamp-1">
                              {item.description || item.articleDescription || '—'}
                            </p>
                          </div>
                        </TableCell>

                        <TableCell className="text-sm text-corp-blue-800 font-medium">
                          {item.categoryName || '—'}
                        </TableCell>

                        <TableCell className="text-right font-mono text-sm font-bold tabular-nums">
                          <span
                            className={
                              item.totalStockQuantity < 0
                                ? 'text-rose-600'
                                : item.totalStockQuantity === 0
                                  ? 'text-sand-400'
                                  : 'text-corp-blue-900'
                            }
                          >
                            {formattedStock}
                          </span>
                          {item.unit && (
                            <span className="ml-1 text-xs font-sans font-medium text-sand-400">
                              {item.unit}
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="inline-flex items-center justify-center gap-2">
                            {item.isService ? (
                              <Tooltip>
                                <TooltipTrigger
                                  render={<span className="inline-flex items-center" />}
                                >
                                  <Switch
                                    aria-label={`Facturable pour ${item.articleReference} ${item.packageReference}`}
                                    checked={item.isInvoicible}
                                    disabled
                                    className="data-checked:bg-emerald-600"
                                  />
                                </TooltipTrigger>
                                <TooltipContent>{SERVICE_LOCK_TOOLTIP}</TooltipContent>
                              </Tooltip>
                            ) : (
                              <Switch
                                aria-label={`Facturable pour ${item.articleReference} ${item.packageReference}`}
                                checked={item.isInvoicible}
                                disabled={isMutating}
                                onCheckedChange={(checked) =>
                                  handleSingleFlagChange(item.id, 'isInvoicible', Boolean(checked))
                                }
                                className="data-checked:bg-emerald-600"
                              />
                            )}
                            <span
                              className={`text-[11px] font-semibold min-w-[76px] text-left ${
                                item.isInvoicible ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {item.isInvoicible ? 'Facturable' : 'Non fact.'}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="text-center">
                          <div className="inline-flex items-center justify-center gap-2">
                            {item.isService ? (
                              <Tooltip>
                                <TooltipTrigger
                                  render={<span className="inline-flex items-center" />}
                                >
                                  <Switch
                                    aria-label={`Stock négatif pour ${item.articleReference} ${item.packageReference}`}
                                    checked={item.allowNegativStock}
                                    disabled
                                    className="data-checked:bg-sky-600"
                                  />
                                </TooltipTrigger>
                                <TooltipContent>{SERVICE_LOCK_TOOLTIP}</TooltipContent>
                              </Tooltip>
                            ) : (
                              <Switch
                                aria-label={`Stock négatif pour ${item.articleReference} ${item.packageReference}`}
                                checked={item.allowNegativStock}
                                disabled={isMutating}
                                onCheckedChange={(checked) =>
                                  handleSingleFlagChange(
                                    item.id,
                                    'allowNegativStock',
                                    Boolean(checked)
                                  )
                                }
                                className="data-checked:bg-sky-600"
                              />
                            )}
                            <span
                              className={`text-[11px] font-semibold min-w-[60px] text-left ${
                                item.allowNegativStock ? 'text-sky-700' : 'text-sand-400'
                              }`}
                            >
                              {item.allowNegativStock ? 'Autorisé' : 'Bloqué'}
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {!isLoading && !isError && totalCount > 0 && (
            <TablePagination
              currentPage={page}
              pageSize={pageSize}
              totalItems={totalCount}
              onPageChange={(nextPage) => {
                setPage(nextPage);
                setSelectedIds(new Set());
              }}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
                setSelectedIds(new Set());
              }}
              pageSizeOptions={[15, 25, 50, 100]}
            />
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}
