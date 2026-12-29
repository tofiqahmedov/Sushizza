import { useEffect, useRef, useState } from 'react';

const LOGO_URL = '/assets/aistudio/image_5ca1ee8c_8aa4f19a.jpg';

/**
 * Yellow-and-white Kassap Döner background pattern rendered full-bleed behind banner media.
 */
export function BannerBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#F5B800]"
      aria-hidden="true"
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1200 600"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern
            id="kd-diag-stripes"
            width="92"
            height="92"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-24)"
          >
            <rect width="92" height="92" fill="#F5B800" />
            <rect x="0" y="0" width="22" height="92" fill="#FFFFFF" fillOpacity="0.9" />
            <rect x="32" y="0" width="6" height="92" fill="#FFFFFF" fillOpacity="0.34" />
          </pattern>
          <radialGradient id="kd-center-glow" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
            <stop offset="65%" stopColor="#F5B800" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#C99200" stopOpacity="0.38" />
          </radialGradient>
        </defs>
        <rect width="1200" height="600" fill="url(#kd-diag-stripes)" />
        <rect width="1200" height="600" fill="url(#kd-center-glow)" />
      </svg>
    </div>
  );
}

/**
 * Adaptive left/right margin panel placed beside the centered banner media.
 * Measures actual available width with ResizeObserver so the Kassap Döner logo is either
 * displayed 100% unclipped and properly scaled, or hidden completely (backdrop only).
 */
export function BannerSideLogoPanel({ compact = false }: { compact?: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ w: rect.width, h: rect.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const minWidthForLogo = compact ? 76 : 112;
  const minHeightForLogo = compact ? 70 : 90;
  const minWidthForWordmark = compact ? 130 : 180;
  const minHeightForWordmark = compact ? 115 : 148;

  const showLogo = size.w >= minWidthForLogo && size.h >= minHeightForLogo;
  const showWordmark = size.w >= minWidthForWordmark && size.h >= minHeightForWordmark;

  const padX = compact ? 16 : 24;
  const availW = Math.max(0, size.w - padX * 2);
  const logoMaxW = Math.floor(Math.max(56, Math.min(compact ? 110 : 165, availW)));
  const wordmarkSize = Math.floor(Math.max(13, Math.min(compact ? 18 : 24, availW / 7.2)));

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none relative z-[1] flex min-w-0 flex-1 self-stretch items-center justify-center overflow-hidden"
    >
      {showLogo ? (
        <div
          className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-white/95 px-2.5 py-2.5 shadow-lg shadow-black/15 ring-2 ring-[#F5B800]"
          style={{ maxWidth: 'calc(100% - 16px)' }}
        >
          <div
            className="aspect-[2.35/1] overflow-hidden rounded-lg bg-white"
            style={{ width: `${logoMaxW}px` }}
          >
            <img
              src={LOGO_URL}
              alt=""
              referrerPolicy="no-referrer"
              className="h-full w-full scale-[1.06] object-cover object-center"
            />
          </div>
          {showWordmark ? (
            <span
              className="font-display whitespace-nowrap font-extrabold tracking-tight leading-none text-[#161618]"
              style={{ fontSize: `${wordmarkSize}px` }}
            >
              Kassap Döner
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
