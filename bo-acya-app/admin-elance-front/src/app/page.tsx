"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Kanban,
  RefreshCw,
  Server,
  Shield,
  Ticket,
  TrendingUp,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { apiFetch } from "@/lib/apiClient";
import type { CrmDashboardAnalyticsDto } from "@/types/crm";
import { DonutChart, GrowthTrendChart, HorizontalBarChart } from "@/components/crm/CrmCharts";
import { CRM_LABELS } from "@/components/crm/CrmStatusBadge";

interface ServiceHealth {
  name: string;
  url: string;
  status: string;
  latencyMs: number;
  errorMessage?: string | null;
  error?: string | null;
}

function extractServicesList(payload: unknown): ServiceHealth[] {
  if (Array.isArray(payload)) return payload as ServiceHealth[];
  if (payload && typeof payload === "object" && "services" in payload) {
    const services = (payload as { services?: unknown }).services;
    if (Array.isArray(services)) return services as ServiceHealth[];
  }
  return [];
}

export default function Dashboard() {
  const { t, formatCurrency, formatDate } = useI18n();
  const [analytics, setAnalytics] = useState<CrmDashboardAnalyticsDto | null>(null);
  const [servicesHealth, setServicesHealth] = useState<ServiceHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [healthLoading, setHealthLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    setError("");
    try {
      const [crmRes, healthRes] = await Promise.all([
        apiFetch("admin/dashboard/crm-analytics"),
        apiFetch("admin/health/services"),
      ]);

      if (crmRes.ok) {
        const data: CrmDashboardAnalyticsDto = await crmRes.json();
        setAnalytics(data);
      } else {
        // Fallback to legacy metrics endpoint if needed
        const legacyRes = await apiFetch("admin/dashboard/metrics");
        if (legacyRes.ok) {
          const legacy = await legacyRes.json();
          setAnalytics({
            totalCustomers: legacy.totalTenants ?? 0,
            activeCustomers: legacy.activeTenants ?? 0,
            prospectsCount: 0,
            inactiveCustomers: 0,
            formerCustomers: 0,
            newCustomersThisMonth: 0,
            leadConversionRate: 0,
            totalPipelineValue: 0,
            weightedPipelineValue: 0,
            openOpportunitiesCount: 0,
            overdueActivitiesCount: 0,
            pendingActivitiesCount: 0,
            monthlyRecurringRevenue: legacy.monthlyRecurringRevenue ?? 0,
            totalTenants: legacy.totalTenants ?? 0,
            activeTenants: legacy.activeTenants ?? 0,
            pendingTenants: Math.max(0, (legacy.totalTenants ?? 0) - (legacy.activeTenants ?? 0)),
            customerGrowthTrend: [],
            pipelineByStage: [],
            acquisitionSources: [],
            supportTicketsByStatus: [],
            upcomingOverdueActivities: [],
          });
        }
      }

      if (healthRes.ok) {
        const healthPayload = await healthRes.json();
        setServicesHealth(extractServicesList(healthPayload));
      }
    } catch {
      setError("Impossible de charger les indicateurs du tableau de bord.");
    } finally {
      setLoading(false);
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void fetchData();
    }, 0);
    const interval = setInterval(() => {
      apiFetch("admin/health/services")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setServicesHealth(extractServicesList(d));
        })
        .catch(() => {});
    }, 30000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [fetchData]);

  const kpiCards = [
    {
      label: "Total Clients & Prospects",
      value: analytics?.totalCustomers ?? 0,
      sub: `+${analytics?.newCustomersThisMonth ?? 0} ce mois`,
      icon: Building2,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      href: "/crm/customers",
    },
    {
      label: "Clients Actifs",
      value: analytics?.activeCustomers ?? 0,
      sub: `${analytics?.activeTenants ?? 0} tenants Élancé actifs`,
      icon: Users,
      accent: "text-blue-600 dark:text-blue-400 bg-blue-500/10",
      href: "/crm/customers?status=Active",
    },
    {
      label: "Prospects en cours",
      value: analytics?.prospectsCount ?? 0,
      sub: `Conversion : ${analytics?.leadConversionRate ?? 0}%`,
      icon: UserPlus,
      accent: "text-sky-600 dark:text-sky-400 bg-sky-500/10",
      href: "/crm/customers?status=Prospect",
    },
    {
      label: "Pipeline Commercial",
      value: formatCurrency(analytics?.totalPipelineValue ?? 0),
      sub: `${analytics?.openOpportunitiesCount ?? 0} opportunités ouvertes`,
      icon: Kanban,
      accent: "text-violet-600 dark:text-violet-400 bg-violet-500/10",
      href: "/crm/pipeline",
    },
    {
      label: "MRR Abonnements",
      value: formatCurrency(analytics?.monthlyRecurringRevenue ?? 0),
      sub: `${analytics?.totalTenants ?? 0} tenants enregistrés`,
      icon: CreditCard,
      accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10",
      href: "/billing",
    },
    {
      label: "Relances en retard",
      value: analytics?.overdueActivitiesCount ?? 0,
      sub: `${analytics?.pendingActivitiesCount ?? 0} activités planifiées`,
      icon: CalendarClock,
      accent:
        (analytics?.overdueActivitiesCount ?? 0) > 0
          ? "text-rose-600 dark:text-rose-400 bg-rose-500/10"
          : "text-amber-600 dark:text-amber-400 bg-amber-500/10",
      href: "/crm/activities",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {t("dashboard.title")} <span className="text-gradient">&amp; CRM</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Vue consolidée ACYA : clients, pipeline commercial, relances, tickets support et santé plateforme.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            href="/crm/customers"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.96] transition-[opacity,transform]"
          >
            <UserPlus className="w-4 h-4" />
            Clients &amp; Prospects
          </Link>
          <button
            type="button"
            onClick={fetchData}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg bg-card border border-border text-foreground hover:bg-secondary active:scale-[0.96] transition-[background-color,transform] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group glass-panel rounded-2xl p-5 hover:border-primary/40 transition-[border-color,transform] active:scale-[0.99] flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {card.label}
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-foreground mt-2">
                    {loading ? "—" : card.value}
                  </p>
                </div>
                <div className={`p-2.5 rounded-xl ${card.accent} shrink-0`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                <span>{card.sub}</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 group-hover:text-primary transition-opacity" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Analytics Row 1: Growth Trend + Pipeline by Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                Croissance clients &amp; conversions (6 mois)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Évolution mensuelle des nouveaux comptes et conversions Élancé
              </p>
            </div>
          </div>
          <GrowthTrendChart data={analytics?.customerGrowthTrend ?? []} />
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <Kanban className="w-4 h-4 text-violet-500" />
                Pipeline par étape
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Pondéré : {formatCurrency(analytics?.weightedPipelineValue ?? 0)}
              </p>
            </div>
            <Link href="/crm/pipeline" className="text-xs text-primary hover:underline font-medium">
              Ouvrir le pipeline →
            </Link>
          </div>
          <HorizontalBarChart
            data={analytics?.pipelineByStage ?? []}
            labelMap={CRM_LABELS}
            valueFormatter={(item) => `${item.count} · ${formatCurrency(item.value)}`}
          />
        </div>
      </div>

      {/* Analytics Row 2: Acquisition Sources + Support Tickets + Overdue Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 glass-panel rounded-2xl p-6">
          <h2 className="text-base font-semibold text-foreground mb-1">Sources d&apos;acquisition</h2>
          <p className="text-xs text-muted-foreground mb-4">Origine des prospects &amp; clients</p>
          <DonutChart data={analytics?.acquisitionSources ?? []} labelMap={CRM_LABELS} />
        </div>

        <div className="lg:col-span-4 glass-panel rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <Ticket className="w-4 h-4 text-amber-500" />
                Tickets Support par statut
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">Agrégation multi-tenants</p>
            </div>
            <Link href="/support-tickets" className="text-xs text-primary hover:underline font-medium">
              Voir tout →
            </Link>
          </div>
          <HorizontalBarChart
            data={analytics?.supportTicketsByStatus ?? []}
            labelMap={CRM_LABELS}
            valueFormatter={(item) => `${item.count} ticket(s)`}
          />
        </div>

        <div className="lg:col-span-4 glass-panel rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-rose-500" />
                Relances &amp; activités à traiter
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Prochaines échéances et retards
              </p>
            </div>
            <Link href="/crm/activities" className="text-xs text-primary hover:underline font-medium">
              Gérer →
            </Link>
          </div>
          {!analytics?.upcomingOverdueActivities?.length ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center text-muted-foreground text-sm">
              <CheckCircle2 className="w-8 h-8 text-emerald-500/60 mb-2" />
              Aucune relance en attente.
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-64 pr-1">
              {analytics.upcomingOverdueActivities.map((act) => (
                <Link
                  key={act.id}
                  href={`/crm/customers/${act.customerId}`}
                  className="block p-3 rounded-xl border border-border bg-background/60 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-foreground truncate">{act.title}</span>
                    {act.isOverdue && (
                      <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
                        RETARD
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-1.5 text-xs text-muted-foreground gap-2">
                    <span className="truncate">{act.customerName}</span>
                    <span className="font-mono tabular-nums shrink-0">{formatDate(act.dueDate)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Platform Services Health (Preserved Existing Capability) */}
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Server className="w-5 h-5 text-primary" />
            <div>
              <h2 className="text-base font-semibold text-foreground">Santé des Services Plateforme</h2>
              <p className="text-xs text-muted-foreground">
                Surveillance temps réel des services ACYA (actualisation toutes les 30s)
              </p>
            </div>
          </div>
          <Link
            href="/enterprises"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <Shield className="w-3.5 h-3.5" />
            Gérer les tenants ({analytics?.totalTenants ?? 0})
          </Link>
        </div>

        {healthLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-secondary/60 animate-pulse" />
            ))}
          </div>
        ) : servicesHealth.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun service configuré pour le monitoring.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {servicesHealth.map((svc) => {
              const isUp = svc.status === "UP";
              const isDegraded = svc.status === "DEGRADED";
              return (
                <div
                  key={svc.name}
                  className="p-4 rounded-xl border border-border bg-background/60 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-foreground truncate">{svc.name}</span>
                    {isUp ? (
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> UP
                      </span>
                    ) : isDegraded ? (
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" /> DEG
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-rose-600 dark:text-rose-400">
                        <XCircle className="w-3.5 h-3.5" /> DOWN
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground font-mono tabular-nums">
                    <span className="truncate max-w-[160px]" title={svc.url}>
                      {svc.url}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      <Activity className="w-3 h-3" />
                      {svc.latencyMs}ms
                    </span>
                  </div>
                  {(svc.errorMessage || svc.error) && (
                    <p
                      className="text-[11px] text-rose-600 dark:text-rose-400 truncate"
                      title={svc.errorMessage || svc.error || undefined}
                    >
                      {svc.errorMessage || svc.error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
