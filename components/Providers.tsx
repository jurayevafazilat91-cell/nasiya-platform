"use client";
import { useEffect } from "react";
import { Toaster } from "sonner";
import { useCart } from "@/store/cart";
import { useWishlist } from "@/store/wishlist";
import { IkatDefs } from "./Ikat";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    useCart.persist.rehydrate();
    useWishlist.persist.rehydrate();
  }, []);
  return (
    <>
      <IkatDefs />
      {children}
      <Toaster
        position="top-center"
        toastOptions={{
          style: { background: "var(--surface)", color: "var(--ink)", border: "1px solid var(--line)", fontFamily: "var(--font-onest)" },
        }}
      />
    </>
  );
}
