import { useRef, useState, type DragEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Pencil,
  Plus,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatAZN,
  getDiscountedBasePrice,
  getProductImages,
  type Product,
  type ProductAddon,
  type PromoCode,
  type SplashSettings,
  type StoreAdminData,
} from '../../shared/types.ts';
import {
  createProduct,
  createPromo,
  deleteProduct,
  deletePromo,
  updateAdminSettings,
  updateProduct,
  updatePromo,
  uploadMediaFile,
} from '../lib/api.ts';
import { extractDroppedImageUrls, isImageFile } from '../lib/imageUpload.ts';
import { formatPhoneAz } from '../lib/receipt.ts';
import { BannerEditor } from './BannerEditor.tsx';
import { SushizzaPlaceholder } from './SushizzaPlaceholder.tsx';

interface AdminPanelProps {
  token: string;
  data: StoreAdminData;
  onRefresh: () => Promise<void>;
  onLogout: () => Promise<void>;
  onClose: () => void;
  onSetBusyLabel: (label: string | null) => void;
}

type AdminTab = 'products' | 'banners' | 'promos' | 'settings';

const CATEGORY_PRESETS = ['Ət dönər', 'Toyuq dönər', 'Sərin içkilər', 'Dürüm', 'Souslar', 'Set'];

export function AdminPanel({
  token,
  data,
  onRefresh,
  onLogout,
  onClose,
  onSetBusyLabel,
}: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('products');

  // --- Product Form State ---
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Ət dönər');
  const [prodPrice, setProdPrice] = useState('');
  const [prodDiscountType, setProdDiscountType] = useState<'none' | 'percent' | 'fixed'>('none');
  const [prodDiscountValue, setProdDiscountValue] = useState('');
  const [prodIngredients, setProdIngredients] = useState('');
  const [prodImageUrls, setProdImageUrls] = useState<string[]>([]);
  const [prodAddons, setProdAddons] = useState<ProductAddon[]>([]);
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState('');
  const [prodDragging, setProdDragging] = useState(false);
  const [prodMsg, setProdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const prodFileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Promo Form State ---
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState('');
  const [promoMin, setPromoMin] = useState('');
  const [promoMax, setPromoMax] = useState('');
  const [promoMaxDiscount, setPromoMaxDiscount] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // --- Settings State ---
  const [profileImg, setProfileImg] = useState(data.profileImageUrl);
  const [whatsappInput, setWhatsappInput] = useState(() =>
    data.whatsappNumber ? formatPhoneAz(data.whatsappNumber) : '+994 60 665 55 55'
  );
  const [splashMode, setSplashMode] = useState<SplashSettings['mode']>(data.splashSettings.mode);
  const [fixedSeconds, setFixedSeconds] = useState(String(data.splashSettings.fixedSeconds));
  const [randomSeconds, setRandomSeconds] = useState<string[]>(
    data.splashSettings.randomSeconds.map((v) => String(v))
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileDragging, setProfileDragging] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const profileFileInputRef = useRef<HTMLInputElement | null>(null);

  // Product helpers
  const resetProductForm = () => {
    setEditingProdId(null);
    setProdName('');
    setProdCategory('Ət dönər');
    setProdPrice('');
    setProdDiscountType('none');
    setProdDiscountValue('');
    setProdIngredients('');
    setProdImageUrls([]);
    setProdAddons([]);
    setNewAddonName('');
    setNewAddonPrice('');
    setProdMsg(null);
  };

  const handleEditProduct = (p: Product) => {
    setEditingProdId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdPrice(String(p.price));
    setProdDiscountType(p.discountType || 'none');
    setProdDiscountValue(p.discountValue ? String(p.discountValue) : '');
    setProdIngredients(p.ingredients || '');
    setProdImageUrls(getProductImages(p));
    setProdAddons(p.addons.map((a) => ({ ...a })));
    setProdMsg(null);
  };

  const handleProductImagesUpload = async (files: File[], droppedUrls: string[] = []) => {
    const remaining = 5 - prodImageUrls.length;
    if (remaining <= 0) {
      setProdMsg({ type: 'err', text: 'Maksimum 5 şəkil əlavə etmək olar' });
      return;
    }

    const validFiles = files.filter(isImageFile).slice(0, remaining);
    const validUrls = droppedUrls.filter((u) => /^https?:\/\//i.test(u));

    if (validFiles.length === 0 && validUrls.length === 0) {
      setProdMsg({ type: 'err', text: 'Zəhmət olmasa yalnız şəkil faylı seçin və ya sürükləyin' });
      return;
    }

    setProdMsg(null);
    const uploaded: string[] = [];
    if (validFiles.length > 0) {
      onSetBusyLabel(validFiles.length > 1 ? 'Şəkillər yüklənir...' : 'Şəkil yüklənir...');
      try {
        for (const file of validFiles) {
          const res = await uploadMediaFile(token, file);
          uploaded.push(res.url);
        }
      } catch (err) {
        setProdMsg({
          type: 'err',
          text: err instanceof Error ? err.message : 'Şəkil yüklənmədi',
        });
      } finally {
        onSetBusyLabel(null);
      }
    }

    const combined = [...uploaded, ...validUrls];
    if (combined.length > 0) {
      setProdImageUrls((prev) => Array.from(new Set([...prev, ...combined])).slice(0, 5));
    }
  };

  const handleProductDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setProdDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    const urls = files.length === 0 ? extractDroppedImageUrls(e) : [];
    if (files.length > 0 || urls.length > 0) {
      void handleProductImagesUpload(files, urls);
    }
  };

  const moveProductImage = (index: number, delta: -1 | 1) => {
    setProdImageUrls((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeProductImage = (index: number) => {
    setProdImageUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddAddon = () => {
    const name = newAddonName.trim();
    if (!name) return;
    const price = Number(newAddonPrice);
    setProdAddons((prev) => [
      ...prev,
      {
        id: `addon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        price: Number.isFinite(price) && price >= 0 ? Number(price.toFixed(2)) : 0,
      },
    ]);
    setNewAddonName('');
    setNewAddonPrice('');
  };

  const handleSaveProduct = async () => {
    setProdMsg(null);
    const priceNum = Number(prodPrice);
    if (!prodName.trim() || !Number.isFinite(priceNum) || priceNum < 0) {
      setProdMsg({ type: 'err', text: 'Məhsulun adını və düzgün qiymətini daxil edin' });
      return;
    }
    const payload = {
      name: prodName.trim(),
      category: prodCategory.trim() || 'Digər',
      price: priceNum,
      discountType: prodDiscountType,
      discountValue: prodDiscountType === 'none' ? 0 : Number(prodDiscountValue) || 0,
      ingredients: prodIngredients.trim(),
      imageUrl: prodImageUrls[0] || '',
      imageUrls: prodImageUrls.slice(0, 5),
      addons: prodAddons,
    };
    onSetBusyLabel('Məhsul yadda saxlanılır...');
    try {
      if (editingProdId) {
        await updateProduct(token, editingProdId, payload);
        setProdMsg({ type: 'ok', text: 'Məhsul yeniləndi' });
      } else {
        await createProduct(token, payload);
        setProdMsg({ type: 'ok', text: 'Məhsul menyuya əlavə edildi' });
      }
      await onRefresh();
      resetProductForm();
    } catch (err) {
      setProdMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xəta baş verdi',
      });
    } finally {
      onSetBusyLabel(null);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    onSetBusyLabel('Məhsul silinir...');
    try {
      await deleteProduct(token, id);
      await onRefresh();
      if (editingProdId === id) resetProductForm();
    } finally {
      onSetBusyLabel(null);
    }
  };

  // Promo helpers
  const handleCreatePromo = async () => {
    setPromoMsg(null);
    const val = Number(promoValue);
    if (!promoCode.trim() || !Number.isFinite(val) || val <= 0) {
      setPromoMsg({ type: 'err', text: 'Kod və endirim dəyərini daxil edin' });
      return;
    }
    onSetBusyLabel('Promo kod yaradılır...');
    try {
      await createPromo(token, {
        code: promoCode.trim().toUpperCase(),
        discountType: promoType,
        discountValue: val,
        minOrderAmount: promoMin.trim() === '' ? null : Number(promoMin),
        maxOrderAmount: promoMax.trim() === '' ? null : Number(promoMax),
        maxDiscountAmount: promoMaxDiscount.trim() === '' ? null : Number(promoMaxDiscount),
        active: true,
      });
      setPromoCode('');
      setPromoValue('');
      setPromoMin('');
      setPromoMax('');
      setPromoMaxDiscount('');
      setPromoMsg({ type: 'ok', text: 'Promo kod əlavə edildi' });
      await onRefresh();
    } catch (err) {
      setPromoMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xəta baş verdi',
      });
    } finally {
      onSetBusyLabel(null);
    }
  };

  const handleTogglePromo = async (promo: PromoCode) => {
    onSetBusyLabel('Yenilənir...');
    try {
      await updatePromo(token, promo.id, { active: !promo.active });
      await onRefresh();
    } finally {
      onSetBusyLabel(null);
    }
  };

  const handleDeletePromo = async (id: string) => {
    onSetBusyLabel('Silinir...');
    try {
      await deletePromo(token, id);
      await onRefresh();
    } finally {
      onSetBusyLabel(null);
    }
  };

  // Settings helpers
  const handleProfileUpload = async (file: File) => {
    if (!isImageFile(file)) {
      setSettingsMsg({ type: 'err', text: 'Yalnız şəkil faylı seçin' });
      return;
    }
    setSettingsMsg(null);
    onSetBusyLabel('Profil şəkli yüklənir...');
    try {
      const res = await uploadMediaFile(token, file);
      setProfileImg(res.url);
    } catch (err) {
      setSettingsMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Şəkil yüklənmədi',
      });
    } finally {
      onSetBusyLabel(null);
    }
  };

  const handleGenerateRandomSplash = () => {
    const generated: string[] = [];
    for (let i = 0; i < 4; i++) {
      const val = Number((1.2 + Math.random() * 4.3).toFixed(1));
      generated.push(String(val));
    }
    setRandomSeconds(generated);
    setSplashMode('random');
  };

  const handleSaveSettings = async () => {
    setSettingsMsg(null);
    const phoneDigits = whatsappInput.replace(/\D/g, '');
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      setSettingsMsg({
        type: 'err',
        text: 'Düzgün WhatsApp nömrəsi daxil edin (məs: 60-665-55-55)',
      });
      return;
    }
    if (newPassword && newPassword !== confirmPassword) {
      setSettingsMsg({ type: 'err', text: 'Yeni şifrələr uyğun gəlmir' });
      return;
    }
    if (newPassword && newPassword.trim().length < 4) {
      setSettingsMsg({ type: 'err', text: 'Şifrə ən azı 4 simvol olmalıdır' });
      return;
    }

    const rNums = randomSeconds.map((v) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(15, Math.max(0.5, Number(n.toFixed(1)))) : 2.5;
    });
    const splashSettings: SplashSettings = {
      mode: splashMode,
      fixedSeconds: Math.min(15, Math.max(0.5, Number(fixedSeconds) || 2.8)),
      randomSeconds: [rNums[0] ?? 1.8, rNums[1] ?? 2.5, rNums[2] ?? 3.2, rNums[3] ?? 4.0],
    };

    onSetBusyLabel('Ayarlar yadda saxlanılır...');
    try {
      const saved = await updateAdminSettings(token, {
        profileImageUrl: profileImg,
        whatsappNumber: whatsappInput.trim(),
        splashSettings,
        ...(newPassword.trim() ? { newPassword: newPassword.trim() } : {}),
      });
      if (saved.whatsappNumber) {
        setWhatsappInput(formatPhoneAz(saved.whatsappNumber));
      }
      await onRefresh();
      setNewPassword('');
      setConfirmPassword('');
      setSettingsMsg({ type: 'ok', text: 'Dəyişikliklər yadda saxlanıldı' });
    } catch (err) {
      setSettingsMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xəta baş verdi',
      });
    } finally {
      onSetBusyLabel(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-0 backdrop-blur-[2px] animate-fade-in sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Profil və idarəetmə paneli"
    >
      <div
        className="flex h-full w-full max-w-4xl flex-col overflow-hidden bg-[#F7F7F8] shadow-2xl animate-modal-in sm:h-[90vh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <img
              src={profileImg || '/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg'}
              alt="Profil"
              referrerPolicy="no-referrer"
              className={`h-9 w-9 rounded-full bg-white ring-2 ring-[#F5B800]/60 ${
                !profileImg || profileImg === '/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg'
                  ? 'object-contain p-0.5'
                  : 'object-cover'
              }`}
            />
            <h2 className="font-display text-lg font-bold text-neutral-900">
              Profil Paneli
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onLogout()}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 px-3 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Çıxış</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Bağla"
              className="flex h-9 w-9 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-neutral-200 bg-white px-4 py-2">
          {(
            [
              { id: 'products', label: 'Məhsullar' },
              { id: 'banners', label: 'Bannerlər' },
              { id: 'promos', label: 'Promo kodlar' },
              { id: 'settings', label: 'Profil və Açılış' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-[#F5B800] text-[#161618]'
                  : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {data.storageMode === 'ephemeral' ? (
            <div className="mb-4 rounded-xl border border-[#F5B800] bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#161618]">
              <strong>Diqqət:</strong> Hazırda müvəqqəti yaddaş (Vercel /tmp) işləyir. Dəyişikliklərin həmişəlik qalması və bütün cihazlarda eyni görünməsi üçün Vercel → Settings → Environment Variables bölməsinə <strong>SUPABASE_URL</strong> və <strong>SUPABASE_SERVICE_ROLE_KEY</strong> əlavə edib yenidən deploy edin.
            </div>
          ) : null}
          {tab === 'products' ? (
            <div className="space-y-6">
              {/* Product form */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-neutral-900">
                    {editingProdId ? 'Məhsulu redaktə et' : 'Yeni məhsul əlavə et'}
                  </h3>
                  {editingProdId ? (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="text-xs font-semibold text-neutral-500 hover:text-neutral-900"
                    >
                      Ləğv et
                    </button>
                  ) : null}
                </div>

                {/* Multi-image upload (max 5) via click or drag-and-drop */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-700">
                      Məhsul şəkilləri (ilk şəkil əsas kimi görünür)
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-neutral-500">
                      {prodImageUrls.length} / 5
                    </span>
                  </div>

                  {prodImageUrls.length < 5 ? (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setProdDragging(true);
                      }}
                      onDragLeave={() => setProdDragging(false)}
                      onDrop={handleProductDrop}
                      onClick={() => prodFileInputRef.current?.click()}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition-colors sm:flex-row sm:gap-4 sm:text-left ${
                        prodDragging
                          ? 'border-[#F5B800] bg-[#FFFBEB]'
                          : 'border-neutral-300 bg-neutral-50 hover:border-[#F5B800]/70'
                      }`}
                    >
                      <input
                        ref={prodFileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          if (files.length > 0) void handleProductImagesUpload(files);
                          e.target.value = '';
                        }}
                      />
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#8A5E00] shadow-sm">
                        <Upload className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-neutral-900">
                          Şəkil seçin və ya sürükləyib bura buraxın (max 5)
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500">
                          Kompüterdən və ya brauzerdən sürükləmək mümkündür · Şəkil olmasa Kassap Döner yazısı görünəcək
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {prodImageUrls.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                      {prodImageUrls.map((url, idx) => (
                        <div
                          key={`${url.slice(0, 32)}-${idx}`}
                          className="group relative overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100"
                        >
                          <img
                            src={url}
                            alt={`Məhsul şəkli ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="aspect-[4/3] w-full object-cover"
                          />
                          {idx === 0 ? (
                            <span className="absolute left-1.5 top-1.5 rounded bg-[#F5B800] px-1.5 py-0.5 text-[10px] font-bold text-[#161618] shadow">
                              Əsas
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => removeProductImage(idx)}
                            aria-label="Şəkli sil"
                            className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-[#F5B800] hover:text-[#161618]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <div className="flex items-center justify-between border-t border-neutral-200 bg-white px-1 py-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveProductImage(idx, -1)}
                              aria-label="Sola"
                              className="flex h-6 w-6 items-center justify-center rounded text-neutral-600 hover:bg-neutral-100 disabled:opacity-30"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-[11px] font-semibold tabular-nums text-neutral-500">
                              {idx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={idx === prodImageUrls.length - 1}
                              onClick={() => moveProductImage(idx, 1)}
                              aria-label="Sağa"
                              className="flex h-6 w-6 items-center justify-center rounded text-neutral-600 hover:bg-neutral-100 disabled:opacity-30"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Məhsulun adı
                    </label>
                    <input
                      type="text"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      placeholder="Məs: Lavaş Dönər"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Kateqoriya
                    </label>
                    <input
                      type="text"
                      list="kassap-categories"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      placeholder="Məs: Dönər, Dürüm, İçkilər"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
                    />
                    <datalist id="kassap-categories">
                      {CATEGORY_PRESETS.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Qiymət (₼)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      placeholder="0.00"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Endirim növü
                    </label>
                    <select
                      value={prodDiscountType}
                      onChange={(e) =>
                        setProdDiscountType(
                          e.target.value === 'percent' || e.target.value === 'fixed'
                            ? e.target.value
                            : 'none'
                        )
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-[#F5B800]"
                    >
                      <option value="none">Endirim yoxdur</option>
                      <option value="percent">Faizlə (%)</option>
                      <option value="fixed">Məbləğlə (₼)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Endirim dəyəri
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={prodDiscountType === 'none'}
                      value={prodDiscountValue}
                      onChange={(e) => setProdDiscountValue(e.target.value)}
                      placeholder={prodDiscountType === 'percent' ? '15' : '2.00'}
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800] disabled:bg-neutral-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700">
                    İçindəkilər (istəyə bağlı)
                  </label>
                  <textarea
                    rows={2}
                    value={prodIngredients}
                    onChange={(e) => setProdIngredients(e.target.value)}
                    placeholder="Məs: Toyuq əti, lavaş, sarımsaqlı sous, xiyar, pomidor..."
                    className="mt-1 w-full rounded-xl border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-[#F5B800]"
                  />
                </div>

                {/* Add-ons / Alt məhsullar */}
                <div className="rounded-xl bg-neutral-50 p-4 space-y-3">
                  <p className="text-xs font-semibold text-neutral-800">
                    Alt məhsullar / Əlavələr (məs: Acılı — 0.50 ₼)
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={newAddonName}
                      onChange={(e) => setNewAddonName(e.target.value)}
                      placeholder="Əlavə adı (məs: Acılı)"
                      className="h-9 flex-1 rounded-lg border border-neutral-200 bg-white px-3 text-xs outline-none focus:border-[#F5B800]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={newAddonPrice}
                      onChange={(e) => setNewAddonPrice(e.target.value)}
                      placeholder="Qiymət (₼)"
                      className="h-9 w-full rounded-lg border border-neutral-200 bg-white px-3 text-xs tabular-nums outline-none focus:border-[#F5B800] sm:w-28"
                    />
                    <button
                      type="button"
                      onClick={handleAddAddon}
                      className="flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-neutral-900 px-3 text-xs font-semibold text-white hover:bg-neutral-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Əlavə et</span>
                    </button>
                  </div>
                  {prodAddons.length > 0 ? (
                    <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
                      {prodAddons.map((a) => (
                        <li
                          key={a.id}
                          className="flex items-center justify-between px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-neutral-900">{a.name}</span>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold tabular-nums text-neutral-700">
                              +{formatAZN(a.price)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setProdAddons((prev) => prev.filter((item) => item.id !== a.id))
                              }
                              className="text-neutral-400 hover:text-[#B45309]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>

                {prodMsg ? (
                  <p
                    className={`text-xs font-medium ${
                      prodMsg.type === 'ok' ? 'text-emerald-700' : 'text-[#B45309]'
                    }`}
                  >
                    {prodMsg.text}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => void handleSaveProduct()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B800] px-4 text-sm font-semibold text-[#161618] transition-colors hover:bg-[#DFA600]"
                >
                  {editingProdId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  <span>{editingProdId ? 'Məhsulu yenilə' : 'Məhsulu əlavə et'}</span>
                </button>
              </div>

              {/* Existing Products */}
              <div className="space-y-3">
                <h3 className="font-display text-sm font-bold text-neutral-900">
                  Menyudakı məhsullar ({data.products.length})
                </h3>
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {data.products.map((p) => {
                    const finalP = getDiscountedBasePrice(p);
                    const hasDisc = p.discountType !== 'none' && (p.discountValue || 0) > 0;
                    const imgs = getProductImages(p);
                    return (
                      <li
                        key={p.id}
                        className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-3"
                      >
                        <div className="h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-neutral-100">
                          {imgs.length > 0 ? (
                            <img
                              src={imgs[0]}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <SushizzaPlaceholder compact />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-neutral-900">
                            {p.name}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {p.category}
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="font-semibold tabular-nums text-[#8A5E00]">
                              {formatAZN(finalP)}
                            </span>
                            {hasDisc ? (
                              <span className="ml-1.5 tabular-nums text-neutral-400 line-through">
                                {formatAZN(p.price)}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            {imgs.length > 0 ? `${imgs.length} şəkil` : 'Şəkilsiz'}
                            {p.addons.length > 0 ? ` · ${p.addons.length} alt məhsul` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEditProduct(p)}
                            aria-label="Redaktə et"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(p.id)}
                            aria-label="Sil"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-[#FFFBEB] hover:text-[#B45309]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ) : null}

          {tab === 'banners' ? (
            <BannerEditor
              token={token}
              banners={data.banners}
              onRefresh={onRefresh}
              onSetBusyLabel={onSetBusyLabel}
            />
          ) : null}

          {tab === 'promos' ? (
            <div className="space-y-6">
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                <h3 className="font-display text-base font-bold text-neutral-900">
                  Yeni promo kod yarat
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Promo kod
                    </label>
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Məs: KASSAP10"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm uppercase outline-none focus:border-[#F5B800]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Endirim növü
                    </label>
                    <select
                      value={promoType}
                      onChange={(e) =>
                        setPromoType(e.target.value === 'fixed' ? 'fixed' : 'percent')
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 bg-white px-3 text-sm outline-none focus:border-[#F5B800]"
                    >
                      <option value="percent">Faiz (%)</option>
                      <option value="fixed">Məbləğ (₼)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Endirim dəyəri ({promoType === 'percent' ? '%' : '₼'})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={promoValue}
                      onChange={(e) => setPromoValue(e.target.value)}
                      placeholder="10"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Min sifariş (₼) — boş = limit yoxdur
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={promoMin}
                      onChange={(e) => setPromoMin(e.target.value)}
                      placeholder="Limitsiz"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Max sifariş (₼) — boş = limit yoxdur
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={promoMax}
                      onChange={(e) => setPromoMax(e.target.value)}
                      placeholder="Limitsiz"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Max endirim (₼) — boş = limit yoxdur
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={promoMaxDiscount}
                      onChange={(e) => setPromoMaxDiscount(e.target.value)}
                      placeholder="Limitsiz"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                    />
                  </div>
                </div>

                {promoMsg ? (
                  <p
                    className={`text-xs font-medium ${
                      promoMsg.type === 'ok' ? 'text-emerald-700' : 'text-[#B45309]'
                    }`}
                  >
                    {promoMsg.text}
                  </p>
                ) : null}

                <button
                  type="button"
                  onClick={() => void handleCreatePromo()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B800] px-4 text-sm font-semibold text-[#161618] transition-colors hover:bg-[#DFA600]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Promo kodu əlavə et</span>
                </button>
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-sm font-bold text-neutral-900">
                  Mövcud promo kodlar ({data.promos.length})
                </h3>
                {data.promos.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-neutral-200 p-6 text-center text-sm text-neutral-500">
                    Promo kod əlavə edilməyib.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {data.promos.map((p) => (
                      <li
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-4"
                      >
                        <div>
                          <p className="text-sm font-bold text-neutral-900">
                            {p.code}
                            <span className="mx-2 text-neutral-300" aria-hidden="true">·</span>
                            <span className="text-[#8A5E00]">
                              {p.discountType === 'percent'
                                ? `${p.discountValue}%`
                                : formatAZN(p.discountValue)}
                            </span>
                          </p>
                          <p className="mt-0.5 text-xs text-neutral-500">
                            Min: {p.minOrderAmount !== null ? formatAZN(p.minOrderAmount) : 'Limitsiz'}
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            Max: {p.maxOrderAmount !== null ? formatAZN(p.maxOrderAmount) : 'Limitsiz'}
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            Max endirim: {p.maxDiscountAmount !== null ? formatAZN(p.maxDiscountAmount) : 'Limitsiz'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleTogglePromo(p)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              p.active
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                            }`}
                          >
                            {p.active ? 'Aktiv' : 'Deaktiv'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePromo(p.id)}
                            aria-label="Sil"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-[#FFFBEB] hover:text-[#B45309]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}

          {tab === 'settings' ? (
            <div className="space-y-6">
              {/* Profile picture */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                <h3 className="font-display text-base font-bold text-neutral-900">
                  Profil şəkli
                </h3>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setProfileDragging(true);
                  }}
                  onDragLeave={() => setProfileDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setProfileDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) {
                      void handleProfileUpload(f);
                      return;
                    }
                    const droppedUrls = extractDroppedImageUrls(e);
                    if (droppedUrls.length > 0) {
                      setProfileImg(droppedUrls[0]);
                      setSettingsMsg(null);
                    }
                  }}
                  onClick={() => profileFileInputRef.current?.click()}
                  className={`flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed p-4 transition-colors ${
                    profileDragging
                      ? 'border-[#F5B800] bg-[#FFFBEB]'
                      : 'border-neutral-300 bg-neutral-50 hover:border-[#F5B800]/70'
                  }`}
                >
                  <input
                    ref={profileFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleProfileUpload(f);
                      e.target.value = '';
                    }}
                  />
                  <img
                    src={profileImg || '/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg'}
                    alt="Profil şəkli"
                    referrerPolicy="no-referrer"
                    className={`h-16 w-16 shrink-0 rounded-full bg-white ring-2 ring-[#F5B800]/60 ${
                      !profileImg || profileImg === '/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg'
                        ? 'object-contain p-0.5'
                        : 'object-cover'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-semibold text-neutral-900">
                      Profil şəklini seçin və ya sürükləyib buraxın
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      Sol üstdəki dairəvi düymədə görünəcək
                    </p>
                  </div>
                </div>
              </div>

              {/* WhatsApp order number */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-neutral-900">
                  WhatsApp sifariş nömrəsi
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700">
                    Telefon nömrəsi
                  </label>
                  <input
                    type="tel"
                    value={whatsappInput}
                    onChange={(e) => setWhatsappInput(e.target.value)}
                    placeholder="60-665-55-55"
                    className="mt-1 h-10 w-full max-w-xs rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                  />
                  <p className="mt-1.5 text-xs text-neutral-500">
                    Çekdə, saytın alt hissəsində və sifariş göndərmədə istifadə olunur (məs: 60-665-55-55 və ya +994 60 665 55 55)
                  </p>
                </div>
              </div>

              {/* Splash screen duration / 4 random seconds */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-neutral-900">
                    Açılış ekranı vaxtı
                  </h3>
                  <button
                    type="button"
                    onClick={handleGenerateRandomSplash}
                    className="flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-neutral-800"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>Random</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSplashMode('fixed')}
                    className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      splashMode === 'fixed'
                        ? 'border-[#F5B800] bg-[#FFFBEB] text-[#161618]'
                        : 'border-neutral-200 bg-white text-neutral-600'
                    }`}
                  >
                    Sabit saniyə
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplashMode('random')}
                    className={`flex-1 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      splashMode === 'random'
                        ? 'border-[#F5B800] bg-[#FFFBEB] text-[#161618]'
                        : 'border-neutral-200 bg-white text-neutral-600'
                    }`}
                  >
                    Random (4 ədəd)
                  </button>
                </div>

                {splashMode === 'fixed' ? (
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Vaxt (saniyə)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      max="15"
                      value={fixedSeconds}
                      onChange={(e) => setFixedSeconds(e.target.value)}
                      className="mt-1 h-10 w-36 rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {randomSeconds.map((val, idx) => (
                      <div key={idx}>
                        <label className="block text-[11px] font-semibold text-neutral-600">
                          Seçim {idx + 1} (san)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.5"
                          max="15"
                          value={val}
                          onChange={(e) =>
                            setRandomSeconds((prev) =>
                              prev.map((item, i) => (i === idx ? e.target.value : item))
                            )
                          }
                          className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm tabular-nums outline-none focus:border-[#F5B800]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Password change */}
              <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-4">
                <h3 className="font-display text-base font-bold text-neutral-900">
                  Profil şifrəsini dəyiş
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Yeni şifrə
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Boş qalsa dəyişmir"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700">
                      Yeni şifrə (təkrar)
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Təkrar daxil edin"
                      className="mt-1 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
                    />
                  </div>
                </div>
              </div>

              {settingsMsg ? (
                <p
                  className={`text-xs font-medium ${
                    settingsMsg.type === 'ok' ? 'text-emerald-700' : 'text-[#B45309]'
                  }`}
                >
                  {settingsMsg.text}
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => void handleSaveSettings()}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-[#F5B800] px-5 text-sm font-semibold text-[#161618] transition-colors hover:bg-[#DFA600]"
              >
                Ayarları yadda saxla
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
