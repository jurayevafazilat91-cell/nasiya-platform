import { useState } from "react";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { addDays, businessDate, fitPeriod } from "@/lib/dates";
import { Chips } from "~/components/chips";
import { DateField } from "~/components/date-field";
import { Rows } from "~/components/ui";

type Span = { from: string; to: string };
const DAYS = { d1: 1, d7: 7, d30: 30, d90: 90 } as const;
type Choice = keyof typeof DAYS | "own";

// Which days a list or a report covers; the last thirty at first.
export function usePeriod() {
  const [choice, setChoice] = useState<Choice>("d30");
  const today = businessDate();
  const last = (key: keyof typeof DAYS) => ({ from: addDays(today, 1 - DAYS[key]), to: today });
  const [own, setOwn] = useState<Span>(() => last("d30"));
  const span = choice === "own" ? own : last(choice);
  return { ...span, choice, choose: (next: Choice) => {
    if (next === "own") setOwn(span);
    setChoice(next);
  }, setOwn };
}

export function Period({ period: p }: { period: ReturnType<typeof usePeriod> }) {
  const t = useTranslations("reports");
  const status = useTranslations("agreements.itemStatus");
  const c = useTranslations("common");
  const m = useTranslations("mobile");
  const today = businessDate();
  const items = [
    ...(Object.keys(DAYS) as (keyof typeof DAYS)[]).map((key) => ({ key: key as Choice, label: DAYS[key] === 1 ? status("due") : t("days", { count: DAYS[key] }) })),
    { key: "own" as const, label: m("ownPeriod") },
  ];
  return (
    <View style={{ gap: 12 }}>
      <Chips items={items} chosen={p.choice} onChoose={p.choose} />
      {p.choice === "own" && (
        <Rows>
          <DateField label={c("from")} value={p.from} max={today} onChange={(day) => p.setOwn(fitPeriod(day, p.to, "from"))} />
          <DateField label={c("to")} value={p.to} max={today} onChange={(day) => p.setOwn(fitPeriod(p.from, day, "to"))} />
        </Rows>
      )}
    </View>
  );
}
