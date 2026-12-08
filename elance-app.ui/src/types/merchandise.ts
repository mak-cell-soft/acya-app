export interface MerchandiseSettingsQuery {
  search?: string;
  categoryId?: number;
  isWood?: boolean;
  isInvoicible?: boolean;
  allowNegativStock?: boolean;
  page?: number;
  pageSize?: number;
}

export interface MerchandiseSettingsSummary {
  total: number;
  invoicibleCount: number;
  nonInvoicibleCount: number;
  negativeStockAllowedCount: number;
}

export interface MerchandiseSettingsItem {
  id: number;
  packageReference: string;
  description: string | null;
  articleId: number;
  articleReference: string;
  articleDescription: string | null;
  unit: string | null;
  categoryId: number;
  categoryName: string;
  isWood: boolean;
  articleType: number;
  isService: boolean;
  isInvoicible: boolean;
  allowNegativStock: boolean;
  totalStockQuantity: number;
  updatedById: number;
}

export interface PagedMerchandiseSettings {
  items: MerchandiseSettingsItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  summary: MerchandiseSettingsSummary;
}

export interface UpdateMerchandiseFlagsPayload {
  isInvoicible?: boolean;
  allowNegativStock?: boolean;
}

export interface BulkUpdateMerchandiseFlagsPayload {
  merchandiseIds: number[];
  isInvoicible?: boolean;
  allowNegativStock?: boolean;
}

export interface BulkUpdateMerchandiseFlagsResult {
  updatedCount: number;
  skippedServiceCount: number;
  notFoundCount: number;
}
