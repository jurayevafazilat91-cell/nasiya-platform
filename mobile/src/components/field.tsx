import { type ReactNode, type Ref, useState } from "react";
import { Pressable, StyleSheet, TextInput, type TextInputInstance, type TextInputProps, View, type ViewProps } from "react-native";
import { useTranslations } from "use-intl";
import { Icon } from "~/components/icon";
import { Txt } from "~/components/txt";
import { formatUzs, parseUzs } from "@/lib/money";
import { color } from "~/lib/theme";

type Props = TextInputProps & { label: string; hint?: string; error?: string | boolean | null; unit?: string; last?: ReactNode; bare?: boolean; ref?: Ref<TextInputInstance> };

// `error`: true only marks the field, when the words stand elsewhere.
export function Field({ label, hint, error, unit, last, bare, style, secureTextEntry, ref, ...props }: Props) {
  const t = useTranslations("common");
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      {/* `bare`: the placeholder says it, and the label is for a screen reader. */}
      {!bare && (
        <Txt v="small" c={color.dim} style={{ paddingHorizontal: 4 }}>
          {label}
        </Txt>
      )}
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
        {unit && (
          <Txt v="small" aria-hidden c={color.faint} style={{ paddingRight: 15 }}>
            {unit}
          </Txt>
        )}
        {last}
        {secureTextEntry && (
          // Seen only while it is held down, as on the site (D-053).
          <Pressable accessibilityRole="button" accessibilityLabel={t("holdToSee")} hitSlop={10} onPressIn={() => setSeen(true)} onPressOut={() => setSeen(false)} style={{ paddingRight: 16 }}>
            <Icon name="eye" size={19} c={seen ? color.brandPale : color.faint} />
          </Pressable>
        )}
      </View>
      {(typeof error === "string" || hint) && (
        <Txt v="small" role={error ? "alert" : undefined} c={error ? color.down : color.faint} style={{ paddingHorizontal: 4 }}>
          {typeof error === "string" ? error : hint}
        </Txt>
      )}
    </View>
  );
}

// A sum: digits outside, grouped by thousands in the field.
export const SumField = ({ label, value, onChange, error, autoFocus, style }: { label: string; value: string; onChange: (digits: string) => void; error?: string | boolean | null; autoFocus?: boolean; style?: ViewProps["style"] }) => (
  <View style={style}>
    <Field label={label} unit="UZS" value={value && formatUzs(value)} onChangeText={(text) => onChange(parseUzs(text.replace(/\D/g, "").slice(0, 15))?.toString() ?? "")} error={error} autoFocus={autoFocus} placeholder="0" inputMode="numeric" keyboardType="number-pad" style={{ fontVariant: ["tabular-nums"] }} />
  </View>
);

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", backgroundColor: color.card, borderRadius: 16, borderCurve: "continuous", borderWidth: 1, borderColor: color.line },
  input: { flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 16, fontSize: 17, color: color.text, outlineWidth: 0 },
});
