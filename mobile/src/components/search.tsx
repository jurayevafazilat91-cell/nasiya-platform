import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "~/components/icon";
import { color } from "~/lib/theme";

// A search field inside a page; the lists of the tabs have the phone's own one in the header.
export function Search({ label, placeholder, value, onChange, autoFocus }: { label: string; placeholder: string; value: string; onChange: (text: string) => void; autoFocus?: boolean }) {
  const t = useTranslations("overview");
  return (
    <View style={styles.box}>
      <Icon name="search" size={19} c={color.faint} />
      <TextInput accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={color.faint} selectionColor={color.brandSoft} keyboardAppearance="dark" value={value} onChangeText={onChange} autoFocus={autoFocus} autoCapitalize="none" autoCorrect={false} autoComplete="off" returnKeyType="search" maxLength={100} style={styles.input} />
      {value !== "" && (
        <Pressable accessibilityRole="button" accessibilityLabel={t("payClose")} hitSlop={12} onPress={() => onChange("")}>
          <Icon name="close" size={16} c={color.dim} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: 11, minHeight: 52, paddingHorizontal: 16, borderRadius: 16, borderCurve: "continuous", backgroundColor: color.raised },
  input: { flex: 1, minHeight: 52, fontSize: 17, color: color.text, outlineWidth: 0 },
});
