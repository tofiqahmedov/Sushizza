import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Plus,
  Search,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import {
  formatAZN,
  getDiscountedBasePrice,
  getProductImages,
  type AppliedPromoResult,
  type CartItem,
  type Product,
  type ProductAddon,
  type SplashSettings,
  type StoreAdminData,
  type StorePublicData,
} from '../shared/types.ts';
import {
  fetchAdminStore,
  fetchPublicStore,
  loginAdmin,
  logoutAdmin,
} from './lib/api.ts';
import { AdminPanel } from './components/AdminPanel.tsx';
import { BannerCarousel } from './components/BannerCarousel.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { PasswordModal } from './components/PasswordModal.tsx';
import { ProductDetailModal } from './components/ProductDetailModal.tsx';
import { SushiLoader } from './components/SushiLoader.tsx';
import { SushizzaPlaceholder } from './components/SushizzaPlaceholder.tsx';

const DEFAULT_LOGO = '/assets/aistudio/image_9ed962ab.png';

function pickSplashDurationMs(settings: SplashSettings): number {
  if (settings.mode === 'random' && Array.isArray(settings.randomSeconds) && settings.randomSeconds.length > 0) {
    const idx = Math.floor(Math.random() * settings.randomSeconds.length);
    const chosen = Number(settings.randomSeconds[idx]);
    if (Number.isFinite(chosen) && chosen > 0) {
      return Math.min(15000, Math.max(500, chosen * 1000));
    }
  }
  const fixed = Number(settings.fixedSeconds);
  return Number.isFinite(fixed) && fixed > 0
    ? Math.min(15000, Math.max(500, fixed * 1000))
    : 2800;
}

