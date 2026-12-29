import { useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link as LinkIcon,
  MessageCircle,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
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
import { BannerBackdrop, BannerSideLogoPanel } from './BannerBackdrop.tsx';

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
  const [mediaRatio, setMediaRatio] = useState<number | null>(null);
  const [mediaError, setMediaError] = useState(false);

  const [durationSeconds, setDurationSeconds] = useState(6);
  const [videoDuration, setVideoDuration] = useState(20);
  const [videoReady, setVideoReady] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [previewTime, setPreviewTime] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(true);
  const [isPreviewMuted, setIsPreviewMuted] = useState(true);

  const [hotspots, setHotspots] = useState<BannerHotspot[]>([]);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [drawRect, setDrawRect] = useState<DrawRect | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);

  const isPortraitOrNarrow = mediaRatio !== null && mediaRatio < 1.25;

  const setVideoNode = useCallback(
    (node: HTMLVideoElement | null) => {
      videoPreviewRef.current = node;
      if (node) {
        node.defaultMuted = true;
        node.muted = isPreviewMuted;
        node.playsInline = true;
      }
    },
    [isPreviewMuted]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setMediaType('image');
    setMediaUrl('');
    setMediaRatio(null);
    setMediaError(false);
    setDurationSeconds(6);
    setVideoDuration(20);
    setVideoReady(false);
    setTrimStart(0);
    setTrimEnd(10);
    setPreviewTime(0);
    setIsPreviewPlaying(true);
    setIsPreviewMuted(true);
    setHotspots([]);
    setDrawRect(null);
    setError('');
  };

  const startEdit = (banner: BannerItem) => {
    setEditingId(banner.id);
    setTitle(banner.title || '');
    setMediaType(banner.mediaType);
    setMediaUrl(banner.mediaUrl);
    setMediaRatio(null);
    setMediaError(false);
    setVideoReady(false);
    setDurationSeconds(Math.min(20, Math.max(1, banner.durationSeconds)));
    setTrimStart(banner.trimStart || 0);
    setTrimEnd(banner.trimEnd || banner.durationSeconds || 10);
    setVideoDuration(Math.max(banner.trimEnd || 10, banner.durationSeconds || 10));
    setPreviewTime(banner.trimStart || 0);
    setIsPreviewPlaying(true);
    setIsPreviewMuted(true);
    setHotspots(banner.hotspots.map((h) => ({ ...h })));
    setError('');
    setNotice('');
  };

  const handleUploadFile = async (file: File) => {
    setError('');
    setNotice('');
    setMediaError(false);
    const isVid =
      file.type.startsWith('video/') ||
      /\.(mp4|webm|mov|m4v|ogv|ogg)$/i.test(file.name || '');
    if (!isImageFile(file) && !isVid) {
      setError('Zəhmət olmasa şəkil və ya video faylı seçin (MP4, WEBM, MOV, M4V)');
      return;
    }
    if (isVid && file.size > 60 * 1024 * 1024) {
      setError('Video maksimum 60 MB ola bilər');
      return;
    }
    onSetBusyLabel(isVid ? 'Video yüklənir...' : 'Banner şəkli yüklənir...');
    try {
      const uploaded = await uploadMediaFile(token, file);
      setMediaUrl(uploaded.url);
      setMediaType(uploaded.mediaType);
      setMediaRatio(null);
      setVideoReady(false);
      setHotspots([]);
      if (uploaded.mediaType === 'image') {
        setDurationSeconds(6);
      } else {
        setTrimStart(0);
        setTrimEnd(20);
        setPreviewTime(0);
        setIsPreviewPlaying(true);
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
      setMediaRatio(null);
      setMediaError(false);
      setDurationSeconds(6);
      setHotspots([]);
    }
  };

  const handleVideoLoaded = () => {
    const v = videoPreviewRef.current;
    if (!v) return;
    setMediaError(false);
    if (v.videoWidth > 0 && v.videoHeight > 0) {
      setMediaRatio(v.videoWidth / v.videoHeight);
    }
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;
    const total = Number(v.duration.toFixed(1));
    setVideoDuration(total);
    setVideoReady(true);

    setTrimStart((prevStart) => {
      const clampedStart = Math.min(Math.max(0, prevStart), Math.max(0, total - 0.5));
      setTrimEnd((prevEnd) => {
        const defaultEnd = Math.min(total, clampedStart + 20);
        const candidate =
          prevEnd > clampedStart + 0.4 && prevEnd <= total ? prevEnd : defaultEnd;
        return Number(Math.min(total, Math.min(candidate, clampedStart + 20)).toFixed(1));
      });
      if (Math.abs(v.currentTime - clampedStart) > 0.2) {
        try {
          v.currentTime = clampedStart;
        } catch {
          // ignore
        }
      }
      setPreviewTime(clampedStart);
      return Number(clampedStart.toFixed(1));
    });

    v.defaultMuted = true;
    v.muted = isPreviewMuted;
    if (isPreviewPlaying) {
      v.play().catch(() => {
        v.muted = true;
        setIsPreviewMuted(true);
        v.play().catch(() => setIsPreviewPlaying(false));
      });
    }
  };

  // Sync mute state on video preview
  useEffect(() => {
    const v = videoPreviewRef.current;
    if (!v) return;
    v.muted = isPreviewMuted;
  }, [isPreviewMuted]);

  // Smooth loop inside [trimStart, trimEnd] while playing
  useEffect(() => {
    if (mediaType !== 'video' || !mediaUrl || !videoReady) return;
    const v = videoPreviewRef.current;
    if (!v) return;

    const tick = () => {
      const node = videoPreviewRef.current;
      if (!node || node.readyState < 2) return;
      const cur = node.currentTime;
      setPreviewTime(cur);
      if (!node.paused && (cur >= trimEnd - 0.06 || cur < trimStart - 0.25 || node.ended)) {
        try {
          node.currentTime = trimStart;
          setPreviewTime(trimStart);
          if (isPreviewPlaying) {
            node.play().catch(() => {});
          }
        } catch {
          // ignore
        }
      }
    };

    const id = window.setInterval(tick, 80);
    return () => window.clearInterval(id);
  }, [mediaType, mediaUrl, videoReady, trimStart, trimEnd, isPreviewPlaying]);

  const seekPreview = (timeSec: number) => {
    const v = videoPreviewRef.current;
    const clamped = Math.min(videoDuration, Math.max(0, timeSec));
    setPreviewTime(clamped);
    if (v && v.readyState >= 1) {
      try {
        v.currentTime = clamped;
      } catch {
        // ignore
      }
    }
  };

  const togglePreviewPlay = () => {
    const v = videoPreviewRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.currentTime < trimStart || v.currentTime >= trimEnd - 0.1) {
        seekPreview(trimStart);
      }
      v.muted = isPreviewMuted;
      v.play()
        .then(() => setIsPreviewPlaying(true))
        .catch(() => {
          v.muted = true;
          setIsPreviewMuted(true);
          v.play()
            .then(() => setIsPreviewPlaying(true))
            .catch(() => setIsPreviewPlaying(false));
        });
    } else {
      v.pause();
      setIsPreviewPlaying(false);
    }
  };

  const replayFromTrimStart = () => {
    const v = videoPreviewRef.current;
    if (!v) return;
    seekPreview(trimStart);
    v.muted = isPreviewMuted;
    v.play()
      .then(() => setIsPreviewPlaying(true))
      .catch(() => {
        v.muted = true;
        setIsPreviewMuted(true);
        v.play().catch(() => {});
      });
  };

  const handleTimelineScrub = (e: PointerEvent<HTMLDivElement>) => {
    const el = timelineRef.current;
    if (!el || videoDuration <= 0) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    seekPreview(ratio * videoDuration);
  };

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
    const safeStart = Number(trimStart.toFixed(2));
    const safeEnd = Number(
      Math.min(videoDuration, Math.max(safeStart + 0.5, Math.min(safeStart + 20, trimEnd))).toFixed(2)
    );
    const payload = {
      title: title.trim(),
      mediaType,
      mediaUrl,
      durationSeconds:
        mediaType === 'video'
          ? Math.min(20, Math.max(1, Number((safeEnd - safeStart).toFixed(1))))
          : Math.min(20, Math.max(1, Number(durationSeconds))),
      trimStart: mediaType === 'video' ? safeStart : 0,
      trimEnd: mediaType === 'video' ? safeEnd : Number(durationSeconds),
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

  const trimStartPct = videoDuration > 0 ? Math.min(100, (trimStart / videoDuration) * 100) : 0;
  const trimEndPct = videoDuration > 0 ? Math.min(100, (trimEnd / videoDuration) * 100) : 100;
  const playheadPct = videoDuration > 0 ? Math.min(100, Math.max(0, (previewTime / videoDuration) * 100)) : 0;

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
              ? 'border-[#F5B800] bg-[#FFFBEB]'
              : 'border-neutral-300 bg-neutral-50 hover:border-[#F5B800]/70'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadFile(f);
              e.target.value = '';
            }}
          />
          <Upload className="h-6 w-6 text-[#8A5E00]" />
          <p className="mt-2 text-sm font-semibold text-neutral-900">
            Şəkil və ya video seçin, yaxud bura sürükləyib buraxın
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">
            MP4 / WEBM / MOV · maksimum 20 saniyə · TikTok (şaquli) videolar da dəstəklənir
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
            className="mt-1.5 h-10 w-full rounded-xl border border-neutral-200 px-3 text-sm outline-none focus:border-[#F5B800]"
          />
        </div>

        {/* Interactive Preview & Hotspot Drawing Area */}
        {mediaUrl ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-neutral-700">
                  Düymə əlavə etmək üçün media üzərində sol üst küncdən sağ alt küncə sürükləyin
                </p>
                {mediaRatio !== null ? (
                  <p className="mt-0.5 text-[11px] text-neutral-500">
                    {isPortraitOrNarrow
                      ? 'Şaquli (TikTok) format aşkarlandı · yanlarda sarı-ağ Kassap Döner fonu göstərilir'
                      : 'Üfüqi (geniş) format aşkarlandı'}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMediaUrl('');
                  setMediaRatio(null);
                  setMediaError(false);
                  setHotspots([]);
                }}
                className="text-xs font-semibold text-[#8A5E00] hover:underline"
              >
                Medianı dəyiş
              </button>
            </div>

            <div
              className={`relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-neutral-300 bg-[#F5B800] select-none ${
                isPortraitOrNarrow
                  ? 'h-[min(62vh,460px)] min-h-[300px]'
                  : 'min-h-[180px]'
              }`}
            >
              <BannerBackdrop />
              <BannerSideLogoPanel compact />

              <div
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => setDrawRect(null)}
                style={
                  isPortraitOrNarrow
                    ? {
                        height: '100%',
                        maxWidth: '100%',
                        ...(mediaRatio ? { aspectRatio: `${mediaRatio}` } : {}),
                      }
                    : {
                        width: '100%',
                        ...(mediaRatio ? { aspectRatio: `${mediaRatio}` } : {}),
                      }
                }
                className={`relative z-[1] shrink-0 cursor-crosshair touch-none flex items-center justify-center ${
                  isPortraitOrNarrow
                    ? 'h-full w-auto max-w-full shadow-xl ring-2 ring-white/80'
                    : 'w-full'
                }`}
              >
                {mediaError ? (
                  <div className="px-6 py-10 text-center text-[#161618]">
                    <p className="font-display text-2xl font-extrabold tracking-tight">Kassap Döner</p>
                    <p className="mt-1 text-xs font-medium text-[#161618]/85">
                      Video brauzerdə açılmadı. Zəhmət olmasa MP4 (H.264) formatında yükləyin.
                    </p>
                  </div>
                ) : mediaType === 'image' ? (
                  <img
                    src={mediaUrl}
                    alt="Banner önizləmə"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                        setMediaRatio(img.naturalWidth / img.naturalHeight);
                      }
                    }}
                    onError={() => setMediaError(true)}
                    className="pointer-events-none block h-full w-full object-contain"
                  />
                ) : (
                  <video
                    key={mediaUrl}
                    ref={setVideoNode}
                    src={mediaUrl}
                    muted={isPreviewMuted}
                    autoPlay
                    playsInline
                    preload="auto"
                    onLoadedMetadata={handleVideoLoaded}
                    onError={() => setMediaError(true)}
                    className="pointer-events-none block h-full w-full object-contain"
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
                    className="pointer-events-none absolute z-10 flex items-center justify-center border-2 border-[#F5B800] bg-[#F5B800]/25"
                  >
                    <span className="rounded bg-[#F5B800] px-1.5 py-0.5 text-[11px] font-bold text-[#161618] shadow">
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
                    className="pointer-events-none absolute z-10 border-2 border-dashed border-white bg-[#F5B800]/30"
                  />
                ) : null}
              </div>
              <BannerSideLogoPanel compact />
            </div>

            {/* Duration / Interactive Live Video Trim Preview */}
            {mediaType === 'image' ? (
              <div className="rounded-xl bg-neutral-50 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-800">
                  <span>Şəklin göstərilmə müddəti</span>
                  <span className="tabular-nums text-[#8A5E00]">{durationSeconds} san</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  step={1}
                  value={durationSeconds}
                  onChange={(e) => setDurationSeconds(Number(e.target.value))}
                  className="w-full accent-[#F5B800]"
                />
                <div className="flex justify-between text-[11px] text-neutral-500">
                  <span>1 san</span>
                  <span>20 san</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-neutral-800">
                  <span className="flex items-center gap-1.5">
                    <Scissors className="h-3.5 w-3.5 text-[#8A5E00]" />
                    Video kəsimi və canlı önizləmə (max 20 san)
                  </span>
                  <span className="tabular-nums text-[#8A5E00]">
                    {trimStart.toFixed(1)}s — {trimEnd.toFixed(1)}s ({Math.max(0, trimEnd - trimStart).toFixed(1)} san)
                  </span>
                </div>

                {/* Live playback controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={mediaError}
                    onClick={togglePreviewPlay}
                    className="flex h-9 items-center gap-1.5 rounded-lg bg-[#F5B800] px-3.5 text-xs font-semibold text-[#161618] transition-colors hover:bg-[#DFA600] disabled:opacity-40"
                  >
                    {isPreviewPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>Dayandır</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        <span>Önizlə</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={mediaError}
                    onClick={replayFromTrimStart}
                    className="flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Kəsimin əvvəlindən bax</span>
                  </button>
                  <button
                    type="button"
                    disabled={mediaError}
                    onClick={() => setIsPreviewMuted((m) => !m)}
                    aria-label={isPreviewMuted ? 'Səsi aç' : 'Səsi bağla'}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 transition-colors hover:bg-neutral-100 disabled:opacity-40"
                  >
                    {isPreviewMuted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <span className="ml-auto text-xs font-semibold tabular-nums text-neutral-600">
                    {previewTime.toFixed(1)}s / {videoDuration.toFixed(1)}s
                  </span>
                </div>

                {/* Interactive visual trim timeline scrubber */}
                <div
                  ref={timelineRef}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    handleTimelineScrub(e);
                  }}
                  onPointerMove={(e) => {
                    if (e.buttons === 1) handleTimelineScrub(e);
                  }}
                  className="relative h-9 w-full cursor-pointer overflow-hidden rounded-lg border border-neutral-300 bg-neutral-200 select-none touch-none"
                  aria-label="Video önizləmə xətti"
                >
                  {/* Selected active trim region */}
                  <div
                    style={{
                      left: `${trimStartPct}%`,
                      width: `${Math.max(2, trimEndPct - trimStartPct)}%`,
                    }}
                    className="absolute inset-y-0 border-x-2 border-[#C99200] bg-[#F5B800]/85"
                  />
                  {/* Subtle left/right trim labels */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-between px-2.5 text-[10px] font-bold text-neutral-700">
                    <span className="rounded bg-white/80 px-1 py-0.5 tabular-nums">0s</span>
                    <span className="rounded bg-white/80 px-1 py-0.5 tabular-nums">
                      {videoDuration.toFixed(1)}s
                    </span>
                  </div>
                  {/* Current playhead indicator */}
                  <div
                    style={{ left: `${playheadPct}%` }}
                    className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-white shadow-[0_0_4px_rgba(0,0,0,0.65)]"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-medium text-neutral-600">
                      Başlanğıc ({trimStart.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, Number((videoDuration - 0.5).toFixed(1)))}
                      step={0.1}
                      value={trimStart}
                      onChange={(e) => {
                        const nextStart = Number(e.target.value);
                        setTrimStart(nextStart);
                        if (trimEnd <= nextStart + 0.5) {
                          setTrimEnd(Math.min(videoDuration, Number((nextStart + 0.5).toFixed(1))));
                        } else if (trimEnd - nextStart > 20) {
                          setTrimEnd(Number((nextStart + 20).toFixed(1)));
                        }
                        seekPreview(nextStart);
                      }}
                      className="w-full accent-[#F5B800]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-neutral-600">
                      Son ({trimEnd.toFixed(1)}s)
                    </label>
                    <input
                      type="range"
                      min={Math.min(videoDuration, Number((trimStart + 0.5).toFixed(1)))}
                      max={Math.min(videoDuration, Number((trimStart + 20).toFixed(1)))}
                      step={0.1}
                      value={trimEnd}
                      onChange={(e) => {
                        const nextEnd = Math.min(videoDuration, Math.min(trimStart + 20, Number(e.target.value)));
                        setTrimEnd(Number(nextEnd.toFixed(1)));
                        seekPreview(Math.max(trimStart, nextEnd - 0.15));
                      }}
                      className="w-full accent-[#F5B800]"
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
                      <span className="text-xs font-bold text-[#8A5E00]">
                        Düymə #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeHotspot(spot.id)}
                        className="text-neutral-400 hover:text-[#B45309]"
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
                        className="h-9 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium outline-none focus:border-[#F5B800]"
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
                              ? '994606655555'
                              : 'https://instagram.com/...'
                          }
                          className="h-9 w-full rounded-lg border border-neutral-200 bg-white pl-8 pr-3 text-xs outline-none focus:border-[#F5B800]"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      value={spot.label || ''}
                      onChange={(e) => updateHotspot(spot.id, { label: e.target.value })}
                      placeholder="Düymə adı / ipucu (istəyə bağlı)"
                      className="h-9 w-full rounded-lg border border-neutral-200 bg-white px-3 text-xs outline-none focus:border-[#F5B800]"
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-xs font-medium text-[#B45309]">{error}</p> : null}
        {notice ? <p className="text-xs font-medium text-emerald-700">{notice}</p> : null}

        <button
          type="button"
          onClick={handleSave}
          disabled={!mediaUrl}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B800] px-4 text-sm font-semibold text-[#161618] transition-colors hover:bg-[#DFA600] disabled:opacity-50"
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
                <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-[#F5B800]">
                  {b.mediaType === 'image' ? (
                    <img
                      src={b.mediaUrl}
                      alt={b.title || 'Banner'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <video
                      src={b.mediaUrl}
                      muted
                      playsInline
                      preload="metadata"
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
  );
}
