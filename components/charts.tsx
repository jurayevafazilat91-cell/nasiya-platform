// Charts drawn with plain elements and CSS entrances (no hydration wait). The visible marks
// are decorative (aria-hidden); the figcaption carries the same numbers as text for screen readers.

const BAR_STYLES = ["bg-ink-950", "bg-rose-500", "stripes animate-stripes", "bg-brand-500"];

export function BarChart({ bars, summary }: { bars: { label: string; value: number }[]; summary: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <figure>
      <div aria-hidden className="flex h-52 items-stretch gap-2">
        {bars.map((bar, i) => (
          <div key={bar.label} className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-1 flex-col justify-end">
              <p className="reveal mb-2 text-sm font-bold tabular-nums" style={{ animationDelay: `${0.35 + i * 0.08}s`, animationDuration: "0.3s" }}>
                {bar.value}
              </p>
              <div
                className={`bar-grow rounded-t-2xl rounded-b-md ${BAR_STYLES[i % BAR_STYLES.length]}`}
                style={{ height: bar.value === 0 ? "4%" : `${12 + (bar.value / max) * 70}%`, animationDelay: `${0.1 + i * 0.08}s` }}
              />
            </div>
            <p className="mt-2 truncate text-xs text-slate-500">{bar.label}</p>
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}

const BUBBLE_STYLES = ["bg-ink-950 text-white", "bg-brand-500 text-white", "bg-brand-100 text-ink-950"];
const BUBBLE_PLACES: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [40, 42],
    [66, 64],
  ],
  3: [
    [55, 35],
    [30, 65],
    [76, 70],
  ],
};

// Up to three overlapping circles sized by share, as in the reference's "Top category".
export function BubbleChart({ items, summary }: { items: { label: string; percent: number }[]; summary: string }) {
  const shown = items.slice(0, 3);
  const places = BUBBLE_PLACES[shown.length] ?? [];
  return (
    <figure>
      <div aria-hidden className="relative mx-auto aspect-square w-full max-w-[300px]">
        {shown.map((it, i) => {
          const size = 20 + 45 * Math.sqrt(it.percent / 100);
          const [x, y] = places[i];
          return (
            <div
              key={it.label}
              className={`bubble-pop absolute grid place-items-center rounded-full text-center transition-[scale] duration-200 ease-(--ease-out) hover:scale-[1.04] ${BUBBLE_STYLES[i]}`}
              style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, height: `${size}%`, translate: "-50% -50%", animationDelay: `${0.15 + i * 0.12}s` }}
            >
              <span className="flex max-w-[80%] flex-col items-center">
                <span className="text-xl font-extrabold leading-none sm:text-2xl">{it.percent}%</span>
                <span className="mt-1 max-w-full truncate text-[11px] opacity-80">{it.label}</span>
              </span>
            </div>
          );
        })}
      </div>
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
