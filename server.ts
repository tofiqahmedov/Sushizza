import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  BannerHotspot,
  BannerItem,
  Product,
  ProductAddon,
  PromoCode,
  SplashSettings,
  StoreAdminData,
  StorePublicData,
} from './shared/types.ts';
import {
  createSupabaseSignedUpload,
  dbDeleteBanner,
  dbDeleteProduct,
  dbDeletePromo,
  dbReorderBanners,
  dbUpdateSettings,
  dbUpsertBanner,
  dbUpsertProduct,
  dbUpsertPromo,
  ensureSupabaseSeeded,
  isSupabaseConfigured,
  loadSupabaseStore,
  uploadToSupabaseStorage,
} from './server/supabase.ts';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL ? '/tmp/sushizza-data' : path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const RECEIPTS_DIR = path.resolve(DATA_DIR, 'receipts');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

const WHATSAPP_NUMBER = '994606655555';
const DEFAULT_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || 'kassap2026').trim();
const LEGACY_ADMIN_PASSCODE = 'sushizza2026';
const DEFAULT_LOGO_URL = '/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg';
const DEFAULT_BANNER_URL = '/src/assets/images/kassap_doner_banner_1798565035501.jpg';
const LEGACY_BANNER_URL = '/src/assets/images/hero_sushizza_combo_1798557422621.jpg';
const LEGACY_LOGO_URLS = new Set([
  '/assets/aistudio/image_9ed962ab.png',
  '/assets/aistudio/image_2d43f399.png',
]);

function normalizeWhatsappNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  // Convert local Azerbaijan formats like 0606655555 or 606655555 to 994606655555
  if (digits.length === 10 && digits.startsWith('0')) {
    digits = `994${digits.slice(1)}`;
  } else if (digits.length === 9) {
    digits = `994${digits}`;
  }
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

