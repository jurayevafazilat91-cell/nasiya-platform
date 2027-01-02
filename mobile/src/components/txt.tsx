import type { ColorValue, TextProps } from "react-native";
import { StyleSheet, Text } from "react-native";
import { formatUzs } from "@/lib/money";
import { color } from "~/lib/theme";

type Props = TextProps & { v?: keyof typeof styles; c?: ColorValue };

export function Txt({ v = "body", c = color.text, style, ...props }: Props) {
  return <Text {...props} style={[styles[v], { color: c }, style]} />;
}

// Whole soʻm, grouped as on the site, with digits of one width so that sums stand under each other.
export function Sum({ value, v = "strong", c, style, ...props }: Props & { value: bigint }) {
  return (
    <Txt v={v} c={c} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[{ fontVariant: ["tabular-nums"] }, style]} {...props}>
      {formatUzs(value)}
      <Text style={{ fontSize: styles[v].fontSize * 0.58, fontWeight: "500", color: color.faint, letterSpacing: 0 }}> UZS</Text>
    </Txt>
  );
}

const styles = StyleSheet.create({
  hero: { fontSize: 42, fontWeight: "700", letterSpacing: -1.4 },
  title: { fontSize: 28, fontWeight: "700", letterSpacing: -0.6 },
  figure: { fontSize: 21, fontWeight: "600", letterSpacing: -0.4 },
  heading: { fontSize: 19, fontWeight: "600", letterSpacing: -0.3 },
  strong: { fontSize: 16, fontWeight: "600", letterSpacing: -0.1 },
  body: { fontSize: 16, lineHeight: 22 },
  sub: { fontSize: 14, lineHeight: 19 },
  small: { fontSize: 12.5, lineHeight: 17, fontWeight: "500" },
});
