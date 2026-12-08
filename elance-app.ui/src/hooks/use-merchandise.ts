import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { merchandiseService } from '@/services/components/merchandise.service';
import type {
  BulkUpdateMerchandiseFlagsPayload,
  BulkUpdateMerchandiseFlagsResult,
  MerchandiseSettingsItem,
  MerchandiseSettingsQuery,
  PagedMerchandiseSettings,
  UpdateMerchandiseFlagsPayload,
} from '@/types/merchandise';

export const MERCHANDISE_SETTINGS_QUERY_KEY = ['merchandise-settings'] as const;

interface ApiErrorBody {
  message?: string;
}

function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as ApiErrorBody | string | undefined;
    if (typeof data === 'string' && data.trim().length > 0) {
      return data;
    }
    if (data && typeof data === 'object' && typeof data.message === 'string' && data.message.trim().length > 0) {
      return data.message;
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

function applyItemFlagsOptimistically(
  previous: PagedMerchandiseSettings,
  targetIds: Set<number>,
  patch: UpdateMerchandiseFlagsPayload
): PagedMerchandiseSettings {
  let invDelta = 0;
  let negDelta = 0;
  const disablesAnyFlag =
    (patch.isInvoicible === false) || (patch.allowNegativStock === false);

  const nextItems = previous.items.map((item) => {
    if (!targetIds.has(item.id)) {
      return item;
    }
    if (item.isService && disablesAnyFlag) {
      return item;
    }

    const nextInv = typeof patch.isInvoicible === 'boolean' ? patch.isInvoicible : item.isInvoicible;
    const nextNeg = typeof patch.allowNegativStock === 'boolean' ? patch.allowNegativStock : item.allowNegativStock;

    if (nextInv !== item.isInvoicible) {
      invDelta += nextInv ? 1 : -1;
    }
    if (nextNeg !== item.allowNegativStock) {
      negDelta += nextNeg ? 1 : -1;
    }

    return {
      ...item,
      isInvoicible: nextInv,
      allowNegativStock: nextNeg,
    };
  });

  const nextInvoicible = Math.max(0, previous.summary.invoicibleCount + invDelta);
  const nextNonInvoicible = Math.max(0, previous.summary.total - nextInvoicible);
  const nextNegAllowed = Math.max(0, previous.summary.negativeStockAllowedCount + negDelta);

  return {
    ...previous,
    items: nextItems,
    summary: {
      ...previous.summary,
      invoicibleCount: nextInvoicible,
      nonInvoicibleCount: nextNonInvoicible,
      negativeStockAllowedCount: nextNegAllowed,
    },
  };
}

export function useMerchandiseSettings(query: MerchandiseSettingsQuery, enabled = true) {
  return useQuery<PagedMerchandiseSettings>({
    queryKey: [...MERCHANDISE_SETTINGS_QUERY_KEY, query],
    queryFn: () => merchandiseService.getPagedSettings(query),
    enabled,
    placeholderData: (previousData) => previousData,
  });
}

interface UpdateFlagsVariables {
  id: number;
  payload: UpdateMerchandiseFlagsPayload;
}

interface OptimisticRollbackContext {
  previousQueries: Array<[readonly unknown[], PagedMerchandiseSettings | undefined]>;
}

export function useUpdateMerchandiseFlags() {
  const queryClient = useQueryClient();

  return useMutation<MerchandiseSettingsItem, unknown, UpdateFlagsVariables, OptimisticRollbackContext>({
    mutationFn: ({ id, payload }) => merchandiseService.updateFlags(id, payload),
    onMutate: async ({ id, payload }) => {
      await queryClient.cancelQueries({ queryKey: MERCHANDISE_SETTINGS_QUERY_KEY });

      const previousQueries = queryClient.getQueriesData<PagedMerchandiseSettings>({
        queryKey: MERCHANDISE_SETTINGS_QUERY_KEY,
      });

      const targetIds = new Set<number>([id]);
      for (const [key, snapshot] of previousQueries) {
        if (!snapshot) continue;
        queryClient.setQueryData<PagedMerchandiseSettings>(
          key,
          applyItemFlagsOptimistically(snapshot, targetIds, payload)
        );
      }

      return { previousQueries };
    },
    onError: (error, _variables, context) => {
      if (context?.previousQueries) {
        for (const [key, snapshot] of context.previousQueries) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error(
        extractApiErrorMessage(error, 'Impossible de mettre à jour les paramètres de cette marchandise.')
      );
    },
    onSuccess: () => {
      toast.success('Paramètre de marchandise mis à jour.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: MERCHANDISE_SETTINGS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['merchandises'] });
      queryClient.invalidateQueries({ queryKey: ['stocks'] });
    },
  });
}

export function useBulkUpdateMerchandiseFlags() {
  const queryClient = useQueryClient();

  return useMutation<
    BulkUpdateMerchandiseFlagsResult,
    unknown,
    BulkUpdateMerchandiseFlagsPayload,
    OptimisticRollbackContext
  >({
    mutationFn: (payload) => merchandiseService.bulkUpdateFlags(payload),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: MERCHANDISE_SETTINGS_QUERY_KEY });

      const previousQueries = queryClient.getQueriesData<PagedMerchandiseSettings>({
        queryKey: MERCHANDISE_SETTINGS_QUERY_KEY,
      });

      const targetIds = new Set<number>(payload.merchandiseIds);
      for (const [key, snapshot] of previousQueries) {
        if (!snapshot) continue;
        queryClient.setQueryData<PagedMerchandiseSettings>(
          key,
          applyItemFlagsOptimistically(snapshot, targetIds, {
            isInvoicible: payload.isInvoicible,
            allowNegativStock: payload.allowNegativStock,
          })
        );
      }

      return { previousQueries };
    },
    onError: (error, _variables, context) => {
      if (context?.previousQueries) {
        for (const [key, snapshot] of context.previousQueries) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error(
        extractApiErrorMessage(error, 'Échec de la mise à jour groupée des marchandises.')
      );
    },
    onSuccess: (result) => {
      if (result.skippedServiceCount > 0) {
        toast.success(
          `${result.updatedCount} marchandise(s) mise(s) à jour (${result.skippedServiceCount} service(s) ignoré(s)).`
        );
      } else {
        toast.success(`${result.updatedCount} marchandise(s) mise(s) à jour.`);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: MERCHANDISE_SETTINGS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ['merchandises'] });
      queryClient.invalidateQueries({ queryKey: ['stocks'] });
    },
  });
}
