'use client';

import * as React from 'react';
import { DashboardLayout } from '@/components/shared/dashboard-layout';
import { motion, AnimatePresence } from 'framer-motion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EnterpriseTab } from '@/components/settings/enterprise-tab';
import { ParamsTab } from '@/components/settings/params-tab';
import { NumberingTab } from '@/components/settings/numbering-tab';
import { AuditTab } from '@/components/settings/audit-tab';
import { PrintTab } from '@/components/settings/print-tab';
import { DailyCeilingTab } from '@/components/settings/daily-ceiling-tab';
import { RolesTab } from '@/components/settings/roles-tab';
import { StockTab } from '@/components/settings/stock-tab';
import { Building2, Settings2, Hash, ShieldCheck, Cog, Printer, TrendingUp, Briefcase, Package } from 'lucide-react';
import { useAuthStore } from '@/store/use-auth-store';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { usePermissionGuard } from '@/hooks/use-permission-guard';

const VALID_SETTINGS_TABS = ['enterprise', 'params', 'numbering', 'audit', 'print', 'roles', 'ceiling', 'stock'] as const;
const ADMIN_ONLY_SETTINGS_TABS = ['ceiling', 'stock'] as const;
const SETTINGS_TAB_TRIGGER_CLASS =
  'flex-none shrink-0 rounded-xl px-3.5 xl:px-4 py-2.5 min-h-[40px] text-xs xl:text-sm font-bold gap-2 whitespace-nowrap text-sand-600 hover:text-corp-blue-900 hover:bg-white/70 data-active:bg-corp-blue-600 data-active:text-white data-active:shadow-md data-active:shadow-corp-blue-600/20 data-active:hover:bg-corp-blue-600 data-active:hover:text-white active:scale-[0.96] transition-[background-color,color,box-shadow,transform] duration-200';

function SettingsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');

  const { user } = useAuthStore();
  const { hasAnyPermission } = usePermissionGuard();
  const isAdmin = user?.role === 'Admin' || user?.role === 'SuperAdmin';

  const activeTab = React.useMemo(() => {
    if (tabParam && (VALID_SETTINGS_TABS as readonly string[]).includes(tabParam)) {
      if (!isAdmin && (ADMIN_ONLY_SETTINGS_TABS as readonly string[]).includes(tabParam)) {
        return 'enterprise';
      }
      return tabParam;
    }
    return 'enterprise';
  }, [tabParam, isAdmin]);

  const handleTabChange = React.useCallback(
    (nextTab: string) => {
      if (!(VALID_SETTINGS_TABS as readonly string[]).includes(nextTab)) {
        return;
      }
      if (!isAdmin && (ADMIN_ONLY_SETTINGS_TABS as readonly string[]).includes(nextTab)) {
        return;
      }
      if (nextTab === activeTab && tabParam === nextTab) {
        return;
      }

      const params = new URLSearchParams(searchParams.toString());
      params.set('tab', nextTab);
      if (nextTab !== 'params') {
        params.delete('section');
      }
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [activeTab, isAdmin, pathname, router, searchParams, tabParam]
  );

  React.useEffect(() => {
    if (!isAdmin && !hasAnyPermission('configuration')) {
      toast.error("Vous n'avez pas l'autorisation d'accéder aux paramètres.");
      router.replace('/dashboard');
    }
  }, [isAdmin, hasAnyPermission, router]);

  return (
    <div className="space-y-10 max-w-[1400px] mx-auto font-sans pb-20">
        <header className="relative py-6">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
            className="flex items-center gap-6"
          >
            <div className="w-16 h-16 rounded-3xl bg-corp-blue-600 flex items-center justify-center shadow-xl shadow-corp-blue-600/20">
              <Cog className="w-8 h-8 text-white animate-[spin_4s_linear_infinite]" />
            </div>
            <div>
              <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-corp-blue-900">
                Configuration <span className="text-corp-blue-400">&</span> Paramètres
              </h1>
              <p className="text-sand-400 mt-1 font-medium text-lg">
                Gérez l'identité de votre entreprise et les réglages globaux du système.
              </p>
            </div>
          </motion.div>
          
          <div className="absolute right-0 top-1/2 -translate-y-1/2 hidden lg:flex items-center gap-8 text-corp-blue-200">
             <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-corp-blue-300">Statut Système</p>
                <p className="text-sm font-bold text-emerald-500 flex items-center gap-1.5 justify-end">
                   <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                   Connecté
                </p>
             </div>
          </div>
        </header>

        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="w-full space-y-12"
        >
          <div className="sticky top-0 z-10 py-3 bg-background/80 backdrop-blur-md">
            <div className="w-full overflow-x-auto pb-1">
              <TabsList
                data-testid="settings-tabs-list"
                className="bg-sand-50/80 p-1.5 rounded-2xl border border-corp-blue-100/50 shadow-sm inline-flex flex-nowrap items-center gap-1 h-auto min-w-max"
              >
                <TabsTrigger value="enterprise" className={SETTINGS_TAB_TRIGGER_CLASS}>
                  <Building2 className="w-4 h-4" /> Entreprise
                </TabsTrigger>
                <TabsTrigger value="params" className={SETTINGS_TAB_TRIGGER_CLASS}>
                  <Settings2 className="w-4 h-4" /> Paramètres
                </TabsTrigger>
                <TabsTrigger value="numbering" className={SETTINGS_TAB_TRIGGER_CLASS}>
                  <Hash className="w-4 h-4" /> Numérotation
                </TabsTrigger>
                <TabsTrigger value="audit" className={SETTINGS_TAB_TRIGGER_CLASS}>
                  <ShieldCheck className="w-4 h-4" /> Audit
                </TabsTrigger>
                {/* NOTE: Impression tab — edit print-ar.json labels directly */}
                <TabsTrigger value="print" className={SETTINGS_TAB_TRIGGER_CLASS}>
                  <Printer className="w-4 h-4" /> Impression
                </TabsTrigger>
                <TabsTrigger value="roles" className={SETTINGS_TAB_TRIGGER_CLASS}>
                  <Briefcase className="w-4 h-4" /> Fonctions / Postes
                </TabsTrigger>
                {isAdmin && (
                  <TabsTrigger value="ceiling" className={SETTINGS_TAB_TRIGGER_CLASS}>
                    <TrendingUp className="w-4 h-4" /> Plafond Journalier
                  </TabsTrigger>
                )}
                {isAdmin && (
                  <TabsTrigger value="stock" className={SETTINGS_TAB_TRIGGER_CLASS}>
                    <Package className="w-4 h-4" /> Stock
                  </TabsTrigger>
                )}
              </TabsList>
            </div>
          </div>

          <div className="relative min-h-[600px]">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
              >
                <TabsContent value="enterprise" className="m-0 focus-visible:outline-none">
                  <EnterpriseTab />
                </TabsContent>

                <TabsContent value="params" className="m-0 focus-visible:outline-none">
                  <ParamsTab />
                </TabsContent>

                <TabsContent value="numbering" className="m-0 focus-visible:outline-none">
                  <NumberingTab />
                </TabsContent>

                <TabsContent value="audit" className="m-0 focus-visible:outline-none">
                  <AuditTab />
                </TabsContent>

                {/* NOTE: Impression tab — renders the full print-ar.json editor */}
                <TabsContent value="print" className="m-0 focus-visible:outline-none">
                  <PrintTab />
                </TabsContent>

                {/* Configurable Employee Roles / Functions */}
                <TabsContent value="roles" className="m-0 focus-visible:outline-none">
                  <RolesTab />
                </TabsContent>

                {isAdmin && (
                  <TabsContent value="ceiling" className="m-0 focus-visible:outline-none">
                    <DailyCeilingTab />
                  </TabsContent>
                )}

                {isAdmin && (
                  <TabsContent value="stock" className="m-0 focus-visible:outline-none">
                    <StockTab />
                  </TabsContent>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </Tabs>
      </div>
  );
}

export default function SettingsPage() {
  return (
    <DashboardLayout>
      <React.Suspense fallback={
        <div className="py-24 flex flex-col justify-center items-center space-y-4">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-corp-blue-600"></div>
          <span className="text-xs uppercase tracking-widest text-sand-400 font-bold">Chargement des paramètres...</span>
        </div>
      }>
        <SettingsContent />
      </React.Suspense>
    </DashboardLayout>
  );
}