export default function App() {
  const [store, setStore] = useState<StorePublicData | null>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const splashTimerRef = useRef<number | null>(null);

  // Ephemeral customer state (intentionally NOT saved to localStorage/sessionStorage)
  const [cart, setCart] = useState<CartItem[]>([]);
  const [appliedPromo, setAppliedPromo] = useState<AppliedPromoResult | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('Hamısı');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState('');

  // Admin state (token kept strictly in React memory — cleared on page exit/reload)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminData, setAdminData] = useState<StoreAdminData | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);

  const loadStore = useCallback(async (isInitial = false) => {
    try {
      const data = await fetchPublicStore();
      setStore(data);
      setLoadError('');
      if (isInitial) {
        const waitMs = pickSplashDurationMs(data.splashSettings);
        if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
        splashTimerRef.current = window.setTimeout(() => {
          setShowSplash(false);
        }, waitMs);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Məlumatlar yüklənmədi');
      if (isInitial) {
        splashTimerRef.current = window.setTimeout(() => {
          setShowSplash(false);
        }, 1800);
      }
    }
  }, []);

  useEffect(() => {
    void loadStore(true);
    return () => {
      if (splashTimerRef.current) window.clearTimeout(splashTimerRef.current);
    };
  }, [loadStore]);

  const refreshAdminAndPublic = useCallback(async () => {
    await loadStore(false);
    if (adminToken) {
      const nextAdmin = await fetchAdminStore(adminToken);
      setAdminData(nextAdmin);
    }
  }, [adminToken, loadStore]);

  const showToastMessage = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 2200);
  };

  const handleAddToCart = (
    product: Product,
    selectedAddons: ProductAddon[],
    quantity: number
  ) => {
    const unitBasePrice = Number(product.price);
    const unitDiscountedPrice = getDiscountedBasePrice(product);
    const unitAddonsPrice = selectedAddons.reduce((sum, a) => sum + a.price, 0);
    const unitFinalPrice = Number((unitDiscountedPrice + unitAddonsPrice).toFixed(2));
    const sortedAddonIds = [...selectedAddons]
      .map((a) => a.id)
      .sort()
      .join(',');
    const cartItemId = `${product.id}::${sortedAddonIds}`;

    setCart((prev) => {
      const existingIdx = prev.findIndex((i) => i.cartItemId === cartItemId);
      if (existingIdx !== -1) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: next[existingIdx].quantity + quantity,
        };
        return next;
      }
      return [
        ...prev,
        {
          cartItemId,
          product,
          selectedAddons,
          quantity,
          unitBasePrice,
          unitDiscountedPrice,
          unitAddonsPrice,
          unitFinalPrice,
        },
      ];
    });

    const addonLabel =
      selectedAddons.length > 0
        ? ` (${selectedAddons.map((a) => a.name).join(', ')})`
        : '';
    showToastMessage(`${product.name}${addonLabel} səbətə əlavə edildi`);
  };

  const handleUpdateQty = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartItemId === cartItemId
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  const handleClearCart = () => {
    setCart([]);
    setAppliedPromo(null);
  };

  const handleAdminLogin = async (password: string) => {
    const { token } = await loginAdmin(password);
    setBusyLabel('Yüklənir...');
    try {
      const fullData = await fetchAdminStore(token);
      setAdminToken(token);
      setAdminData(fullData);
      setPasswordModalOpen(false);
      setAdminPanelOpen(true);
    } finally {
      setBusyLabel(null);
    }
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      try {
        await logoutAdmin(adminToken);
      } catch {
        // ignore network errors on logout
      }
    }
    setAdminToken(null);
    setAdminData(null);
    setAdminPanelOpen(false);
  };

  const handleProfileButtonClick = () => {
    if (adminToken && adminData) {
      setAdminPanelOpen(true);
    } else {
      setPasswordModalOpen(true);
    }
  };

  const categories = useMemo(() => {
    const list = store?.products || [];
    const unique = Array.from(new Set(list.map((p) => p.category).filter(Boolean)));
    return ['Hamısı', ...unique];
  }, [store?.products]);

  const filteredProducts = useMemo(() => {
    const list = store?.products || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((p) => {
      const catMatch = selectedCategory === 'Hamısı' || p.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.ingredients || '').toLowerCase().includes(q)
      );
    });
  }, [store?.products, selectedCategory, searchQuery]);

  const totalCartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const totalCartAmount = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitFinalPrice * item.quantity, 0),
    [cart]
  );

  const profileAvatar = store?.profileImageUrl || DEFAULT_LOGO;
  const whatsappNumber = store?.whatsappNumber || '994603909696';
  const formattedWhatsapp = `+${whatsappNumber.slice(0, 3)} ${whatsappNumber.slice(3, 5)} ${whatsappNumber.slice(5, 8)} ${whatsappNumber.slice(8, 10)} ${whatsappNumber.slice(10)}`;

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#161618]">
      {/* Opening Splash Screen */}
      {showSplash ? <SushiLoader mode="splash" /> : null}

      {/* On-demand Loading Overlay wherever needed */}
      {!showSplash && busyLabel ? <SushiLoader mode="overlay" label={busyLabel} /> : null}

      {/* Clean Single-Row Top Header: Left Circular Profile Button — Center Logo Area — Right Cart Action */}
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6">
          {/* Top-left circular profile button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleProfileButtonClick}
              aria-label="Profil"
              className="group relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full ring-2 ring-[#DC1414]/25 transition-all hover:ring-[#DC1414] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC1414]"
            >
              <img
                src={profileAvatar}
                alt="Profil"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            </button>
          </div>

          {/* Center Sushizza logo area */}
          <a
            href="#top"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#DC1414]"
            aria-label="Sushizza ana səhifə"
          >
            <img
              src={DEFAULT_LOGO}
              alt="Sushizza loqo"
              className="h-11 w-11 rounded-full object-cover shadow-sm sm:h-12 sm:w-12"
            />
            <span className="font-script text-[28px] italic font-bold leading-none tracking-tight text-[#DC1414] sm:text-[32px]">
              Sushizza
            </span>
          </a>

          {/* Right Cart button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Səbəti aç"
              className="relative flex h-11 items-center gap-2 rounded-full bg-[#DC1414] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#B81010] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Səbət</span>
              {totalCartCount > 0 ? (
                <span className="tabular-nums font-bold">({totalCartCount})</span>
              ) : null}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Top Unstoppable Sequential Banner Carousel */}
        {store && store.banners.length > 0 ? (
          <BannerCarousel banners={store.banners} />
        ) : null}

        {/* Menu Section */}
        <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          {/* Controls bar: Categories + Search */}
          <div className="flex flex-col gap-4 border-b border-neutral-100 pb-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`whitespace-nowrap shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#DC1414] text-white'
                        : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80 hover:text-neutral-950'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Menyuda axtar..."
                aria-label="Menyuda axtar"
                className="h-10 w-full rounded-full border border-neutral-200 bg-[#F7F7F8] pl-10 pr-4 text-sm text-neutral-900 outline-none transition-colors focus:border-[#DC1414] focus:bg-white"
              />
            </div>
          </div>

          {/* Load Error State */}
          {loadError ? (
            <div className="mt-8 rounded-2xl border border-[#F2C7C7] bg-[#FFF5F5] p-6 text-center">
              <p className="text-sm font-semibold text-[#B31212]">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadStore(false)}
                className="mt-3 rounded-xl bg-[#DC1414] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B81010]"
              >
                Yenidən yoxla
              </button>
            </div>
          ) : null}

          {/* Product Grid */}
          {filteredProducts.length === 0 && !loadError ? (
            <div className="py-20 text-center">
              <UtensilsCrossed className="mx-auto h-10 w-10 text-neutral-300" />
              <p className="mt-3 text-base font-semibold text-neutral-800">
                Məhsul tapılmadı
              </p>
              <p className="mt-1 text-sm text-neutral-500">
                Başqa kateqoriya və ya axtarış sözü sınayın.
              </p>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onOpen={() => setActiveProduct(product)}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="mt-auto border-t border-neutral-200 bg-[#FAFAFB]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-7 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <img
              src={DEFAULT_LOGO}
              alt="Sushizza"
              className="h-9 w-9 rounded-full object-cover"
            />
            <span className="font-script text-xl italic font-bold text-[#DC1414]">
              Sushizza
            </span>
          </div>

          <a
            href={`https://wa.me/${whatsappNumber}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-sm font-semibold text-neutral-800 transition-colors hover:text-[#DC1414]"
          >
            <MessageCircle className="h-4 w-4 text-[#DC1414]" />
            <span className="tabular-nums">{formattedWhatsapp}</span>
          </a>
        </div>
      </footer>

      {/* Mobile quick cart floating bar (only when items exist, compact <= 10% height) */}
      {totalCartCount > 0 && !cartOpen && !activeProduct && !adminPanelOpen ? (
        <div className="fixed inset-x-4 bottom-4 z-30 sm:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex h-12 w-full items-center justify-between rounded-2xl bg-[#DC1414] px-5 text-sm font-semibold text-white shadow-xl shadow-[#DC1414]/30 active:scale-[0.99]"
          >
            <span>Səbət ({totalCartCount})</span>
            <span className="font-display tabular-nums">{formatAZN(totalCartAmount)}</span>
          </button>
        </div>
      ) : null}

      {/* Toast notification */}
      {toast ? (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-neutral-900 px-5 py-2.5 text-xs font-semibold text-white shadow-lg animate-fade-in"
        >
          {toast}
        </div>
      ) : null}

      {/* Product Detail & Add-on Selection Modal */}
      {activeProduct ? (
        <ProductDetailModal
          product={activeProduct}
          onClose={() => setActiveProduct(null)}
          onAddToCart={handleAddToCart}
        />
      ) : null}

      {/* Shopping Cart & WhatsApp Checkout Drawer */}
      {cartOpen ? (
        <CartDrawer
          items={cart}
          logoUrl={DEFAULT_LOGO}
          whatsappNumber={whatsappNumber}
          appliedPromo={appliedPromo}
          onSetAppliedPromo={setAppliedPromo}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
          onClose={() => setCartOpen(false)}
          onSetBusyLabel={setBusyLabel}
        />
      ) : null}

      {/* Top-Left Profile Password Modal (strictly "Şifrəni daxil edin" only) */}
      {passwordModalOpen ? (
        <PasswordModal
          onClose={() => setPasswordModalOpen(false)}
          onSubmit={handleAdminLogin}
        />
      ) : null}

      {/* Admin / Profile Panel */}
      {adminPanelOpen && adminToken && adminData ? (
        <AdminPanel
          token={adminToken}
          data={adminData}
          onRefresh={refreshAdminAndPublic}
          onLogout={handleAdminLogout}
          onClose={() => setAdminPanelOpen(false)}
          onSetBusyLabel={setBusyLabel}
        />
      ) : null}
    </div>
  );
}

interface ProductCardProps {
  product: Product;
  onOpen: () => void;
}

function ProductCard({ product, onOpen }: ProductCardProps) {
  const images = useMemo(() => getProductImages(product), [product]);
  const [imgIdx, setImgIdx] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setImgIdx(0);
    setFailedUrls({});
  }, [product.id, images.length]);

  const safeIdx = images.length > 0 ? Math.min(imgIdx, images.length - 1) : 0;
  const activeUrl = images[safeIdx] || '';
  const showPlaceholder = !activeUrl || Boolean(failedUrls[activeUrl]);

  const hasDiscount =
    product.discountType !== 'none' &&
    Boolean(product.discountType) &&
    (product.discountValue || 0) > 0;
  const finalPrice = getDiscountedBasePrice(product);

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImgIdx((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setImgIdx((prev) => (prev + 1) % images.length);
  };

  return (
    <article
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-neutral-200/90 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-[#DC1414]"
    >
      {/* Product Photo */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-neutral-100">
        {!showPlaceholder ? (
          <img
            src={activeUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() =>
              setFailedUrls((prev) => ({ ...prev, [activeUrl]: true }))
            }
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <SushizzaPlaceholder />
        )}

        {images.length > 1 ? (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Əvvəlki şəkil"
              className="absolute left-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition-opacity hover:bg-black/65 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Növbəti şəkil"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs transition-opacity hover:bg-black/65 sm:opacity-0 sm:group-hover:opacity-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-2 flex items-center justify-center gap-1.5">
              {images.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === safeIdx
                      ? 'w-4 bg-white shadow-xs'
                      : 'w-1.5 bg-white/55'
                  }`}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* Clean Card Content */}
      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-medium text-neutral-500">
          {product.category}
          {hasDiscount ? (
            <>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-semibold text-[#DC1414]">
                {product.discountType === 'percent'
                  ? `-${product.discountValue}%`
                  : `-${formatAZN(product.discountValue || 0)}`}
              </span>
            </>
          ) : null}
        </p>

        <h3 className="font-display mt-1 text-lg font-bold leading-snug text-neutral-900">
          {product.name}
        </h3>

        {product.ingredients && product.ingredients.trim() ? (
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-500">
            {product.ingredients}
          </p>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-lg font-bold tabular-nums text-[#DC1414]">
              {formatAZN(finalPrice)}
            </span>
            {hasDiscount ? (
              <span className="text-xs tabular-nums text-neutral-400 line-through">
                {formatAZN(product.price)}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="flex h-9 items-center gap-1 rounded-xl bg-neutral-100 px-3.5 text-xs font-semibold text-neutral-900 transition-colors group-hover:bg-[#DC1414] group-hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Əlavə et</span>
          </button>
        </div>
      </div>
    </article>
  );
}
