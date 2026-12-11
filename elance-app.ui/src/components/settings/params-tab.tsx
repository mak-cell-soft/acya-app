'use client';

import * as React from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AppVariableTable } from './app-variable-table';
import { DimensionTable } from './dimension-table';
import { CategoryAccordion } from './category-accordion';
import { BankTable } from './bank-table';
import { TransporterTable } from './transporter-table';
import { useAppVariables, useCreateAppVariable, useUpdateAppVariable } from '@/hooks/use-app-variables';
import { useEnterprise } from '@/hooks/use-enterprise';
import { Percent, Ruler, Tags, Truck, Landmark, ShieldCheck, Sparkles } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataImportDialog } from '@/components/shared/data-import-dialog';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

import { importService } from '@/services/components/import.service';
import { cn } from '@/lib/utils';
import { useSearchParams } from 'next/navigation';

const VALID_PARAMS_SECTIONS = ['taxes', 'dimensions', 'categories', 'transporters', 'banks', 'workflow'] as const;

export function ParamsTab() {
  const searchParams = useSearchParams();
  const sectionParam = searchParams.get('section');

  const initialSection = React.useMemo(() => {
    if (sectionParam && (VALID_PARAMS_SECTIONS as readonly string[]).includes(sectionParam)) {
      return sectionParam;
    }
    return 'taxes';
  }, [sectionParam]);

  const [activeSection, setActiveSection] = React.useState(initialSection);

  React.useEffect(() => {
    if (sectionParam && (VALID_PARAMS_SECTIONS as readonly string[]).includes(sectionParam)) {
      setActiveSection(sectionParam);
    }
  }, [sectionParam]);

  const { data: enterprise } = useEnterprise();
  const { data: tva } = useAppVariables('Tva');
  const { data: rs } = useAppVariables('RS');
  const { data: taxes } = useAppVariables('Taxe');
  const { data: thicknesses } = useAppVariables('thickness');
  const { data: widths } = useAppVariables('width');
  const { data: lengths } = useAppVariables('Length');
  const { data: workflow = [] } = useAppVariables('Workflow');

  const createVarMutation = useCreateAppVariable();
  const updateVarMutation = useUpdateAppVariable();
  const isMutating = createVarMutation.isPending || updateVarMutation.isPending;

  const autoPaymentVar = React.useMemo(() => 
    workflow.find(w => w.name === 'AutoPaymentOnInvoice'),
    [workflow]
  );
  const autoPaymentActive = autoPaymentVar ? autoPaymentVar.isactive : false;

  const rsBlockingVar = React.useMemo(() => 
    workflow.find(w => w.name === 'InvoiceWithoutRSBlocking'),
    [workflow]
  );
  const rsBlockingActive = rsBlockingVar ? rsBlockingVar.isactive : false;

  const handleToggleAutoPayment = async (checked: boolean) => {
    try {
      if (autoPaymentVar) {
        await updateVarMutation.mutateAsync({
          id: autoPaymentVar.id,
          data: {
            ...autoPaymentVar,
            isactive: checked
          }
        });
      } else {
        await createVarMutation.mutateAsync({
          nature: 'Workflow',
          name: 'AutoPaymentOnInvoice',
          value: '1',
          isactive: checked,
          isdefault: false,
          iseditable: true,
          isdeleted: false
        });
      }
    } catch (error) {
      console.error('Failed to toggle auto payment:', error);
    }
  };

  const handleToggleRSBlocking = async (checked: boolean) => {
    try {
      if (rsBlockingVar) {
        await updateVarMutation.mutateAsync({
          id: rsBlockingVar.id,
          data: {
            ...rsBlockingVar,
            isactive: checked
          }
        });
      } else {
        await createVarMutation.mutateAsync({
          nature: 'Workflow',
          name: 'InvoiceWithoutRSBlocking',
          value: '1',
          isactive: checked,
          isdefault: false,
          iseditable: true,
          isdeleted: false
        });
      }
    } catch (error) {
      console.error('Failed to toggle RS blocking:', error);
    }
  };

  const [isImportOpen, setIsImportOpen] = React.useState(false);
  const queryClient = useQueryClient();

  const handleExport = async () => {
    try {
      const blob = await importService.exportSettingsExcel();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `parametres_${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success('Export réussi', {
        description: 'Le fichier Excel a été téléchargé avec succès.'
      });
    } catch (error: unknown) {
      const status =
        typeof error === 'object' &&
        error !== null &&
        'response' in error &&
        typeof (error as { response?: { status?: number } }).response?.status === 'number'
          ? (error as { response: { status: number } }).response.status
          : undefined;
      if (status === 401) {
        toast.error('Session expirée', {
          description: 'Veuillez vous reconnecter pour exporter les paramètres.'
        });
      } else if (status === 403) {
        toast.error('Accès refusé', {
          description: 'Vous ne disposez pas des permissions nécessaires pour exporter les paramètres.'
        });
      } else {
        toast.error('Erreur', {
          description: 'Une erreur est survenue lors de l\'exportation des paramètres.'
        });
      }
    }
  };

  const dimensions = React.useMemo(() => [
    ...(thicknesses?.map(t => ({ ...t, nature: 'thickness' })) || []),
    ...(widths?.map(w => ({ ...w, nature: 'width' })) || [])
  ], [thicknesses, widths]);

  return (
    <div className="space-y-10">
      <div className="flex justify-end gap-3 mb-4">
        <Button 
          onClick={() => setIsImportOpen(true)}
          variant="outline" 
          className="gap-2 bg-white text-corp-blue-900 border-corp-blue-100 hover:bg-corp-blue-50/50 hover:border-corp-blue-200"
        >
          <Upload className="w-4 h-4" /> Import / Export
        </Button>
      </div>
      <Tabs value={activeSection} onValueChange={setActiveSection} className="w-full">
        <TabsList className="bg-sand-50/50 p-1 rounded-2xl border border-corp-blue-50 mb-8 h-auto flex-wrap justify-start">
          <TabsTrigger value="taxes" className="rounded-xl px-6 py-2.5 data-[state=active]:bg-white data-[state=active]:text-corp-blue-900 data-[state=active]:shadow-sm font-bold gap-2">
            <Percent className="w-4 h-4" /> Taxes & TVA
          </TabsTrigger>
          {enterprise?.issalingwood !== false && (
            <TabsTrigger value="dimensions" className="rounded-xl px-6 py-2.5 data-[state=active]:bg-white data-[state=active]:text-corp-blue-900 data-[state=active]:shadow-sm font-bold gap-2">
              <Ruler className="w-4 h-4" /> Dimensions
            </TabsTrigger>
          )}
          <TabsTrigger value="categories" className="rounded-xl px-6 py-2.5 data-[state=active]:bg-white data-[state=active]:text-corp-blue-900 data-[state=active]:shadow-sm font-bold gap-2">
            <Tags className="w-4 h-4" /> Catégories
          </TabsTrigger>
          <TabsTrigger value="transporters" className="rounded-xl px-6 py-2.5 data-[state=active]:bg-white data-[state=active]:text-corp-blue-900 data-[state=active]:shadow-sm font-bold gap-2">
            <Truck className="w-4 h-4" /> Transporteurs
          </TabsTrigger>
          <TabsTrigger value="banks" className="rounded-xl px-6 py-2.5 data-[state=active]:bg-white data-[state=active]:text-corp-blue-900 data-[state=active]:shadow-sm font-bold gap-2">
            <Landmark className="w-4 h-4" /> Banques
          </TabsTrigger>
          <TabsTrigger value="workflow" className="rounded-xl px-6 py-2.5 data-[state=active]:bg-white data-[state=active]:text-corp-blue-900 data-[state=active]:shadow-sm font-bold gap-2">
            <Sparkles className="w-4 h-4" /> Flux & Automations
          </TabsTrigger>
        </TabsList>

        <TabsContent value="taxes" className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="grid lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h4 className="text-corp-blue-900 font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                TVA (%)
              </h4>
              <AppVariableTable nature="Tva" data={tva || []} />
            </div>
            <div className="space-y-4">
              <h4 className="text-corp-blue-900 font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-orange-500" />
                Retenue à la Source (%)
              </h4>
              <AppVariableTable nature="RS" data={rs || []} />
            </div>
            <div className="space-y-4 lg:col-span-2">
              <h4 className="text-corp-blue-900 font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-500" />
                Autres Taxes (FODEC, etc.)
              </h4>
              <AppVariableTable nature="Taxe" data={taxes || []} />
            </div>
          </div>
        </TabsContent>

        {enterprise?.issalingwood !== false && (
          <TabsContent value="dimensions" className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="grid lg:grid-cols-2 gap-8">
              <div className="space-y-4">
                <h4 className="text-corp-blue-900 font-bold">Épaisseurs & Largeurs (mm)</h4>
                <DimensionTable nature="Dimension" data={dimensions} />
              </div>
              <div className="space-y-4">
                <h4 className="text-corp-blue-900 font-bold">Longueurs (cm)</h4>
                <DimensionTable nature="Length" data={lengths || []} />
              </div>
            </div>
          </TabsContent>
        )}

        <TabsContent value="categories" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <CategoryAccordion />
        </TabsContent>

        <TabsContent value="transporters" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <TransporterTable />
        </TabsContent>

        <TabsContent value="banks" className="animate-in fade-in slide-in-from-bottom-2 duration-300">
          <BankTable />
        </TabsContent>

        <TabsContent value="workflow" className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="max-w-2xl bg-white rounded-2xl border border-corp-blue-100/50 p-6 shadow-sm">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-corp-blue-900 font-bold text-lg flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-corp-blue-500 animate-pulse" />
                    Flux & Comportement de Facturation
                  </h4>
                  <p className="text-sm text-sand-400 leading-relaxed">
                    Configurez le comportement du système lors de la création de nouveaux documents de vente.
                  </p>
                </div>
              </div>

              <div className="border-t border-corp-blue-50 pt-6 flex items-center justify-between gap-6">
                <div className="space-y-1 flex-1">
                  <span className="font-bold text-corp-blue-950 text-sm block">
                    Règlement automatique après création de facture
                  </span>
                  <span className="text-xs text-sand-450 block leading-normal">
                    Ouvrir automatiquement la fenêtre "Enregistrer un paiement" après la création d'une nouvelle facture client.
                  </span>
                </div>
                <Switch
                  checked={autoPaymentActive}
                  onCheckedChange={handleToggleAutoPayment}
                  disabled={isMutating}
                />
              </div>

              <div className="border-t border-corp-blue-50 pt-6 flex items-center justify-between gap-6">
                <div className="space-y-1 flex-1">
                  <span className="font-bold text-corp-blue-950 text-sm block flex items-center gap-2">
                    Contrôle RS Client — Mode Bloquant
                    <span className={cn(
                      "text-[10px] px-2 py-0.5 rounded-full font-extrabold uppercase border",
                      rsBlockingActive ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"
                    )}>
                      {rsBlockingActive ? "Bloquant" : "Non Bloquant (Avertissement)"}
                    </span>
                  </span>
                  <span className="text-xs text-sand-450 block leading-normal">
                    {rsBlockingActive
                      ? "Bloquer la création/conversion de facture si le client sélectionné possède au moins une ancienne facture sans retenue à la source (RS)."
                      : "Afficher une alerte préventive mais autoriser la création/conversion de facture si le client a des factures sans RS."}
                  </span>
                </div>
                <Switch
                  checked={rsBlockingActive}
                  onCheckedChange={handleToggleRSBlocking}
                  disabled={isMutating}
                />
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <DataImportDialog
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        type="settings"
        onImportSuccess={() => queryClient.invalidateQueries({ queryKey: ['app-variables'] })}
        onExportXlsx={handleExport}
      />
    </div>
  );
}

