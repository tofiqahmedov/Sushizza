interface SushizzaPlaceholderProps {
  compact?: boolean;
  className?: string;
}

/**
 * Rendered whenever a product has no image (or an image fails to load).
 * Displays the bold white-outlined red script "Sushizza" wordmark on a rich red canvas.
 */
export function SushizzaPlaceholder({ compact = false, className = '' }: SushizzaPlaceholderProps) {
  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[#DC1414] select-none ${className}`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 38%, rgba(255,105,82,0.42) 0%, rgba(220,20,20,0) 68%)',
      }}
      aria-label="Sushizza"
    >
      <svg
        viewBox="0 0 380 120"
        className={compact ? 'h-auto w-[84%]' : 'h-auto w-[66%] max-w-[260px] drop-shadow-[0_6px_14px_rgba(90,0,0,0.28)]'}
        aria-hidden="true"
      >
        <g transform="rotate(-6 190 58)">
          <text
            x="190"
            y="74"
            textAnchor="middle"
            fontFamily="'Lobster Two', cursive"
            fontWeight="700"
            fontStyle="italic"
            fontSize="84"
            fill="#DC1414"
            stroke="#FFFFFF"
            strokeWidth={compact ? '16' : '14'}
            strokeLinejoin="round"
            paintOrder="stroke fill"
          >
            Sushizza
          </text>
          {!compact ? (
            <>
              <path
                d="M 64 96 Q 190 80 316 89"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <path
                d="M 64 96 Q 190 80 316 89"
                fill="none"
                stroke="#DC1414"
                strokeWidth="5.5"
                strokeLinecap="round"
              />
            </>
          ) : null}
        </g>
      </svg>
    </div>
  );
}
