export function BrandMark({
  light = false,
  showTagline = false,
}: {
  light?: boolean;
  showTagline?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="h-7 w-7 sm:h-8 sm:w-8 shrink-0 drop-shadow-[0_0_12px_rgba(0,214,179,0.28)]"
      >
        <defs>
          <linearGradient id="gsLogoBg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#19A7FF" />
            <stop offset="55%" stopColor="#635BFF" />
            <stop offset="100%" stopColor="#00D6B3" />
          </linearGradient>
          <linearGradient id="gsLogoStroke" x1="7" y1="22" x2="25" y2="10" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00D6B3" />
            <stop offset="100%" stopColor="#F5F7FF" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="url(#gsLogoBg)" fillOpacity="0.22" />
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="8.25"
          stroke="url(#gsLogoBg)"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
        <rect x="8" y="18" width="3" height="6" rx="1.5" fill="#19A7FF" />
        <rect x="13.5" y="14.5" width="3" height="9.5" rx="1.5" fill="#635BFF" />
        <rect x="19" y="11" width="3" height="13" rx="1.5" fill="#00D6B3" />
        <path
          d="M7.5 16L13.5 11.5L17.5 13.5L24.5 7.5"
          stroke="url(#gsLogoStroke)"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24.5" cy="7.5" r="2" fill="#00D6B3" />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display text-base sm:text-lg font-extrabold tracking-tight ${
            light ? 'text-[#F5F7FF]' : 'text-slate-900 dark:text-[#F5F7FF]'
          }`}
        >
          GroovySmart{' '}
          <span className="bg-gradient-to-r from-[#00D6B3] via-[#19A7FF] to-[#635BFF] bg-clip-text text-transparent">
            AI
          </span>
        </span>
        {showTagline && (
          <span className="mt-1 text-[10px] font-medium tracking-wide text-[#9AA9C8]">
            Take Control of Your Money
          </span>
        )}
      </span>
    </span>
  );
}
