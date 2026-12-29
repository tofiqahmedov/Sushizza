import type {
  AppliedPromoResult,
  BannerItem,
  Product,
  PromoCode,
  SplashSettings,
  StoreAdminData,
  StorePublicData,
} from '../../shared/types.ts';
import { isImageFile, uploadImageJson } from './imageUpload.ts';

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, options);
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : 'Sorğu uğursuz oldu';
    throw new Error(errMsg);
  }
  return data as T;
}

function authHeaders(token: string, extra?: Record<string, string>): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...(extra || {}),
  };
}

export function fetchStoreVersion(): Promise<{ version: string }> {
  return requestJson<{ version: string }>(`/api/store/version?_t=${Date.now()}`, {
    cache: 'no-store',
  });
}

export function fetchPublicStore(): Promise<StorePublicData> {
  return requestJson<StorePublicData>(`/api/store?_t=${Date.now()}`, {
    cache: 'no-store',
  });
}

export function validatePromoCode(code: string, subtotal: number): Promise<AppliedPromoResult> {
  return requestJson<AppliedPromoResult>('/api/promo/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, subtotal }),
  });
}

export function uploadReceiptImage(
  imageDataUrl: string
): Promise<{ id: string; url: string; absoluteUrl: string }> {
  return requestJson('/api/receipts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl }),
  });
}

export function loginAdmin(password: string): Promise<{ token: string }> {
  return requestJson<{ token: string }>('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
}

export function logoutAdmin(token: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    headers: authHeaders(token),
  });
}

export function fetchAdminStore(token: string): Promise<StoreAdminData> {
  return requestJson<StoreAdminData>(`/api/admin/data?_t=${Date.now()}`, {
    headers: authHeaders(token),
    cache: 'no-store',
  });
}

export function updateAdminSettings(
  token: string,
  payload: {
    profileImageUrl?: string;
    whatsappNumber?: string;
    splashSettings?: SplashSettings;
    newPassword?: string;
  }
): Promise<StoreAdminData> {
  return requestJson<StoreAdminData>('/api/admin/settings', {
    method: 'PUT',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export function createProduct(
  token: string,
  payload: Omit<Product, 'id' | 'createdAt'>
): Promise<Product> {
  return requestJson<Product>('/api/admin/products', {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export function updateProduct(
  token: string,
  id: string,
  payload: Partial<Omit<Product, 'id' | 'createdAt'>>
): Promise<Product> {
  return requestJson<Product>(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export function deleteProduct(token: string, id: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(`/api/admin/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export function createBanner(
  token: string,
  payload: Omit<BannerItem, 'id' | 'order'>
): Promise<BannerItem> {
  return requestJson<BannerItem>('/api/admin/banners', {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export function updateBanner(
  token: string,
  id: string,
  payload: Partial<Omit<BannerItem, 'id' | 'order'>>
): Promise<BannerItem> {
  return requestJson<BannerItem>(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export function deleteBanner(token: string, id: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export function reorderBanners(token: string, ids: string[]): Promise<BannerItem[]> {
  return requestJson<BannerItem[]>('/api/admin/banners/reorder', {
    method: 'PUT',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ids }),
  });
}

export function createPromo(
  token: string,
  payload: Omit<PromoCode, 'id' | 'createdAt'>
): Promise<PromoCode> {
  return requestJson<PromoCode>('/api/admin/promos', {
    method: 'POST',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export function updatePromo(
  token: string,
  id: string,
  payload: Partial<Omit<PromoCode, 'id' | 'createdAt'>>
): Promise<PromoCode> {
  return requestJson<PromoCode>(`/api/admin/promos/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
}

export function deletePromo(token: string, id: string): Promise<{ ok: boolean }> {
  return requestJson<{ ok: boolean }>(`/api/admin/promos/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
}

export async function uploadMediaFile(
  token: string,
  file: File
): Promise<{ url: string; mediaType: 'image' | 'video' }> {
  if (isImageFile(file)) {
    return uploadImageJson(token, file);
  }
  const lower = (file.name || '').toLowerCase();
  const mime =
    file.type ||
    (lower.endsWith('.webm')
      ? 'video/webm'
      : lower.endsWith('.mov')
        ? 'video/quicktime'
        : lower.endsWith('.ogv') || lower.endsWith('.ogg')
          ? 'video/ogg'
          : 'video/mp4');

  // Prefer direct signed upload to Supabase Storage so large videos bypass serverless body limits
  try {
    const initRes = await fetch('/api/upload-video-init', {
      method: 'POST',
      headers: authHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ mimeType: mime, fileName: file.name || 'video.mp4' }),
    });
    if (initRes.ok) {
      const initData = (await initRes.json().catch(() => null)) as
        | { mode: 'supabase-signed'; signedUrl: string; publicUrl: string; contentType: string }
        | { mode: 'direct' }
        | null;
      if (initData && initData.mode === 'supabase-signed' && initData.signedUrl && initData.publicUrl) {
        const putRes = await fetch(initData.signedUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': initData.contentType || mime,
            'x-upsert': 'true',
          },
          body: file,
        });
        if (putRes.ok) {
          return { url: initData.publicUrl, mediaType: 'video' };
        }
      }
    }
  } catch {
    // Fall back to /api/upload below
  }

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
      'X-File-Type': mime,
      'X-File-Name': encodeURIComponent(file.name || 'video.mp4'),
    },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Fayl yüklənmədi');
  }
  return data as { url: string; mediaType: 'image' | 'video' };
}
