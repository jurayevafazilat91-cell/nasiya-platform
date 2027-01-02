import { Pressable, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "~/components/icon";
import { Txt } from "~/components/txt";
import { tap } from "~/components/ui";
import { color } from "~/lib/theme";

export function Stepper({ label, value, min = 1, max, onChange }: { label: string; value: number; min?: number; max: number; onChange: (value: number) => void }) {
  const m = useTranslations("mobile");
  const step = (by: 1 | -1) => {
    const next = value + by;
    const off = next < min || next > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${by > 0 ? m("more") : m("less")}`}
        disabled={off}
        hitSlop={4}
        onPress={() => {
          tap();
          onChange(next);
        }}
        style={({ pressed }) => [styles.button, pressed && { backgroundColor: "#3a3745" }, off && { opacity: 0.35 }]}
      >
        <Icon name={by > 0 ? "add" : "minus"} size={17} />
      </Pressable>
    );
  };
  return (
    <View style={styles.box}>
      {step(-1)}
      <Txt v="strong" accessibilityLabel={`${label}: ${value}`} style={{ minWidth: 34, textAlign: "center", fontVariant: ["tabular-nums"] }}>
        {value}
      </Txt>
      {step(1)}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", padding: 4, borderRadius: 14, borderCurve: "continuous", backgroundColor: color.raised },
  button: { width: 40, height: 40, borderRadius: 11, borderCurve: "continuous", alignItems: "center", justifyContent: "center" },
});
