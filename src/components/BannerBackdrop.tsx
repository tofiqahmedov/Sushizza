const LOGO_URL = '/assets/aistudio/image_9ed962ab.png';

/**
 * Red-and-white Sushizza side backdrop rendered behind portrait / narrow (TikTok 9:16, 4:5, 1:1)
 * banner videos and images so the side areas look bold and branded instead of empty black bars.
 */
export function BannerBackdrop({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#DC1414]"
      aria-hidden="true"
    >
      {/* Crisp white-and-red diagonal architectural bands */}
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
            <rect x="0" y="0" width="24" height="92" fill="#FFFFFF" fillOpacity="0.94" />
            <rect x="34" y="0" width="6" height="92" fill="#FFFFFF" fillOpacity="0.28" />
          </pattern>
          <radialGradient id="sz-center-glow" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="65%" stopColor="#DC1414" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#A60C0C" stopOpacity="0.45" />
          </radialGradient>
        </defs>
        <rect width="1200" height="600" fill="url(#sz-diag-stripes)" />
        <rect width="1200" height="600" fill="url(#sz-center-glow)" />

        {/* Subtle white wave accents on left and right margins */}
        <path
          d="M0,0 L210,0 Q135,300 230,600 L0,600 Z"
          fill="#FFFFFF"
          fillOpacity="0.96"
        />
        <path
          d="M0,0 L165,0 Q95,300 182,600 L0,600 Z"
          fill="#DC1414"
        />
        <path
          d="M1200,0 L990,0 Q1065,300 970,600 L1200,600 Z"
          fill="#FFFFFF"
          fillOpacity="0.96"
        />
        <path
          d="M1200,0 L1035,0 Q1105,300 1018,600 L1200,600 Z"
          fill="#DC1414"
        />
      </svg>

      {/* Left & Right branded Sushizza vertical emblems on wider screens */}
      <div className="absolute inset-y-0 left-0 hidden w-[26%] flex-col items-center justify-center gap-3 px-4 md:flex">
        <div
          className={`flex items-center justify-center rounded-full bg-white p-1.5 shadow-xl shadow-black/20 ${
            compact ? 'h-12 w-12' : 'h-20 w-20 lg:h-24 lg:w-24'
          }`}
        >
          <img
            src={LOGO_URL}
            alt=""
            className="h-full w-full rounded-full object-cover"
          />
        </div>
        <span
          className={`font-script italic font-bold text-white drop-shadow-[0_2px_6px_rgba(120,0,0,0.45)] ${
            compact ? 'text-xl' : 'text-3xl lg:text-4xl'
          }`}
        >
          Sushizza
        </span>
      </div>

      <div className="absolute inset-y-0 right-0 hidden w-[26%] flex-col items-center justify-center gap-3 px-4 md:flex">
        <div
          className={`flex items-center justify-center rounded-full bg-white p-1.5 shadow-xl shadow-black/20 ${
            compact ? 'h-12 w-12' : 'h-20 w-20 lg:h-24 lg:w-24'
          }`}
        >
          <img
            src={LOGO_URL}
            alt=""
            className="h-full w-full rounded-full object-cover"
          />
        </div>
        <span
          className={`font-script italic font-bold text-white drop-shadow-[0_2px_6px_rgba(120,0,0,0.45)] ${
            compact ? 'text-xl' : 'text-3xl lg:text-4xl'
          }`}
        >
          Sushizza
        </span>
      </div>
    </div>
  );
}
