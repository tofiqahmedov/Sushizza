export interface ProductAddon {
  id: string;
  name: string;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  discountType?: 'none' | 'percent' | 'fixed';
  discountValue?: number;
  ingredients?: string;
  imageUrl: string;
  imageUrls?: string[];
  addons: ProductAddon[];
  createdAt: string;
}

export function getProductImages(product: Pick<Product, 'imageUrl' | 'imageUrls'>): string[] {
  const fromArray = Array.isArray(product.imageUrls)
    ? product.imageUrls.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean)
    : [];
  if (fromArray.length > 0) {
    return Array.from(new Set(fromArray)).slice(0, 5);
  }
  const single = typeof product.imageUrl === 'string' ? product.imageUrl.trim() : '';
  return single ? [single] : [];
}

export interface BannerHotspot {
  id: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  width: number; // percentage 0..100
  height: number; // percentage 0..100
  actionType: 'link' | 'whatsapp';
  target: string; // URL or phone number
  label?: string;
}

export interface BannerItem {
  id: string;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  title?: string;
  durationSeconds: number; // 1..20
  trimStart: number; // seconds (for video)
  trimEnd: number; // seconds (for video, max trimStart + 20)
  hotspots: BannerHotspot[];
  order: number;
}

export interface PromoCode {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number | null;
  maxOrderAmount: number | null;
  maxDiscountAmount: number | null;
  active: boolean;
  createdAt: string;
}

export interface SplashSettings {
  mode: 'fixed' | 'random';
  fixedSeconds: number;
  randomSeconds: [number, number, number, number];
}

export interface StorePublicData {
  profileImageUrl: string;
  splashSettings: SplashSettings;
  products: Product[];
  banners: BannerItem[];
  whatsappNumber: string;
  version?: string;
}

export interface StoreAdminData extends StorePublicData {
  promos: PromoCode[];
  storageMode?: 'supabase' | 'local' | 'ephemeral';
}

export interface CartItem {
  cartItemId: string;
  product: Product;
  selectedAddons: ProductAddon[];
  quantity: number;
  unitBasePrice: number;
  unitDiscountedPrice: number;
  unitAddonsPrice: number;
  unitFinalPrice: number;
}

export interface AppliedPromoResult {
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  discountAmount: number;
  finalTotal: number;
}

export interface CustomerOrderInfo {
  name: string;
  phone: string;
  address: string;
  note: string;
}

export function getDiscountedBasePrice(product: Product): number {
  const base = Number(product.price) || 0;
  const val = Number(product.discountValue) || 0;
  if (!product.discountType || product.discountType === 'none' || val <= 0) {
    return base;
  }
  if (product.discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, val));
    return Math.max(0, Number((base * (1 - pct / 100)).toFixed(2)));
  }
  return Math.max(0, Number((base - val).toFixed(2)));
}

export function formatAZN(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toFixed(2)} ₼`;
}
