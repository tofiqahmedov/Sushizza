import { useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link as LinkIcon,
  MessageCircle,
  Pencil,
  Plus,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import type { BannerHotspot, BannerItem } from '../../shared/types.ts';
import {
  createBanner,
  deleteBanner,
  reorderBanners,
  updateBanner,
  uploadMediaFile,
} from '../lib/api.ts';
import { extractDroppedImageUrls, isImageFile } from '../lib/imageUpload.ts';

interface BannerEditorProps {
  token: string;
  banners: BannerItem[];
  onRefresh: () => Promise<void>;
  onSetBusyLabel: (label: string | null) => void;
}

interface DrawRect {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

export function BannerEditor({
  token,
  banners,
  onRefresh,
  onSetBusyLabel,
}: BannerEditorProps) {
  const ordered = [...banners].sort((a, b) => a.order - b.order);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [mediaUrl, setMediaUrl] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(6);
  const [videoDuration, setVideoDuration] = useState(20);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [hotspots, setHotspots] = useState<BannerHotspot[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [drawRect, setDrawRect] = useState<DrawRect | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setMediaType('image');
    setMediaUrl('');
    setDurationSeconds(6);
    setVideoDuration(20);
    setTrimStart(0);
    setTrimEnd(10);
    setHotspots([]);
    setDrawRect(null);
    setError('');
  };

  const startEdit = (banner: BannerItem) => {
    setEditingId(banner.id);
    setTitle(banner.title || '');
    setMediaType(banner.mediaType);
    setMediaUrl(banner.mediaUrl);
    setDurationSeconds(Math.min(20, Math.max(1, banner.durationSeconds)));
    setTrimStart(banner.trimStart || 0);
    setTrimEnd(banner.trimEnd || banner.durationSeconds || 10);
    setVideoDuration(Math.max(20, banner.trimEnd || 20));
    setHotspots(banner.hotspots.map((h) => ({ ...h })));
    setError('');
    setNotice('');
  };

  const handleUploadFile = async (file: File) => {
    setError('');
    setNotice('');
    const isVid =
      file.type.startsWith('video/') ||
      /\.(mp4|webm|mov|m4v)$/i.test(file.name || '');
    if (!isImageFile(file) && !isVid) {
      setError('Zəhmət olmasa şəkil və ya video faylı seçin');
      return;
    }
    onSetBusyLabel('Banner faylı yüklənir...');
    try {
      const uploaded = await uploadMediaFile(token, file);
      setMediaUrl(uploaded.url);
      setMediaType(uploaded.mediaType);
      setHotspots([]);
      if (uploaded.mediaType === 'image') {
        setDurationSeconds(6);
      } else {
        setTrimStart(0);
        setTrimEnd(10);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fayl yüklənmədi');
    } finally {
      onSetBusyLabel(null);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleUploadFile(file);
      return;
    }
    const urls = extractDroppedImageUrls(e);
    if (urls.length > 0) {
      setMediaUrl(urls[0]);
      setMediaType('image');
      setDurationSeconds(6);
      setHotspots([]);
    }
  };

  const handleVideoLoaded = () => {
    const v = videoPreviewRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    const total = Number(v.duration.toFixed(1));
    setVideoDuration(total);
    setTrimStart((prev) => {
      const clampedStart = Math.min(Math.max(0, prev), Math.max(0, total - 1));
      setTrimEnd((prevEnd) => {
        const defaultEnd = Math.min(total, clampedStart + 20);
        const candidate = prevEnd > clampedStart && prevEnd <= total ? prevEnd : defaultEnd;
        return Number(Math.min(candidate, clampedStart + 20).toFixed(1));
      });
      return Number(clampedStart.toFixed(1));
    });
  };

  // Loop video preview within trim range so admin clearly sees the trimmed clip
  useEffect(() => {
    if (mediaType !== 'video' || !mediaUrl) return;
    const v = videoPreviewRef.current;
    if (!v) return;
    const id = window.setInterval(() => {
      if (v.currentTime < trimStart - 0.1 || v.currentTime >= trimEnd) {
        try {
          v.currentTime = trimStart;
        } catch {
          // ignore
        }
      }
    }, 150);
    return () => window.clearInterval(id);
  }, [mediaType, mediaUrl, trimStart, trimEnd]);

  const toPctPoint = (e: PointerEvent<HTMLDivElement>) => {
    const el = canvasRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!mediaUrl || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toPctPoint(e);
    setDrawRect({ startX: p.x, startY: p.y, currentX: p.x, currentY: p.y });
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drawRect) return;
    const p = toPctPoint(e);
    setDrawRect((prev) => (prev ? { ...prev, currentX: p.x, currentY: p.y } : null));
  };

  const handlePointerUp = () => {
    if (!drawRect) return;
    const x = Math.min(drawRect.startX, drawRect.currentX);
    const y = Math.min(drawRect.startY, drawRect.currentY);
    const width = Math.abs(drawRect.currentX - drawRect.startX);
    const height = Math.abs(drawRect.currentY - drawRect.startY);
    setDrawRect(null);

    if (width >= 4 && height >= 4) {
      const next: BannerHotspot = {
        id: `hs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        width: Number(width.toFixed(2)),
        height: Number(height.toFixed(2)),
        actionType: 'link',
        target: '',
        label: '',
      };
      setHotspots((prev) => [...prev, next]);
    }
  };

  const updateHotspot = (id: string, patch: Partial<BannerHotspot>) => {
    setHotspots((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  };

  const removeHotspot = (id: string) => {
    setHotspots((prev) => prev.filter((h) => h.id !== id));
  };

  const handleSave = async () => {
    setError('');
    setNotice('');
    if (!mediaUrl) {
      setError('Banner üçün şəkil və ya video yükləyin');
      return;
    }
    const validHotspots = hotspots.filter((h) => h.target.trim().length > 0);
    const payload = {
      title: title.trim(),
      mediaType,
      mediaUrl,
      durationSeconds:
        mediaType === 'video'
          ? Math.min(20, Math.max(1, Number((trimEnd - trimStart).toFixed(1))))
          : Math.min(20, Math.max(1, Number(durationSeconds))),
      trimStart: mediaType === 'video' ? Number(trimStart.toFixed(2)) : 0,
      trimEnd:
        mediaType === 'video'
          ? Number(Math.min(trimStart + 20, trimEnd).toFixed(2))
          : Number(durationSeconds),
      hotspots: validHotspots,
    };

    onSetBusyLabel('Banner yadda saxlanılır...');
    try {
      if (editingId) {
        await updateBanner(token, editingId, payload);
        setNotice('Banner yeniləndi');
      } else {
        await createBanner(token, payload);
        setNotice('Banner əlavə edildi');
      }
      await onRefresh();
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Banner saxlanılmadı');
    } finally {
      onSetBusyLabel(null);
    }
  };

  const handleDelete = async (id: string) => {
    onSetBusyLabel('Banner silinir...');
    try {
      await deleteBanner(token, id);
      await onRefresh();
      if (editingId === id) resetForm();
    } finally {
      onSetBusyLabel(null);
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= ordered.length) return;
    const ids = ordered.map((b) => b.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    onSetBusyLabel('Sıralama yenilənir...');
    try {
      await reorderBanners(token, ids);
      await onRefresh();
    } finally {
      onSetBusyLabel(null);
    }
  };

  const activeDraftRect = drawRect
    ? {
        left: Math.min(drawRect.startX, drawRect.currentX),
        top: Math.min(drawRect.startY, drawRect.currentY),
        width: Math.abs(drawRect.currentX - drawRect.startX),
        height: Math.abs(drawRect.currentY - drawRect.startY),
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Add / Edit Banner Card */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-neutral-900">
            {editingId ? 'Banneri redaktə et' : 'Yeni banner əlavə et'}
          </h3>
          {editingId ? (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-neutral-500 hover:text-neutral-900"
            >
              Ləğv et
            </button>
          ) : null}
        </div>

        {/* Upload / Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
            isDraggingFile
              ? 'border-[#DC1414] bg-[#FFF2F2]'
              : 'border-neutral-300 bg-neutral-50 hover:border-[#DC1414]/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadFile(f);
              e.target.value = '';
            }}
          />
          <Upload className="h-6 w-6 text-[#DC1414]" />
          <p className="mt-2 text-sm font-semibold text-neutral-900">
            Şəkil və ya video seçin, yaxud bura sürükləyib buraxın
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">
            Şəkil və video maksimum 20 saniyə oynadılır
          </p>
        </div>

        {/* Title */}
        <div>
          <label className="block text-xs font-semibold text-neutral-700">
            Başlıq (istəyə bağlı)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Məs: Həftə sonu kampaniyası"
            className="mt-1.5 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#DC1414]"
          />
        </div>

        {/* Interactive Preview & Hotspot Drawing Area */}
        {mediaUrl ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-neutral-700">
                Düymə əlavə etmək üçün media üzərində sol üst küncdən sağ alt küncə sürükləyin
              </p>
              <button
                type="button"
                onClick={() => {
                  setMediaUrl('');
                  setHotspots([]);
                }}
                className="text-xs font-semibold text-[#DC1414] hover:underline"
              >
                Medianı dəyiş
              </button>
            </div>

            <div
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => setDrawRect(null)}
              className="relative aspect-[16/9] w-full cursor-crosshair overflow-hidden rounded-xl border border-neutral-300 bg-neutral-900 select-none touch-none"
            >
              {mediaType === 'image' ? (
                <img
                  src={mediaUrl}
                  alt="Banner önizləmə"
                  draggable={false}
                  className="pointer-events-none h-full w-full object-cover"
                />
              ) : (
                <video
                  ref={videoPreviewRef}
                  src={mediaUrl}
                  muted
                  autoPlay
                  playsInline
                  onLoadedMetadata={handleVideoLoaded}
                  className="pointer-events-none h-full w-full object-cover"
                />
              )}

              {/* Existing drawn hotspots */}
              {hotspots.map((spot, idx) => (
                <div
                  key={spot.id}
                  style={{
                    left: `${spot.x}%`,
                    top: `${spot.y}%`,
                    width: `${spot.width}%`,
                    height: `${spot.height}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-[#DC1414] bg-[#DC1414]/25 flex items-center justify-center"
                >
                  <span className="rounded bg-[#DC1414] px-1.5 py-0.5 text-[11px] font-bold text-white shadow">
                    {idx + 1}
                  </span>
                </div>
              ))}

              {/* Active drag rectangle */}
              {activeDraftRect ? (
                <div
                  style={{
                    left: `${activeDraftRect.left}%`,
                    top: `${activeDraftRect.top}%`,
                    width: `${activeDraftRect.width}%`,
                    height: `${activeDraftRect.height}%`,
                  }}
                  className="pointer-events-none absolute border-2 border-dashed border-white bg-[#DC1414]/30"
                />
              ) : null}
            </div>

            {/* Duration / Video Trim Controls */}
            {mediaType === 'image' ? (
              <div className="rounded-xl bg-neutral-50 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-800">
                  <span>Şəklin göstərilmə müddəti</span>
                  <span className="tabular-nums text-[#DC1414]">{durationSeconds} san</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={1}
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(Number(e.target.value))}
                  className="w-full accent-[#DC1414]"
                />
                <div className="flex justify-between text-[11px] text-neutral-500">
                  <span>1 san</span>
                  <span>20 san</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-neutral-50 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-800">
                  <span className="flex items-center gap-1.5">
                    <Scissors className="h-3.5 w-3.5 text-[#DC1414]" />
                    Video kəsimi (max 20 san)
                  </span>
                  <span className="tabular-nums text-[#DC1414]">
                    {trimStart.toFixed(1)}s — {trimEnd.toFixed(1)}s ({Math.max(0, trimEnd - trimStart).toFixed(1)} san)
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-medium text-neutral-600">
                      Başlanğıc ({trimStart.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, videoDuration - 1)}
                      step={0.1}
                      value={trimStart}
                      onChange={(e) => {
                        const nextStart = Number(e.target.value);
                        setTrimStart(nextStart);
                        if (trimEnd <= nextStart + 0.5) {
                          setTrimEnd(Math.min(videoDuration, Number((nextStart + 1).toFixed(1))));
                        } else if (trimEnd - nextStart > 20) {
                          setTrimEnd(Number((nextStart + 20).toFixed(1)));
                        }
                        if (videoPreviewRef.current) {
                          videoPreviewRef.current.currentTime = nextStart;
                        }
                      }}
                      className="w-full accent-[#DC1414]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-neutral-600">
                      Son ({trimEnd.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={Math.min(videoDuration, trimStart + 0.5)}
                      max={Math.min(videoDuration, trimStart + 20)}
                      step={0.1}
                      value={trimEnd}
                      onChange={(e) => {
                        const nextEnd = Math.min(trimStart + 20, Number(e.target.value));
                        setTrimEnd(Number(nextEnd.toFixed(1)));
                        if (videoPreviewRef.current) {
                          videoPreviewRef.current.currentTime = Math.max(trimStart, nextEnd - 0.5);
                        }
                      }}
                      className="w-full accent-[#DC1414]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Hotspot list configuration */}
            {hotspots.length > 0 ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-neutral-700">
                  Çəkilmiş düymələr ({hotspots.length})
                </p>
                {hotspots.map((spot, idx) => (
                  <div
                    key={spot.id}
                    className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#DC1414]">
                        Düymə #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeHotspot(spot.id)}
                        className="text-neutral-400 hover:text-[#DC1414]"
                        aria-label="Düyməni sil"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        value={spot.actionType}
                        onChange={(e) =>
                          updateHotspot(spot.id, {
                            actionType: e.target.value === 'whatsapp' ? 'whatsapp' : 'link',
                          })
                        }
                        className="h-9 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium outline-none focus:border-[#DC1414]"
                      >
                        <option value="link">Link (URL)</option>
                        <option value="whatsapp">WhatsApp nömrəsi</option>
                      </select>
                      <div className="relative sm:col-span-2">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400">
                          {spot.actionType === 'whatsapp' ? (
                            <MessageCircle className="h-3.5 w-3.5" />
                          ) : (
                            <LinkIcon className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <input
                          type="text"
                          value={spot.target}
                          onChange={(e) => updateHotspot(spot.id, { target: e.target.value })}
                          placeholder={
                            spot.actionType === 'whatsapp'
                              ? '994603909696'
                              : 'https://instagram.com/...'
                          }
                          className="h-9 w-full rounded-lg border border-neutral-200 bg-white pl-8 pr-3 text-xs outline-none focus:border-[#DC1414]"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={spot.label || ''}
                      onChange={(e) => updateHotspot(spot.id, { label: e.target.value })}
                      placeholder="Düymə adı / ipucu (istəyə bağlı)"
                      className="h-9 w-full rounded-lg border border-neutral-200 bg-white px-3 text-xs outline-none focus:border-[#DC1414]"
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-xs font-medium text-[#DC1414]">{error}</p> : null}
        {notice ? <p className="text-xs font-medium text-emerald-700">{notice}</p> : null}

        <button
          type="button"
          onClick={handleSave}
          disabled={!mediaUrl}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#DC1414] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#B81010] disabled:opacity-50"
        >
          {editingId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span>{editingId ? 'Dəyişiklikləri yadda saxla' : 'Banneri əlavə et'}</span>
        </button>
      </div>

      {/* Existing Banners List */}
      <div className="space-y-3">
        <h3 className="font-display text-sm font-bold text-neutral-900">
          Aktiv bannerlər ({ordered.length})
        </h3>
        {ordered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-200 p-8 text-center text-sm text-neutral-500">
            <ImagePlus className="mx-auto mb-2 h-6 w-6 text-neutral-400" />
            Hələ banner əlavə edilməyib.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {ordered.map((b, idx) => (
              <li
                key={b.id}
                className="flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-3"
              >
                <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-neutral-100">
                  {b.mediaType === 'image' ? (
                    <img
                      src={b.mediaUrl}
                      alt={b.title || 'Banner'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <video
                      src={b.mediaUrl}
                      muted
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-neutral-900">
                    {b.title || `Banner #${idx + 1}`}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {b.mediaType === 'video' ? 'Video' : 'Şəkil'}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="tabular-nums">{b.durationSeconds} san</span>
                    {b.hotspots.length > 0 ? (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{b.hotspots.length} düymə</span>
                      </>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    aria-label="Yuxarı"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === ordered.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    aria-label="Aşağı"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(b)}
                    aria-label="Redaktə et"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(b.id)}
                    aria-label="Sil"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-[#FFF2F2] hover:text-[#DC1414]"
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
  );
}
