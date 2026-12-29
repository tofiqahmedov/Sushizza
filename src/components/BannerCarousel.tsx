import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { BannerHotspot, BannerItem } from '../../shared/types.ts';
import { BannerBackdrop, BannerSideLogoPanel } from './BannerBackdrop.tsx';

interface BannerCarouselProps {
  banners: BannerItem[];
}

function getHotspotHref(hotspot: BannerHotspot): string {
  if (hotspot.actionType === 'whatsapp') {
    const digits = hotspot.target.replace(/\D/g, '');
    return digits ? `https://wa.me/${digits}` : '#';
  }
  const raw = hotspot.target.trim();
  if (/^https?:\/\//i.test(raw) || raw.startsWith('/')) return raw;
  return `https://${raw}`;
}

export function BannerCarousel({ banners }: BannerCarouselProps) {
  const orderedBanners = useMemo(
    () => [...banners].sort((a, b) => a.order - b.order),
    [banners]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const advancingRef = useRef(false);
  const playingStartedAtRef = useRef<number | null>(null);

  const safeIndex = orderedBanners.length > 0 ? activeIndex % orderedBanners.length : 0;
  const activeBanner = orderedBanners[safeIndex] || null;
  const activeRatio = activeBanner ? ratios[activeBanner.id] ?? null : null;
  const isPortraitOrNarrow = activeRatio !== null && activeRatio < 1.25;
  const isFailed = activeBanner ? Boolean(failedIds[activeBanner.id]) : false;

  const setVideoNode = useCallback(
    (node: HTMLVideoElement | null) => {
      videoRef.current = node;
      if (node) {
        // Ensure DOM-level muted & inline attributes are set before autoplay runs
        node.defaultMuted = true;
        node.muted = isMuted;
        node.playsInline = true;
      }
    },
    [isMuted]
  );

  useEffect(() => {
    setActiveIndex((prev) => (orderedBanners.length > 0 ? prev % orderedBanners.length : 0));
  }, [orderedBanners.length]);

  // Clear error state if media URL changes
  useEffect(() => {
    if (!activeBanner) return;
    setFailedIds((prev) => {
      if (!prev[activeBanner.id]) return prev;
      const next = { ...prev };
      delete next[activeBanner.id];
      return next;
    });
  }, [activeBanner?.id, activeBanner?.mediaUrl]);

  // Sync mute state cleanly to active video element
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = isMuted;
    if (!isMuted && v.paused) {
      v.play().catch(() => {
        v.muted = true;
        setIsMuted(true);
        v.play().catch(() => {});
      });
    }
  }, [isMuted, safeIndex, activeBanner?.mediaUrl]);

  // Unstoppable automatic progression (never pauses on hover or click)
  useEffect(() => {
    if (!activeBanner) return;
    advancingRef.current = false;
    playingStartedAtRef.current = null;
    setProgress(0);

    const maxDurationSec = Math.min(
      20,
      Math.max(
        1,
        activeBanner.mediaType === 'video'
          ? activeBanner.trimEnd > activeBanner.trimStart
            ? activeBanner.trimEnd - activeBanner.trimStart
            : activeBanner.durationSeconds
          : activeBanner.durationSeconds
      )
    );

    const advanceNext = () => {
      if (advancingRef.current) return;
      advancingRef.current = true;
      if (orderedBanners.length <= 1) {
        if (activeBanner.mediaType === 'video' && videoRef.current) {
          const trimStart = Math.max(0, activeBanner.trimStart || 0);
          try {
            videoRef.current.currentTime = trimStart;
          } catch {
            // ignore seek errors before metadata
          }
          playingStartedAtRef.current = performance.now();
          videoRef.current.play().catch(() => {});
        }
        setProgress(0);
        window.setTimeout(() => {
          advancingRef.current = false;
        }, 120);
      } else {
        setActiveIndex((prev) => (prev + 1) % orderedBanners.length);
      }
    };

    // Image banner (or failed video fallback) timed progression
    if (activeBanner.mediaType === 'image' || failedIds[activeBanner.id]) {
      const startTs = performance.now();
      const durationMs = (failedIds[activeBanner.id] ? Math.min(4, maxDurationSec) : maxDurationSec) * 1000;
      const tick = window.setInterval(() => {
        const elapsed = performance.now() - startTs;
        const pct = Math.min(100, (elapsed / durationMs) * 100);
        setProgress(pct);
        if (elapsed >= durationMs) {
          if (orderedBanners.length <= 1) {
            setProgress(0);
            advanceNext();
          } else {
            advanceNext();
          }
        }
      }, 60);
      return () => window.clearInterval(tick);
    }

    // Video banner playback (enforces trimStart, trimEnd, and max 20s hard cap)
    const v = videoRef.current;
    const trimStart = Math.max(0, activeBanner.trimStart || 0);
    const trimEnd = Math.min(
      trimStart + 20,
      activeBanner.trimEnd > trimStart ? activeBanner.trimEnd : trimStart + maxDurationSec
    );
    const span = Math.max(0.5, trimEnd - trimStart);

    const tryPlay = () => {
      if (!v) return;
      if (v.readyState >= 1) {
        const realDuration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : trimEnd;
        const clampedStart = Math.min(trimStart, Math.max(0, realDuration - 0.5));
        if (clampedStart > 0.1 && Math.abs(v.currentTime - clampedStart) > 0.35 && playingStartedAtRef.current === null) {
          try {
            v.currentTime = clampedStart;
          } catch {
            // wait until seekable
          }
        }
      }
      v.defaultMuted = true;
      v.muted = isMuted;
      const playPromise = v.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          v.muted = true;
          setIsMuted(true);
          v.play().catch(() => {});
        });
      }
    };

    const onPlaying = () => {
      if (playingStartedAtRef.current === null) {
        playingStartedAtRef.current = performance.now();
      }
    };

    if (v) {
      v.addEventListener('loadedmetadata', tryPlay);
      v.addEventListener('canplay', tryPlay);
      v.addEventListener('playing', onPlaying);
      if (v.readyState >= 1) {
        tryPlay();
      }
    }

    const hardCapMs = span * 1000 + 1200;

    const checkVideo = window.setInterval(() => {
      const node = videoRef.current;
      if (!node) return;

      const realDur = Number.isFinite(node.duration) && node.duration > 0 ? node.duration : trimEnd;
      const effectiveStart = Math.min(trimStart, Math.max(0, realDur - 0.5));
      const effectiveEnd = Math.min(realDur, Math.min(effectiveStart + 20, trimEnd));
      const effectiveSpan = Math.max(0.5, effectiveEnd - effectiveStart);

      const current = node.currentTime;
      const pct = Math.min(100, Math.max(0, ((current - effectiveStart) / effectiveSpan) * 100));
      setProgress(pct);

      const playingElapsed =
        playingStartedAtRef.current !== null ? performance.now() - playingStartedAtRef.current : 0;

      const reachedEnd =
        node.readyState >= 1 &&
        playingStartedAtRef.current !== null &&
        (current >= effectiveEnd - 0.1 || node.ended);

      if (reachedEnd || (playingStartedAtRef.current !== null && playingElapsed >= hardCapMs)) {
        if (orderedBanners.length <= 1) {
          try {
            node.currentTime = effectiveStart;
          } catch {
            // ignore
          }
          playingStartedAtRef.current = performance.now();
          setProgress(0);
          node.play().catch(() => {});
        } else {
          advanceNext();
        }
      }
    }, 80);

    return () => {
      window.clearInterval(checkVideo);
      if (v) {
        v.removeEventListener('loadedmetadata', tryPlay);
        v.removeEventListener('canplay', tryPlay);
        v.removeEventListener('playing', onPlaying);
      }
    };
  }, [activeBanner?.id, activeBanner?.mediaUrl, activeBanner?.mediaType, activeIndex, orderedBanners.length, failedIds]);

  if (!activeBanner) return null;

  const mediaAspectStyle = activeRatio
    ? { aspectRatio: `${activeRatio}` }
    : undefined;

  return (
    <section
      className="relative w-full overflow-hidden bg-[#F5B800] select-none"
      aria-label="Kassap Döner kampaniya banneri"
    >
      <div
        className={`relative flex w-full items-center justify-center overflow-hidden ${
          isPortraitOrNarrow
            ? 'h-[min(80vh,700px)] min-h-[380px]'
            : 'min-h-[180px]'
        }`}
      >
        {/* Yellow & white branded backdrop fills any margin around narrow/tall or capped banners */}
        <BannerBackdrop />

        {isFailed ? (
          <div className="relative z-[1] flex min-h-[260px] flex-col items-center justify-center gap-3 px-6 py-12 text-center text-[#161618]">
            <div className="aspect-[2.35/1] w-52 overflow-hidden rounded-xl bg-white shadow-xl">
              <img
                src="/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg"
                alt="Kassap Döner"
                referrerPolicy="no-referrer"
                className="h-full w-full scale-[1.06] object-cover object-center"
              />
            </div>
            <p className="font-display text-2xl font-extrabold drop-shadow-sm">
              Kassap Döner
            </p>
            <p className="max-w-sm text-xs font-medium text-[#161618]/85">
              Video bu brauzerdə oynadıla bilmədi (MP4 formatında yükləməyiniz tövsiyə olunur)
            </p>
          </div>
        ) : (
          <>
            <BannerSideLogoPanel />
            <div
              style={
                isPortraitOrNarrow
                  ? {
                      height: '100%',
                      maxWidth: '100%',
                      ...(mediaAspectStyle || {}),
                    }
                  : activeRatio
                    ? {
                        aspectRatio: `${activeRatio}`,
                        width: `min(100%, calc(82vh * ${activeRatio}))`,
                      }
                    : { width: '100%' }
              }
              className={`relative z-[1] flex shrink-0 items-center justify-center ${
                isPortraitOrNarrow
                  ? 'h-full w-auto max-w-full shadow-2xl shadow-black/30 ring-2 ring-white/80'
                  : 'max-w-full shadow-2xl shadow-black/20'
              }`}
            >
            {activeBanner.mediaType === 'image' ? (
              <img
                key={`${activeBanner.id}-${safeIndex}`}
                src={activeBanner.mediaUrl}
                alt={activeBanner.title || 'Kassap Döner Banner'}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    const ratio = img.naturalWidth / img.naturalHeight;
                    setRatios((prev) => ({ ...prev, [activeBanner.id]: ratio }));
                  }
                }}
                onError={() =>
                  setFailedIds((prev) => ({ ...prev, [activeBanner.id]: true }))
                }
                className={
                  isPortraitOrNarrow
                    ? 'block h-full w-full object-contain animate-fade-in'
                    : 'block max-h-[82vh] h-full w-full object-contain animate-fade-in'
                }
              />
            ) : (
              <video
                key={`${activeBanner.id}-${activeBanner.mediaUrl}`}
                ref={setVideoNode}
                src={activeBanner.mediaUrl}
                playsInline
                autoPlay
                muted={isMuted}
                preload="auto"
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  if (v.videoWidth > 0 && v.videoHeight > 0) {
                    const ratio = v.videoWidth / v.videoHeight;
                    setRatios((prev) => ({ ...prev, [activeBanner.id]: ratio }));
                  }
                }}
                onError={() =>
                  setFailedIds((prev) => ({ ...prev, [activeBanner.id]: true }))
                }
                className={
                  isPortraitOrNarrow
                    ? 'block h-full w-full object-contain animate-fade-in'
                    : 'block max-h-[82vh] h-full w-full object-contain animate-fade-in'
                }
              />
            )}

            {/* Interactive Hotspot Regions aligned directly to the uncropped media */}
            {activeBanner.hotspots.map((spot) => {
              const href = getHotspotHref(spot);
              return (
                <a
                  key={spot.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={
                    spot.label ||
                    (spot.actionType === 'whatsapp'
                      ? 'WhatsApp ilə əlaqə'
                      : 'Linkə keçid')
                  }
                  title={spot.label || undefined}
                  style={{
                    left: `${spot.x}%`,
                    top: `${spot.y}%`,
                    width: `${spot.width}%`,
                    height: `${spot.height}%`,
                  }}
                  className="group absolute z-10 cursor-pointer rounded-sm transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {spot.label ? (
                    <span className="pointer-events-none absolute bottom-1 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-medium text-white group-hover:block">
                      {spot.label}
                    </span>
                  ) : null}
                </a>
              );
            })}
          </div>
          <BannerSideLogoPanel />
          </>
        )}

        {/* Scrim & caption only when a banner title is actually set */}
        {activeBanner.title ? (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-24 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
            <div className="pointer-events-none absolute bottom-4 left-4 right-16 z-[3] sm:bottom-6 sm:left-8">
              <h2 className="font-display max-w-2xl text-xl font-bold tracking-tight text-white drop-shadow-sm sm:text-3xl md:text-4xl [text-wrap:balance]">
                {activeBanner.title}
              </h2>
            </div>
          </>
        ) : null}

        {/* Mute / Unmute button (muted by default; user can toggle sound) */}
        {activeBanner.mediaType === 'video' && !isFailed ? (
          <button
            type="button"
            onClick={() => setIsMuted((prev) => !prev)}
            aria-label={isMuted ? 'Səsi aç' : 'Səsi bağla'}
            title={isMuted ? 'Səsi aç' : 'Səsi bağla'}
            className="absolute bottom-3 right-3 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white sm:bottom-5 sm:right-5"
          >
            {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        ) : null}
      </div>

      {/* Sequence progress strip below banner so it never overlaps bottom banner buttons */}
      <div
        className="flex gap-1 bg-neutral-900/90 px-2 py-1"
        aria-hidden="true"
      >
        {orderedBanners.map((b, idx) => {
          const fillPct =
            idx < safeIndex ? 100 : idx === safeIndex ? progress : 0;
          return (
            <div
              key={b.id}
              className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
            >
              <div
                className="h-full bg-[#F5B800] transition-[width] duration-75 ease-linear"
                style={{ width: `${fillPct}%` }}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
