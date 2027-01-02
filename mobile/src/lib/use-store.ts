import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "use-intl";
import { type Ask, ask, Refused, type StoreOp } from "~/lib/api";

export const useStore = <K extends StoreOp>(op: K, input: Ask<K>) => useQuery({ queryKey: [op, input], queryFn: () => ask(op, input) });

// A change touches sums on several screens, so all of them are asked again.
export function useAct<K extends StoreOp>(op: K) {
  const client = useQueryClient();
  return useMutation({ mutationFn: (input: Ask<K>) => ask(op, input), onSuccess: () => client.invalidateQueries() });
}

// What to tell the seller. A field's own fault is shown under the field (fieldError).
export function useErrorText() {
  const t = useTranslations("errors");
  const text = (code: string) => t((t.has(code as never) ? code : "noAnswer") as "noAnswer");
  return {
    error: (e: unknown) => (e ? text(e instanceof Refused ? e.code : "noAnswer") : null),
    formError: (e: unknown) => (e && !(e instanceof Refused && e.code === "fields") ? text(e instanceof Refused ? e.code : "noAnswer") : null),
    fieldError: (e: unknown, field: string) => (e instanceof Refused && e.fields[field] ? text(e.fields[field]) : null),
  };
}
