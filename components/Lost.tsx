import Link from "next/link";
import { Ikat } from "./Ikat";

/** Shared "nothing here" / "something broke" panel with the ikat backdrop. */
export function Lost({ code, title, text, children }: { code: string; title: string; text: string; children?: React.ReactNode }) {
  return (
    <section className="mx-auto grid max-w-6xl place-items-center px-4 py-20">
      <div className="relative w-full max-w-2xl overflow-hidden rounded-[2rem] bg-cobalt px-6 py-16 text-center text-on-cobalt sm:px-12">
        <Ikat className="absolute inset-0 opacity-20 [mask-image:radial-gradient(closest-side,transparent_35%,black)]" />
        <div className="relative">
          <p className="font-display text-[clamp(5rem,18vw,9rem)] font-bold leading-none tracking-tight">{code}</p>
          <h1 className="mt-4 font-display text-2xl font-semibold sm:text-3xl">{title}</h1>
          <p className="mx-auto mt-3 max-w-md text-on-cobalt/80">{text}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {children ?? (
              <>
                <Link href="/" className="btn bg-on-cobalt text-cobalt hover:opacity-90">Bosh sahifa</Link>
                <Link href="/catalog" className="btn border border-on-cobalt/40 text-on-cobalt hover:bg-on-cobalt/10">Katalogni ochish</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
