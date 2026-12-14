import axios from 'axios';

export let API_URL =
  (typeof localStorage !== 'undefined' ? localStorage.getItem('VITE_GSHEET_API_URL') : null) ||
  (import.meta as any).env?.VITE_GSHEET_API_URL ||
  '';

export let IS_API_VALID =
  typeof API_URL === 'string' && API_URL.trim().startsWith('http') && API_URL.trim().length > 15;

export function updateApiUrlFromStorage(): string {
  try {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('VITE_GSHEET_API_URL') : null;
    const envUrl = (import.meta as any).env?.VITE_GSHEET_API_URL || '';
    API_URL = (stored || envUrl || '').trim();
    IS_API_VALID = typeof API_URL === 'string' && API_URL.startsWith('http') && API_URL.length > 15;
  } catch {
    API_URL = (import.meta as any).env?.VITE_GSHEET_API_URL || '';
    IS_API_VALID = typeof API_URL === 'string' && API_URL.startsWith('http') && API_URL.length > 15;
  }
  return API_URL;
}

export async function fetchSheetsApi(action: string, params: Record<string, any> = {}, timeoutMs = 10000): Promise<any> {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) return null;
  try {
    const cleanParams: Record<string, string> = {
      action,
      _t: String(Date.now()),
    };
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        cleanParams[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    });
    const qs = new URLSearchParams(cleanParams).toString();
    const res = await axios.get(`${API_URL}?${qs}`, { timeout: timeoutMs });
    if (res.data && typeof res.data === 'object' && res.data.error) {
      console.warn(`[Sheets GET:${action}] Apps Script error:`, res.data.error);
      return null;
    }
    return res.data;
  } catch (err: any) {
    console.warn(`[Sheets GET:${action}] Request failed:`, err?.message || err);
    return null;
  }
}

export async function postSheetsApi(data: any, timeoutMs = 18000): Promise<any> {
  updateApiUrlFromStorage();
  if (!IS_API_VALID) {
    return { status: 'local', message: 'Google Spreadsheet API URL belum diatur. Tersimpan di cache lokal.' };
  }

  const executePost = async () => {
    const response = await axios.post(API_URL, JSON.stringify(data), {
      headers: {
        'Content-Type': 'text/plain',
      },
      timeout: timeoutMs,
    });
    if (response.data && response.data.error) {
      const errMsg = String(response.data.error);
      if (errMsg.includes('Action not found')) {
        const err: any = new Error(
          `Action "${data?.action}" belum tersedia di Apps Script Anda. Silakan salin & deploy ulang Code.gs terbaru.`
        );
        err.isAppsScriptError = true;
        throw err;
      }
      const err: any = new Error(errMsg);
      err.isAppsScriptError = true;
      throw err;
    }
    return response.data;
  };

  try {
    return await executePost();
  } catch (err: any) {
    if (!err?.isAppsScriptError) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 650));
        return await executePost();
      } catch (retryErr: any) {
        console.warn(`[Sheets POST:${data?.action || 'unknown'}] Request failed after retry:`, retryErr?.message || retryErr);
        throw retryErr;
      }
    }
    console.warn(`[Sheets POST:${data?.action || 'unknown'}] Request failed:`, err?.message || err);
    throw err;
  }
}

