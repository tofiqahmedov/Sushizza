import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react';
import {
  formatAZN,
  getDiscountedBasePrice,
  getProductImages,
  type Product,
  type ProductAddon,
} from '../../shared/types.ts';
import { SushizzaPlaceholder } from './SushizzaPlaceholder.tsx';

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (product: Product, selectedAddons: ProductAddon[], quantity: number) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [activeIdx, setActiveIdx] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const touchStartX = useRef<number | null>(null);

  const images = useMemo(() => getProductImages(product), [product]);
  const safeIdx = images.length > 0 ? Math.min(activeIdx, images.length - 1) : 0;
  const activeUrl = images[safeIdx] || '';
  const showPlaceholder = !activeUrl || Boolean(failedUrls[activeUrl]);

  useEffect(() => {
    setActiveIdx(0);
    setFailedUrls({});
    setSelectedIds([]);
    setQuantity(1);
  }, [product.id]);

  const goPrev = () => {
    if (images.length <= 1) return;
    setActiveIdx((prev) => (prev - 1 + images.length) % images.length);
  };

  const goNext = () => {
    if (images.length <= 1) return;
    setActiveIdx((prev) => (prev + 1) % images.length);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveIdx((prev) => (prev - 1 + images.length) % images.length);
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveIdx((prev) => (prev + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [images.length, onClose]);

  const hasDiscount =
    product.discountType !== 'none' &&
    Boolean(product.discountType) &&
    (product.discountValue || 0) > 0;
  const discountedBase = getDiscountedBasePrice(product);

  const selectedAddons = useMemo(
    () => product.addons.filter((a) => selectedIds.includes(a.id)),
    [product.addons, selectedIds]
  );

  const addonsTotal = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + a.price, 0),
    [selectedAddons]
  );

  const unitFinal = discountedBase + addonsTotal;
  const grandTotal = unitFinal * quantity;

  const toggleAddon = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAdd = () => {
    onAddToCart(product, selectedAddons, quantity);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl animate-modal-in sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Bağla"
          className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#F5B800]"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto">
          {/* Product image carousel */}
          <div
            className={`relative aspect-[16/10] w-full select-none overflow-hidden bg-neutral-100 ${
              images.length > 1 ? 'cursor-pointer' : ''
            }`}
            onClick={() => {
              if (images.length > 1) goNext();
            }}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || images.length <= 1) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const dx = endX - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(dx) >= 40) {
                if (dx < 0) goNext();
                else goPrev();
              }
            }}
          >
            {!showPlaceholder ? (
              <img
                key={activeUrl}
                src={activeUrl}
                alt={`${product.name} — şəkil ${safeIdx + 1}`}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedUrls((prev) => ({ ...prev, [activeUrl]: true }))
                }
                className="h-full w-full object-cover"
              />
            ) : (
              <SushizzaPlaceholder />
            )}

            {images.length > 1 ? (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  aria-label="Əvvəlki şəkil"
                  className="absolute left-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/70"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  aria-label="Növbəti şəkil"
                  className="absolute right-3 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/70"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold tabular-nums text-white backdrop-blur-xs">
                  {safeIdx + 1} / {images.length}
                </span>
              </>
            ) : null}
          </div>

          {/* Thumbnail strip for multi-image products */}
          {images.length > 1 ? (
            <div className="flex items-center gap-2 overflow-x-auto border-b border-neutral-100 bg-neutral-50/70 px-5 py-3 sm:px-6">
              {images.map((url, idx) => {
                const isActive = idx === safeIdx;
                const thumbFailed = Boolean(failedUrls[url]);
                return (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    aria-label={`Şəkil ${idx + 1}`}
                    className={`relative h-14 w-16 shrink-0 overflow-hidden rounded-lg transition-all ${
                      isActive
                        ? 'ring-2 ring-[#F5B800] ring-offset-1'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    {thumbFailed ? (
                      <SushizzaPlaceholder compact />
                    ) : (
                      <img
                        src={url}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedUrls((prev) => ({ ...prev, [url]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="space-y-5 p-5 sm:p-6">
            {/* Header info */}
            <div>
              <p className="text-xs font-medium tracking-wide text-neutral-500">
                {product.category}
                {hasDiscount ? (
                  <>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-semibold text-[#996A00]">
                      {product.discountType === 'percent'
                        ? `-${product.discountValue}% endirim`
                        : `-${formatAZN(product.discountValue || 0)} endirim`}
                    </span>
                  </>
                ) : null}
              </p>
              <h2
                id="product-modal-title"
                className="font-display mt-1 text-2xl font-bold tracking-tight text-neutral-900"
              >
                {product.name}
              </h2>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-display text-xl font-extrabold tabular-nums text-[#8A5E00]">
                  {formatAZN(discountedBase)}
                </span>
                {hasDiscount ? (
                  <span className="text-sm tabular-nums text-neutral-400 line-through">
                    {formatAZN(product.price)}
                  </span>
                ) : null}
              </div>
            </div>

            {/* Optional Ingredients */}
            {product.ingredients && product.ingredients.trim() ? (
              <div className="border-t border-neutral-100 pt-4">
                <h3 className="text-xs font-semibold tracking-wide text-neutral-500">
                  İçindəkilər
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-700">
                  {product.ingredients}
                </p>
              </div>
            ) : null}

            {/* Add-ons / Alt məhsullar */}
            {product.addons.length > 0 ? (
              <div className="border-t border-neutral-100 pt-4">
                <h3 className="text-sm font-semibold text-neutral-900">
                  Əlavələr (istəyə bağlı)
                </h3>
                <div className="mt-3 divide-y divide-neutral-100 rounded-xl border border-neutral-200">
                  {product.addons.map((addon) => {
                    const checked = selectedIds.includes(addon.id);
                    return (
                      <button
                        key={addon.id}
                        type="button"
                        onClick={() => toggleAddon(addon.id)}
                        className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          checked ? 'bg-[#FFFBEB]' : 'bg-white hover:bg-neutral-50'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              checked
                                ? 'border-[#F5B800] bg-[#F5B800] text-[#161618]'
                                : 'border-neutral-300 bg-white'
                            }`}
                          >
                            {checked ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : null}
                          </span>
                          <span className="text-sm font-medium text-neutral-900">
                            {addon.name}
                          </span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-neutral-700">
                          {addon.price > 0 ? `+${formatAZN(addon.price)}` : 'Pulsuz'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Sticky footer action bar */}
        <div className="flex items-center gap-3 border-t border-neutral-200 bg-white px-5 py-4 sm:px-6">
          <div className="flex items-center rounded-xl border border-neutral-200 bg-neutral-50">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Sayı azalt"
              className="flex h-11 w-10 items-center justify-center text-neutral-700 transition-colors hover:text-neutral-950"
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="min-w-[2rem] text-center text-sm font-semibold tabular-nums text-neutral-900">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
              aria-label="Sayı artır"
              className="flex h-11 w-10 items-center justify-center text-neutral-700 transition-colors hover:text-neutral-950"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleAdd}
            className="flex h-11 flex-1 items-center justify-between rounded-xl bg-[#F5B800] px-5 text-sm font-bold text-[#161618] transition-colors hover:bg-[#DFA600] active:scale-[0.99]"
          >
            <span className="whitespace-nowrap">Səbətə əlavə et</span>
            <span className="tabular-nums">{formatAZN(grandTotal)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
