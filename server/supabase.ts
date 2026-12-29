import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  BannerHotspot,
  BannerItem,
  Product,
  ProductAddon,
  PromoCode,
  SplashSettings,
} from '../shared/types.ts';

export interface SupabaseStoreSnapshot {
  adminPasswordHash: string;
  profileImageUrl: string;
  whatsappNumber: string;
  splashSettings: SplashSettings;
  products: Product[];
  banners: BannerItem[];
  promos: PromoCode[];
}

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
export const SUPABASE_STORAGE_BUCKET =
  (process.env.SUPABASE_STORAGE_BUCKET || 'sushizza-media').trim() || 'sushizza-media';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured: boolean =
  Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY && isValidHttpUrl(SUPABASE_URL));

let cachedClient: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase konfiqurasiya edilməyib');
  }
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
      },
    });
  }
  return cachedClient;
}

function toNumber(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function decodeProductImages(imageUrlCol: unknown, imageUrlsCol: unknown): string[] {
  if (Array.isArray(imageUrlsCol)) {
    const arr = imageUrlsCol
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean)
      .slice(0, 5);
    if (arr.length > 0) return arr;
  }
  const raw = typeof imageUrlCol === 'string' ? imageUrlCol.trim() : '';
  if (!raw) return [];
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .map((u) => (typeof u === 'string' ? u.trim() : ''))
          .filter(Boolean)
          .slice(0, 5);
      }
    } catch {
      return [];
    }
  }
  return [raw];
}

function encodeProductImages(product: Product): string {
  const list = Array.isArray(product.imageUrls)
    ? product.imageUrls.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean).slice(0, 5)
    : product.imageUrl && product.imageUrl.trim()
      ? [product.imageUrl.trim()]
      : [];
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  return JSON.stringify(list);
}

interface LegacyProductMeta {
  _kassapMeta?: number;
  category?: string;
  discountType?: 'none' | 'percent' | 'fixed';
  discountValue?: number;
  imageUrl?: string;
  imageUrls?: string[];
  addons?: ProductAddon[];
}

function parseLegacyProductMeta(rawOptions: unknown): LegacyProductMeta | null {
  const tryObject = (val: unknown): LegacyProductMeta | null => {
    if (!val) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed.startsWith('{')) return null;
      try {
        const parsed = JSON.parse(trimmed) as LegacyProductMeta;
        return parsed && typeof parsed === 'object' && parsed._kassapMeta ? parsed : null;
      } catch {
        return null;
      }
    }
    if (typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as LegacyProductMeta;
      return obj._kassapMeta ? obj : null;
    }
    return null;
  };

  const direct = tryObject(rawOptions);
  if (direct) return direct;
  if (Array.isArray(rawOptions) && rawOptions.length > 0) {
    return tryObject(rawOptions[0]);
  }
  return null;
}

interface ProductsColumnCapabilities {
  checkedAt: number;
  hasCategory: boolean;
  hasDiscountType: boolean;
  hasDiscountValue: boolean;
  hasDiscountPercent: boolean;
  hasIngredients: boolean;
  hasImageUrl: boolean;
  hasImageUrls: boolean;
  hasAddons: boolean;
  hasOptions: boolean;
  optionsIsArray: boolean;
}

const DEFAULT_CANONICAL_CAPS: ProductsColumnCapabilities = {
  checkedAt: 0,
  hasCategory: true,
  hasDiscountType: true,
  hasDiscountValue: true,
  hasDiscountPercent: false,
  hasIngredients: true,
  hasImageUrl: true,
  hasImageUrls: false,
  hasAddons: true,
  hasOptions: false,
  optionsIsArray: false,
};

let cachedProductCaps: ProductsColumnCapabilities | null = null;
const PRODUCT_CAPS_TTL_MS = 30_000;

