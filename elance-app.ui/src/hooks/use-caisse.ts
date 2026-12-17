import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { caisseService } from '@/services/treasury/caisse.service';
import { toast } from 'sonner';

/**
 * Hook to retrieve cash register balance for a site.
 */
export function useCaisseBalance(siteId: number | undefined) {
  return useQuery({
    queryKey: ['caisse', 'balance', siteId],
    queryFn: () => caisseService.getSiteBalance(siteId!),
    enabled: !!siteId,
  });
}

/**
 * Hook to retrieve recent movements for a site on a specific date.
 */
export function useCaisseMovements(siteId: number | undefined, count: number = 100, date?: Date) {
  return useQuery({
    queryKey: ['caisse', 'movements', siteId, date ? date.toISOString().split('T')[0] : 'all'],
    queryFn: () => caisseService.getMovements(siteId!, count, date),
    enabled: !!siteId,
  });
}

/**
 * Hook to retrieve cash register daily appro limit for a site.
 */
export function useCaisseApproLimit(siteId: number | undefined) {
  return useQuery({
    queryKey: ['caisse', 'appro-limit', siteId],
    queryFn: () => caisseService.getApproLimit(siteId!),
    enabled: !!siteId,
  });
}

export function useCaisseExpenses(siteId: number | undefined, date?: Date, enabled: boolean = true) {
  const dateStr = date ? date.toISOString().split('T')[0] : undefined;
  return useQuery({
    queryKey: ['caisse', 'expenses', siteId, dateStr ?? 'today'],
    queryFn: () => caisseService.getExpenses(siteId!, dateStr ? { date: dateStr } : undefined),
    enabled: !!siteId && enabled,
  });
}

/**
 * Hook to add a cash movement (ENTREE / SORTIE).
 */
export function useAddCaisseMovement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (movement: {
      salesSiteId: number;
      type: 'ENTREE' | 'SORTIE';
      amount: number;
      reason: string;
      reference?: string;
      notes?: string;
      createdByUserId?: string;
      idempotencyKey?: string;
    }) => caisseService.addMovement(movement),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['caisse', 'balance', variables.salesSiteId] });
      queryClient.invalidateQueries({ queryKey: ['caisse', 'movements', variables.salesSiteId] });
      queryClient.invalidateQueries({ queryKey: ['caisse', 'expenses', variables.salesSiteId] });
      queryClient.invalidateQueries({ queryKey: ['caisse', 'appro-limit', variables.salesSiteId] });
      queryClient.invalidateQueries({ queryKey: ['treasury', 'caisse-principale'] });
      queryClient.invalidateQueries({ queryKey: ['treasury', 'all-caisses'] });
      toast.success('Mouvement de caisse enregistré avec succès');
    },
    onError: (error: any) => {
      console.error('Error adding caisse movement:', error);
      const errorMsg = error.response?.data?.message || 'Erreur lors de l\'enregistrement';
      toast.error(errorMsg);
    },
  });
}

/**
 * Hook to audibly reverse a manual cash movement (replaces hard delete).
 */
export function useReverseCaisseMovement() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string; salesSiteId: number }) =>
      caisseService.reverseMovement(id, reason),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['caisse', 'balance', variables.salesSiteId] });
      queryClient.invalidateQueries({ queryKey: ['caisse', 'movements', variables.salesSiteId] });
      queryClient.invalidateQueries({ queryKey: ['caisse', 'expenses', variables.salesSiteId] });
      queryClient.invalidateQueries({ queryKey: ['treasury', 'caisse-principale'] });
      queryClient.invalidateQueries({ queryKey: ['treasury', 'all-caisses'] });
      toast.success('Mouvement annulé avec succès (contre-écriture générée)');
    },
    onError: (error: any) => {
      console.error('Error reversing caisse movement:', error);
      const errorMsg = error.response?.data?.message || "Erreur lors de l'annulation du mouvement";
      toast.error(errorMsg);
    },
  });
}
