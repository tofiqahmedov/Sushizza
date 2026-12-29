import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  MessageCircle,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatAZN,
  getProductImages,
  type AppliedPromoResult,
  type CartItem,
  type CustomerOrderInfo,
} from '../../shared/types.ts';
import { SushizzaPlaceholder } from './SushizzaPlaceholder.tsx';
import { uploadReceiptImage, validatePromoCode } from '../lib/api.ts';
import {
  buildWhatsAppOrderMessage,
  dataUrlToFile,
  formatPhoneAz,
  generateReceiptPng,
} from '../lib/receipt.ts';

interface CartDrawerProps {
  items: CartItem[];
  logoUrl: string;
  whatsappNumber: string;
  appliedPromo: AppliedPromoResult | null;
  onSetAppliedPromo: (promo: AppliedPromoResult | null) => void;
  onUpdateQty: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onClearCart: () => void;
  onClose: () => void;
  onSetBusyLabel: (label: string | null) => void;
}

export function CartDrawer({
  items,
  logoUrl,
  whatsappNumber,
  appliedPromo,
  onSetAppliedPromo,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onClose,
  onSetBusyLabel,
}: CartDrawerProps) {
  const [promoInput, setPromoInput] = useState(appliedPromo?.code || '');
  const [promoError, setPromoError] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);

  const [customer, setCustomer] = useState<CustomerOrderInfo>({
    name: '',
    phone: '',
    address: '',
    note: '',
  });

  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string>('');
  const [receiptLink, setReceiptLink] = useState<string>('');
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [orderMessage, setOrderMessage] = useState<string>('');
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);
  const [shareHint, setShareHint] = useState('');

  const subtotal = Number(
    items.reduce((sum, item) => sum + item.unitFinalPrice * item.quantity, 0).toFixed(2)
  );
  const productSavings = Number(
    items
      .reduce(
        (sum, item) =>
          sum + Math.max(0, item.unitBasePrice - item.unitDiscountedPrice) * item.quantity,
        0
      )
      .toFixed(2)
  );

  // Re-validate applied promo code whenever cart subtotal changes
  useEffect(() => {
    if (!appliedPromo) return;
    if (items.length === 0) {
      onSetAppliedPromo(null);
      return;
    }
    let cancelled = false;
    validatePromoCode(appliedPromo.code, subtotal)
      .then((res) => {
        if (!cancelled) {
          onSetAppliedPromo(res);
          setPromoError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          onSetAppliedPromo(null);
          setPromoError(err instanceof Error ? err.message : 'Promo kod artıq keçərli deyil');
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, items.length]);

  const discountAmount = appliedPromo ? appliedPromo.discountAmount : 0;
  const finalTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

  const handleApplyPromo = async () => {
    const code = promoInput.trim();
    if (!code) {
      setPromoError('Promo kodu daxil edin');
      return;
    }
    setPromoError('');
    setPromoLoading(true);
    try {
      const res = await validatePromoCode(code, subtotal);
      onSetAppliedPromo(res);
    } catch (err) {
      onSetAppliedPromo(null);
      setPromoError(err instanceof Error ? err.message : 'Promo kod tapılmadı');
    } finally {
      setPromoLoading(false);
    }
  };

  const handlePrepareOrder = async () => {
    if (items.length === 0) return;
    onSetBusyLabel('Çek hazırlanır...');
    try {
      const num = `#KD-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date();
      const input = {
        orderNumber: num,
        createdAt: now,
        items,
        productSavings,
        subtotal,
        appliedPromo,
        finalTotal,
        customer,
        logoUrl,
        whatsappNumber,
      };
      const pngDataUrl = await generateReceiptPng(input);
      let liveUrl = '';
      try {
        const uploaded = await uploadReceiptImage(pngDataUrl);
        liveUrl = uploaded.absoluteUrl;
      } catch {
        liveUrl = '';
      }
      const msg = buildWhatsAppOrderMessage(input, liveUrl || undefined);
      setOrderNumber(num);
      setReceiptDataUrl(pngDataUrl);
      setReceiptLink(liveUrl);
      setOrderMessage(msg);
      setShareHint('');
      setStep('checkout');
    } finally {
      onSetBusyLabel(null);
    }
  };

  const waMessageHref = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(orderMessage)}`;
  const waDirectHref = `https://wa.me/${whatsappNumber}`;

  const handleDownloadReceipt = () => {
    if (!receiptDataUrl) return;
    const link = document.createElement('a');
    link.href = receiptDataUrl;
    link.download = `kassap-doner-cek-${orderNumber.replace('#', '')}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleShareImageOnly = async () => {
    setShareHint('');
    const file = dataUrlToFile(
      receiptDataUrl,
      `kassap-doner-cek-${orderNumber.replace('#', '')}.png`
    );
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `Kassap Döner Çek ${orderNumber}`,
        });
        return;
      } catch {
        // User cancelled or browser denied; show helpful fallback
      }
    }
    // Fallback: download PNG and copy image to clipboard if available
    handleDownloadReceipt();
    try {
      if (file && navigator.clipboard && 'ClipboardItem' in window) {
        const item = new ClipboardItem({ 'image/png': file });
        await navigator.clipboard.write([item]);
        setShareHint('Çek həm yükləndi, həm kopyalandı. WhatsApp-da yapışdırıb göndərə bilərsiniz.');
        return;
      }
    } catch {
      // ignore clipboard error
    }
    setShareHint('Çek yükləndi. WhatsApp çatını açıb şəkli göndərə bilərsiniz.');
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(orderMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyImage = async () => {
    const file = dataUrlToFile(
      receiptDataUrl,
      `kassap-doner-cek-${orderNumber.replace('#', '')}.png`
    );
    if (!file || !navigator.clipboard || !('ClipboardItem' in window)) {
      handleDownloadReceipt();
      return;
    }
    try {
      const item = new ClipboardItem({ 'image/png': file });
      await navigator.clipboard.write([item]);
      setCopiedImg(true);
      setTimeout(() => setCopiedImg(false), 1800);
    } catch {
      handleDownloadReceipt();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Səbət"
    >
      <div
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl animate-drawer-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' ? (
              <button
                type="button"
                onClick={() => setStep('cart')}
                aria-label="Geri"
                className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-700 transition-colors hover:bg-neutral-100"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            ) : (
              <ShoppingBag className="h-5 w-5 text-[#C99200]" />
            )}
            <h2 className="font-display text-lg font-bold text-neutral-900">
              {step === 'checkout' ? 'Sifarişi göndər' : 'Səbət'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Bağla"
            className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {step === 'cart' ? (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-16 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
                    <ShoppingBag className="h-8 w-8" />
                  </div>
                  <p className="mt-4 text-base font-semibold text-neutral-900">
                    Səbətiniz boşdur
                  </p>
                  <p className="mt-1 max-w-xs text-sm text-neutral-500">
                    Menyudan bəyəndiyiniz məhsulları seçib səbətə əlavə edin.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Items */}
                  <ul className="divide-y divide-neutral-100">
                    {items.map((item) => {
                      const addonNames = item.selectedAddons
                        .map((a) =>
                          a.price > 0 ? `${a.name} (+${formatAZN(a.price)})` : a.name
                        )
                        .join(', ');
                      const coverImg = getProductImages(item.product)[0] || '';
                      return (
                        <li key={item.cartItemId} className="flex gap-3 py-3.5 first:pt-0">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-neutral-100">
                            {coverImg ? (
                              <img
                                src={coverImg}
                                alt={item.product.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <SushizzaPlaceholder compact />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-neutral-900 leading-snug">
                                {item.product.name}
                              </h3>
                              <button
                                type="button"
                                onClick={() => onRemoveItem(item.cartItemId)}
                                aria-label="Sil"
                                className="text-neutral-400 transition-colors hover:text-[#B45309]"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            {addonNames ? (
                              <p className="mt-0.5 text-xs text-[#8A5E00] leading-snug">
                                + {addonNames}
                              </p>
                            ) : null}
                            <div className="mt-2.5 flex items-center justify-between">
                              <div className="flex items-center rounded-lg border border-neutral-200 bg-neutral-50">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.cartItemId, -1)}
                                  aria-label="Azalt"
                                  className="flex h-7 w-7 items-center justify-center text-neutral-700 hover:text-neutral-950"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-[1.5rem] text-center text-xs font-semibold tabular-nums text-neutral-900">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(item.cartItemId, 1)}
                                  aria-label="Artır"
                                  className="flex h-7 w-7 items-center justify-center text-neutral-700 hover:text-neutral-950"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <span className="font-display text-sm font-bold tabular-nums text-neutral-900">
                                {formatAZN(item.unitFinalPrice * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Promo code */}
                  <div className="border-t border-neutral-100 pt-4">
                    <label
                      htmlFor="promo-code-input"
                      className="flex items-center gap-1.5 text-xs font-semibold text-neutral-700"
                    >
                      <Ticket className="h-3.5 w-3.5 text-[#C99200]" />
                      Promo kod
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        id="promo-code-input"
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                        placeholder="Promo kod daxil edin"
                        className="h-10 flex-1 rounded-xl border border-neutral-200 px-3 text-sm uppercase text-neutral-900 outline-none transition-colors focus:border-[#F5B800]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        disabled={promoLoading}
                        className="h-10 whitespace-nowrap rounded-xl bg-neutral-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-neutral-800 disabled:opacity-60"
                      >
                        {promoLoading ? '...' : 'Tətbiq et'}
                      </button>
                    </div>
                    {promoError ? (
                      <p className="mt-1.5 text-xs font-medium text-[#B45309]">{promoError}</p>
                    ) : null}
                    {appliedPromo ? (
                      <div className="mt-2 flex items-center justify-between rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs ring-1 ring-[#FDE68A]">
                        <span className="font-semibold text-[#8A5E00]">
                          {appliedPromo.code} tətbiq edildi (-{formatAZN(appliedPromo.discountAmount)})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onSetAppliedPromo(null);
                            setPromoInput('');
                          }}
                          className="font-medium text-neutral-500 hover:text-neutral-900"
                        >
                          Sil
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {/* Customer Info (Optional for faster checkout & rich WhatsApp prompt) */}
                  <div className="space-y-2.5 border-t border-neutral-100 pt-4">
                    <p className="text-xs font-semibold text-neutral-700">
                      Çatdırılma məlumatları (istəyə bağlı)
                    </p>
                    <input
                      type="text"
                      value={customer.name}
                      onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))}
                      placeholder="Adınız"
                      className="h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
                    />
                    <input
                      type="tel"
                      value={customer.phone}
                      onChange={(e) => setCustomer((c) => ({ ...c, phone: e.target.value }))}
                      placeholder="Əlaqə nömrəsi"
                      className="h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
                    />
                    <input
                      type="text"
                      value={customer.address}
                      onChange={(e) => setCustomer((c) => ({ ...c, address: e.target.value }))}
                      placeholder="Ünvan"
                      className="h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
                    />
                    <textarea
                      rows={2}
                      value={customer.note}
                      onChange={(e) => setCustomer((c) => ({ ...c, note: e.target.value }))}
                      placeholder="Sifariş haqqında qeyd"
                      className="w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-[#F5B800]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer totals & CTA */}
            {items.length > 0 ? (
              <div className="border-t border-neutral-200 bg-white px-5 py-4 space-y-3">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-neutral-600">
                    <span>Ara cəm</span>
                    <span className="tabular-nums font-medium text-neutral-900">
                      {formatAZN(subtotal)}
                    </span>
                  </div>
                  {productSavings > 0 ? (
                    <div className="flex justify-between text-[#8A5E00]">
                      <span>Məhsul endirimi</span>
                      <span className="tabular-nums font-medium">
                        -{formatAZN(productSavings)}
                      </span>
                    </div>
                  ) : null}
                  {appliedPromo ? (
                    <div className="flex justify-between text-[#8A5E00]">
                      <span>Promo kod ({appliedPromo.code})</span>
                      <span className="tabular-nums font-medium">
                        -{formatAZN(appliedPromo.discountAmount)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-neutral-100 pt-2 text-base font-bold text-neutral-900">
                    <span>Yekun</span>
                    <span className="font-display tabular-nums text-[#8A5E00]">
                      {formatAZN(finalTotal)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePrepareOrder}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B800] px-5 text-sm font-bold text-[#161618] transition-colors hover:bg-[#DFA600]"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Sifariş et</span>
                </button>
              </div>
            ) : null}
          </>
        ) : (
          /* Step 2: Generated Receipt Preview + 2 WhatsApp Send Ways */
          <div className="flex flex-1 flex-col overflow-y-auto px-5 py-4 space-y-5">
            <div>
              <p className="text-sm font-semibold text-neutral-900">
                Çekiniz hazırdır ({orderNumber})
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                Sifarişi WhatsApp-da {formatPhoneAz(whatsappNumber)} nömrəsinə iki yolla göndərə bilərsiniz.
              </p>
            </div>

            {/* Generated Receipt Preview */}
            {receiptDataUrl ? (
              <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50 shadow-sm">
                <img
                  src={receiptDataUrl}
                  alt={`Kassap Döner çek ${orderNumber}`}
                  className="w-full h-auto"
                />
              </div>
            ) : null}

            {/* Send Option 1: Message + Receipt Link */}
            <div className="space-y-2.5 rounded-2xl border border-neutral-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-neutral-900">
                  1. Mesaj və çek linki ilə
                </h3>
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-900"
                >
                  {copiedMsg ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Kopyalandı
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Mesajı kopyala
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-xl bg-neutral-50 p-3 font-sans text-xs leading-relaxed text-neutral-700">
                {orderMessage}
              </pre>
              <a
                href={waMessageHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B800] px-4 text-sm font-bold text-[#161618] transition-colors hover:bg-[#DFA600]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp ilə göndər (mesaj + link)</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
              </a>
              {receiptLink ? (
                <a
                  href={receiptLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center text-xs font-semibold text-[#8A5E00] hover:underline"
                >
                  Çek linkini ayrıca aç
                </a>
              ) : null}
            </div>

            {/* Send Option 2: Receipt Image Only */}
            <div className="space-y-2.5 rounded-2xl border border-neutral-200 p-4">
              <h3 className="text-sm font-semibold text-neutral-900">
                2. Yalnız çek şəkli ilə
              </h3>
              <button
                type="button"
                onClick={handleShareImageOnly}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 text-sm font-semibold text-white transition-colors hover:bg-neutral-800"
              >
                <Share2 className="h-4 w-4" />
                <span>Çek şəklini göndər</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Çeki yüklə</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyImage}
                  className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-50"
                >
                  {copiedImg ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Kopyalandı
                    </>
                  ) : (
                    <>
                      <ImageIcon className="h-3.5 w-3.5" />
                      Şəkli kopyala
                    </>
                  )}
                </button>
              </div>
              <a
                href={waDirectHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-9 items-center justify-center gap-1.5 text-xs font-semibold text-[#8A5E00] hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>WhatsApp çatını aç ({formatPhoneAz(whatsappNumber)})</span>
              </a>
              {shareHint ? (
                <p className="text-center text-xs text-neutral-600">{shareHint}</p>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                onClearCart();
                onClose();
              }}
              className="h-10 w-full rounded-xl text-xs font-semibold text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
            >
              Səbəti təmizlə və menyuya qayıt
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
