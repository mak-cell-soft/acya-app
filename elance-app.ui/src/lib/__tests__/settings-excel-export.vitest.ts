import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import fs from 'node:fs';
import path from 'node:path';
import api from '@/lib/axios';
import { importService } from '@/services/components/import.service';
import { adminDashService } from '@/services/components/admin-dash.service';
import { useAuthStore } from '@/store/use-auth-store';

interface RequestInterceptorHandler {
  fulfilled?: (config: InternalAxiosRequestConfig) => InternalAxiosRequestConfig;
}

describe('settings Excel export authentication & blob handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
  });

  it('calls /Reports/settings/export via central Axios client with format=xlsx and responseType=blob', async () => {
    const fakeBlob = new Blob(['PK\x03\x04fake-xlsx'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const getSpy = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce({ data: fakeBlob } as AxiosResponse<Blob>);

    const result = await importService.exportSettingsExcel();

    expect(getSpy).toHaveBeenCalledTimes(1);
    expect(getSpy).toHaveBeenCalledWith('/Reports/settings/export', {
      params: { format: 'xlsx' },
      responseType: 'blob',
    });
    expect(result).toBe(fakeBlob);
    expect(result.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  });

  it('injects Authorization Bearer JWT from useAuthStore and X-Tenant-Slug via Axios request interceptor', async () => {
    const testJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIn0.sig';
    useAuthStore.setState({ token: testJwt, isAuthenticated: true });

    const globalRef = globalThis as unknown as { window?: unknown };
    const originalWindow = globalRef.window;
    globalRef.window = {
      location: {
        protocol: 'https:',
        host: 'socobois.acya.site',
        hostname: 'socobois.acya.site',
        search: '',
        pathname: '/settings',
      },
    };

    try {
      const interceptorManager = api.interceptors.request as unknown as {
        handlers: Array<RequestInterceptorHandler | null>;
      };
      const fulfilled = interceptorManager.handlers.find(
        (h): h is RequestInterceptorHandler => Boolean(h && typeof h.fulfilled === 'function')
      )?.fulfilled;
      expect(fulfilled).toBeTypeOf('function');

      const config = fulfilled!({
        url: '/Reports/settings/export',
        headers: {} as InternalAxiosRequestConfig['headers'],
      } as InternalAxiosRequestConfig);

      expect(config.headers.Authorization).toBe(`Bearer ${testJwt}`);
      expect(config.headers['X-Tenant-Slug']).toBe('socobois');
    } finally {
      globalRef.window = originalWindow;
    }
  });

  it('propagates HTTP 401 and 403 errors cleanly from exportSettingsExcel', async () => {
    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 401 } });
    await expect(importService.exportSettingsExcel()).rejects.toMatchObject({
      response: { status: 401 },
    });

    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 403 } });
    await expect(importService.exportSettingsExcel()).rejects.toMatchObject({
      response: { status: 403 },
    });
  });

  it('does not impact existing adminDashService.exportReport Excel exports', async () => {
    const fakeBlob = new Blob(['PK\x03\x04sales'], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const getSpy = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce({ data: fakeBlob } as AxiosResponse<Blob>);

    const result = await adminDashService.exportReport('sales', 'xlsx', { startDate: '2026-01-01' });

    expect(getSpy).toHaveBeenCalledWith('/Reports/sales/export', {
      params: { format: 'xlsx', startDate: '2026-01-01' },
      responseType: 'blob',
    });
    expect(result).toBe(fakeBlob);
  });

  it('regression guard: params-tab.tsx uses importService.exportSettingsExcel and never reads localStorage.getItem("token")', () => {
    const paramsTabPath = path.resolve(__dirname, '../../components/settings/params-tab.tsx');
    const content = fs.readFileSync(paramsTabPath, 'utf8');

    expect(content).not.toContain("localStorage.getItem('token')");
    expect(content).not.toContain('localStorage.getItem("token")');
    expect(content).toContain('importService.exportSettingsExcel()');
    expect(content).toContain('status === 401');
    expect(content).toContain('status === 403');
    expect(content).toContain('.xlsx');
  });
});
