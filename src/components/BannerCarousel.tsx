import { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { BannerHotspot, BannerItem } from '../../shared/types.ts';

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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const advancingRef = useRef(false);

  const safeIndex = orderedBanners.length > 0 ? activeIndex % orderedBanners.length : 0;
  const activeBanner = orderedBanners[safeIndex] || null;

  useEffect(() => {
    setActiveIndex((prev) => (orderedBanners.length > 0 ? prev % orderedBanners.length : 0));
  }, [orderedBanners.length]);

  // Keep muted state synced to video element
  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.muted = isMuted;
      if (!isMuted) {
        v.play().catch(() => {
          // If browser blocks unmuted autoplay, stay muted gracefully
        });
      }
    }
  }, [isMuted, safeIndex]);

  // Unstoppable automatic progression (never pauses on hover or click)
  useEffect(() => {
    if (!activeBanner) return;
    advancingRef.current = false;
    setProgress(0);

    const advanceNext = () => {
      if (advancingRef.current) return;
      advancingRef.current = true;
      if (orderedBanners.length <= 1) {
        if (activeBanner.mediaType === 'video' && videoRef.current) {
          videoRef.current.currentTime = Math.max(0, activeBanner.trimStart || 0);
          videoRef.current.play().catch(() => {});
        }
        setProgress(0);
        setTimeout(() => {
          advancingRef.current = false;
        }, 120);
        // Restart image cycle smoothly
        if (activeBanner.mediaType === 'image') {
          setActiveIndex((i) => i);
        }
      } else {
        setActiveIndex((prev) => (prev + 1) % orderedBanners.length);
      }
    };

    const maxDurationSec = Math.min(
      20,
      Math.max(
        1,
        activeBanner.mediaType === 'video'
          ? (activeBanner.trimEnd > activeBanner.trimStart
              ? activeBanner.trimEnd - activeBanner.trimStart
              : activeBanner.durationSeconds)
          : activeBanner.durationSeconds
      )
    );

    if (activeBanner.mediaType === 'image') {
      const startTs = performance.now();
      const durationMs = maxDurationSec * 1000;
      const tick = window.setInterval(() => {
        const elapsed = performance.now() - startTs;
        const pct = Math.min(100, (elapsed / durationMs) * 100);
        setProgress(pct);
        if (elapsed >= durationMs) {
          if (orderedBanners.length <= 1) {
            // Restart seamlessly without stopping
            setProgress(0);
            setActiveIndex((prev) => prev + 1);
          } else {
            advanceNext();
          }
        }
      }, 60);
      return () => window.clearInterval(tick);
    }

    // Video banner logic (enforces trimStart, trimEnd, and max 20s hard cap)
    const v = videoRef.current;
    const trimStart = Math.max(0, activeBanner.trimStart || 0);
    const trimEnd = Math.min(
      trimStart + 20,
      activeBanner.trimEnd > trimStart ? activeBanner.trimEnd : trimStart + maxDurationSec
    );
    const span = Math.max(0.5, trimEnd - trimStart);

    const startPlayback = () => {
      if (!v) return;
      try {
        if (Math.abs(v.currentTime - trimStart) > 0.25) {
          v.currentTime = trimStart;
        }
      } catch {
        // Metadata may not be ready yet
      }
      v.muted = isMuted;
      v.play().catch(() => {
        v.muted = true;
        setIsMuted(true);
        v.play().catch(() => {});
      });
    };

    if (v) {
      if (v.readyState >= 1) {
        startPlayback();
      } else {
        v.addEventListener('loadedmetadata', startPlayback, { once: true });
      }
    }

    const startWall = performance.now();
    const hardCapMs = span * 1000 + 800; // hard safeguard so banners never stall

    const checkVideo = window.setInterval(() => {
      if (!videoRef.current) return;
      const current = videoRef.current.currentTime;
      const wallElapsed = performance.now() - startWall;
      const pct = Math.min(100, Math.max(0, ((current - trimStart) / span) * 100));
      setProgress(pct);

      if (current >= trimEnd - 0.08 || videoRef.current.ended || wallElapsed >= hardCapMs) {
        if (orderedBanners.length <= 1) {
          videoRef.current.currentTime = trimStart;
          videoRef.current.play().catch(() => {});
          setProgress(0);
          setActiveIndex((prev) => prev + 1);
        } else {
          advanceNext();
        }
      }
    }, 80);

    return () => {
      window.clearInterval(checkVideo);
      if (v) v.removeEventListener('loadedmetadata', startPlayback);
    };
  }, [activeBanner?.id, activeIndex, orderedBanners.length]);

  if (!activeBanner) return null;

  return (
    <section
      className="relative w-full overflow-hidden bg-neutral-900 select-none"
      aria-label="Sushizza kampaniya banneri"
    >
      <div className="relative aspect-[16/9] max-h-[500px] w-full sm:aspect-[21/9]">
        {activeBanner.mediaType === 'image' ? (
          <img
            key={`${activeBanner.id}-${safeIndex}`}
            src={activeBanner.mediaUrl}
            alt={activeBanner.title || 'Sushizza Banner'}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover animate-fade-in"
          />
        ) : (
          <video
            key={`${activeBanner.id}-${safeIndex}`}
            ref={videoRef}
            src={activeBanner.mediaUrl}
            playsInline
            autoPlay
            muted={isMuted}
            preload="auto"
            className="h-full w-full object-cover animate-fade-in"
          />
        )}

        {/* Subtle bottom scrim only for legibility of title/progress */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

        {/* Optional banner caption */}
        {activeBanner.title ? (
          <div className="pointer-events-none absolute bottom-5 left-4 right-16 sm:bottom-7 sm:left-8">
            <h2 className="font-display max-w-2xl text-xl font-bold tracking-tight text-white drop-shadow-sm sm:text-3xl md:text-4xl [text-wrap:balance]">
              {activeBanner.title}
            </h2>
          </div>
        ) : null}

        {/* Interactive Hotspot Regions drawn from Admin Panel */}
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

        {/* Mute / Unmute button (muted by default; user can toggle sound) */}
        <button
          type="button"
          onClick={() => setIsMuted((prev) => !prev)}
          aria-label={isMuted ? 'Səsi aç' : 'Səsi bağla'}
          title={isMuted ? 'Səsi aç' : 'Səsi bağla'}
          className="absolute bottom-4 right-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white sm:bottom-6 sm:right-6"
        >
          {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>

        {/* Sequence progress bars (purely visual indicator, banner cannot be paused) */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex gap-1 px-2 pb-1.5"
          aria-hidden="true"
        >
          {orderedBanners.map((b, idx) => {
            const fillPct =
              idx < safeIndex ? 100 : idx === safeIndex ? progress : 0;
            return (
              <div
                key={b.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/35"
              >
                <div
                  className="h-full bg-[#DC1414] transition-[width] duration-75 ease-linear"
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
