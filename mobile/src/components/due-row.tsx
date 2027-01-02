import { router } from "expo-router";
import { View } from "react-native";
import Swipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { useTranslations } from "use-intl";
import type { calendarRows, DueState } from "@/lib/dashboard";
import { addDays, daysBetween, formatDate } from "@/lib/dates";
import { Icon, type IconName } from "~/components/icon";
import { Sum, Txt } from "~/components/txt";
import { Mark, Press, Row, tap } from "~/components/ui";
import type { Answer } from "~/lib/api";
import { call } from "~/lib/contact";
import { color, due, tone } from "~/lib/theme";

export type Due = ReturnType<typeof calendarRows<Answer<"today">["due"][number]>>[number];

// "17 kun kech", "Bugun", "ertaga", "3 kun qoldi", "Toʻlandi: 18.12" (due-state.tsx of the site).
export function useStateLabel(today: string) {
  const t = useTranslations("overview");
  const status = useTranslations("agreements.itemStatus");
  return ({ state, dueDate, paidOn }: { state: DueState; dueDate: string; paidOn: string | null }) => {
    if (paidOn) return t("paidOn", { date: formatDate(paidOn).slice(0, 5) });
    if (state === "due") return status("due");
    if (state === "overdue") return t("late", { days: daysBetween(dueDate, today) });
    return dueDate === addDays(today, 1) ? t("tomorrow") : t("inDays", { days: daysBetween(today, dueDate) });
  };
}

// Who has to pay. Swiped to the left it offers the two things done most: take the money or call.
export function DueRow({ row, today }: { row: Due; today: string }) {
  const t = useTranslations("overview");
  const label = useStateLabel(today);
  const { state, amount } = row.main;
  const actions = [
    ...(state === "paid" ? [] : [{ icon: "cash" as const, label: t("takePayment"), fill: color.brand, run: () => router.push({ pathname: "/pay/[id]", params: { id: row.id } }) }]),
    { icon: "phone" as const, label: t("call"), fill: "#247a5d", run: () => call(row.phone) },
  ];
  return (
    <Swipeable
      friction={1.6}
      overshootRight={false}
      onSwipeableWillOpen={tap}
      renderRightActions={(_progress, _drag, swipe) => (
        <View style={{ flexDirection: "row" }}>
          {actions.map((a) => (
            <Side
              key={a.icon}
              {...a}
              onPress={() => {
                swipe.close();
                a.run();
              }}
            />
          ))}
        </View>
      )}
    >
      <View style={{ backgroundColor: color.card }}>
        <Row
          onPress={() => router.push({ pathname: "/agreement/[id]", params: { id: row.id } })}
          mark={<Mark name={row.customerName} state={state} />}
          title={row.customerName}
          lead={row.product}
          value={<Sum value={amount} c={state === "paid" ? color.dim : color.text} />}
          note={
            <Txt v="small" c={tone[due[state].tone].text}>
              {label(row.main)}
            </Txt>
          }
        />
      </View>
    </Swipeable>
  );
}

const Side = ({ icon, label, fill, onPress }: { icon: IconName; label: string; fill: string; onPress: () => void }) => (
  <Press accessibilityLabel={label} onPress={onPress} style={{ width: 72, alignItems: "center", justifyContent: "center", backgroundColor: fill }}>
    <Icon name={icon} size={22} />
  </Press>
);
