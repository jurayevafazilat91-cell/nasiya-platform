import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2" aria-label="Bozor — bosh sahifa">
      <svg viewBox="0 0 24 24" className="size-7 transition-transform duration-500 ease-[var(--ease-spring)] group-hover:rotate-90" aria-hidden>
        <polygon className="fill-cobalt" points="12,1 23,12 12,23 1,12" />
        <polygon className="fill-surface" points="12,5.5 18.5,12 12,18.5 5.5,12" />
        <polygon className="fill-saffron" points="12,8.5 15.5,12 12,15.5 8.5,12" />
      </svg>
      <span className="font-display text-xl font-semibold tracking-tight">bozor</span>
    </Link>
  );
}
