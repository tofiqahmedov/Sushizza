import type { DragEvent } from 'react';

const MAX_DIMENSION = 1400;
const JPEG_QUALITY = 0.85;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Fayl oxunmadı'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Şəkil açıla bilmədi'));
    img.src = src;
  });
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif');
  if (isGif && file.size <= 3.5 * 1024 * 1024) {
    return readFileAsDataUrl(file);
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  try {
    const img = await loadHtmlImage(rawDataUrl);
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) return rawDataUrl;

    const scale = Math.min(1, MAX_DIMENSION / Math.max(natW, natH));
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    // Keep PNG transparency when original is PNG and reasonably sized
    const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    if (isPng) {
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const pngOut = canvas.toDataURL('image/png');
      if (pngOut.length < 3.2 * 1024 * 1024) return pngOut;
    }

    // White background fallback for JPEG conversion
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return rawDataUrl;
  }
}

export function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|avif|jfif)$/i.test(file.name || '');
}

/**
 * Extracts image URLs dropped directly from another browser tab/webpage
 * when DataTransfer.files is empty.
 */
export function extractDroppedImageUrls(e: DragEvent): string[] {
  const urls: string[] = [];
  const uriList = e.dataTransfer.getData('text/uri-list');
  if (uriList) {
    for (const line of uriList.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      if (/^https?:\/\//i.test(trimmed)) urls.push(trimmed);
    }
  }
  const html = e.dataTransfer.getData('text/html');
  if (html && urls.length === 0) {
    const matches = html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi);
    for (const m of matches) {
      const src = m[1]?.trim();
      if (src && /^https?:\/\//i.test(src)) {
        urls.push(src);
      }
    }
  }
  const plain = e.dataTransfer.getData('text/plain').trim();
  if (plain && urls.length === 0 && /^https?:\/\/.+\.(jpe?g|png|webp|gif|avif)/i.test(plain)) {
    urls.push(plain);
  }
  return Array.from(new Set(urls));
}

export async function uploadImageJson(
  token: string,
  file: File
): Promise<{ url: string; mediaType: 'image' }> {
  const dataUrl = await compressImageToDataUrl(file);
  const res = await fetch('/api/upload-image', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ imageDataUrl: dataUrl }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Şəkil yüklənmədi');
  }
  if (!data?.url) {
    throw new Error('Şəkil ünvanı alına bilmədi');
  }
  return { url: String(data.url), mediaType: 'image' };
}
