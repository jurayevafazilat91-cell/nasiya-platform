import { type ReactNode, useState } from "react";
import { Pressable } from "react-native";
import { useTranslations } from "use-intl";
import { calendarRows, DUE_STATES, type DueState } from "@/lib/dashboard";
import { Chips } from "~/components/chips";
import { DueRow } from "~/components/due-row";
import { Txt } from "~/components/txt";
import { Card, Rows } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { color, due } from "~/lib/theme";

const STEP = 8;

// Who has to pay in the days of the calendar that begin on `first`, by state.
export function DueList({ agreements, first, today, empty }: { agreements: Answer<"calendar">["agreements"]; first: string; today: string; empty: ReactNode }) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  const names: Record<DueState, string> = { overdue: status("overdue"), due: status("due"), upcoming: status("upcoming"), paid: status("paid") };
  const rows = calendarRows(agreements, first, today);
  const count = (state: DueState) => rows.filter((r) => r.main.state === state).length;
  const states = DUE_STATES.filter(count);
  const [picked, setPicked] = useState<DueState>("overdue");
  const [limit, setLimit] = useState(STEP);
  const chosen = states.includes(picked) ? picked : states[0];
  const list = rows.filter((r) => r.main.state === chosen);

  if (!chosen) return <Card>{empty}</Card>;
  return (
    <>
      <Chips
        items={states.map((key) => ({ key, label: names[key], count: count(key), dot: key === "paid" ? color.up : due[key].mark }))}
        chosen={chosen}
        onChoose={(key) => {
          setPicked(key);
          setLimit(STEP);
        }}
      />
      <Rows>
        {list.slice(0, limit).map((row) => (
          <DueRow key={row.id} row={row} today={today} />
        ))}
        {list.length > limit && (
          <Pressable key="more" accessibilityRole="button" onPress={() => setLimit(limit + 25)} style={{ alignItems: "center", padding: 15 }}>
            <Txt v="sub" c={color.brandPale} style={{ fontWeight: "600" }}>
              {t("more", { count: list.length - limit })}
            </Txt>
          </Pressable>
        )}
      </Rows>
    </>
  );
}
