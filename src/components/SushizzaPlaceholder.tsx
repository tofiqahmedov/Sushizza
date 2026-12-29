interface SushizzaPlaceholderProps {
  compact?: boolean;
  className?: string;
}

/**
 * Rendered whenever a product has no image (or an image fails to load).
 * Displays the bold Kassap Döner black-and-yellow brand wordmark card.
 */
export function SushizzaPlaceholder({ compact = false, className = '' }: SushizzaPlaceholderProps) {
  return (
    <div
      className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#F5B800] select-none ${className}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 35%, rgba(255,255,255,0.45) 0%, rgba(245,184,0,0) 70%)',
      }}
      aria-label="Kassap Döner"
    >
      <div
        className={`flex items-center justify-center rounded-xl bg-[#161618] shadow-md ring-2 ring-white/90 ${
          compact ? 'px-2 py-1' : 'px-4 py-2.5'
        }`}
        style={{ transform: 'skewX(-8deg)' }}
      >
        <span
          className={`font-display font-extrabold tracking-tight leading-none ${
            compact ? 'text-[10px]' : 'text-lg sm:text-xl'
          }`}
          style={{ transform: 'skewX(2deg)' }}
        >
          <span className="text-[#FFC400]">KASSAP</span>
          <span className="ml-1 rounded bg-[#FFC400] px-1 py-0.5 text-[#161618]">
            DÖNER
          </span>
        </span>
      </div>
    </div>
  );
}