async function getProductCapabilities(forceRefresh = false): Promise<ProductsColumnCapabilities> {
  if (!forceRefresh && cachedProductCaps && Date.now() - cachedProductCaps.checkedAt < PRODUCT_CAPS_TTL_MS) {
    return cachedProductCaps;
  }
  try {
    const specRes = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/`, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        Accept: 'application/openapi+json',
      },
      cache: 'no-store',
    });
    if (specRes.ok) {
      const spec = (await specRes.json()) as {
        definitions?: {
          products?: {
            properties?: Record<string, { type?: string; format?: string }>;
          };
        };
      };
      const props = spec.definitions?.products?.properties;
      if (props) {
        const has = (name: string) => Object.prototype.hasOwnProperty.call(props, name);
        const optionsProp = props.options;
        const caps: ProductsColumnCapabilities = {
          checkedAt: Date.now(),
          hasCategory: has('category'),
          hasDiscountType: has('discount_type'),
          hasDiscountValue: has('discount_value'),
          hasDiscountPercent: has('discount_percent'),
          hasIngredients: has('ingredients'),
          hasImageUrl: has('image_url'),
          hasImageUrls: has('image_urls'),
          hasAddons: has('addons'),
          hasOptions: has('options'),
          optionsIsArray: optionsProp?.type === 'array' || String(optionsProp?.format || '').endsWith('[]'),
        };
        cachedProductCaps = caps;
        return caps;
      }
    }
  } catch {
    // fall through to canonical default
  }
  return { ...DEFAULT_CANONICAL_CAPS, checkedAt: Date.now() };
}

function buildProductRow(product: Product, caps: ProductsColumnCapabilities): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: product.id,
    name: product.name,
    price: product.price,
    created_at: product.createdAt,
  };
  if (caps.hasIngredients) row.ingredients = product.ingredients || '';
  if (caps.hasCategory) row.category = product.category;
  if (caps.hasDiscountType) row.discount_type = product.discountType || 'none';
  if (caps.hasDiscountValue) row.discount_value = product.discountValue || 0;
  if (caps.hasDiscountPercent) {
    row.discount_percent = product.discountType === 'percent' ? Math.max(0, Math.min(100, Number(product.discountValue) || 0)) : 0;
  }
  const encodedImages = encodeProductImages(product);
  const imageList = Array.isArray(product.imageUrls)
    ? product.imageUrls.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean).slice(0, 5)
    : product.imageUrl && product.imageUrl.trim()
      ? [product.imageUrl.trim()]
      : [];
  if (caps.hasImageUrl) row.image_url = encodedImages;
  if (caps.hasImageUrls) row.image_urls = imageList;
  if (caps.hasAddons) row.addons = product.addons;

  const missingCanonical = !caps.hasCategory || !caps.hasImageUrl || !caps.hasAddons || !caps.hasDiscountType || !caps.hasDiscountValue;
  if (missingCanonical && caps.hasOptions) {
    const meta: LegacyProductMeta = {
      _kassapMeta: 1,
      category: product.category,
      discountType: product.discountType || 'none',
      discountValue: product.discountValue || 0,
      imageUrl: imageList[0] || '',
      imageUrls: imageList,
      addons: Array.isArray(product.addons) ? product.addons : [],
    };
    row.options = caps.optionsIsArray ? [JSON.stringify(meta)] : meta;
  }
  return row;
}

function mapProductRow(row: Record<string, unknown>): Product {
  const meta = parseLegacyProductMeta(row.options);
  const rawDiscountType = row.discount_type;
  let discountType: 'none' | 'percent' | 'fixed' =
    rawDiscountType === 'percent' || rawDiscountType === 'fixed'
      ? rawDiscountType
      : rawDiscountType === 'none'
        ? 'none'
        : meta?.discountType === 'percent' || meta?.discountType === 'fixed'
          ? meta.discountType
          : toNumber(row.discount_percent, 0) > 0
            ? 'percent'
            : 'none';
  let discountValue =
    row.discount_value !== undefined
      ? toNumber(row.discount_value, 0)
      : meta?.discountValue !== undefined
        ? toNumber(meta.discountValue, 0)
        : toNumber(row.discount_percent, 0);
  if (discountType === 'none') discountValue = 0;

  let imageUrls = decodeProductImages(row.image_url, row.image_urls);
  if (imageUrls.length === 0 && meta) {
    if (Array.isArray(meta.imageUrls) && meta.imageUrls.length > 0) {
      imageUrls = meta.imageUrls.map((u) => (typeof u === 'string' ? u.trim() : '')).filter(Boolean).slice(0, 5);
    } else if (typeof meta.imageUrl === 'string' && meta.imageUrl.trim()) {
      imageUrls = [meta.imageUrl.trim()];
    }
  }

  const rawCategory = typeof row.category === 'string' ? row.category.trim() : '';
  const category =
    rawCategory && !(rawCategory === 'Digər' && meta?.category && meta.category !== 'Digər')
      ? rawCategory
      : meta?.category?.trim() || rawCategory || 'Digər';

  const addons = Array.isArray(row.addons)
    ? (row.addons as ProductAddon[])
    : Array.isArray(meta?.addons)
      ? meta.addons
      : [];

  return {
    id: String(row.id),
    name: String(row.name || ''),
    category,
    price: toNumber(row.price, 0),
    discountType,
    discountValue,
    ingredients: typeof row.ingredients === 'string' ? row.ingredients : '',
    imageUrl: imageUrls[0] || '',
    imageUrls,
    addons,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapBannerRow(row: Record<string, unknown>): BannerItem {
  return {
    id: String(row.id),
    mediaType: row.media_type === 'video' ? 'video' : 'image',
    mediaUrl: String(row.media_url || ''),
    title: typeof row.title === 'string' ? row.title : '',
    durationSeconds: toNumber(row.duration_seconds, 6),
    trimStart: toNumber(row.trim_start, 0),
    trimEnd: toNumber(row.trim_end, 6),
    hotspots: Array.isArray(row.hotspots) ? (row.hotspots as BannerHotspot[]) : [],
    order: toNumber(row.sort_order, 0),
  };
}

function mapPromoRow(row: Record<string, unknown>): PromoCode {
  return {
    id: String(row.id),
    code: String(row.code || '').toUpperCase(),
    discountType: row.discount_type === 'fixed' ? 'fixed' : 'percent',
    discountValue: toNumber(row.discount_value, 0),
    minOrderAmount: toNullableNumber(row.min_order_amount),
    maxOrderAmount: toNullableNumber(row.max_order_amount),
    maxDiscountAmount: toNullableNumber(row.max_discount_amount),
    active: row.active !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    /could not find the table|relation .* does not exist|schema cache/i.test(err.message || '')
  );
}

export async function inspectSupabaseColumns(): Promise<{
  missing: Record<string, string[]>;
  actual: Record<string, string[]>;
}> {
  const supabase = getClient();
  const expected: Record<string, string[]> = {
    store_settings: ['id', 'admin_password_hash', 'profile_image_url', 'whatsapp_number', 'splash_settings', 'updated_at'],
    products: ['id', 'name', 'category', 'price', 'discount_type', 'discount_value', 'ingredients', 'image_url', 'addons', 'created_at'],
    banners: ['id', 'media_type', 'media_url', 'title', 'duration_seconds', 'trim_start', 'trim_end', 'hotspots', 'sort_order', 'created_at'],
    promos: ['id', 'code', 'discount_type', 'discount_value', 'min_order_amount', 'max_order_amount', 'max_discount_amount', 'active', 'created_at'],
  };
  const missing: Record<string, string[]> = {};
  const actual: Record<string, string[]> = {};

  for (const [table, cols] of Object.entries(expected)) {
    const missCols: string[] = [];
    for (const col of cols) {
      const { error } = await supabase.from(table).select(col).limit(0);
      if (error && /column .* does not exist|could not find the .* column/i.test(error.message || '')) {
        missCols.push(col);
      }
    }
    if (missCols.length > 0) missing[table] = missCols;
  }

  try {
    const specRes = await fetch(`${SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/`, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        Accept: 'application/openapi+json',
      },
      cache: 'no-store',
    });
    if (specRes.ok) {
      const spec = (await specRes.json()) as {
        definitions?: Record<string, { properties?: Record<string, unknown> }>;
      };
      for (const table of Object.keys(expected)) {
        const props = spec.definitions?.[table]?.properties;
        if (props) actual[table] = Object.keys(props);
      }
    }
  } catch {
    // ignore OpenAPI probe failure
  }

  return { missing, actual };
}

export async function ensureSupabaseSeeded(
  initial: SupabaseStoreSnapshot
): Promise<'ready' | 'missing_schema'> {
  const supabase = getClient();
  const { data: existing, error: selectErr } = await supabase
    .from('store_settings')
    .select('id')
    .eq('id', 1)
    .maybeSingle();

  if (selectErr) {
    if (isMissingTableError(selectErr)) {
      return 'missing_schema';
    }
    throw new Error(`Supabase xətası: ${selectErr.message}`);
  }

  if (existing) return 'ready';

  const { error: settingsErr } = await supabase.from('store_settings').insert({
    id: 1,
    admin_password_hash: initial.adminPasswordHash,
    profile_image_url: initial.profileImageUrl,
    whatsapp_number: initial.whatsappNumber,
    splash_settings: initial.splashSettings,
  });
  if (settingsErr) {
    console.error('[Supabase] seed store_settings failed:', settingsErr.message);
    throw new Error('Supabase ilkin ayarları yazılmadı');
  }

  if (initial.products.length > 0) {
    const caps = await getProductCapabilities(true);
    const { error: prodErr } = await supabase.from('products').upsert(
      initial.products.map((p) => buildProductRow(p, caps)),
      { onConflict: 'id' }
    );
    if (prodErr) console.error('[Supabase] seed products failed:', prodErr.message);
  }

  if (initial.banners.length > 0) {
    const { error: banErr } = await supabase.from('banners').upsert(
      initial.banners.map((b) => ({
        id: b.id,
        media_type: b.mediaType,
        media_url: b.mediaUrl,
        title: b.title || '',
        duration_seconds: b.durationSeconds,
        trim_start: b.trimStart,
        trim_end: b.trimEnd,
        hotspots: b.hotspots,
        sort_order: b.order,
      })),
      { onConflict: 'id' }
    );
    if (banErr) console.error('[Supabase] seed banners failed:', banErr.message);
  }

  if (initial.promos.length > 0) {
    const { error: promoErr } = await supabase.from('promos').upsert(
      initial.promos.map((pr) => ({
        id: pr.id,
        code: pr.code.toUpperCase(),
        discount_type: pr.discountType,
        discount_value: pr.discountValue,
        min_order_amount: pr.minOrderAmount,
        max_order_amount: pr.maxOrderAmount,
        max_discount_amount: pr.maxDiscountAmount,
        active: pr.active,
        created_at: pr.createdAt,
      })),
      { onConflict: 'id' }
    );
    if (promoErr) console.warn('[Supabase] seed promos failed:', promoErr.message);
  }

  return 'ready';
}

export async function loadSupabaseStore(): Promise<SupabaseStoreSnapshot> {
  const supabase = getClient();
  const [settingsRes, productsRes, bannersRes, promosRes] = await Promise.all([
    supabase.from('store_settings').select('*').eq('id', 1).single(),
    supabase.from('products').select('*').order('created_at', { ascending: false }),
    supabase.from('banners').select('*').order('sort_order', { ascending: true }),
    supabase.from('promos').select('*').order('created_at', { ascending: false }),
  ]);

  if (settingsRes.error) {
    console.error('[Supabase] load store_settings failed:', settingsRes.error.message);
    throw new Error('Verilənlər bazasından ayarlar oxunmadı');
  }
  if (productsRes.error) {
    console.error('[Supabase] load products failed:', productsRes.error.message);
    throw new Error('Məhsullar oxunmadı');
  }
  if (bannersRes.error) {
    console.error('[Supabase] load banners failed:', bannersRes.error.message);
    throw new Error('Bannerlər oxunmadı');
  }
  if (promosRes.error) {
    console.error('[Supabase] load promos failed:', promosRes.error.message);
    throw new Error('Promo kodlar oxunmadı');
  }

  const s = settingsRes.data as Record<string, unknown>;
  const splashRaw = (s.splash_settings || {}) as Partial<SplashSettings>;
  const splashSettings: SplashSettings = {
    mode: splashRaw.mode === 'random' ? 'random' : 'fixed',
    fixedSeconds: toNumber(splashRaw.fixedSeconds, 2.8),
    randomSeconds:
      Array.isArray(splashRaw.randomSeconds) && splashRaw.randomSeconds.length === 4
        ? [
            toNumber(splashRaw.randomSeconds[0], 1.8),
            toNumber(splashRaw.randomSeconds[1], 2.5),
            toNumber(splashRaw.randomSeconds[2], 3.2),
            toNumber(splashRaw.randomSeconds[3], 4.0),
          ]
        : [1.8, 2.5, 3.2, 4.0],
  };

  const rawProfile = String(s.profile_image_url || '').trim();
  const rawWhatsapp = String(s.whatsapp_number || '').trim();
  const needsProfileMigration =
    !rawProfile ||
    rawProfile === '/assets/aistudio/image_9ed962ab.png' ||
    rawProfile === '/assets/aistudio/image_2d43f399.png';
  const migratedProfile = needsProfileMigration
    ? '/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg'
    : rawProfile;
  const needsWhatsappMigration = !rawWhatsapp || rawWhatsapp === '994603909696';
  const migratedWhatsapp = needsWhatsappMigration ? '994606655555' : rawWhatsapp;

  if (needsProfileMigration || needsWhatsappMigration) {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (needsProfileMigration) patch.profile_image_url = migratedProfile;
    if (needsWhatsappMigration) patch.whatsapp_number = migratedWhatsapp;
    supabase
      .from('store_settings')
      .update(patch)
      .eq('id', 1)
      .then(({ error }) => {
        if (error) console.warn('[Supabase] migration settings update skipped:', error.message);
      });
  }

  const migratedBanners = (bannersRes.data || []).map((r) => {
    const mapped = mapBannerRow(r as Record<string, unknown>);
    if (mapped.mediaUrl === '/src/assets/images/hero_sushizza_combo_1798557422621.jpg') {
      const updatedBanner: BannerItem = {
        ...mapped,
        mediaUrl: '/src/assets/images/kassap_doner_banner_1798565035501.jpg',
        title: 'Kassap Döner — Əsl Dad',
      };
      supabase
        .from('banners')
        .update({ media_url: updatedBanner.mediaUrl, title: updatedBanner.title })
        .eq('id', updatedBanner.id)
        .then(({ error }) => {
          if (error) console.warn('[Supabase] migration banner update skipped:', error.message);
        });
      return updatedBanner;
    }
    return mapped;
  });

  return {
    adminPasswordHash: String(s.admin_password_hash || ''),
    profileImageUrl: migratedProfile,
    whatsappNumber: migratedWhatsapp,
    splashSettings,
    products: (productsRes.data || []).map((r) => mapProductRow(r as Record<string, unknown>)),
    banners: migratedBanners,
    promos: (promosRes.data || []).map((r) => mapPromoRow(r as Record<string, unknown>)),
  };
}

export async function dbUpdateSettings(patch: {
  adminPasswordHash?: string;
  profileImageUrl?: string;
  whatsappNumber?: string;
  splashSettings?: SplashSettings;
}): Promise<void> {
  const supabase = getClient();
  const updateObj: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (patch.adminPasswordHash !== undefined) updateObj.admin_password_hash = patch.adminPasswordHash;
  if (patch.profileImageUrl !== undefined) updateObj.profile_image_url = patch.profileImageUrl;
  if (patch.whatsappNumber !== undefined) updateObj.whatsapp_number = patch.whatsappNumber;
  if (patch.splashSettings !== undefined) updateObj.splash_settings = patch.splashSettings;

  const { error } = await supabase.from('store_settings').update(updateObj).eq('id', 1);
  if (error) {
    console.error('[Supabase] update settings failed:', error.message);
    throw new Error(`Ayarlar saxlanılmadı: ${error.message}`);
  }
}

export async function dbUpsertProduct(product: Product): Promise<void> {
  const supabase = getClient();
  let caps = await getProductCapabilities();
  let { error } = await supabase
    .from('products')
    .upsert(buildProductRow(product, caps), { onConflict: 'id' });
  if (error && /could not find the .* column|column .* does not exist/i.test(error.message || '')) {
    caps = await getProductCapabilities(true);
    const retry = await supabase
      .from('products')
      .upsert(buildProductRow(product, caps), { onConflict: 'id' });
    error = retry.error;
  }
  if (error) {
    console.error('[Supabase] upsert product failed:', error.message);
    throw new Error(`Məhsul yadda saxlanılmadı: ${error.message}`);
  }
}

export async function dbDeleteProduct(id: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) {
    console.error('[Supabase] delete product failed:', error.message);
    throw new Error(`Məhsul silinmədi: ${error.message}`);
  }
}

export async function dbReplaceStarterCatalog(
  legacyIds: string[],
  nextProducts: Product[]
): Promise<void> {
  const supabase = getClient();
  if (legacyIds.length > 0) {
    const { error: delErr } = await supabase.from('products').delete().in('id', legacyIds);
    if (delErr) {
      console.error('[Supabase] delete legacy products failed:', delErr.message);
      throw new Error(`Köhnə nümunə məhsullar silinmədi: ${delErr.message}`);
    }
  }
  if (nextProducts.length > 0) {
    let caps = await getProductCapabilities();
    let { error: upErr } = await supabase
      .from('products')
      .upsert(
        nextProducts.map((product) => buildProductRow(product, caps)),
        { onConflict: 'id' }
      );
    if (upErr && /could not find the .* column|column .* does not exist/i.test(upErr.message || '')) {
      caps = await getProductCapabilities(true);
      const retry = await supabase
        .from('products')
        .upsert(
          nextProducts.map((product) => buildProductRow(product, caps)),
          { onConflict: 'id' }
        );
      upErr = retry.error;
    }
    if (upErr) {
      console.error('[Supabase] seed Kassap catalog failed:', upErr.message);
      throw new Error(`Kassap Döner menyusu yazılmadı: ${upErr.message}`);
    }
  }
}

export async function dbUpsertBanner(banner: BannerItem): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase.from('banners').upsert(
    {
      id: banner.id,
      media_type: banner.mediaType,
      media_url: banner.mediaUrl,
      title: banner.title || '',
      duration_seconds: banner.durationSeconds,
      trim_start: banner.trimStart,
      trim_end: banner.trimEnd,
      hotspots: banner.hotspots,
      sort_order: banner.order,
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.error('[Supabase] upsert banner failed:', error.message);
    throw new Error(`Banner yadda saxlanılmadı: ${error.message}`);
  }
}

export async function dbDeleteBanner(id: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase.from('banners').delete().eq('id', id);
  if (error) {
    console.error('[Supabase] delete banner failed:', error.message);
    throw new Error(`Banner silinmədi: ${error.message}`);
  }
}

export async function dbReorderBanners(banners: BannerItem[]): Promise<void> {
  const supabase = getClient();
  const updates = banners.map((b) =>
    supabase.from('banners').update({ sort_order: b.order }).eq('id', b.id)
  );
  const results = await Promise.all(updates);
  const firstErr = results.find((r) => r.error)?.error;
  if (firstErr) {
    console.error('[Supabase] reorder banners failed:', firstErr.message);
    throw new Error(`Banner sıralaması yenilənmədi: ${firstErr.message}`);
  }
}

export async function dbUpsertPromo(promo: PromoCode): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase.from('promos').upsert(
    {
      id: promo.id,
      code: promo.code.toUpperCase(),
      discount_type: promo.discountType,
      discount_value: promo.discountValue,
      min_order_amount: promo.minOrderAmount,
      max_order_amount: promo.maxOrderAmount,
      max_discount_amount: promo.maxDiscountAmount,
      active: promo.active,
      created_at: promo.createdAt,
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.error('[Supabase] upsert promo failed:', error.message);
    throw new Error(`Promo kod yadda saxlanılmadı: ${error.message}`);
  }
}

export async function dbDeletePromo(id: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase.from('promos').delete().eq('id', id);
  if (error) {
    console.error('[Supabase] delete promo failed:', error.message);
    throw new Error(`Promo kod silinmədi: ${error.message}`);
  }
}

export async function uploadToSupabaseStorage(
  objectPath: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const supabase = getClient();
  const { error } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .upload(objectPath, buffer, {
      contentType,
      upsert: true,
      cacheControl: '86400',
    });
  if (error) {
    console.error('[Supabase] storage upload failed:', error.message);
    throw new Error('Fayl Supabase Storage-a yüklənmədi');
  }
  const { data } = supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function createSupabaseSignedUpload(
  objectPath: string
): Promise<{ signedUrl: string; token: string; publicUrl: string }> {
  const supabase = getClient();
  const { data, error } = await supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .createSignedUploadUrl(objectPath, { upsert: true });
  if (error || !data?.signedUrl || !data?.token) {
    console.error('[Supabase] signed upload url failed:', error?.message);
    throw new Error(error?.message || 'Supabase yükləmə linki yaradılmadı');
  }
  const { data: pub } = supabase.storage
    .from(SUPABASE_STORAGE_BUCKET)
    .getPublicUrl(objectPath);
  return {
    signedUrl: data.signedUrl,
    token: data.token,
    publicUrl: pub.publicUrl,
  };
}