for (const dir of [DATA_DIR, UPLOADS_DIR, RECEIPTS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

interface PersistedStore extends StoreAdminData {
  adminPasswordHash: string;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function createInitialStore(): PersistedStore {
  const now = new Date().toISOString();
  return {
    adminPasswordHash: hashPassword(DEFAULT_ADMIN_PASSCODE),
    profileImageUrl: DEFAULT_LOGO_URL,
    whatsappNumber: WHATSAPP_NUMBER,
    splashSettings: {
      mode: 'fixed',
      fixedSeconds: 2.8,
      randomSeconds: [1.8, 2.5, 3.2, 4.0],
    },
    banners: [
      {
        id: 'banner-hero-1',
        mediaType: 'image',
        mediaUrl: DEFAULT_BANNER_URL,
        title: 'Kassap Döner — Əsl Dad',
        durationSeconds: 7,
        trimStart: 0,
        trimEnd: 7,
        order: 0,
        hotspots: [],
      },
    ],
    products: [
      {
        id: 'prod-philadelphia',
        name: 'Philadelphia Roll',
        category: 'Suşi',
        price: 12.5,
        discountType: 'percent',
        discountValue: 15,
        ingredients: 'Təzə qızılbalıq, krem pendir, avokado, xiyar, nori, suşi düyüsü',
        imageUrl: '/src/assets/images/sushi_philadelphia_roll_1798557422499.jpg',
        addons: [
          { id: 'add-phi-1', name: 'Əlavə soya sousu', price: 0.5 },
          { id: 'add-phi-2', name: 'Vasabi + zəncəfil', price: 0.8 },
          { id: 'add-phi-3', name: 'Acılı sous', price: 0.5 },
        ],
        createdAt: now,
      },
      {
        id: 'prod-pepperoni',
        name: 'Pepperoni Pizza',
        category: 'Pizza',
        price: 14.0,
        discountType: 'none',
        discountValue: 0,
        ingredients: 'Xırtıldayan xəmir, pomidor sousu, mozzarella pendiri, pepperoni kolbasası, təzə reyhan',
        imageUrl: '/src/assets/images/pizza_pepperoni_classic_1798557422192.jpg',
        addons: [
          { id: 'add-pep-1', name: 'Əlavə mozzarella', price: 2.0 },
          { id: 'add-pep-2', name: 'Acılı bibər (jalapeno)', price: 1.0 },
          { id: 'add-pep-3', name: 'Sarımsaqlı sous', price: 0.7 },
        ],
        createdAt: now,
      },
      {
        id: 'prod-dragon',
        name: 'Dragon Roll',
        category: 'Suşi',
        price: 15.0,
        discountType: 'fixed',
        discountValue: 2.0,
        ingredients: 'Krevet tempura, avokado, unagi sousu, küncüt, krem pendir, tobiko',
        imageUrl: '/src/assets/images/sushi_dragon_roll_1798557423713.jpg',
        addons: [
          { id: 'add-drg-1', name: 'Unagi sousu', price: 0.8 },
          { id: 'add-drg-2', name: 'Acılı mayonez', price: 0.6 },
        ],
        createdAt: now,
      },
      {
        id: 'prod-doner',
        name: 'Toyuq Lavaş Dönər',
        category: 'Dönər',
        price: 4.5,
        discountType: 'none',
        discountValue: 0,
        ingredients: 'Lavaş, ədviyyatlı toyuq əti, təzə xiyar, pomidor, kahı, sarımsaqlı sous',
        imageUrl: '/src/assets/images/doner_lavash_wrap_1798557423610.jpg',
        addons: [
          { id: 'add-dnr-1', name: 'Acılı', price: 0.5 },
          { id: 'add-dnr-2', name: 'Əlavə pendir', price: 0.8 },
          { id: 'add-dnr-3', name: 'Kartof fri içində', price: 1.0 },
        ],
        createdAt: now,
      },
    ],
    promos: [
      {
        id: 'promo-welcome',
        code: 'SUSHIZZA10',
        discountType: 'percent',
        discountValue: 10,
        minOrderAmount: 15,
        maxOrderAmount: null,
        maxDiscountAmount: 10,
        active: true,
        createdAt: now,
      },
    ],
  };
}

let store: PersistedStore;

function loadStore(): PersistedStore {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedStore>;
      if (parsed && typeof parsed.adminPasswordHash === 'string') {
        const rawProf =
          typeof parsed.profileImageUrl === 'string' && parsed.profileImageUrl
            ? parsed.profileImageUrl
            : DEFAULT_LOGO_URL;
        const migratedProf = LEGACY_LOGO_URLS.has(rawProf) ? DEFAULT_LOGO_URL : rawProf;
        const rawWa =
          typeof parsed.whatsappNumber === 'string' && parsed.whatsappNumber
            ? parsed.whatsappNumber
            : WHATSAPP_NUMBER;
        const migratedWa = rawWa === '994603909696' ? WHATSAPP_NUMBER : rawWa;
        const migratedBanners = Array.isArray(parsed.banners)
          ? parsed.banners.map((b) =>
              b.mediaUrl === LEGACY_BANNER_URL
                ? { ...b, mediaUrl: DEFAULT_BANNER_URL, title: 'Kassap Döner — Əsl Dad' }
                : b
            )
          : [];
        const shouldMigratePass =
          !parsed.adminPasswordHash ||
          verifyPassword(LEGACY_ADMIN_PASSCODE, parsed.adminPasswordHash);
        const migratedPasswordHash = shouldMigratePass
          ? hashPassword(DEFAULT_ADMIN_PASSCODE)
          : parsed.adminPasswordHash;
        const migratedStore: PersistedStore = {
          adminPasswordHash: migratedPasswordHash,
          profileImageUrl: migratedProf,
          whatsappNumber: migratedWa,
          splashSettings: normalizeSplashSettings(parsed.splashSettings),
          banners: migratedBanners,
          products: Array.isArray(parsed.products) ? parsed.products : [],
          promos: Array.isArray(parsed.promos) ? parsed.promos : [],
        };
        if (
          shouldMigratePass ||
          migratedProf !== rawProf ||
          migratedWa !== rawWa ||
          JSON.stringify(migratedBanners) !== JSON.stringify(parsed.banners || [])
        ) {
          saveStore(migratedStore);
        }
        return migratedStore;
      }
    }
  } catch (err) {
    console.error('Failed to read store.json, recreating:', err);
  }
  const initial = createInitialStore();
  saveStore(initial);
  return initial;
}

function saveStore(nextStore: PersistedStore): void {
  const tempPath = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(nextStore, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_FILE);
}

let usingSupabase = false;
let lastSupabaseProbeAt = 0;
let supabaseSchemaMissingLogged = false;
const SUPABASE_REPROBE_MS = 10_000;

async function migrateLegacyPasswordInSupabase(): Promise<void> {
  if (!usingSupabase) return;
  if (!store.adminPasswordHash || verifyPassword(LEGACY_ADMIN_PASSCODE, store.adminPasswordHash)) {
    const nextHash = hashPassword(DEFAULT_ADMIN_PASSCODE);
    try {
      await dbUpdateSettings({ adminPasswordHash: nextHash });
      store.adminPasswordHash = nextHash;
      console.log('[Store] Migrated default admin password to kassap2026 in Supabase');
    } catch (err) {
      console.warn(
        '[Store] Failed to persist password migration to Supabase:',
        err instanceof Error ? err.message : err
      );
    }
  }
}

async function tryConnectSupabase(seedSource: PersistedStore): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  lastSupabaseProbeAt = Date.now();
  try {
    const status = await ensureSupabaseSeeded(seedSource);
    if (status === 'missing_schema') {
      usingSupabase = false;
      if (!supabaseSchemaMissingLogged) {
        supabaseSchemaMissingLogged = true;
        console.warn(
          '[Store] Supabase qoşuldu, lakin cədvəllər hələ yaradılmayıb. Zəhmət olmasa supabase/schema.sql skriptini Supabase SQL Editor-da icra edin.'
        );
      }
      return false;
    }
    store = await loadSupabaseStore();
    usingSupabase = true;
    supabaseSchemaMissingLogged = false;
    await migrateLegacyPasswordInSupabase();
    console.log('[Store] Connected to Supabase PostgreSQL & Storage');
    return true;
  } catch (err) {
    usingSupabase = false;
    console.warn(
      '[Store] Supabase connection pending:',
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

async function initStore(): Promise<void> {
  const localInitial = loadStore();
  store = localInitial;
  if (!isSupabaseConfigured) {
    console.log(
      IS_VERCEL
        ? '[Store] WARNING: Running on Vercel without SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY — changes in /tmp will reset!'
        : '[Store] Using local disk store (data/store.json)'
    );
    return;
  }
  await tryConnectSupabase(localInitial);
}

async function refreshStoreIfSupabase(): Promise<void> {
  if (!isSupabaseConfigured) {
    // Re-read local store.json when not on Vercel so multi-tab/restart consistency stays exact
    if (!IS_VERCEL && fs.existsSync(STORE_FILE)) {
      try {
        store = loadStore();
      } catch {
        // keep current in-memory store
      }
    }
    return;
  }
  if (!usingSupabase) {
    if (Date.now() - lastSupabaseProbeAt >= SUPABASE_REPROBE_MS) {
      await tryConnectSupabase(store);
    }
    return;
  }
  try {
    store = await loadSupabaseStore();
    await migrateLegacyPasswordInSupabase();
  } catch (err) {
    console.warn('[Store] Supabase refresh warning:', err instanceof Error ? err.message : err);
  }
}

/**
 * Ensures writes ALWAYS hit the canonical persistent database (Supabase when configured)
 * and never silently fall back to ephemeral /tmp storage or operate on stale instance memory.
 */
async function ensureFreshStoreForWrite(): Promise<void> {
  if (!isSupabaseConfigured) {
    if (!IS_VERCEL && fs.existsSync(STORE_FILE)) {
      try {
        store = loadStore();
      } catch {
        // ignore
      }
    }
    return;
  }
  if (!usingSupabase) {
    const ok = await tryConnectSupabase(store);
    if (!ok) {
      throw new Error(
        'Verilənlər bazasına (Supabase) qoşulma alınmadı. Dəyişikliklərin itməməsi üçün əməliyyat dayandırıldı. Zəhmət olmasa Supabase ayarlarını yoxlayın.'
      );
    }
    return;
  }
  store = await loadSupabaseStore();
  await migrateLegacyPasswordInSupabase();
}

function setNoCacheHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('CDN-Cache-Control', 'no-store');
  res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
}

function getStorageMode(): 'supabase' | 'local' | 'ephemeral' {
  if (usingSupabase) return 'supabase';
  if (IS_VERCEL) return 'ephemeral';
  return 'local';
}

function computeStoreVersion(): string {
  const payload = JSON.stringify({
    profileImageUrl: store.profileImageUrl,
    whatsappNumber: store.whatsappNumber,
    splashSettings: store.splashSettings,
    products: store.products,
    banners: [...store.banners].sort((a, b) => a.order - b.order),
    promos: store.promos,
  });
  return crypto.createHash('sha1').update(payload).digest('hex').slice(0, 12);
}

function normalizeSplashSettings(input: unknown): SplashSettings {
  const fallback: SplashSettings = {
    mode: 'fixed',
    fixedSeconds: 2.8,
    randomSeconds: [1.8, 2.5, 3.2, 4.0],
  };
  if (!input || typeof input !== 'object') return fallback;
  const obj = input as Partial<SplashSettings>;
  const mode = obj.mode === 'random' ? 'random' : 'fixed';
  const clampSec = (v: unknown, def: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(15, Math.max(0.5, Number(n.toFixed(1))));
  };
  const fixedSeconds = clampSec(obj.fixedSeconds, 2.8);
  const rawArr = Array.isArray(obj.randomSeconds) ? obj.randomSeconds : fallback.randomSeconds;
  const randomSeconds: [number, number, number, number] = [
    clampSec(rawArr[0], 1.8),
    clampSec(rawArr[1], 2.5),
    clampSec(rawArr[2], 3.2),
    clampSec(rawArr[3], 4.0),
  ];
  return { mode, fixedSeconds, randomSeconds };
}

function sanitizeUrlOrPath(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const val = raw.trim();
  if (!val) return '';
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(val) && val.length <= 5 * 1024 * 1024) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeProductImages(imageUrlsRaw: unknown, imageUrlRaw: unknown): string[] {
  const candidates: string[] = [];
  if (Array.isArray(imageUrlsRaw)) {
    for (const item of imageUrlsRaw) {
      const cleaned = sanitizeUrlOrPath(item);
      if (cleaned) candidates.push(cleaned);
    }
  } else if (typeof imageUrlRaw === 'string') {
    const cleaned = sanitizeUrlOrPath(imageUrlRaw);
    if (cleaned) candidates.push(cleaned);
  }
  return Array.from(new Set(candidates)).slice(0, 5);
}

function sanitizeHotspots(input: unknown): BannerHotspot[] {
  if (!Array.isArray(input)) return [];
  const result: BannerHotspot[] = [];
  for (const h of input.slice(0, 20)) {
    if (!h || typeof h !== 'object') continue;
    const item = h as Partial<BannerHotspot>;
    const clampPct = (v: unknown) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return 0;
      return Math.min(100, Math.max(0, Number(n.toFixed(2))));
    };
    const x = clampPct(item.x);
    const y = clampPct(item.y);
    const width = Math.min(100 - x, Math.max(2, clampPct(item.width)));
    const height = Math.min(100 - y, Math.max(2, clampPct(item.height)));
    const actionType = item.actionType === 'whatsapp' ? 'whatsapp' : 'link';
    let target = typeof item.target === 'string' ? item.target.trim() : '';
    if (actionType === 'link') {
      if (target && !/^https?:\/\//i.test(target) && !target.startsWith('/')) {
        target = `https://${target}`;
      }
      target = sanitizeUrlOrPath(target);
      if (!target) continue;
    } else {
      target = target.replace(/[^\d+]/g, '');
      if (!target) continue;
    }
    result.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : crypto.randomUUID(),
      x,
      y,
      width,
      height,
      actionType,
      target,
      label: typeof item.label === 'string' ? item.label.trim().slice(0, 80) : '',
    });
  }
  return result;
}

