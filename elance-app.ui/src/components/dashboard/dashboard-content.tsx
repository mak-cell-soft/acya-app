'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/use-auth-store';
import {
  useCaisseBalance,
  useCaisseMovements,
  useCaisseExpenses,
  useAddCaisseMovement,
  useReverseCaisseMovement
} from '@/hooks/use-caisse';
import { resolveOperatorDisplayName } from '@/lib/user-display';
import { useDashboardPayments } from '@/hooks/use-dashboard-payments';
import { useStockHealthBySubCategory } from '@/hooks/use-analytics-kpis';
import { useDocumentsByType } from '@/hooks/use-documents';
import { DocumentTypes } from '@/types/document';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { caisseService } from '@/services/treasury/caisse.service';

import { toast } from 'sonner';
import { usePermissionGuard } from '@/hooks/use-permission-guard';
import { InstrumentsTable } from '@/components/dashboard/instruments-table';
import { PaymentDeepSearchCard } from '@/components/dashboard/payment-deep-search-card';
import { CustomerRecouvrementDialog } from '@/components/customers/customer-recouvrement-dialog';
import { PrintVariantDialog } from '@/components/print/print-trigger-button';
import { CustomerSingleBatchConversionModal } from '@/components/sales/customer-single-batch-conversion-modal';

// UI components from shadcn library
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { TablePagination } from '@/components/shared/table-pagination';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// Recharts components for beautiful visualization
import { 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  Tooltip as ChartTooltip, 
  Legend as ChartLegend,
  BarChart, 
  Bar, 
  XAxis, 
  YAxis,
  CartesianGrid
} from 'recharts';

