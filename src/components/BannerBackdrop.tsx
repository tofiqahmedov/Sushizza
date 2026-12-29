import { useEffect, useRef, useState } from 'react';

const LOGO_URL = '/assets/aistudio/image_9ed962ab.png';

/**
 * Red-and-white Sushizza background pattern rendered full-bleed behind banner media.
 */
export function BannerBackdrop() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#DC1414]"
      aria-hidden="true"
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1200 600"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern
            id="sz-diag-stripes"
            width="92"
            height="92"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-24)"
          >
            <rect width="92" height="92" fill="#DC1414" />
            <rect x="0" y="0" width="22" height="92" fill="#FFFFFF" fillOpacity="0.92" />
            <rect x="32" y="0" width="6" height="92" fill="#FFFFFF" fillOpacity="0.28" />
          </pattern>
          <radialGradient id="sz-center-glow" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.16" />
            <stop offset="65%" stopColor="#DC1414" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#A60C0C" stopOpacity="0.45" />
          </radialGradient>
        </defs>
        <rect width="1200" height="600" fill="url(#sz-diag-stripes)" />
        <rect width="1200" height="600" fill="url(#sz-center-glow)" />
      </svg>
    </div>
  );
}

/**
 * Adaptive left/right margin panel placed beside the centered banner media.
 * Measures actual available width with ResizeObserver so the Sushizza logo is either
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

  const minWidthForLogo = compact ? 68 : 90;
  const minHeightForLogo = compact ? 80 : 100;
  const minWidthForWordmark = compact ? 130 : 176;
  const minHeightForWordmark = compact ? 115 : 148;

  const showLogo = size.w >= minWidthForLogo && size.h >= minHeightForLogo;
  const showWordmark = size.w >= minWidthForWordmark && size.h >= minHeightForWordmark;

  // Compute safe logo & text sizes that always fit comfortably inside the measured side panel
  const padX = compact ? 20 : 28;
  const availW = Math.max(0, size.w - padX * 2);
  const maxLogo = compact ? 64 : 96;
  const maxLogoByHeight = showWordmark ? size.h * 0.42 : size.h * 0.6;
  const logoSize = Math.floor(Math.max(40, Math.min(maxLogo, availW, maxLogoByHeight)));
  const wordmarkSize = Math.floor(Math.max(15, Math.min(compact ? 22 : 34, availW / 5.4)));

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none relative z-[1] flex min-w-0 flex-1 self-stretch items-center justify-center overflow-hidden"
    >
      {showLogo ? (
        <div
          className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#DC1414]/88 px-3 py-3 shadow-lg shadow-black/20 backdrop-blur-[2px]"
          style={{ maxWidth: 'calc(100% - 16px)' }}
        >
          <div
            className="flex shrink-0 items-center justify-center rounded-full bg-white p-1 shadow-md"
            style={{ width: `${logoSize}px`, height: `${logoSize}px` }}
          >
            <img
              src={LOGO_URL}
              alt=""
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          {showWordmark ? (
            <span
              className="font-script whitespace-nowrap italic font-bold leading-none text-white drop-shadow-[0_2px_4px_rgba(90,0,0,0.45)]"
              style={{ fontSize: `${wordmarkSize}px` }}
            >
              Sushizza
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
