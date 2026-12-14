import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "./Reveal";

export function Section({ eyebrow, title, href, children }: { eyebrow?: string; title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="mx-auto mt-20 max-w-7xl px-4 sm:px-6">
      <Reveal className="mb-8 flex items-end justify-between gap-4">
        <div>
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
        </div>
        {href && (
          <Link href={href} className="group flex shrink-0 items-center gap-1 text-sm font-medium text-cobalt">
            Hammasi <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        )}
      </Reveal>
      {children}
    </section>
  );
}