import { 
  Users, 
  CreditCard, 
  Activity, 
  DollarSign,
  Plus,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Trash2,
  Loader2,
  Calendar,
  Settings,
  ShoppingCart,
  Layers,
  Sparkles,
  Search,
  CheckCircle2,
  Clock,
  User,
  FileText,
  Truck,
  RefreshCw,
  AlertTriangle,
  Printer
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

export function DashboardContent() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { hasAnyPermission, hasPermission, isAdmin } = usePermissionGuard();
  
  // NOTE: Auth store hook to fetch current logged-in user profile, role, and sales site context.
  const { user } = useAuthStore();
  const siteId = user?.defaultSiteId ? Number(user.defaultSiteId) : undefined;
  const siteName = user?.defaultSite || '';
  
  // ── STATE MANAGEMENT ──
  // timelineDate filters both the movements in the horizontal caisse track and the dashboard payments list
  const [timelineDate, setTimelineDate] = React.useState<Date>(new Date());
  // Caisse action state: ENTREE or SORTIE movement dialog
  const [movementModalType, setMovementModalType] = React.useState<'ENTREE' | 'SORTIE' | null>(null);
  const [printedRemise, setPrintedRemise] = React.useState<any | null>(null);
  const [isCustomerInvoiceModalOpen, setIsCustomerInvoiceModalOpen] = React.useState(false);
  
  // Form states for adding cash movements
  const [movementAmount, setMovementAmount] = React.useState<string>('');
  const [movementReason, setMovementReason] = React.useState<string>('');
  const [movementReference, setMovementReference] = React.useState<string>('');
  const [movementNotes, setMovementNotes] = React.useState<string>('');
  const [movementIdempotencyKey, setMovementIdempotencyKey] = React.useState<string>('');

  // Reversal modal state (replaces hard delete)
  const [reversingMovement, setReversingMovement] = React.useState<{ id: number; reason: string; amount: number } | null>(null);
  const [reversalReason, setReversalReason] = React.useState<string>('');

  // Granular Caisse permissions derived from user role & permissions map
  const caissePerms = user?.permissions?.caisse;
  const canApprovisionner = isAdmin || Boolean(caissePerms?.canApprovisionner);
  const canInitSolde = isAdmin || Boolean(caissePerms?.canInitSolde);
  const canAutreEntree = isAdmin || Boolean(caissePerms?.canAutreEntree);
  const canRemiseCentrale = isAdmin || Boolean(caissePerms?.canRemiseCentrale || caissePerms?.canAdd);
  const canDepenseDivers = isAdmin || Boolean(caissePerms?.canDepenseDivers || caissePerms?.canAdd);
  const canReverseCaisse = isAdmin || Boolean(caissePerms?.canReverse);
  const canViewExpenseHistory = isAdmin || Boolean(caissePerms?.canViewExpenseHistory);
  const canOpenEntreeModal = canApprovisionner || canInitSolde || canAutreEntree;
  const canOpenSortieModal = canRemiseCentrale || canDepenseDivers;
  
  // Pagination states for payments table
  const [paymentsPage, setPaymentsPage] = React.useState(1);
  const [paymentsPageSize, setPaymentsPageSize] = React.useState(5);

  const [isEditPaymentModalOpen, setIsEditPaymentModalOpen] = React.useState(false);
  const [editingDashboardPayment, setEditingDashboardPayment] = React.useState<any>(null);

  const [selectedStockSubCatId, setSelectedStockSubCatId] = React.useState<number | undefined>(undefined);

  // ── API/DATA FETCHING ──
  // React Query signals invalidation on successful mutations automatically
  const { data: balanceData, isLoading: isBalanceLoading } = useCaisseBalance(siteId);
  const caisseBalance = balanceData?.currentBalance ?? 0;

  const { data: movements = [], isLoading: isMovementsLoading } = useCaisseMovements(siteId, 100, timelineDate);
  const { data: dailyExpenses } = useCaisseExpenses(siteId, timelineDate, canViewExpenseHistory);

  // Payments filtering based on timeline date and user permissions
  const { data: payments = [], isLoading: isPaymentsLoading } = useDashboardPayments(
    timelineDate, 
    user?.id ? Number(user.id) : undefined, 
    'customer'
  );


  
  // Fetch client invoices (type = 6) to calculate daily sales and 7-day bar chart
  const { data: invoices = [], isLoading: isInvoicesLoading } = useDocumentsByType(DocumentTypes.customerInvoice);

  // Stock health data for connected site
  const { data: stockHealth, isLoading: isLoadingStockHealth } = useStockHealthBySubCategory(siteId);

  // Mutations
  const addMovementMutation = useAddCaisseMovement();
  const reverseMovementMutation = useReverseCaisseMovement();

  // Reset default reason and generate fresh idempotency key when modal opens
  React.useEffect(() => {
    if (movementModalType === 'ENTREE') {
      setMovementReason('APPROVISIONNEMENT');
    } else if (movementModalType === 'SORTIE') {
      setMovementReason('REMISE_CENTRALE');
    }
    // Clean inputs
    setMovementAmount('');
    setMovementReference('');
    setMovementNotes('');
    if (movementModalType !== null) {
      const key = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `caisse-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setMovementIdempotencyKey(key);
    } else {
      setMovementIdempotencyKey('');
    }
  }, [movementModalType]);

  // ── CALCULATIONS & DATA TRANSFORMS ──

  // Today's Sales Calculation
  const dailySales = React.useMemo(() => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    return invoices
      .filter((inv) => {
        const invDateStr = format(new Date(inv.creationdate), 'yyyy-MM-dd');
        return invDateStr === todayStr;
      })
      .reduce((sum, inv) => sum + (inv.total_net_ttc || 0), 0);
  }, [invoices]);

  // Sales Chart: last 7 days aggregation
  const salesChartData = React.useMemo(() => {
    const data = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dStr = format(d, 'yyyy-MM-dd');
      
      const dayTotal = invoices
        .filter((inv) => format(new Date(inv.creationdate), 'yyyy-MM-dd') === dStr)
        .reduce((sum, inv) => sum + (inv.total_net_ttc || 0), 0);

      data.push({
        name: format(d, 'EEE dd', { locale: fr }),
        total: dayTotal,
      });
    }
    return data;
  }, [invoices]);

  // Payment totals split by payment method
  const paymentMethodTotals = React.useMemo(() => {
    const totals: Record<string, number> = {};
    const methodConfigs: Record<string, { icon: any; color: string; bg: string }> = {
      'CASH': { icon: DollarSign, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-100' },
      'ESPECE': { icon: DollarSign, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-100' },
      'CHEQUE': { icon: CreditCard, color: 'text-amber-600', bg: 'bg-amber-50 border-amber-100' },
      'VIREMENT': { icon: Layers, color: 'text-blue-600', bg: 'bg-blue-50 border-blue-100' },
      'CARTE': { icon: Sparkles, color: 'text-purple-600', bg: 'bg-purple-50 border-purple-100' },
      'TRAITE': { icon: Activity, color: 'text-rose-600', bg: 'bg-rose-50 border-rose-100' }
    };

    payments.forEach((p) => {
      const method = (p.paymentMethod || 'AUTRE').toUpperCase();
      totals[method] = (totals[method] || 0) + p.amount;
    });

    return Object.keys(totals).map((method) => {
      const config = methodConfigs[method] || { icon: DollarSign, color: 'text-sand-400', bg: 'bg-sand-50 border-sand-100' };
      return {
        method,
        total: totals[method],
        icon: config.icon,
        color: config.color,
        bg: config.bg
      };
    });
  }, [payments]);

  // Paginated Payments Table list
  const paginatedPayments = React.useMemo(() => {
    const start = (paymentsPage - 1) * paymentsPageSize;
    return payments.slice(start, start + paymentsPageSize);
  }, [payments, paymentsPage, paymentsPageSize]);

  // Check if timeline is pointing to today to disable forward nav
  const isTimelineToday = timelineDate.toDateString() === new Date().toDateString();

  const handlePrevDay = () => {
    const d = new Date(timelineDate);
    d.setDate(d.getDate() - 1);
    setTimelineDate(d);
  };

  const handleNextDay = () => {
    if (isTimelineToday) return;
    const d = new Date(timelineDate);
    d.setDate(d.getDate() + 1);
    setTimelineDate(d);
  };

  const handleGoToToday = () => {
    setTimelineDate(new Date());
  };

  const MOVEMENT_REASONS: Record<string, string> = {
    SOLDE_INITIAL: 'Solde Initial',
    APPROVISIONNEMENT: 'Approvisionnement',
    AUTRE: 'Autre Entrée',
    REMISE_CENTRALE: 'Remise à la Caisse Principale',
    DEPENSE_DIVERS: 'Dépense Divers',
    ENCAISSEMENT: 'Encaissement Client',
    RECOUVREMENT: 'Recouvrement Client',
    REGLEMENT_FOURNISSEUR: 'Règlement Fournisseur',
    VERSEMENT_BANQUE: 'Versement en Banque'
  };

  // Helper to format C# movement reasons to user-friendly titles
  const formatReason = (reason: string) => {
    if (!reason) return '';
    if (MOVEMENT_REASONS[reason]) return MOVEMENT_REASONS[reason];
    return reason
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  };

  // ── CAISSE MOVEMENT ACTIONS ──
  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteId) return;

    const amount = Number(movementAmount);
    if (isNaN(amount) || amount <= 0) {
      toast.error('Le montant doit être strictement supérieur à zéro.');
      return;
    }

    if (movementModalType === 'SORTIE' && amount > caisseBalance) {
      toast.error('Solde insuffisant dans la caisse');
      return;
    }

    if ((movementReason === 'AUTRE' || movementReason === 'DEPENSE_DIVERS') && !movementNotes.trim()) {
      toast.error(
        movementReason === 'DEPENSE_DIVERS'
          ? 'Un libellé / motif de dépense est obligatoire.'
          : 'Une justification est obligatoire pour une entrée exceptionnelle.'
      );
      return;
    }

    await addMovementMutation.mutateAsync({
      salesSiteId: siteId,
      type: movementModalType!,
      amount,
      reason: movementReason,
      reference: movementReference || undefined,
      notes: movementNotes.trim() || undefined,
      createdByUserId: user?.id,
      idempotencyKey: movementIdempotencyKey || undefined
    });

    setMovementModalType(null);
  };

  const handleConfirmReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingMovement || !siteId) return;
    if (!reversalReason.trim()) {
      toast.error("Un motif d'annulation est obligatoire.");
      return;
    }

    await reverseMovementMutation.mutateAsync({
      id: reversingMovement.id,
      reason: reversalReason.trim(),
      salesSiteId: siteId,
    });
    setReversingMovement(null);
    setReversalReason('');
  };

  // Colors mapping for Recharts Doughnut/Pie Charts
  const chartColors = {
    green: '#1D9E75',
    orange: '#D4AF37',
    red: '#EF5350',
    lightGreen: '#EAF3EE',
    lightOrange: '#FAF6EA',
  };

  // Loading indicator for background operations
  const isGlobalLoading = isBalanceLoading || isInvoicesLoading;

  const renderStockHealth = () => {
    if (isLoadingStockHealth) {
      return (
        <div className="h-[220px] w-full bg-corp-blue-50/30 animate-pulse rounded-2xl flex items-center justify-center">
          <span className="text-corp-blue-300 font-medium">Chargement des données...</span>
        </div>
      );
    }

    if (!stockHealth || stockHealth.length === 0) {
      return (
        <div className="h-[220px] w-full flex items-center justify-center bg-sand-50 rounded-2xl text-sand-400 text-sm">
          Aucune donnée de stock trouvée
        </div>
      );
    }

    const selectedData = stockHealth.find(s => s.subCategoryId === selectedStockSubCatId) || stockHealth[0];
    const articles = selectedData?.articleStocks || [];

    if (articles.length === 0) {
      return (
        <div className="h-[220px] w-full flex items-center justify-center bg-sand-50 rounded-2xl text-sand-400 text-sm">
          Aucun article en stock dans cette sous-catégorie
        </div>
      );
    }

    return (
      <div className="h-[220px] w-full flex flex-col gap-4">
        <ResponsiveContainer width="100%" height="80%" minWidth={1} minHeight={1}>
          <BarChart data={articles} margin={{ top: 20, right: 30, left: 20, bottom: 25 }} barGap={6}>
            <defs>
              <linearGradient id="colorHealthy" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity={1} />
                <stop offset="100%" stopColor="#059669" stopOpacity={0.8} />
              </linearGradient>
              <linearGradient id="colorWarning" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FBBF24" stopOpacity={1} />
                <stop offset="100%" stopColor="#D97706" stopOpacity={0.8} />
              </linearGradient>
              <linearGradient id="colorDanger" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FB7185" stopOpacity={1} />
                <stop offset="100%" stopColor="#E11D48" stopOpacity={0.8} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" strokeOpacity={0.5} />
            <XAxis 
              dataKey="articleName" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }} 
              dy={15} 
              angle={-45}
              textAnchor="end"
              height={70}
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#64748B', fontSize: 12, fontWeight: 500 }}
              dx={-10}
            />
            <ChartTooltip 
              cursor={{ fill: '#F8FAFC', opacity: 0.6 }}
              content={({ active, payload, label }) => {
                if (active && payload && payload.length) {
                  return (
                    <div className="bg-white/95 backdrop-blur-md border border-corp-blue-100 shadow-2xl rounded-2xl p-4 min-w-[200px] animate-in fade-in zoom-in-95 duration-200">
                      <p className="font-bold text-corp-blue-950 mb-3 border-b border-corp-blue-50 pb-2">{label}</p>
                      <div className="space-y-2">
                        {payload.map((entry: any, index: number) => {
                          // Handle custom colors for the first bar (Stock Actuel) which uses cells
                          const isCustomColor = entry.name === 'Stock Actuel' && entry.payload;
                          let dotColor = entry.color;
                          if (isCustomColor) {
                            if (entry.payload.currentStock <= entry.payload.minimumStock && entry.payload.minimumStock > 0) dotColor = '#E11D48';
                            else if (entry.payload.currentStock <= entry.payload.minimumStock * 1.2 && entry.payload.minimumStock > 0) dotColor = '#F59E0B';
                            else dotColor = '#10B981';
                          }
                          return (
                            <div key={index} className="flex items-center justify-between gap-6">
                              <div className="flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full shadow-sm" style={{ backgroundColor: dotColor }} />
                                <span className="text-sm text-sand-500 font-medium">{entry.name}</span>
                              </div>
                              <span className="font-black text-corp-blue-900 font-mono text-sm">{entry.value}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <ChartLegend 
              verticalAlign="top" 
              align="right" 
              iconType="circle" 
              wrapperStyle={{ paddingBottom: '30px' }}
            />
            <Bar dataKey="currentStock" name="Stock Actuel" radius={[6, 6, 0, 0]} barSize={24} animationDuration={1200} animationEasing="ease-out">
              {articles.map((entry, index) => {
                let colorId = 'url(#colorHealthy)'; // healthy
                if (entry.currentStock <= entry.minimumStock && entry.minimumStock > 0) {
                  colorId = 'url(#colorDanger)'; // danger
                } else if (entry.currentStock <= entry.minimumStock * 1.2 && entry.minimumStock > 0) {
                  colorId = 'url(#colorWarning)'; // warning
                }
                return <Cell key={`cell-${index}`} fill={colorId} />;
              })}
            </Bar>
            <Bar dataKey="minimumStock" name="Stock Minimum" fill="#CBD5E1" radius={[6, 6, 0, 0]} barSize={24} opacity={0.6} animationDuration={1200} animationEasing="ease-out" />
          </BarChart>
        </ResponsiveContainer>
        <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
          {articles.filter(a => a.currentStock <= a.minimumStock && a.minimumStock > 0).map(a => (
            <div key={a.articleId} className="whitespace-nowrap bg-rose-50 border border-rose-200 text-rose-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-3 h-3" />
              {a.articleName}: {a.currentStock} / {a.minimumStock} min
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-10">
      
      {/* ── HEADER & WELCOME ── */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <motion.h1 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="text-3xl md:text-4xl font-bold tracking-tight text-corp-blue-900"
          >
            Tableau de bord
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: "easeOut" }}
            className="text-sand-400 mt-2 font-medium"
          >
            Bienvenue, <span className="text-corp-blue-600 font-bold">{user?.fullname}</span>. Voici l'activité générale de votre caisse et de vos parcs.
          </motion.p>
        </div>
        
        {/* Action shortcuts */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.16, ease: "easeOut" }}
          className="flex items-center gap-3"
        >
          <Button 
            size="lg" 
            variant="outline" 
            onClick={() => {
              if (!hasPermission('sales', 'canAdd')) {
                toast.error("Vous n'avez pas la permission de créer des factures.");
                return;
              }
              setIsCustomerInvoiceModalOpen(true);
            }}
            className={cn(
              "h-12 rounded-xl border-corp-blue-100 text-corp-blue-600 hover:bg-corp-blue-50 font-bold",
              !hasPermission('sales', 'canAdd') && "opacity-50 cursor-not-allowed"
            )}
          >
            Facturer
          </Button>
          <Button 
            size="lg" 
            onClick={() => {
              if (!hasPermission('sales', 'canAdd')) {
                toast.error("Vous n'avez pas la permission de créer des ventes.");
                return;
              }
              router.push('/sales');
            }}
            className={cn(
              "h-12 rounded-xl bg-corp-blue-600 text-white hover:bg-corp-blue-800 font-bold shadow-lg shadow-corp-blue-600/20 gap-2 px-6",
              !hasPermission('sales', 'canAdd') && "opacity-50 cursor-not-allowed"
            )}
          >
            <Plus className="w-5 h-5" /> Nouvelle Vente
          </Button>
        </motion.div>
      </header>

      {/* ── SHORTCUTS CONTAINER ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {[
          { title: 'Clients', icon: Users, path: '/customers', module: 'customers' as const, color: 'text-blue-600 bg-blue-50 border-blue-100/50' },
          { title: 'Fournisseurs', icon: Truck, path: '/suppliers', module: 'providers' as const, color: 'text-amber-600 bg-amber-50 border-amber-100/50' },
          { title: 'Ventes', icon: ShoppingCart, path: '/sales', module: 'sales' as const, color: 'text-emerald-600 bg-emerald-50 border-emerald-100/50' },
          { title: 'Comptabilité', icon: FileText, path: '/accounting', module: 'accounting' as const, color: 'text-purple-600 bg-purple-50 border-purple-100/50' },
          { title: 'Paramètres', icon: Settings, path: '/settings', module: 'configuration' as const, color: 'text-sand-400 bg-sand-50 border-sand-100/50' }
        ].map((item, i) => {
          const hasAccess = item.module === 'configuration' 
            ? (isAdmin || hasAnyPermission('configuration')) 
            : hasAnyPermission(item.module);

          return (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 + 0.1, duration: 0.4 }}
            >
              <Card 
                onClick={() => {
                  if (!hasAccess) {
                    toast.error(`Vous n'avez pas l'autorisation d'accéder au module ${item.title}.`);
                    return;
                  }
                  router.push(item.path);
                }}
                className={cn(
                  "border border-transparent bg-white shadow-none rounded-[16px] group transition-[border-color,transform,box-shadow,scale] duration-200 ease-out",
                  !hasAccess 
                    ? "opacity-40 cursor-not-allowed grayscale" 
                    : "cursor-pointer hover:border-corp-blue-600 hover:-translate-y-0.5 hover:shadow-md hover:shadow-corp-blue-900/5 active:scale-[0.96]"
                )}
              >
                <CardContent className="p-3 flex flex-row items-center justify-start text-left gap-3">
                  <div className={cn("w-10 h-10 shrink-0 rounded-xl flex items-center justify-center", item.color)}>
                    <item.icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] lg:text-[11px] font-bold text-corp-blue-900 uppercase tracking-wider truncate">{item.title}</span>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* ── CAISSE SECTION (GLASSMORPHISM / EDITORIAL LUXURY) ── */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.6 }}
      >
        <Card className="border-corp-blue-100/50 bg-white/70 backdrop-blur-md rounded-2xl overflow-hidden shadow-sm">
          <CardContent className="p-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 pb-6 border-b border-corp-blue-50">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-corp-blue-50 text-corp-blue-600 flex items-center justify-center font-bold">
                  <DollarSign className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-[0.7rem] font-bold text-sand-400 uppercase tracking-widest">
                    Caisse Point de Vente (Espèces) {siteName ? `— ${siteName}` : ''}
                  </p>
                  <div className="flex items-baseline gap-2 mt-1">
                    <h2 className="text-3xl font-black text-corp-blue-900 tracking-tight">
                      {caisseBalance.toFixed(3)}
                    </h2>
                    <span className="text-sm font-bold text-corp-blue-600">TND</span>
                  </div>
                </div>
              </div>

              {/* Cash operations triggers */}
              <div className="flex items-center gap-3">
                {canOpenEntreeModal && (
                  <Button
                    onClick={() => setMovementModalType('ENTREE')}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-11 px-5 gap-2"
                  >
                    <ArrowDownLeft className="w-4 h-4" /> Approvisionner
                  </Button>
                )}
                {canOpenSortieModal && (
                  <Button
                    onClick={() => setMovementModalType('SORTIE')}
                    className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold h-11 px-5 gap-2"
                  >
                    <ArrowUpRight className="w-4 h-4" /> Remise caisse
                  </Button>
                )}
              </div>
            </div>

            {/* ── HORIZONTAL TIMELINE RECAP ── */}
            <div className="mt-8 space-y-6">
              
              {/* Timeline Header controls */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-xs font-bold text-sand-400 uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-corp-blue-600" />
                  Mouvements de Caisse
                </span>

                <div className="flex items-center gap-2">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    onClick={handlePrevDay}
                    className="h-8 w-8 rounded-lg text-corp-blue-600 hover:bg-corp-blue-50"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </Button>

                  <Popover>
                    <PopoverTrigger asChild>
                      <button className={cn(
                        "px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 hover:opacity-80 transition-opacity",
                        isTimelineToday ? "bg-corp-blue-50 border-corp-blue-100 text-corp-blue-800" : "bg-white border-border text-sand-400"
                      )}>
                        <Calendar className="w-3.5 h-3.5" />
                        {isTimelineToday ? "Aujourd'hui" : format(timelineDate, 'EEE dd MMM yyyy', { locale: fr })}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 rounded-2xl border-corp-blue-100 shadow-2xl" align="center">
                      <CalendarComponent
                        mode="single"
                        selected={timelineDate}
                        onSelect={(d) => d && setTimelineDate(d)}
                        autoFocus
                        locale={fr}
                      />
                    </PopoverContent>
                  </Popover>

                  <Button 
                    variant="ghost" 
                    size="icon" 
                    onClick={handleNextDay}
                    disabled={isTimelineToday}
                    className="h-8 w-8 rounded-lg text-corp-blue-600 hover:bg-corp-blue-50 disabled:opacity-30"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </Button>
                </div>

                {!isTimelineToday && (
                  <Button 
                    variant="link" 
                    onClick={handleGoToToday}
                    className="text-xs text-corp-blue-600 font-bold p-0 h-auto hover:text-corp-blue-800"
                  >
                    Revenir à aujourd'hui
                  </Button>
                )}
              </div>

              {/* Timeline track / lists */}
              {isMovementsLoading ? (
                <div className="h-28 flex items-center justify-center text-sand-300">
                  <Loader2 className="w-6 h-6 animate-spin text-corp-blue-600 mr-2" />
                  Chargement de la timeline...
                </div>
              ) : movements.length === 0 ? (
                <div className="h-28 border border-dashed border-corp-blue-100 rounded-2xl flex flex-col items-center justify-center text-center p-4">
                  <p className="text-sm font-bold text-sand-400">Aucun mouvement enregistré pour cette journée.</p>
                </div>
              ) : (
                <div className="relative overflow-x-auto py-8 px-2 scrollbar-thin">
                  <div className="flex items-center min-w-max gap-12 relative">
                    
                    {/* Horizontal connector line */}
                    <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-corp-blue-100/50 -translate-y-1/2 z-0" />

                    {movements.map((m: any, index: number) => {
                      const isEven = index % 2 === 0;
                      const isEntree = m.type === 'ENTREE';
                      
                      return (
                        <div 
                          key={m.id}
                          className={cn(
                            "flex flex-col items-center relative z-10 w-44 group",
                            isEven ? "justify-end pb-8" : "justify-start pt-8"
                          )}
                        >
                          {/* Value layout - zigzag: even displays amount on top */}
                          {isEven && (
                            <div className="text-center mb-3">
                              <span className={cn(
                                "text-xs font-black tracking-tight",
                                isEntree ? "text-emerald-600" : "text-rose-600"
                              )}>
                                {isEntree ? '+' : '−'}{Number(m.amount).toFixed(3)} <small className="text-[0.6rem] font-bold">TND</small>
                              </span>
                            </div>
                          )}

                          {/* Node dot trigger */}
                          <div className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center relative border-2 shadow-sm transition-all duration-300 group-hover:scale-110",
                            isEntree 
                              ? "bg-emerald-50 border-emerald-500 text-emerald-600 group-hover:bg-emerald-500 group-hover:text-white" 
                              : "bg-rose-50 border-rose-500 text-rose-600 group-hover:bg-rose-500 group-hover:text-white"
                          )}>
                            {/* Pulse for first item today */}
                            {index === 0 && isTimelineToday && (
                              <span className={cn(
                                "absolute inset-0 rounded-full animate-ping opacity-75 z-[-1]",
                                isEntree ? "bg-emerald-400" : "bg-rose-400"
                              )} />
                            )}
                            {isEntree ? <ArrowDownLeft className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                          </div>

                          {/* Value layout - zigzag: odd displays amount at bottom */}
                          {!isEven && (
                            <div className="text-center mt-3">
                              <span className={cn(
                                "text-xs font-black tracking-tight",
                                isEntree ? "text-emerald-600" : "text-rose-600"
                              )}>
                                {isEntree ? '+' : '−'}{Number(m.amount).toFixed(3)} <small className="text-[0.6rem] font-bold">TND</small>
                              </span>
                            </div>
                          )}

                          {/* Text indicators */}
                          <div className={cn("text-center mt-2 flex flex-col items-center", isEven ? "" : "order-first mb-2 mt-0")}>
                            <span className="text-[0.7rem] font-bold text-corp-blue-900 leading-tight">
                              {formatReason(m.reason)}
                            </span>
                            <span className="text-[0.65rem] text-sand-300 font-bold mt-0.5">
                              {format(new Date(m.movementDate), 'HH:mm')}
                            </span>
                            {m.status === 'REVERSED' && (
                              <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded text-[0.6rem] font-bold text-amber-700 bg-amber-50 border border-amber-200">
                                Annulé
                              </span>
                            )}
                            {(m.reason === 'REMISE_CENTRALE' || (m.reason && m.reason.toUpperCase().includes('REMISE'))) && (
                              <button
                                type="button"
                                onClick={() => setPrintedRemise({
                                  id: m.id,
                                  reference: m.reference || `REM-${m.id}`,
                                  amount: m.amount,
                                  depositDate: m.movementDate,
                                  notes: m.notes || 'Remise de caisse vers caisse principale',
                                  depositType: 'ESPECE',
                                  createdByUserName: m.createdByUserName
                                })}
                                className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[0.65rem] font-bold text-corp-blue-700 bg-corp-blue-50 hover:bg-corp-blue-100 border border-corp-blue-100 transition-colors shadow-xs"
                                title="Imprimer le reçu de Remise Centrale"
                              >
                                <Printer className="w-3 h-3 text-corp-blue-700" />
                                <span>Imprimer</span>
                              </button>
                            )}
                          </div>

                          {/* Auditable reversal action for authorized users on active manual entries */}
                          {canReverseCaisse && m.paymentId === null && m.status !== 'REVERSED' && !m.reversalOfMovementId && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Annuler ce mouvement (contre-écriture auditable)"
                              onClick={() => {
                                setReversingMovement({ id: m.id, reason: m.reason, amount: Number(m.amount) });
                                setReversalReason('');
                              }}
                              className="w-6 h-6 rounded-full absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 bg-white border border-rose-100 hover:bg-rose-50 text-rose-600 shadow-sm transition-all"
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          )}

                        </div>
                      );
                    })}

                  </div>
                </div>
              )}

              {/* ── DAILY EXPENSES SUMMARY & HISTORY (DEPENSE_DIVERS) ── */}
              {canViewExpenseHistory && dailyExpenses && dailyExpenses.totalCount > 0 && (
                <div className="mt-6 pt-6 border-t border-corp-blue-50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sand-400 uppercase tracking-wider">
                      Dépenses diverses du jour ({dailyExpenses.totalCount})
                    </span>
                    <span className="text-xs font-black text-rose-700 bg-rose-50 border border-rose-100 rounded-lg px-2.5 py-1 tabular-nums">
                      Total actif : {Number(dailyExpenses.periodActiveTotal ?? 0).toFixed(3)} TND
                    </span>
                  </div>
                  <div className="divide-y divide-corp-blue-50/60 rounded-xl border border-corp-blue-50 bg-white/80">
                    {dailyExpenses.items.map((exp: any) => (
                      <div key={exp.id} className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={cn(
                              "font-bold truncate",
                              exp.status === 'REVERSED' ? "line-through text-sand-400" : "text-corp-blue-900"
                            )}>
                              {exp.description}
                            </span>
                            {exp.status === 'REVERSED' && (
                              <span className="px-1.5 py-0.5 rounded text-[0.6rem] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                Annulé
                              </span>
                            )}
                          </div>
                          <p className="text-[0.65rem] text-sand-400 mt-0.5">
                            {format(new Date(exp.movementDate), 'HH:mm')}
                            {exp.createdByUserName ? ` · ${exp.createdByUserName}` : ''}
                            {exp.reference ? ` · ${exp.reference}` : ''}
                          </p>
                        </div>
                        <span className={cn(
                          "font-mono font-black shrink-0 tabular-nums",
                          exp.status === 'REVERSED' ? "line-through text-sand-300" : "text-rose-600"
                        )}>
                          −{Number(exp.amount).toFixed(3)} TND
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          </CardContent>
        </Card>
      </motion.div>


      {/* ── PAYMENTS SECTION ── */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35, duration: 0.6 }}
      >
        <div className="space-y-6">
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <CreditCard className="w-6 h-6 text-corp-blue-600" />
              <h2 className="text-2xl font-bold text-corp-blue-900">
                Aperçu des Règlements
              </h2>
            </div>
            
            {/* Filter Datepicker removed, now synchronized with the timeline date */}
          </div>

          {/* Totals Summary */}
          {paymentMethodTotals.length > 0 && (
            <div className="grid gap-6 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
              {paymentMethodTotals.map((tot) => (
                <Card key={tot.method} className={cn("rounded-2xl border bg-white shadow-none", tot.bg)}>
                  <CardContent className="p-4 flex items-center gap-3">
                    <div className={cn("p-2 rounded-lg bg-white shadow-sm", tot.color)}>
                      <tot.icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[0.65rem] font-bold text-sand-400 uppercase tracking-wider">{tot.method}</p>
                      <h3 className="text-sm font-black text-corp-blue-950 mt-0.5 tabular-nums">
                        {tot.total.toFixed(3)} <span className="text-[0.65rem]">TND</span>
                      </h3>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Table list */}
          <Card className="border-corp-blue-100 rounded-xl bg-white overflow-hidden shadow-none">
            <CardContent className="p-0">
              
              {isPaymentsLoading ? (
                <div className="p-12 flex items-center justify-center text-sand-300">
                  <Loader2 className="w-8 h-8 animate-spin text-corp-blue-600 mr-2" />
                  Chargement des règlements...
                </div>
              ) : payments.length === 0 ? (
                <div className="p-16 text-center">
                  <div className="w-12 h-12 rounded-full bg-corp-blue-50 text-corp-blue-600 flex items-center justify-center mx-auto mb-3">
                    <CreditCard className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-sand-400">Aucun règlement trouvé pour cette date.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-corp-blue-50/50 bg-corp-blue-50/10">
                        <th className="px-6 py-4 text-xs font-bold text-sand-400 uppercase tracking-wider">Heure</th>
                        <th className="px-6 py-4 text-xs font-bold text-sand-400 uppercase tracking-wider">Client</th>
                        <th className="px-6 py-4 text-xs font-bold text-sand-400 uppercase tracking-wider">Montant</th>
                        <th className="px-6 py-4 text-xs font-bold text-sand-400 uppercase tracking-wider">Mode</th>
                        <th className="px-6 py-4 text-xs font-bold text-sand-400 uppercase tracking-wider">Documents</th>
                        <th className="px-6 py-4 text-xs font-bold text-sand-400 uppercase tracking-wider text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-corp-blue-50/20">
                      {paginatedPayments.map((p) => {
                        const dateObj = new Date(p.createdAt || p.paymentDate);
                        
                        return (
                          <tr key={p.paymentId} className="hover:bg-corp-blue-50/20 transition-all">
                            <td className="px-6 py-4 text-xs font-bold text-corp-blue-800 whitespace-nowrap">
                              <span className="flex items-center gap-1.5 text-sand-400 font-medium">
                                <Clock className="w-3.5 h-3.5" />
                                {format(dateObj, 'HH:mm')}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-sm font-bold text-corp-blue-900">
                              {p.customerName || 'N/A'}
                            </td>
                            <td className="px-6 py-4 text-sm font-black text-corp-blue-950 whitespace-nowrap tabular-nums">
                              {p.amount.toFixed(3)} <span className="text-[0.65rem] font-bold text-sand-400">TND</span>
                            </td>
                            <td className="px-6 py-4">
                              <Badge variant="secondary" className="rounded-lg text-xs font-bold px-2 py-0.5">
                                {p.paymentMethod}
                              </Badge>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex flex-wrap gap-2">
                                {p.invoiceNumber && (
                                  <span className="inline-flex items-center gap-1 text-[0.65rem] font-black text-emerald-800 bg-emerald-50 border border-emerald-100 rounded px-2 py-0.5">
                                    <FileText className="w-3 h-3" />
                                    {p.invoiceNumber}
                                  </span>
                                )}
                                {p.deliveryNoteNumber && (
                                  <span className="inline-flex items-center gap-1 text-[0.65rem] font-black text-blue-800 bg-blue-50 border border-blue-100 rounded px-2 py-0.5">
                                    <ShoppingCart className="w-3 h-3" />
                                    {p.deliveryNoteNumber}
                                  </span>
                                )}
                                {!p.invoiceNumber && !p.deliveryNoteNumber && (
                                  <span className="inline-flex items-center gap-1 text-[0.65rem] font-black text-amber-800 bg-amber-50 border border-amber-100 rounded px-2 py-0.5">
                                    Recouvrement
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-xs text-corp-blue-600 hover:text-corp-blue-800 hover:bg-corp-blue-50 font-medium px-2 py-1 h-auto"
                                onClick={() => {
                                  const item = p as any;
                                  setEditingDashboardPayment({
                                    paymentId: item.paymentId,
                                    id: item.paymentId,
                                    customerId: item.customerId,
                                    amount: item.amount,
                                    paymentDate: item.paymentDate,
                                    paymentMethod: item.paymentMethod,
                                    reference: item.reference,
                                    notes: item.notes,
                                    documentId: item.documentId,
                                    instrument: item.paymentInstrument ? {
                                      instrumentNumber: item.paymentInstrument.instrumentNumber,
                                      bank: item.paymentInstrument.bank,
                                      owner: item.paymentInstrument.owner,
                                      dueDate: item.paymentInstrument.dueDate
                                    } : undefined
                                  });
                                  setIsEditPaymentModalOpen(true);
                                }}
                              >
                                Modifier
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  
                  {/* Reuse shared TablePagination component */}
                  <TablePagination 
                    currentPage={paymentsPage}
                    totalItems={payments.length}
                    pageSize={paymentsPageSize}
                    onPageChange={(page) => setPaymentsPage(page)}
                    onPageSizeChange={(size) => {
                      setPaymentsPageSize(size);
                      setPaymentsPage(1);
                    }}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </motion.div>

      {/* ── INSTRUMENTS & BORDEREAU SECTION ── */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.45, duration: 0.6 }}
      >
        <InstrumentsTable side="Customer" />
      </motion.div>

      {/* ── CHARTS CONTAINER ── */}
      <div className="grid gap-8 lg:grid-cols-3">
        
        {/* Sales Chart (last 7 days Bar Chart) */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.55, duration: 0.5 }}
          className="lg:col-span-1"
        >
          <Card className="border-corp-blue-100 rounded-[28px] shadow-none bg-white overflow-hidden h-full">
            <CardHeader className="p-6">
              <CardTitle className="text-lg text-corp-blue-900">Ventes (7j)</CardTitle>
              <CardDescription className="text-sand-400 font-medium flex items-center justify-between">
                <span>Aujourd'hui</span>
                <span className="font-bold text-corp-blue-600 tabular-nums">{dailySales.toFixed(3)} TND</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 pt-0">
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                  <BarChart data={salesChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} barGap={6}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" strokeOpacity={0.5} />
                    <XAxis 
                      dataKey="name" 
                      tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }}
                      tickLine={false} 
                      axisLine={false} 
                      dy={10}
                    />
                    <YAxis 
                      tick={{ fill: '#64748B', fontSize: 11, fontWeight: 500 }}
                      tickLine={false} 
                      axisLine={false} 
                      width={40}
                      tickFormatter={(value) => `${(value / 1000).toFixed(0)}k`}
                    />
                    <ChartTooltip 
                      cursor={{ fill: '#F8FAFC', opacity: 0.6 }}
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-white/95 backdrop-blur-md border border-corp-blue-100 shadow-2xl rounded-2xl p-3 min-w-[150px] animate-in fade-in duration-200">
                              <p className="font-bold text-corp-blue-950 mb-2 border-b border-corp-blue-50 pb-1 text-xs">{label}</p>
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-xs text-sand-500 font-medium">Ventes</span>
                                <span className="font-black text-corp-blue-900 font-mono text-xs">{payload[0].value} TND</span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar 
                      dataKey="total" 
                      name="Ventes"
                      radius={[6, 6, 0, 0]} 
                      barSize={24}
                      animationDuration={1200} 
                      animationEasing="ease-out"
                    >
                      {salesChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill="#10B981" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Stock Health per SubCategory */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.6, duration: 0.5 }}
          className="lg:col-span-2"
        >
          <Card className="border-corp-blue-100 rounded-[28px] shadow-none bg-white overflow-hidden h-full">
            <CardHeader className="p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-lg text-corp-blue-900">Santé du Stock</CardTitle>
                  <CardDescription className="text-sand-400 font-medium">Comparaison avec le stock min</CardDescription>
                </div>
                <div className="flex items-center gap-3">
                  {stockHealth && stockHealth.length > 0 && (
                    <select
                      value={selectedStockSubCatId || ""}
                      onChange={(e) => setSelectedStockSubCatId(Number(e.target.value))}
                      className="h-8 rounded-xl bg-sand-50/50 border-sand-200 px-2 text-xs font-bold text-corp-blue-900 outline-none cursor-pointer focus-visible:ring-corp-blue-500 max-w-[150px]"
                    >
                      {stockHealth.map(c => (
                        <option key={c.subCategoryId} value={c.subCategoryId}>{c.subCategoryName}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 pt-0">
              {renderStockHealth()}
            </CardContent>
          </Card>
        </motion.div>

      </div>

      {/* ── RECHERCHE APPROFONDIE DES REGLEMENTS (Admin / SuperAdmin only) ── */}
      {isAdmin && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.65, duration: 0.6 }}
          className="mt-8"
        >
          <PaymentDeepSearchCard />
        </motion.div>
      )}

      {/* ── DIALOG FOR CAISSE MOVEMENT (ENTREE / SORTIE) ── */}
      <Dialog 
        open={movementModalType !== null} 
        onOpenChange={(open) => !open && setMovementModalType(null)}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-white border border-corp-blue-100 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-corp-blue-900 flex items-center gap-2">
              {movementModalType === 'ENTREE' ? <TrendingUp className="text-emerald-600" /> : <TrendingDown className="text-rose-600" />}
              {movementModalType === 'ENTREE' ? 'Approvisionnement Caisse' : 'Remise de Caisse'}
            </DialogTitle>
            <DialogDescription className="text-sand-400 font-medium">
              Veuillez saisir les détails du mouvement de caisse ci-dessous.
            </DialogDescription>
          </DialogHeader>

          {/* Current balance indicator in dialog */}
          <div className={cn(
            "p-4 rounded-xl flex items-center justify-between border",
            movementModalType === 'ENTREE' ? "bg-emerald-50/50 border-emerald-100" : "bg-rose-50/50 border-rose-100"
          )}>
            <div>
              <p className="text-[0.65rem] font-bold text-sand-400 uppercase tracking-wider">Solde Actuel</p>
              <h4 className="text-lg font-black text-corp-blue-950 mt-0.5 tabular-nums">{caisseBalance.toFixed(3)} TND</h4>
            </div>
          </div>

          <form onSubmit={handleSubmitMovement} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="amount" className="text-xs font-bold text-corp-blue-900 uppercase tracking-wider">Montant (TND)</Label>
              <Input
                id="amount"
                type="number"
                step="0.001"
                min="0.001"
                required
                placeholder="0.000"
                value={movementAmount}
                onChange={(e) => setMovementAmount(e.target.value)}
                className="h-11 rounded-xl border-corp-blue-100 focus:ring-corp-blue-600"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="reason" className="text-xs font-bold text-corp-blue-900 uppercase tracking-wider">Motif</Label>
              <Select value={movementReason} onValueChange={(val: string | null) => setMovementReason(val as string)}>
                <SelectTrigger className="h-11 w-full rounded-xl border-corp-blue-100">
                  <SelectValue placeholder="Sélectionner le motif">
                    {movementReason ? (MOVEMENT_REASONS[movementReason] || formatReason(movementReason)) : "Sélectionner le motif"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="rounded-xl border-corp-blue-100">
                  {movementModalType === 'ENTREE' ? (
                    <>
                      {canInitSolde && <SelectItem value="SOLDE_INITIAL">Solde Initial</SelectItem>}
                      {canApprovisionner && <SelectItem value="APPROVISIONNEMENT">Approvisionnement (Caisse Principale)</SelectItem>}
                      {canAutreEntree && <SelectItem value="AUTRE">Autre Entrée</SelectItem>}
                    </>
                  ) : (
                    <>
                      {canRemiseCentrale && <SelectItem value="REMISE_CENTRALE">Remise à la Caisse Principale</SelectItem>}
                      {canDepenseDivers && <SelectItem value="DEPENSE_DIVERS">Dépense Divers</SelectItem>}
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reference" className="text-xs font-bold text-corp-blue-900 uppercase tracking-wider">Référence / Pièce</Label>
              <div className="relative">
                <Input
                  id="reference"
                  type="text"
                  placeholder="Ex: REF-240522-001"
                  value={movementReference}
                  onChange={(e) => setMovementReference(e.target.value)}
                  className="h-11 rounded-xl border-corp-blue-100 focus:ring-corp-blue-600 pr-12"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1.5 h-8 w-8 text-sand-400 hover:text-corp-blue-600 hover:bg-corp-blue-50"
                  onClick={async () => {
                    try {
                      const res = await caisseService.getNextReference();
                      setMovementReference(res.reference);
                    } catch (err) {
                      console.error('Error fetching reference', err);
                    }
                  }}
                >
                  <RefreshCw className="w-4 h-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes" className="text-xs font-bold text-corp-blue-900 uppercase tracking-wider">
                {movementReason === 'DEPENSE_DIVERS'
                  ? 'Libellé / Motif de la dépense *'
                  : movementReason === 'AUTRE'
                    ? 'Justification *'
                    : 'Notes'}
              </Label>
              <Input
                id="notes"
                type="text"
                required={movementReason === 'DEPENSE_DIVERS' || movementReason === 'AUTRE'}
                placeholder={
                  movementReason === 'DEPENSE_DIVERS'
                    ? 'Ex: Achat fournitures bureau...'
                    : movementReason === 'AUTRE'
                      ? 'Justification obligatoire...'
                      : 'Notes supplémentaires...'
                }
                value={movementNotes}
                onChange={(e) => setMovementNotes(e.target.value)}
                className="h-11 rounded-xl border-corp-blue-100 focus:ring-corp-blue-600"
              />
            </div>

            <DialogFooter className="pt-4 flex justify-end gap-3 border-t border-corp-blue-50">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setMovementModalType(null)}
                className="rounded-xl h-11 border-corp-blue-100 text-corp-blue-600"
              >
                Annuler
              </Button>
              <Button 
                type="submit" 
                disabled={
                  addMovementMutation.isPending ||
                  !movementAmount ||
                  Number(movementAmount) <= 0 ||
                  ((movementReason === 'DEPENSE_DIVERS' || movementReason === 'AUTRE') && !movementNotes.trim())
                }
                className={cn(
                  "rounded-xl h-11 text-white font-bold gap-2",
                  movementModalType === 'ENTREE' ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
                )}
              >
                {addMovementMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirmer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {editingDashboardPayment && (
        <CustomerRecouvrementDialog
          open={isEditPaymentModalOpen}
          onOpenChange={(val) => {
            setIsEditPaymentModalOpen(val);
            if (!val) setEditingDashboardPayment(null);
          }}
          customerId={editingDashboardPayment.customerId || 0}
          paymentToEdit={editingDashboardPayment}
          onSuccess={() => {
            window.location.reload();
          }}
        />
      )}

      <PrintVariantDialog
        isOpen={printedRemise !== null}
        onClose={() => setPrintedRemise(null)}
        docType="caisse-remise"
        deposit={printedRemise}
        userName={resolveOperatorDisplayName(user, printedRemise?.createdByUserName)}
        caisseName={siteName || 'Caisse Site'}
      />

      {/* ── AUDITABLE REVERSAL DIALOG (Wave 3 — replaces hard delete) ── */}
      <Dialog
        open={reversingMovement !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReversingMovement(null);
            setReversalReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl bg-white border border-rose-100 shadow-2xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-corp-blue-900">
              Annuler le mouvement de caisse
            </DialogTitle>
            <DialogDescription className="text-sand-400 font-medium">
              Cette opération conserve l&apos;historique et génère une contre-écriture comptable auditable.
            </DialogDescription>
          </DialogHeader>
          {reversingMovement && (
            <form onSubmit={handleConfirmReversal} className="space-y-4">
              <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-100 text-xs">
                <p className="font-bold text-corp-blue-900">{formatReason(reversingMovement.reason)}</p>
                <p className="font-mono font-black text-rose-700 mt-1">{reversingMovement.amount.toFixed(3)} TND</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reversal-reason" className="text-xs font-bold text-corp-blue-900 uppercase tracking-wider">
                  Motif d&apos;annulation *
                </Label>
                <Input
                  id="reversal-reason"
                  type="text"
                  required
                  placeholder="Ex: Erreur de saisie du montant..."
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  className="h-11 rounded-xl border-corp-blue-100 focus:ring-corp-blue-600"
                />
              </div>
              <DialogFooter className="pt-3 flex justify-end gap-3 border-t border-corp-blue-50">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setReversingMovement(null);
                    setReversalReason('');
                  }}
                  className="rounded-xl h-10 border-corp-blue-100 text-corp-blue-600"
                >
                  Fermer
                </Button>
                <Button
                  type="submit"
                  disabled={reverseMovementMutation.isPending || !reversalReason.trim()}
                  className="rounded-xl h-10 bg-rose-600 hover:bg-rose-700 text-white font-bold gap-2"
                >
                  {reverseMovementMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirmer l&apos;annulation
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      {/* ── CUSTOMER INVOICING MODAL (reuses Sales workflow) ── */}
      <CustomerSingleBatchConversionModal
        isOpen={isCustomerInvoiceModalOpen}
        onClose={() => setIsCustomerInvoiceModalOpen(false)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['documents'] });
          queryClient.invalidateQueries({ queryKey: ['invoiceable-bls'] });
          queryClient.invalidateQueries({ queryKey: ['dashboard-payments'] });
        }}
      />
    </div>
  );
}

