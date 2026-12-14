import Link from "next/link";
import { Ikat } from "./Ikat";
import { Logo } from "./Logo";

const cols = [
  { title: "Xaridorlarga", links: [["Katalog", "/catalog"], ["Chegirmalar", "/catalog?sale=1"], ["Sevimlilar", "/wishlist"], ["Savat", "/cart"]] },
  { title: "Hisob", links: [["Kabinet", "/account"], ["Buyurtmalarim", "/account/orders"], ["Kirish", "/login"], ["Ro'yxatdan o'tish", "/register"]] },
];

export function Footer() {
  return (
    <footer className="mt-24">
      <Ikat size="sm" className="relative h-2" still />
      <div className="bg-surface">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr_1.2fr]">
          <div className="space-y-4">
            <Logo />
            <p className="max-w-xs text-sm text-muted">Elektronikadan tortib atirgacha — O'zbekiston bo'ylab 1–3 kunda yetkazib beramiz.</p>
          </div>
          {cols.map((c) => (
            <div key={c.title}>
              <p className="eyebrow mb-4">{c.title}</p>
              <ul className="space-y-2.5 text-sm">
                {c.links.map(([label, href]) => (
                  <li key={href}><Link href={href} className="hover:text-cobalt">{label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <p className="eyebrow mb-4">Aloqa</p>
            <ul className="space-y-2.5 text-sm">
              <li className="font-mono tabular">+998 71 200 00 00</li>
              <li>Har kuni 9:00 – 21:00</li>
              <li>Toshkent, Amir Temur ko'chasi 1</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line">
          <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-muted sm:px-6">© 2026 Bozor. Demo do'kon: to'lovlar simulyatsiya qilinadi.</p>
        </div>
      </div>
    </footer>
  );
}
