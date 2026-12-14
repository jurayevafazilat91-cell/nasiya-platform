import { cn } from "@/lib/cn";

/** Shared SVG defs for the abr (ikat) motif. Rendered once in the root layout. */
export function IkatDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
      <defs>
        {/* Thread-by-thread horizontal shift: the feathered edge real ikat gets from hand-dyed warp. */}
        <filter id="ikat-bleed" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.004 0.45" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="9" xChannelSelector="R" yChannelSelector="A" />
        </filter>
        <filter id="ikat-bleed-sm" x="-5%" y="-20%" width="110%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.01 0.9" numOctaves="1" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="3" xChannelSelector="R" yChannelSelector="A" />
        </filter>
        <pattern id="ikat-lg" width="96" height="120" patternUnits="userSpaceOnUse">
          <polygon className="fill-cobalt" points="48,4 92,60 48,116 4,60" />
          <polygon className="fill-surface" points="48,22 76,60 48,98 20,60" />
          <polygon className="fill-saffron" points="48,38 64,60 48,82 32,60" />
          <polygon className="fill-anor" points="48,51 55,60 48,69 41,60" />
          <polygon className="fill-feruza" points="0,-18 15,0 0,18 -15,0" />
          <polygon className="fill-feruza" points="96,-18 111,0 96,18 81,0" />
          <polygon className="fill-feruza" points="0,102 15,120 0,138 -15,120" />
          <polygon className="fill-feruza" points="96,102 111,120 96,138 81,120" />
          <rect className="fill-cobalt" x="0" y="57" width="6" height="6" />
          <rect className="fill-cobalt" x="90" y="57" width="6" height="6" />
        </pattern>
        <pattern id="ikat-sm" width="48" height="8" patternUnits="userSpaceOnUse">
          <polygon className="fill-cobalt" points="6,0 12,4 6,8 0,4" />
          <polygon className="fill-saffron" points="18,0 24,4 18,8 12,4" />
          <polygon className="fill-feruza" points="30,0 36,4 30,8 24,4" />
          <polygon className="fill-anor" points="42,0 48,4 42,8 36,4" />
        </pattern>
      </defs>
    </svg>
  );
}

/** A band of drifting ikat. `size="sm"` is the thin ribbon used under the header and above the footer. */
export function Ikat({ size = "lg", className, still }: { size?: "lg" | "sm"; className?: string; still?: boolean }) {
  return (
    <div className={cn("overflow-hidden", className)} aria-hidden>
      <svg className={cn("absolute inset-y-0 left-0 h-full w-[200%]", !still && "ikat-drift")}>
        <rect
          width="100%"
          height="100%"
          fill={`url(#ikat-${size})`}
          filter={`url(#ikat-bleed${size === "sm" ? "-sm" : ""})`}
        />
      </svg>
    </div>
  );
}
