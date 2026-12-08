import api from '@/lib/axios';
import type {
  BulkUpdateMerchandiseFlagsPayload,
  BulkUpdateMerchandiseFlagsResult,
  MerchandiseSettingsItem,
  MerchandiseSettingsQuery,
  PagedMerchandiseSettings,
  UpdateMerchandiseFlagsPayload,
} from '@/types/merchandise';

export const merchandiseService = {
  getMerchandiseReferenceAsString: async (id: number) => {
    const response = await api.get(`/Merchandise/getref/${id}`, {
      responseType: 'text'
    });
    // Sanitize the response to strip any double quotes
    return typeof response.data === 'string' 
      ? response.data.replace(/"/g, '').trim() 
      : response.data;
  },

  getAll: async () => {
    const response = await api.get('/Merchandise');
    return response.data;
  },

  getPagedSettings: async (query: MerchandiseSettingsQuery): Promise<PagedMerchandiseSettings> => {
    const params: Record<string, string | number | boolean> = {
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 25,
    };

    if (query.search && query.search.trim().length > 0) {
      params.search = query.search.trim();
    }
    if (query.categoryId && query.categoryId > 0) {
      params.categoryId = query.categoryId;
    }
    if (typeof query.isWood === 'boolean') {
      params.isWood = query.isWood;
    }
    if (typeof query.isInvoicible === 'boolean') {
      params.isInvoicible = query.isInvoicible;
    }
    if (typeof query.allowNegativStock === 'boolean') {
      params.allowNegativStock = query.allowNegativStock;
    }

    const response = await api.get<PagedMerchandiseSettings>('/Merchandise/settings', { params });
    return response.data;
  },

  updateFlags: async (
    id: number,
    payload: UpdateMerchandiseFlagsPayload
  ): Promise<MerchandiseSettingsItem> => {
    const response = await api.patch<MerchandiseSettingsItem>(`/Merchandise/${id}/flags`, payload);
    return response.data;
  },

  bulkUpdateFlags: async (
    payload: BulkUpdateMerchandiseFlagsPayload
  ): Promise<BulkUpdateMerchandiseFlagsResult> => {
    const response = await api.patch<BulkUpdateMerchandiseFlagsResult>(
      '/Merchandise/bulk-flags',
      payload
    );
    return response.data;
  },
};
