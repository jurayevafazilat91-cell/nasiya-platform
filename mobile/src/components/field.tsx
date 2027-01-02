import { type Ref, useState } from "react";
import { Pressable, StyleSheet, TextInput, type TextInputInstance, type TextInputProps, View } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "~/components/icon";
import { Txt } from "~/components/txt";
import { color } from "~/lib/theme";

type Props = TextInputProps & { label: string; hint?: string; error?: string | null; ref?: Ref<TextInputInstance> };

export function Field({ label, hint, error, style, secureTextEntry, ref, ...props }: Props) {
  const t = useTranslations("common");
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
        {label}
      </Txt>
      <View style={[styles.box, focused && { borderColor: color.brandSoft }, !!error && { borderColor: color.down }]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={color.faint}
          selectionColor={color.brandSoft}
          keyboardAppearance="dark"
          {...props}
          secureTextEntry={secureTextEntry && !seen}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, props.multiline && { minHeight: 84, paddingTop: 14, textAlignVertical: "top" }, style]}
        />
        {secureTextEntry && (
          // Seen only while it is held down, as on the site (D-053).
          <Pressable accessibilityRole="button" accessibilityLabel={t("holdToSee")} hitSlop={10} onPressIn={() => setSeen(true)} onPressOut={() => setSeen(false)} style={{ paddingRight: 16 }}>
            <Icon name="eye" size={19} c={seen ? color.brandPale : color.faint} />
          </Pressable>
        )}
      </View>
      {(error || hint) && (
        <Txt v="small" role={error ? "alert" : undefined} c={error ? color.down : color.faint} style={{ paddingHorizontal: 4 }}>
          {error || hint}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", backgroundColor: color.card, borderRadius: 16, borderCurve: "continuous", borderWidth: 1, borderColor: color.line },
  input: { flex: 1, minHeight: 52, paddingHorizontal: 16, fontSize: 17, color: color.text, outlineWidth: 0 },
});
