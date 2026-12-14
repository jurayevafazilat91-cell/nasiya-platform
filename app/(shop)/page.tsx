import Image from "next/image";
import Link from "next/link";
import { Truck, ShieldCheck, RotateCcw, CreditCard } from "lucide-react";
import { getCategories, getDeals, getFeatured, getNewest } from "@/lib/queries";
import { Hero } from "@/components/Hero";
import { Section } from "@/components/Section";
import { ProductGrid } from "@/components/ProductGrid";
import { Stagger } from "@/components/Reveal";
import { Countdown } from "@/components/Countdown";

const perks = [
  { icon: Truck, title: "1–3 kunda yetkazish", text: "500 000 so'mdan bepul" },
  { icon: CreditCard, title: "Karta yoki naqd", text: "Qabul qilganda to'lash mumkin" },
  { icon: RotateCcw, title: "14 kun qaytarish", text: "Sababini so'ramaymiz" },
  { icon: ShieldCheck, title: "Rasmiy kafolat", text: "Har bir elektronikaga" },
];

export default async function Home() {
  const [featured, categories, deals, newest] = await Promise.all([getFeatured(), getCategories(), getDeals(4), getNewest(8)]);
  return (
    <>
      <Hero products={featured.map((p) => ({ slug: p.slug, name: p.name, image: p.images[0], price: p.price }))} />

      <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {perks.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex items-center gap-3 rounded-2xl bg-surface p-4">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-cobalt-soft text-cobalt"><Icon className="size-5" /></div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{title}</p>
                <p className="truncate text-xs text-muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <Section eyebrow="Rastalar" title="Kategoriyalar" href="/catalog">
        <Stagger className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {categories.map((c) => (
            <Link key={c.slug} href={`/catalog?category=${c.slug}`} className="group block">
              <div className="relative aspect-square overflow-hidden rounded-3xl bg-surface-2">
                <Image src={c.image} alt="" fill sizes="(min-width: 1024px) 14vw, 45vw" className="object-cover transition-transform duration-700 ease-[var(--ease-out-quint)] group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute inset-x-3 bottom-3 text-white">
                  <p className="font-display text-sm font-semibold">{c.name}</p>
                  <p className="font-mono text-[11px] text-white/75">{c.count} ta mahsulot</p>
                </div>
              </div>
            </Link>
          ))}
        </Stagger>
      </Section>

      <Section eyebrow="Kun taklifi" title="Eng katta chegirmalar" href="/catalog?sale=1">
        <div className="mb-8 flex flex-wrap items-center gap-4 rounded-3xl bg-saffron/15 p-5">
          <p className="font-medium">Yarmarka narxlari tugashiga:</p>
          <Countdown to="2026-12-31T23:59:59+05:00" />
        </div>
        <ProductGrid products={deals} />
      </Section>

      <Section eyebrow="Tanlov" title="Ko'p sotilayotganlar" href="/catalog?sort=popular">
        <ProductGrid products={featured} />
      </Section>

      <Section eyebrow="Yangi kelgan" title="Rastaga endi qo'yildi" href="/catalog?sort=new">
        <ProductGrid products={newest} />
      </Section>
    </>
  );
}
