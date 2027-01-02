import { FlatList, StyleSheet, View } from "react-native";
import { addDays, daysBetween, formatDate, formatNamed } from "@/lib/dates";
import { Txt } from "~/components/txt";
import { Press, tap } from "~/components/ui";
import { useSession } from "~/lib/session";
import { color, gap } from "~/lib/theme";

const WIDTH = 66;
const SPACE = 8;

// One day out of `from`…`to`, in a row that is pulled along.
export function DayStrip({ label, from, to, chosen, onChoose }: { label: string; from: string; to: string; chosen: string; onChoose: (day: string) => void }) {
  const { locale } = useSession();
  const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => addDays(from, i));
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 }}>
        <Txt v="small" c={color.dim}>
          {label}
        </Txt>
        <Txt v="small" c={color.brandPale} style={{ fontVariant: ["tabular-nums"] }}>
          {formatDate(chosen)}
        </Txt>
      </View>
      <FlatList
        horizontal
        accessibilityRole="radiogroup"
        data={days}
        extraData={`${chosen}${locale}`}
        keyExtractor={(day) => day}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialScrollIndex={Math.max(0, days.indexOf(chosen) - 1)}
        getItemLayout={(_, index) => ({ index, length: WIDTH + SPACE, offset: (WIDTH + SPACE) * index })}
        style={{ marginHorizontal: -gap.screen }}
        contentContainerStyle={{ paddingHorizontal: gap.screen }}
        renderItem={({ item: day }) => {
          const on = day === chosen;
          return (
            <Press
              accessibilityRole="radio"
              accessibilityLabel={formatDate(day)}
              accessibilityState={{ checked: on }}
              onPress={() => {
                tap();
                onChoose(day);
              }}
              style={[styles.day, on && styles.on]}
            >
              <Txt v="small" c={on ? color.brandPale : color.faint}>
                {formatNamed(day, "short", locale)}
              </Txt>
              <Txt v="heading" style={{ fontVariant: ["tabular-nums"] }}>
                {Number(day.slice(8))}
              </Txt>
              <Txt v="small" c={on ? color.brandPale : color.dim} numberOfLines={1} style={{ fontSize: 11 }}>
                {formatNamed(day, "month", locale)}
              </Txt>
            </Press>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  day: { width: WIDTH, marginRight: SPACE, alignItems: "center", gap: 1, paddingVertical: 10, borderRadius: 16, borderCurve: "continuous", backgroundColor: color.card, borderWidth: 1.5, borderColor: "transparent" },
  on: { borderColor: color.brandSoft, backgroundColor: "#6d40d22e" },
});
