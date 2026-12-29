"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Form, Submit } from "@/components/form";
import { searchCustomersAction } from "../../pos/actions";
import { mergeCustomerAction } from "../actions";

type Person = { id: string; fullName: string; phone: string };

// The seller finds the main profile by name or phone and sees it before the merge, which cannot be undone.
export function MergeForm({ slug, id }: { slug: string; id: string }) {
  const t = useTranslations("customers");
  const errors = useTranslations("errors");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; people: Person[] | null }>({ q: "", people: [] }); // null: no answer
  const [into, setInto] = useState<Person | null>(null);
  const query = q.trim();

  useEffect(() => {
    if (query.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const people = await searchCustomersAction(slug, query).then((r) => r.items.filter((p) => p.id !== id), () => null);
      if (!stale) setFound({ q: query, people });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, slug, id]);

  if (into)
    return (
      <Form action={mergeCustomerAction.bind(null, slug, id)}>
        <input type="hidden" name="intoId" value={into.id} />
        <div className="flex items-center justify-between gap-2 rounded-xl bg-brand-500/15 px-3 py-2 text-sm">
          <span className="min-w-0">
            <span className="block text-xs text-dim">{t("mergeInto")}</span>
            <span className="block font-medium break-words">{into.fullName}</span>
            <span className="font-mono text-xs text-dim">{into.phone}</span>
          </span>
          <button type="button" autoFocus onClick={() => setInto(null)} aria-label={t("mergeChange")} className="press grid size-10 shrink-0 place-items-center rounded-lg hover:bg-white/10">
            <X aria-hidden className="size-4" />
          </button>
        </div>
        <Submit compact>{t("mergeSubmit")}</Submit>
      </Form>
    );
  return (
    <div>
      <label className="block text-sm font-medium text-soft">
        {t("mergeInto")}
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("mergeSearch")} autoComplete="off" className="field mt-1.5" />
      </label>
      {query.length >= 2 && found.q === query && (
        <div role="status">
          {!found.people ? (
            <p className="mt-2 text-sm text-down">{errors("noAnswer")}</p>
          ) : found.people.length === 0 ? (
            <p className="mt-2 text-sm text-dim">{t("mergeNobody")}</p>
          ) : (
            <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
              {found.people.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setInto(p)} className="flex w-full flex-wrap items-center justify-between gap-x-2 px-3 py-2.5 text-left text-sm hover:bg-inset">
                    <span className="min-w-0 font-medium break-words">{p.fullName}</span>
                    <span className="font-mono text-xs text-dim">{p.phone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
