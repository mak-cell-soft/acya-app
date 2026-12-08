import api from '@/lib/axios';
import {
  PurchaseSearchFilter,
  PagedResult,
  Document,
  InvoiceableBl,
  InvoiceableBlQuery,
  GenerateInvoicePayload,
} from '@/types/document';

export const documentService = {
  add: async (model: any) => {
    const response = await api.post('/Document/', model);
    return response.data;
  },

  getAll: async () => {
    const response = await api.get('/Document');
    return response.data;
  },

  getByType: async (type: any) => {
    const response = await api.get('/Document/_type', {
      params: { _type: type }
    });
    return response.data;
  },

  getByCounterpartId: async (id: number) => {
    const response = await api.get(`/Document/counterpart/${id}`);
    return response.data;
  },

  getByTypeDocsFiltered: async (model: any) => {
    const response = await api.post('/Document/_typefiltered', model);
    return response.data;
  },

  delete: async (id: number) => {
    const response = await api.delete(`/Document/DeleteSoft/${id}`);
    return response.data;
  },

  createInvoice: async (model: GenerateInvoicePayload | Record<string, unknown>) => {
    const response = await api.post('/Document/createinvoice', model);
    return response.data;
  },

  getInvoiceableBls: async (params: InvoiceableBlQuery): Promise<InvoiceableBl[]> => {
    const response = await api.get<InvoiceableBl[]>('/Document/invoiceable-bls', {
      params,
    });
    return response.data;
  },

  getParentsWithChildren: async () => {
    const response = await api.get('/Document/ParentsWithChildren');
    return response.data;
  },

  getById: async (id: number) => {
    const response = await api.get(`/Document/${id}`);
    return response.data;
  },

  update: async (id: number, model: any) => {
    const response = await api.put(`/Document/${id}`, model);
    return response.data;
  },

  updateStatus: async (id: number, status: number, supplierReference?: string) => {
    const response = await api.patch(`/Document/UpdateStatus/${id}`, { 
      docStatus: status, 
      supplierReference 
    });
    return response.data;
  },

  registerRelationship: async (relationship: any) => {
    const response = await api.post('/Document/RegisterRelationship', relationship);
    return response.data;
  },

  convert: async (parentId: number, model: any) => {
    const response = await api.post(`/Document/${parentId}/convert`, model);
    return response.data;
  },

  createCreditNote: async (parentId: number, model: any) => {
    const response = await api.post(`/Document/${parentId}/credit-note`, model);
    return response.data;
  },

  downloadPdf: async (id: number) => {
    const response = await api.get(`/Document/${id}/pdf`, { 
      responseType: 'blob' 
    });
    return response.data;
  },

  getCustomerInvoicesWithoutRS: async (customerId: number): Promise<number> => {
    try {
      const response = await api.get(`/Document/customer-invoices-without-rs/${customerId}`);
      return response.data?.count || 0;
    } catch {
      return 0;
    }
  },

  searchPurchases: async (filter: PurchaseSearchFilter): Promise<PagedResult<Document>> => {
    const response = await api.post('/Document/search-purchases', filter);
    return response.data;
  },

  sendToAccountant: async (
    id: number,
    payload: {
      accountantEmail: string;
      subject: string;
      message: string;
      saveAsDefault: boolean;
    }
  ) => {
    const response = await api.post(`/Document/${id}/send-to-accountant`, payload);
    return response.data;
  },

  sendOrderToSupplier: async (
    id: number,
    payload: {
      recipientEmail: string;
      subject: string;
      message: string;
    }
  ) => {
    const response = await api.post(`/Document/${id}/send-to-supplier`, payload);
    return response.data;
  }
};