function sanitizeAddons(input: unknown): ProductAddon[] {
  if (!Array.isArray(input)) return [];
  const out: ProductAddon[] = [];
  for (const a of input.slice(0, 30)) {
    if (!a || typeof a !== 'object') continue;
    const item = a as Partial<ProductAddon>;
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 100) : '';
    if (!name) continue;
    const rawPrice = Number(item.price);
    const price = Number.isFinite(rawPrice) ? Math.max(0, Number(rawPrice.toFixed(2))) : 0;
    out.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : crypto.randomUUID(),
      name,
      price,
    });
  }
  return out;
}

function getPublicStore(): StorePublicData {
  return {
    profileImageUrl: store.profileImageUrl,
    splashSettings: store.splashSettings,
    whatsappNumber: store.whatsappNumber,
    products: store.products,
    banners: [...store.banners].sort((a, b) => a.order - b.order),
    version: computeStoreVersion(),
  };
}

function getAdminStore(): StoreAdminData {
  return {
    ...getPublicStore(),
    promos: store.promos,
    storageMode: getStorageMode(),
  };
}

// Stateless HMAC-signed admin sessions (survives serverless cold starts) + simple rate limiter
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const revokedTokens = new Set<string>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function getSessionSecret(): string {
  const configured = (process.env.SESSION_SECRET || '').trim();
  if (configured) return configured;
  return `${store?.adminPasswordHash || EPHEMERAL_SESSION_SECRET}`;
}

function issueSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      exp: Date.now() + SESSION_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): boolean {
  if (!token || revokedTokens.has(token)) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, providedSig] = parts;
  if (!payload || !providedSig) return false;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  try {
    const a = Buffer.from(providedSig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      exp?: number;
    };
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token || null;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'İcazə tələb olunur' });
    return;
  }
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Sessiya bitib, yenidən daxil olun' });
    return;
  }
  next();
}

function safeResolveInDir(baseDir: string, filename: string): string | null {
  const cleanName = path.basename(filename);
  if (!cleanName || cleanName !== filename || !/^[a-zA-Z0-9._-]+$/.test(cleanName)) {
    return null;
  }
  const resolved = path.resolve(baseDir, cleanName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

function serveFileWithRange(req: Request, res: Response, filePath: string, mimeType: string) {
  if (!fs.existsSync(filePath)) {
    res.status(404).send('Not found');
    return;
  }
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).send('Range Not Satisfiable');
      return;
    }
    const start = match[1] ? parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(fileSize - 1, parseInt(match[2], 10)) : fileSize - 1;
    if (start >= fileSize || end >= fileSize || start > end) {
      res.status(416).send('Range Not Satisfiable');
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(fileSize));
  fs.createReadStream(filePath).pipe(res);
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/x-m4v': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/ogg': 'ogv',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
};

function resolveUploadMimeAndExt(declaredMimeRaw: string, rawFileName: string): { mime: string; ext: string } | null {
  const cleanMime = declaredMimeRaw.split(';')[0].trim().toLowerCase();
  if (MIME_TO_EXT[cleanMime]) {
    return { mime: cleanMime, ext: MIME_TO_EXT[cleanMime] };
  }
  const cleanExt = path.extname(rawFileName || '').slice(1).toLowerCase();
  if (EXT_TO_MIME[cleanExt]) {
    const ext = cleanExt === 'jpeg' ? 'jpg' : cleanExt === 'm4v' ? 'mp4' : cleanExt;
    return { mime: EXT_TO_MIME[cleanExt], ext };
  }
  return null;
}

let initPromise: Promise<void> | null = null;

