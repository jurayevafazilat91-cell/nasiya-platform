import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Txt } from "~/components/txt";
import { tap } from "~/components/ui";
import { color, gap } from "~/lib/theme";

type Chip<K> = { key: K; label: string; count?: number; dot?: string };

// A row of choices that runs off the edge of the screen.
export function Chips<K extends string>({ items, chosen, onChoose }: { items: Chip<K>[]; chosen: K; onChoose: (key: K) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gap.screen }} contentContainerStyle={{ paddingHorizontal: gap.screen, gap: 8 }}>
      {items.map(({ key, label, count, dot }) => {
        const on = key === chosen;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            hitSlop={4}
            onPress={() => {
              tap();
              onChoose(key);
            }}
            style={[styles.chip, on && { backgroundColor: color.text }]}
          >
            {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
            <Txt v="sub" c={on ? color.bg : color.soft} style={{ fontWeight: "600" }}>
              {label}
            </Txt>
            {count !== undefined && (
              <Txt v="sub" c={on ? "#56535f" : color.faint} style={{ fontVariant: ["tabular-nums"] }}>
                {count}
              </Txt>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 7, height: 38, paddingHorizontal: 15, borderRadius: 19, backgroundColor: color.raised },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
