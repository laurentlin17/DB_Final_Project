interface NYCULogoProps {
  variant?: "color" | "inverse";
  showSubtitle?: boolean;
}

/**
 * NYCU Brand Logo + Chinese Wordmark
 * Follows NYCU Brand Guidelines v1.0 (P.06, P.14, P.15):
 * - Color mode: Ultramarine #0033A0 logo + Black wordmark on light/white background
 * - Inverse mode: Pure White logo + Pure White wordmark on Ultramarine #0033A0 background
 * - No shadows, outlines, distortion, or mixing with the Seal
 */
export function NYCULogo({ variant = "color", showSubtitle = true }: NYCULogoProps) {
  const isInverse = variant === "inverse";
  return (
    <div className="inline-flex items-center gap-3.5 select-none">
      <span
        className={`text-2xl font-black tracking-[0.08em] leading-none ${
          isInverse ? "text-white" : "text-nycu-blue"
        }`}
        style={{ fontFamily: '"Avenir Next", Avenir, Roboto, sans-serif' }}
      >
        NYCU
      </span>
      <span
        className={`h-6 w-px ${isInverse ? "bg-white/30" : "bg-gray-300"}`}
        aria-hidden="true"
      />
      <div className="leading-tight">
        <div
          className={`text-sm font-bold tracking-[0.12em] ${
            isInverse ? "text-white" : "text-black"
          }`}
        >
          國立陽明交通大學
        </div>
        {showSubtitle && (
          <div
            className={`text-[11px] tracking-wide mt-0.5 ${
              isInverse ? "text-white/80" : "text-nycu-silver"
            }`}
          >
            高雄校區教室借用系統
          </div>
        )}
      </div>
    </div>
  );
}