function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = initStore();
  }
  return initPromise;
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(async (_req, _res, next) => {
    await ensureInitialized();
    next();
  });

  // Serve uploaded files and generated receipts with range support
  const handleServeUpload = (req: Request, res: Response) => {
    const filePath = safeResolveInDir(UPLOADS_DIR, req.params.filename);
    if (!filePath) {
      res.status(400).send('Invalid filename');
      return;
    }
    const ext = path.extname(filePath).slice(1).toLowerCase();
    const mimeType = EXT_TO_MIME[ext] || 'application/octet-stream';
    serveFileWithRange(req, res, filePath, mimeType);
  };
  app.get('/uploads/:filename', handleServeUpload);
  app.get('/api/uploads/:filename', handleServeUpload);

  app.get('/api/receipts/:filename', (req, res) => {
    const filePath = safeResolveInDir(RECEIPTS_DIR, req.params.filename);
    if (!filePath) {
      res.status(400).send('Invalid filename');
      return;
    }
    const ext = path.extname(filePath).slice(1).toLowerCase();
    const mimeType = EXT_TO_MIME[ext] || 'image/png';
    serveFileWithRange(req, res, filePath, mimeType);
  });

  // Raw binary upload route (must be before global json parser)
  app.post(
    '/api/upload',
    requireAdmin,
    express.raw({
      type: [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'image/gif',
        'video/mp4',
        'video/x-m4v',
        'video/webm',
        'video/quicktime',
        'video/ogg',
        'application/octet-stream',
      ],
      limit: '60mb',
    }),
    async (req, res) => {
      try {
        const declaredMime = String(req.headers['x-file-type'] || req.headers['content-type'] || '');
        const rawFileName = String(req.headers['x-file-name'] || '');
        let decodedName = '';
        try {
          decodedName = rawFileName ? decodeURIComponent(rawFileName) : '';
        } catch {
          decodedName = rawFileName;
        }
        const resolved = resolveUploadMimeAndExt(declaredMime, decodedName);
        if (!resolved) {
          res.status(400).json({ error: 'Dəstəklənməyən fayl formatı (MP4, WEBM, MOV, M4V, OGV)' });
          return;
        }
        const { mime, ext } = resolved;
        const isVideo = mime.startsWith('video/');
        const buf = req.body as Buffer;
        if (!Buffer.isBuffer(buf) || buf.length === 0) {
          res.status(400).json({ error: 'Fayl boşdur' });
          return;
        }
        const maxBytes = isVideo ? 60 * 1024 * 1024 : 15 * 1024 * 1024;
        if (buf.length > maxBytes) {
          res.status(413).json({
            error: isVideo ? 'Video maksimum 60 MB ola bilər' : 'Şəkil maksimum 15 MB ola bilər',
          });
          return;
        }
        await ensureFreshStoreForWrite();
        const filename = `${crypto.randomUUID()}.${ext}`;
        if (usingSupabase) {
          const publicUrl = await uploadToSupabaseStorage(
            `uploads/${filename}`,
            buf,
            mime
          );
          res.json({
            url: publicUrl,
            mediaType: isVideo ? 'video' : 'image',
          });
          return;
        }
        const dest = safeResolveInDir(UPLOADS_DIR, filename);
        if (!dest) {
          res.status(400).json({ error: 'Fayl adı etibarsızdır' });
          return;
        }
        fs.writeFileSync(dest, buf);
        res.json({
          url: `/api/uploads/${filename}`,
          mediaType: isVideo ? 'video' : 'image',
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: err instanceof Error ? err.message : 'Fayl yüklənmədi' });
      }
    }
  );

  // JSON parser for API routes (large enough for compressed images and receipt PNGs)
  app.use('/api', express.json({ limit: '12mb' }));

  // Reliable JSON base64 image upload (works cleanly on both Express and Vercel Serverless)
  app.post('/api/upload-image', requireAdmin, async (req, res) => {
    try {
      const dataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
      const match = /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Şəkil formatı dəstəklənmir (JPG, PNG, WEBP, GIF)' });
        return;
      }
      const rawSubtype = match[1].toLowerCase();
      const ext = rawSubtype === 'jpeg' || rawSubtype === 'jpg' ? 'jpg' : rawSubtype;
      const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
      const buf = Buffer.from(match[2], 'base64');
      if (buf.length === 0 || buf.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'Şəkil maksimum 10 MB ola bilər' });
        return;
      }

      await ensureFreshStoreForWrite();
      const filename = `${crypto.randomUUID()}.${ext}`;
      if (usingSupabase) {
        const publicUrl = await uploadToSupabaseStorage(`uploads/${filename}`, buf, mime);
        res.json({ url: publicUrl, mediaType: 'image' });
        return;
      }
      // On Vercel without Supabase, return the compressed data URL so images persist across lambdas
      if (IS_VERCEL) {
        res.json({ url: dataUrl, mediaType: 'image' });
        return;
      }
      const dest = safeResolveInDir(UPLOADS_DIR, filename);
      if (!dest) {
        res.status(400).json({ error: 'Fayl adı etibarsızdır' });
        return;
      }
      fs.writeFileSync(dest, buf);
      res.json({ url: `/api/uploads/${filename}`, mediaType: 'image' });
    } catch (err) {
      console.error('Image upload error:', err);
      res.status(500).json({ error: err instanceof Error ? err.message : 'Şəkil yüklənmədi' });
    }
  });

  // Init direct video upload to Supabase Storage (bypasses Vercel 4.5MB body limit)
  app.post('/api/upload-video-init', requireAdmin, async (req, res) => {
    try {
      await refreshStoreIfSupabase();
      const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType : '';
      const rawName = typeof req.body?.fileName === 'string' ? req.body.fileName : '';
      const resolved = resolveUploadMimeAndExt(rawMime, rawName);
      if (!resolved || !resolved.mime.startsWith('video/')) {
        res.status(400).json({ error: 'Video formatı dəstəklənmir (MP4, WEBM, MOV, M4V, OGV)' });
        return;
      }
      if (!usingSupabase) {
        res.json({ mode: 'direct' });
        return;
      }
      const filename = `${crypto.randomUUID()}.${resolved.ext}`;
      const signed = await createSupabaseSignedUpload(`uploads/${filename}`);
      res.json({
        mode: 'supabase-signed',
        signedUrl: signed.signedUrl,
        publicUrl: signed.publicUrl,
        contentType: resolved.mime,
      });
    } catch (err) {
      console.error('Video upload init error:', err);
      res.json({ mode: 'direct' });
    }
  });

  // Lightweight store version check for instant live sync across all devices
  app.get('/api/store/version', async (_req, res) => {
    await refreshStoreIfSupabase();
    setNoCacheHeaders(res);
    res.json({ version: computeStoreVersion() });
  });

  // Public store data
  app.get('/api/store', async (_req, res) => {
    await refreshStoreIfSupabase();
    setNoCacheHeaders(res);
    res.json(getPublicStore());
  });

  // Public promo code validation
  app.post('/api/promo/validate', async (req, res) => {
    await refreshStoreIfSupabase();
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const subtotal = Number(req.body?.subtotal);
    if (!rawCode) {
      res.status(400).json({ error: 'Promo kodu daxil edin' });
      return;
    }
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      res.status(400).json({ error: 'Məbləğ etibarsızdır' });
      return;
    }
    const promo = store.promos.find((p) => p.active && p.code.toUpperCase() === rawCode);
    if (!promo) {
      res.status(404).json({ error: 'Promo kod tapılmadı və ya aktiv deyil' });
      return;
    }
    if (promo.minOrderAmount !== null && subtotal < promo.minOrderAmount) {
      res.status(400).json({
        error: `Bu promo kod üçün minimum sifariş ${promo.minOrderAmount.toFixed(2)} ₼ olmalıdır`,
      });
      return;
    }
    if (promo.maxOrderAmount !== null && subtotal > promo.maxOrderAmount) {
      res.status(400).json({
        error: `Bu promo kod maksimum ${promo.maxOrderAmount.toFixed(2)} ₼ sifarişlərdə keçərlidir`,
      });
      return;
    }

    let discountAmount = 0;
    if (promo.discountType === 'percent') {
      discountAmount = subtotal * (promo.discountValue / 100);
    } else {
      discountAmount = promo.discountValue;
    }
    if (promo.maxDiscountAmount !== null && discountAmount > promo.maxDiscountAmount) {
      discountAmount = promo.maxDiscountAmount;
    }
    discountAmount = Math.min(subtotal, Math.max(0, Number(discountAmount.toFixed(2))));
    const finalTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

    res.json({
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      discountAmount,
      finalTotal,
    });
  });

  // Public receipt PNG saving so WhatsApp message link opens the live image
  app.post('/api/receipts', async (req, res) => {
    try {
      const dataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl : '';
      const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        res.status(400).json({ error: 'Çek şəkli etibarsızdır' });
        return;
      }
      const ext = match[1] === 'png' ? 'png' : 'jpg';
      const buf = Buffer.from(match[2], 'base64');
      if (buf.length === 0 || buf.length > 6 * 1024 * 1024) {
        res.status(413).json({ error: 'Çek faylı çox böyükdür' });
        return;
      }
      const id = `sz-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
      const filename = `${id}.${ext}`;
      if (usingSupabase) {
        const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
        const publicUrl = await uploadToSupabaseStorage(`receipts/${filename}`, buf, mime);
        res.json({
          id,
          url: publicUrl,
          absoluteUrl: publicUrl,
        });
        return;
      }
      const dest = safeResolveInDir(RECEIPTS_DIR, filename);
      if (!dest) {
        res.status(400).json({ error: 'Fayl adı etibarsızdır' });
        return;
      }
      fs.writeFileSync(dest, buf);

      const configuredBase = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
      const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol;
      const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host');
      const origin =
        configuredBase && configuredBase !== 'MY_APP_URL' && /^https?:\/\//i.test(configuredBase)
          ? configuredBase
          : host
            ? `${proto}://${host}`
            : '';

      const relUrl = `/api/receipts/${filename}`;
      res.json({
        id,
        url: relUrl,
        absoluteUrl: origin ? `${origin}${relUrl}` : relUrl,
      });
    } catch (err) {
      console.error('Receipt save error:', err);
      res.status(500).json({ error: 'Çek saxlanılmadı' });
    }
  });

  // Auth routes
  app.post('/api/auth/login', async (req, res) => {
    await refreshStoreIfSupabase();
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (record && record.resetAt > now && record.count >= 12) {
      res.status(429).json({ error: 'Çox cəhd edildi, bir az sonra yenidən yoxlayın' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!verifyPassword(password, store.adminPasswordHash)) {
      if (!record || record.resetAt <= now) {
        loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
      } else {
        record.count += 1;
      }
      res.status(401).json({ error: 'Şifrə yanlışdır' });
      return;
    }

    loginAttempts.delete(ip);
    const token = issueSessionToken();
    res.json({ token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) revokedTokens.add(token);
    res.json({ ok: true });
  });

  // Admin full data
  app.get('/api/admin/data', requireAdmin, async (_req, res) => {
    await refreshStoreIfSupabase();
    setNoCacheHeaders(res);
    res.json(getAdminStore());
  });

  // Admin settings (profile photo, WhatsApp number, splash timing, password)
  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const body = req.body || {};
    let nextPasswordHash: string | undefined;
    let nextProfileUrl: string | undefined;
    let nextWhatsappNumber: string | undefined;
    let nextSplash: SplashSettings | undefined;
    if (typeof body.profileImageUrl === 'string') {
      const cleaned = sanitizeUrlOrPath(body.profileImageUrl);
      if (cleaned) nextProfileUrl = cleaned;
    }
    if (body.whatsappNumber !== undefined) {
      const cleanedPhone = normalizeWhatsappNumber(body.whatsappNumber);
      if (!cleanedPhone) {
        res.status(400).json({ error: 'Düzgün WhatsApp nömrəsi daxil edin (məs: 60-665-55-55)' });
        return;
      }
      nextWhatsappNumber = cleanedPhone;
    }
    if (body.splashSettings) {
      nextSplash = normalizeSplashSettings(body.splashSettings);
    }
    if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
      const nextPass = body.newPassword.trim();
      if (nextPass.length < 4) {
        res.status(400).json({ error: 'Şifrə ən azı 4 simvol olmalıdır' });
        return;
      }
      nextPasswordHash = hashPassword(nextPass);
    }
    try {
      if (usingSupabase) {
        await dbUpdateSettings({
          adminPasswordHash: nextPasswordHash,
          profileImageUrl: nextProfileUrl,
          whatsappNumber: nextWhatsappNumber,
          splashSettings: nextSplash,
        });
      }
      if (nextProfileUrl) store.profileImageUrl = nextProfileUrl;
      if (nextWhatsappNumber) store.whatsappNumber = nextWhatsappNumber;
      if (nextSplash) store.splashSettings = nextSplash;
      if (nextPasswordHash) store.adminPasswordHash = nextPasswordHash;
      if (!usingSupabase) saveStore(store);
      res.json(getAdminStore());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Ayarlar saxlanılmadı' });
    }
  });

  // Admin products CRUD
  app.post('/api/admin/products', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 60) || 'Digər' : 'Digər';
    const price = Number(body.price);
    const imageUrls = sanitizeProductImages(body.imageUrls, body.imageUrl);
    if (!name || !Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Ad və düzgün qiymət daxil edin' });
      return;
    }
    const discountType: Product['discountType'] =
      body.discountType === 'percent' || body.discountType === 'fixed' ? body.discountType : 'none';
    const rawDiscount = Number(body.discountValue);
    const discountValue =
      discountType === 'none' || !Number.isFinite(rawDiscount)
        ? 0
        : discountType === 'percent'
          ? Math.min(100, Math.max(0, Number(rawDiscount.toFixed(2))))
          : Math.max(0, Number(rawDiscount.toFixed(2)));
    const ingredients =
      typeof body.ingredients === 'string' ? body.ingredients.trim().slice(0, 500) : '';

    const product: Product = {
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      name,
      category,
      price: Number(price.toFixed(2)),
      discountType,
      discountValue,
      ingredients,
      imageUrl: imageUrls[0] || '',
      imageUrls,
      addons: sanitizeAddons(body.addons),
      createdAt: new Date().toISOString(),
    };
    try {
      if (usingSupabase) {
        await dbUpsertProduct(product);
      }
      store.products.unshift(product);
      if (!usingSupabase) saveStore(store);
      res.status(201).json(product);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Məhsul əlavə edilmədi' });
    }
  });

  app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const idx = store.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Məhsul tapılmadı' });
      return;
    }
    const existing = store.products[idx];
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : existing.name;
    const category =
      typeof body.category === 'string' ? body.category.trim().slice(0, 60) || 'Digər' : existing.category;
    const price = body.price !== undefined ? Number(body.price) : existing.price;
    if (!name || !Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Ad və düzgün qiymət daxil edin' });
      return;
    }
    const discountType: Product['discountType'] =
      body.discountType === 'percent' || body.discountType === 'fixed' || body.discountType === 'none'
        ? body.discountType
        : existing.discountType || 'none';
    const rawDiscount = body.discountValue !== undefined ? Number(body.discountValue) : existing.discountValue || 0;
    const discountValue =
      discountType === 'none' || !Number.isFinite(rawDiscount)
        ? 0
        : discountType === 'percent'
          ? Math.min(100, Math.max(0, Number(rawDiscount.toFixed(2))))
          : Math.max(0, Number(rawDiscount.toFixed(2)));
    const nextImageUrls =
      body.imageUrls !== undefined || body.imageUrl !== undefined
        ? sanitizeProductImages(body.imageUrls, body.imageUrl)
        : Array.isArray(existing.imageUrls)
          ? existing.imageUrls
          : existing.imageUrl
            ? [existing.imageUrl]
            : [];
    const ingredients =
      body.ingredients !== undefined
        ? typeof body.ingredients === 'string'
          ? body.ingredients.trim().slice(0, 500)
          : ''
        : existing.ingredients || '';

    const updated: Product = {
      ...existing,
      name,
      category,
      price: Number(price.toFixed(2)),
      discountType,
      discountValue,
      ingredients,
      imageUrl: nextImageUrls[0] || '',
      imageUrls: nextImageUrls,
      addons: body.addons !== undefined ? sanitizeAddons(body.addons) : existing.addons,
    };
    try {
      if (usingSupabase) {
        await dbUpsertProduct(updated);
      }
      store.products[idx] = updated;
      if (!usingSupabase) saveStore(store);
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Məhsul yenilənmədi' });
    }
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const before = store.products.length;
    const nextProducts = store.products.filter((p) => p.id !== req.params.id);
    if (nextProducts.length === before) {
      res.status(404).json({ error: 'Məhsul tapılmadı' });
      return;
    }
    try {
      if (usingSupabase) {
        await dbDeleteProduct(req.params.id);
      }
      store.products = nextProducts;
      if (!usingSupabase) saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Məhsul silinmədi' });
    }
  });

  // Admin banners CRUD
  app.post('/api/admin/banners', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const body = req.body || {};
    const mediaType = body.mediaType === 'video' ? 'video' : 'image';
    const mediaUrl = sanitizeUrlOrPath(body.mediaUrl);
    if (!mediaUrl) {
      res.status(400).json({ error: 'Banner media faylı tələb olunur' });
      return;
    }
    const rawTrimStart = Number(body.trimStart);
    const trimStart = Number.isFinite(rawTrimStart) ? Math.max(0, Number(rawTrimStart.toFixed(2))) : 0;
    const rawTrimEnd = Number(body.trimEnd);
    const rawDuration = Number(body.durationSeconds);

    let durationSeconds = Number.isFinite(rawDuration)
      ? Math.min(20, Math.max(1, Number(rawDuration.toFixed(1))))
      : 6;
    let trimEnd = Number.isFinite(rawTrimEnd)
      ? Math.max(trimStart + 0.5, Number(rawTrimEnd.toFixed(2)))
      : trimStart + durationSeconds;

    if (mediaType === 'video') {
      if (trimEnd - trimStart > 20) {
        trimEnd = Number((trimStart + 20).toFixed(2));
      }
      durationSeconds = Math.min(20, Math.max(1, Number((trimEnd - trimStart).toFixed(1))));
    } else {
      trimEnd = durationSeconds;
    }

    const banner: BannerItem = {
      id: `banner-${crypto.randomUUID().slice(0, 8)}`,
      mediaType,
      mediaUrl,
      title: typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '',
      durationSeconds,
      trimStart,
      trimEnd,
      hotspots: sanitizeHotspots(body.hotspots),
      order: store.banners.length,
    };
    try {
      if (usingSupabase) {
        await dbUpsertBanner(banner);
      }
      store.banners.push(banner);
      if (!usingSupabase) saveStore(store);
      res.status(201).json(banner);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Banner əlavə edilmədi' });
    }
  });

  app.put('/api/admin/banners/reorder', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    const byId = new Map(store.banners.map((b) => [b.id, b]));
    const reordered: BannerItem[] = [];
    for (const id of ids) {
      const found = byId.get(id);
      if (found) {
        reordered.push({ ...found, order: reordered.length });
        byId.delete(id);
      }
    }
    for (const leftover of byId.values()) {
      reordered.push({ ...leftover, order: reordered.length });
    }
    try {
      if (usingSupabase) {
        await dbReorderBanners(reordered);
      }
      store.banners = reordered;
      if (!usingSupabase) saveStore(store);
      res.json(store.banners);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sıralama yenilənmədi' });
    }
  });

  app.put('/api/admin/banners/:id', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const idx = store.banners.findIndex((b) => b.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Banner tapılmadı' });
      return;
    }
    const existing = store.banners[idx];
    const body = req.body || {};
    const mediaType = body.mediaType === 'video' || body.mediaType === 'image' ? body.mediaType : existing.mediaType;
    const mediaUrl = body.mediaUrl !== undefined ? sanitizeUrlOrPath(body.mediaUrl) || existing.mediaUrl : existing.mediaUrl;
    const trimStart =
      body.trimStart !== undefined ? Math.max(0, Number(Number(body.trimStart).toFixed(2))) : existing.trimStart;
    let durationSeconds =
      body.durationSeconds !== undefined
        ? Math.min(20, Math.max(1, Number(Number(body.durationSeconds).toFixed(1))))
        : existing.durationSeconds;
    let trimEnd =
      body.trimEnd !== undefined ? Math.max(trimStart + 0.5, Number(Number(body.trimEnd).toFixed(2))) : existing.trimEnd;

    if (mediaType === 'video') {
      if (trimEnd - trimStart > 20) trimEnd = Number((trimStart + 20).toFixed(2));
      durationSeconds = Math.min(20, Math.max(1, Number((trimEnd - trimStart).toFixed(1))));
    } else {
      trimEnd = durationSeconds;
    }

    const updated: BannerItem = {
      ...existing,
      mediaType,
      mediaUrl,
      title: body.title !== undefined ? String(body.title).trim().slice(0, 120) : existing.title,
      durationSeconds,
      trimStart,
      trimEnd,
      hotspots: body.hotspots !== undefined ? sanitizeHotspots(body.hotspots) : existing.hotspots,
    };
    try {
      if (usingSupabase) {
        await dbUpsertBanner(updated);
      }
      store.banners[idx] = updated;
      if (!usingSupabase) saveStore(store);
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Banner yenilənmədi' });
    }
  });

  app.delete('/api/admin/banners/:id', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const before = store.banners.length;
    const nextBanners = store.banners
      .filter((b) => b.id !== req.params.id)
      .map((b, i) => ({ ...b, order: i }));
    if (nextBanners.length === before) {
      res.status(404).json({ error: 'Banner tapılmadı' });
      return;
    }
    try {
      if (usingSupabase) {
        await dbDeleteBanner(req.params.id);
        await dbReorderBanners(nextBanners);
      }
      store.banners = nextBanners;
      if (!usingSupabase) saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Banner silinmədi' });
    }
  });

  // Admin promo codes CRUD
  app.post('/api/admin/promos', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const body = req.body || {};
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase().slice(0, 40) : '';
    const discountType = body.discountType === 'fixed' ? 'fixed' : 'percent';
    const rawValue = Number(body.discountValue);
    if (!code || !Number.isFinite(rawValue) || rawValue <= 0) {
      res.status(400).json({ error: 'Promo kod və endirim dəyərini daxil edin' });
      return;
    }
    if (store.promos.some((p) => p.code.toUpperCase() === code)) {
      res.status(409).json({ error: 'Bu promo kod artıq mövcuddur' });
      return;
    }
    const parseOptNum = (v: unknown): number | null => {
      if (v === '' || v === null || v === undefined) return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : null;
    };
    const promo: PromoCode = {
      id: `promo-${crypto.randomUUID().slice(0, 8)}`,
      code,
      discountType,
      discountValue:
        discountType === 'percent' ? Math.min(100, Number(rawValue.toFixed(2))) : Number(rawValue.toFixed(2)),
      minOrderAmount: parseOptNum(body.minOrderAmount),
      maxOrderAmount: parseOptNum(body.maxOrderAmount),
      maxDiscountAmount: parseOptNum(body.maxDiscountAmount),
      active: body.active !== false,
      createdAt: new Date().toISOString(),
    };
    try {
      if (usingSupabase) {
        await dbUpsertPromo(promo);
      }
      store.promos.unshift(promo);
      if (!usingSupabase) saveStore(store);
      res.status(201).json(promo);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Promo kod əlavə edilmədi' });
    }
  });

  app.put('/api/admin/promos/:id', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const idx = store.promos.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Promo kod tapılmadı' });
      return;
    }
    const existing = store.promos[idx];
    const body = req.body || {};
    const parseOptNum = (v: unknown, fallback: number | null): number | null => {
      if (v === undefined) return fallback;
      if (v === '' || v === null) return null;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : fallback;
    };
    const code =
      typeof body.code === 'string' && body.code.trim()
        ? body.code.trim().toUpperCase().slice(0, 40)
        : existing.code;
    const discountType =
      body.discountType === 'fixed' || body.discountType === 'percent'
        ? body.discountType
        : existing.discountType;
    const rawVal = body.discountValue !== undefined ? Number(body.discountValue) : existing.discountValue;
    const discountValue = Number.isFinite(rawVal) && rawVal > 0
      ? discountType === 'percent'
        ? Math.min(100, Number(rawVal.toFixed(2)))
        : Number(rawVal.toFixed(2))
      : existing.discountValue;

    const updated: PromoCode = {
      ...existing,
      code,
      discountType,
      discountValue,
      minOrderAmount: parseOptNum(body.minOrderAmount, existing.minOrderAmount),
      maxOrderAmount: parseOptNum(body.maxOrderAmount, existing.maxOrderAmount),
      maxDiscountAmount: parseOptNum(body.maxDiscountAmount, existing.maxDiscountAmount),
      active: typeof body.active === 'boolean' ? body.active : existing.active,
    };
    try {
      if (usingSupabase) {
        await dbUpsertPromo(updated);
      }
      store.promos[idx] = updated;
      if (!usingSupabase) saveStore(store);
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Promo kod yenilənmədi' });
    }
  });

  app.delete('/api/admin/promos/:id', requireAdmin, async (req, res) => {
    try {
      await ensureFreshStoreForWrite();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : 'Verilənlər bazası əlçatan deyil' });
      return;
    }
    setNoCacheHeaders(res);
    const before = store.promos.length;
    const nextPromos = store.promos.filter((p) => p.id !== req.params.id);
    if (nextPromos.length === before) {
      res.status(404).json({ error: 'Promo kod tapılmadı' });
      return;
    }
    try {
      if (usingSupabase) {
        await dbDeletePromo(req.params.id);
      }
      store.promos = nextPromos;
      if (!usingSupabase) saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Promo kod silinmədi' });
    }
  });

  // Unknown API handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint tapılmadı' });
  });

  return app;
}

async function bootstrap() {
  await ensureInitialized();
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kassap Döner server listening on http://localhost:${PORT}`);
  });
}

if (!IS_VERCEL) {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
