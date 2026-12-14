"use client";
import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import { useModal } from "./useModal";

export function MobileMenu({ categories }: { categories: { slug: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const dialog = useModal(open, () => setOpen(false));
  return (
    <>
      <button className="icon-btn xl:hidden" onClick={() => setOpen(true)} aria-label="Menyu" aria-expanded={open}>
        <Menu className="size-5" />
      </button>
      <AnimatePresence>
        {open && (
          <div ref={dialog} className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Menyu">
            <motion.div className="absolute inset-0 bg-[#0b0e1a]/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.nav
              className="absolute inset-y-0 left-0 w-80 max-w-[85vw] bg-surface p-6"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
            >
              <div className="mb-8 flex items-center justify-between">
                <Logo />
                <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Yopish"><X className="size-5" /></button>
              </div>
              <ul className="space-y-1" onClick={() => setOpen(false)}>
                {[{ slug: "", name: "Barcha mahsulotlar" }, ...categories].map((c, i) => (
                  <motion.li key={c.slug} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 + i * 0.03 }}>
                    <Link href={c.slug ? `/catalog?category=${c.slug}` : "/catalog"} className="block rounded-xl px-3 py-3 font-medium hover:bg-surface-2">
                      {c.name}
                    </Link>
                  </motion.li>
                ))}
                <li className="pt-4"><Link href="/wishlist" className="block rounded-xl px-3 py-3 hover:bg-surface-2">Sevimlilar</Link></li>
                <li><Link href="/account" className="block rounded-xl px-3 py-3 hover:bg-surface-2">Kabinet</Link></li>
              </ul>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
