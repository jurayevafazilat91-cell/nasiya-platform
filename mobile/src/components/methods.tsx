import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon, type IconName } from "~/components/icon";
import { Txt } from "~/components/txt";
import { Press, tap } from "~/components/ui";
import { color } from "~/lib/theme";

const ICONS = { cash: "cash", card: "card", transfer: "transfer", credit: "wallet" } as const satisfies Record<string, IconName>;
export type Method = keyof typeof ICONS;
export const AT_TILL = ["cash", "card", "transfer"] as const;

// How the money is given.
export function Methods<M extends Method>({ label, items, chosen, onChoose }: { label: string; items: readonly M[]; chosen: M; onChoose: (method: M) => void }) {
  const c = useTranslations("common");
  return (
    <View style={{ gap: 10 }}>
      <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
        {label}
      </Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {items.map((key) => {
          const on = key === chosen;
          return (
            <Press
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => {
                tap();
                onChoose(key);
              }}
              style={[styles.method, on && styles.on]}
            >
              <Icon name={ICONS[key]} size={20} c={on ? color.brandPale : color.faint} />
              <Txt v="sub" c={on ? color.text : color.soft} numberOfLines={1} style={{ flex: 1, fontWeight: "600" }}>
                {c(`methods.${key as Method}`)}
              </Txt>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  method: { width: "48%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, borderRadius: 16, borderCurve: "continuous", backgroundColor: color.card, paddingHorizontal: 15, borderWidth: 1.5, borderColor: "transparent" },
  on: { borderColor: color.brandSoft, backgroundColor: "#6d40d22e" },
});
