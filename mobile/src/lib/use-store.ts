import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "use-intl";
import { useEffect, useState } from "react";
import { type Ask, ask, Refused, type StoreOp } from "~/lib/api";

export const useStore = <K extends StoreOp>(op: K, input: Ask<K>) => useQuery({ queryKey: [op, input], queryFn: () => ask(op, input) });

// What is being typed, once it has stopped changing: the site is not asked at every letter.
export function useSettled(typed: string) {
  const [settled, setSettled] = useState(typed);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(typed), 250);
    return () => clearTimeout(timer);
  }, [typed]);
  return settled;
}

// A change touches sums on several screens, so all of them are asked again.
export function useAct<K extends StoreOp>(op: K) {
  const client = useQueryClient();
  return useMutation({ mutationFn: (input: Ask<K>) => ask(op, input), onSuccess: () => client.invalidateQueries() });
}

// A question that is asked by a button and changes nothing that other screens show.
export const useAsk = <K extends StoreOp>(op: K) => useMutation({ mutationFn: (input: Ask<K>) => ask(op, input) });

// What to tell the seller. A field's own fault is shown under the field (fieldError). `keyed`: the request carries an
// idempotency key, and only then may the "offline" text promise that nothing is written twice.
export function useErrorText(keyed = false) {
  const t = useTranslations("errors");
  const text = (code: string) => t((t.has(code as never) && (keyed || code !== "offline") ? code : "noAnswer") as "noAnswer");
  return {
    error: (e: unknown) => (e ? text(e instanceof Refused ? e.code : "noAnswer") : null),
    formError: (e: unknown) => (e && !(e instanceof Refused && e.code === "fields") ? text(e instanceof Refused ? e.code : "noAnswer") : null),
    fieldError: (e: unknown, field: string) => (e instanceof Refused && e.fields[field] ? text(e.fields[field]) : null),
  };
}
