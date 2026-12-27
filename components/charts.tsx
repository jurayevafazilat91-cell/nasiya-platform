import type { ReactNode } from "react";

// The shot's "Cashflow" chart in plain elements and CSS: translucent violet columns with a lit top
// edge, one of them bright. The marks are decorative (aria-hidden); the figcaption carries the same
// numbers as text for screen readers.

export type Bar = { label: string; value: number; tip?: ReactNode };

// 1, 2, 2.5 or 5 × 10ⁿ at or above the value, so the axis has round steps.
export function niceMax(value: number) {
  if (value <= 5) return 5;
  const p = 10 ** Math.floor(Math.log10(value));
  return p * [1, 2, 2.5, 5, 10].find((m) => m * p >= value)!;
}
// 2 645 000 is "2.6M".
export const short = (n: number) => (n >= 1e9 ? `${Math.round(n / 1e8) / 10}B` : n >= 1e6 ? `${Math.round(n / 1e5) / 10}M` : n >= 1e3 ? `${Math.round(n / 100) / 10}k` : String(n));

const LIT = "border-brand-400 bg-[linear-gradient(#643cc4,#5633a8_25%,#40297b_50%,#2c1e4d_72%,#16131f)]";
const DIM = "border-[#806ac8] bg-[linear-gradient(#281d41,#211a37_22%,#1d182e_42%,#14121c)] group-hover/bar:brightness-150";

// `bare`: no day labels and no grid, the columns stand on the bottom edge of the card.
export function Bars({ bars, summary, tag, bare = false, className = "h-60" }: { bars: Bar[]; summary: string; tag?: string; bare?: boolean; className?: string }) {
  const top = Math.max(...bars.map((b) => b.value));
  const max = niceMax(top);
  const best = top > 0 ? bars.findIndex((b) => b.value === top) : -1;
  return (
    <figure>
      <div aria-hidden className={`grid grid-cols-[2.25rem_1fr] ${className}`}>
        <div className={`flex flex-col justify-between text-[11px] text-faint ${bare ? "" : "pb-6"}`}>
          {[1, 0.8, 0.6, 0.4, 0.2, 0].map((f) => (
            <span key={f} className="-translate-y-1/2 leading-none">
              {bare && f === 0 ? "" : short(max * f)}
            </span>
          ))}
        </div>
        <div className="group/bars relative flex gap-2">
          {!bare && (
            <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <span key={i} className="h-px bg-white/[0.04]" />
              ))}
            </div>
          )}
          {bars.map((bar, i) => {
            const lit = i === best;
            return (
              <div key={bar.label} className="group/bar relative flex min-w-0 flex-1 flex-col">
                <div className="relative flex flex-1 flex-col justify-end">
                  <div
                    className={`bar-grow border-t-2 ${lit ? LIT : DIM}`}
                    style={{ height: `${Math.max(1, (bar.value / max) * 100)}%`, animationDelay: `${0.1 + i * 0.06}s` }}
                  >
                    {lit && tag && <span className="mt-1.5 ml-1 inline-block max-w-[calc(100%-8px)] truncate rounded bg-white/15 px-1.5 py-0.5 text-[10px] leading-none text-white/80">{tag}</span>}
                  </div>
                </div>
                {!bare && <p className="mt-2 h-4 truncate text-center text-[11px] text-faint">{bar.label}</p>}
                {bar.tip && (
                  <div
                    className={`bar-tip pointer-events-none absolute top-0 z-10 transition-opacity duration-150 group-hover/bar:opacity-100 ${i < bars.length / 2 ? "left-full" : "right-full"} ${
                      lit ? "group-hover/bars:opacity-0" : "opacity-0"
                    }`}
                  >
                    <span className={`absolute -top-2 h-52 border-l-2 border-dashed border-[#613fba] ${i < bars.length / 2 ? "left-0" : "right-0"}`} />
                    <div className="card-inner relative m-1 w-max min-w-36 p-2.5 text-xs text-soft">{bar.tip}</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

// Money by day without an axis: the peaks carry their sums (never two side by side, so these cannot meet) and
// a day without any is a stub.
export function DayBars({ bars, summary }: { bars: Bar[]; summary: string }) {
  const values = bars.map((b) => b.value);
  const top = Math.max(...values);
  return (
    <figure>
      <div aria-hidden className="flex h-46 gap-1 pt-5">
        {bars.map((bar, i) => {
          const peak = bar.value > (values[i - 1] ?? 0) && bar.value >= (values[i + 1] ?? 0);
          return (
            <div key={bar.label} className="group/bar relative flex min-w-0 flex-1 flex-col">
              <div className="flex flex-1 flex-col items-center justify-end">
                {peak && <span className="mb-1.5 shrink-0 text-[11px] leading-none font-medium whitespace-nowrap text-soft tabular-nums">{short(bar.value)}</span>}
                <div
                  className={bar.value > 0 ? `bar-grow w-full max-w-7 shrink-0 rounded-t-[3px] border-t-2 ${i === values.indexOf(top) ? LIT : DIM}` : "h-1.5 w-full max-w-7 rounded-t-full bg-white/10"}
                  style={bar.value > 0 ? { height: `${Math.max(5, (bar.value / top) * 100)}%` } : undefined}
                />
              </div>
              <p className={`mt-2 text-center text-[11px] leading-none tabular-nums ${bar.value > 0 ? "font-semibold text-white" : "text-faint"}`}>{bar.label}</p>
              {bar.tip && <div className={`card-inner pointer-events-none absolute top-0 z-10 w-max p-2.5 text-xs opacity-0 transition-opacity duration-150 group-hover/bar:opacity-100 ${i < bars.length / 2 ? "left-full" : "right-full"}`}>{bar.tip}</div>}
            </div>
          );
        })}
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
