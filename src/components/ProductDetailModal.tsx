import { useMemo, useState } from 'react';
import { Check, Minus, Plus, UtensilsCrossed, X } from 'lucide-react';
import {
  formatAZN,
  getDiscountedBasePrice,
  type Product,
  type ProductAddon,
} from '../../shared/types.ts';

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
  const [imgError, setImgError] = useState(false);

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
          className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#DC1414]"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto">
          {/* Product image */}
          <div className="relative aspect-[16/10] w-full bg-neutral-100">
            {!imgError && product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.name}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-neutral-100 text-neutral-400">
                <UtensilsCrossed className="h-10 w-10" />
                <span className="text-sm font-medium">{product.name}</span>
              </div>
            )}
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            {/* Header info */}
            <div>
              <p className="text-xs font-medium tracking-wide text-neutral-500">
                {product.category}
                {hasDiscount ? (
                  <>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-semibold text-[#DC1414]">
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
                <span className="font-display text-xl font-bold tabular-nums text-[#DC1414]">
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
                          checked ? 'bg-[#FFF5F5]' : 'bg-white hover:bg-neutral-50'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                              checked
                                ? 'border-[#DC1414] bg-[#DC1414] text-white'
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
            className="flex h-11 flex-1 items-center justify-between rounded-xl bg-[#DC1414] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B81010] active:scale-[0.99]"
          >
            <span className="whitespace-nowrap">Səbətə əlavə et</span>
            <span className="tabular-nums">{formatAZN(grandTotal)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
