import * as Haptics from "expo-haptics";
import { type ReactNode, type Ref, useState } from "react";
import { useHeaderHeight } from "expo-router/react-navigation";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, type PressableProps, RefreshControl, ScrollView, type ScrollViewInstance, type ScrollViewProps, StyleSheet, Switch, View, type ViewProps } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { type DueState, initials } from "@/lib/dashboard";
import { Icon, type IconName } from "~/components/icon";
import { Txt } from "~/components/txt";
import { color, due, gap, type Tone, tone } from "~/lib/theme";
import { useErrorText } from "~/lib/use-store";

export const tap = () => {
  if (process.env.EXPO_OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
};
export const buzz = (kind: "Success" | "Error") => {
  if (process.env.EXPO_OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType[kind]);
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const SPRING = { mass: 0.4, damping: 18, stiffness: 320 };

// Gives way under the finger.
export function Press({ style, ...props }: PressableProps & { style?: ViewProps["style"] }) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      onPressIn={() => scale.set(withSpring(0.97, SPRING))}
      onPressOut={() => scale.set(withSpring(1, SPRING))}
      style={[style, animated, props.disabled && { opacity: 0.5 }]}
    />
  );
}

export function Button({ label, icon, kind = "main", busy = false, onPress, disabled }: { label: string; icon?: IconName; kind?: "main" | "quiet" | "danger"; busy?: boolean; onPress: () => void; disabled?: boolean }) {
  const c = kind === "danger" ? color.down : color.text;
  return (
    <Press
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: disabled || busy }}
      disabled={disabled || busy}
      onPress={() => {
        tap();
        onPress();
      }}
      style={[styles.button, { backgroundColor: kind === "main" ? color.brand : color.raised }, kind === "main" && styles.lit]}
    >
      {busy ? <ActivityIndicator color={c} /> : icon && <Icon name={icon} size={18} c={c} />}
      <Txt v="strong" c={c}>
        {label}
      </Txt>
    </Press>
  );
}

// A round button with its name below, in a row of a few.
export function Action({ icon, label, onPress, main = false, disabled }: { icon: IconName; label: string; onPress: () => void; main?: boolean; disabled?: boolean }) {
  return (
    <Press
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={styles.action}
    >
      <View style={[styles.actionMark, main && { backgroundColor: color.brand }]}>
        <Icon name={icon} size={21} c={main ? color.text : color.brandPale} />
      </View>
      <Txt v="small" c={color.soft} numberOfLines={1}>
        {label}
      </Txt>
    </Press>
  );
}

export const Card = ({ style, ...props }: ViewProps) => <View {...props} style={[styles.card, style]} />;

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.sectionHead}>
        <Txt v="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Txt>
        {aside}
      </View>
      {children}
    </View>
  );
}

// Rows in one card, with a hairline between them that starts under the text.
export function Rows({ children }: { children: ReactNode }) {
  const rows = [children].flat(2).filter(Boolean);
  return (
    <Card style={{ paddingHorizontal: 0, paddingVertical: 4, gap: 0, overflow: "hidden" }}>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 && <View style={styles.hairline} />}
          {row}
        </View>
      ))}
    </Card>
  );
}

export function Row({ mark, title, lead, value, note, onPress, last }: { mark?: ReactNode; title: ReactNode; lead?: ReactNode; value?: ReactNode; note?: ReactNode; onPress?: () => void; last?: ReactNode }) {
  const body = (
    <>
      {mark}
      <View style={{ flex: 1, gap: 2 }}>
        {typeof title === "string" ? (
          <Txt v="strong" numberOfLines={1}>
            {title}
          </Txt>
        ) : (
          title
        )}
        {typeof lead === "string" ? (
          <Txt v="sub" c={color.dim} numberOfLines={1}>
            {lead}
          </Txt>
        ) : (
          lead
        )}
      </View>
      {(value || note) && (
        <View style={{ alignItems: "flex-end", gap: 3, maxWidth: "52%" }}>
          {value}
          {note}
        </View>
      )}
      {last}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} android_ripple={{ color: color.raised }} style={({ pressed }) => [styles.row, pressed && process.env.EXPO_OS !== "android" && { backgroundColor: color.raised }]}>
      {body}
    </Pressable>
  );
}

// At the end of a row that opens a page.
export const chevron = <Icon name="chevron" size={14} c={color.faint} />;

export const ToggleRow = ({ label, ...toggle }: { label: string; on: boolean; onChange: (on: boolean) => void }) => <Row title={<Txt v="sub">{label}</Txt>} last={<Toggle label={label} {...toggle} />} />;

// The server sends no longer list (LIST_LIMIT in server/services/context.ts).
export function Limited({ rows }: { rows: number }) {
  const t = useTranslations("reports");
  return rows < 500 ? null : (
    <Txt v="small" c={color.faint} style={{ textAlign: "center", padding: 18 }}>
      {t("limited", { count: rows })}
    </Txt>
  );
}

export function Badge({ tone: name, children }: { tone: Tone; children: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: tone[name].fill }]}>
      <Txt v="small" c={tone[name].text} numberOfLines={1} style={{ fontWeight: "600" }}>
        {children}
      </Txt>
    </View>
  );
}

// The customer's initials, in the colour of the state; a tick once they have paid.
export function Mark({ name, state, size = 42 }: { name: string; state?: DueState; size?: number }) {
  const { mark, onMark } = state ? due[state] : { mark: "#6d40d238", onMark: color.brandPale };
  return (
    <View aria-hidden style={[styles.mark, { width: size, height: size, borderRadius: size / 2, backgroundColor: mark }]}>
      {state === "paid" ? (
        <Icon name="check" size={size * 0.42} c={onMark} />
      ) : (
        <Txt v="strong" c={onMark} style={{ fontSize: size * 0.36 }}>
          {initials(name)}
        </Txt>
      )}
    </View>
  );
}

export function IconMark({ icon, tone: name = "blue", size = 42 }: { icon: IconName; tone?: Tone; size?: number }) {
  return (
    <View aria-hidden style={[styles.mark, { width: size, height: size, borderRadius: size * 0.34, backgroundColor: tone[name].fill }]}>
      <Icon name={icon} size={size * 0.46} c={tone[name].text} />
    </View>
  );
}

export function Empty({ icon, tone: name = "blue", title, lead, children }: { icon: IconName; tone?: Tone; title: string; lead?: string; children?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <IconMark icon={icon} tone={name} size={64} />
      <Txt v="heading" style={{ textAlign: "center", marginTop: 4 }}>
        {title}
      </Txt>
      {lead && (
        <Txt v="sub" c={color.dim} style={{ textAlign: "center" }}>
          {lead}
        </Txt>
      )}
      {children}
    </View>
  );
}

export function Notice({ children, kind = "error" }: { children: string; kind?: "error" | "warn" }) {
  const look = tone[kind === "error" ? "pink" : "amber"];
  return (
    <View role="alert" style={[styles.notice, { backgroundColor: look.fill }]}>
      <Icon name="warning" size={17} c={look.text} />
      <Txt v="sub" c={look.text} style={{ flex: 1 }}>
        {children}
      </Txt>
    </View>
  );
}

type Asked<T> = { data: T | undefined; error: unknown; refetch: () => unknown };

// What a screen shows until its answer is here: an earlier answer stays on the screen when a new one does not come.
export function Waiting({ asked }: { asked: Asked<unknown> }) {
  const t = useTranslations("common");
  const { error } = useErrorText();
  if (!asked.error) return <ActivityIndicator accessibilityLabel={t("loading")} color={color.brandSoft} style={{ paddingVertical: 80 }} />;
  return (
    <Empty icon="offline" tone="gray" title={error(asked.error)!}>
      <View style={{ marginTop: 10, minWidth: 200 }}>
        <Button kind="quiet" label={t("retry")} onPress={() => asked.refetch()} />
      </View>
    </Empty>
  );
}

// Above an answer that stands from before, when the last try brought none.
export function Old({ asked }: { asked: Asked<unknown> }) {
  const { error } = useErrorText();
  return asked.data !== undefined && !!asked.error && <Notice kind="warn">{error(asked.error)!}</Notice>;
}

// Android and the web would paint the thumb in a colour of their own.
export const Toggle = ({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) => (
  <Switch accessibilityLabel={label} value={on} onValueChange={onChange} trackColor={{ true: color.brand, false: "#3a3745" }} thumbColor="#fff" {...(process.env.EXPO_OS === "web" && { activeThumbColor: "#fff" })} />
);

// Pulled down, a page asks again. The ring turns for a pull only: what the app asks by itself must not move the page.
// Gives the element itself and not a component: Android puts the list inside it.
export function usePull(asked: Asked<unknown>) {
  const [pulled, setPulled] = useState(false);
  const pull = async () => {
    setPulled(true);
    await asked.refetch();
    setPulled(false);
  };
  return <RefreshControl refreshing={pulled} onRefresh={pull} tintColor={color.brandSoft} colors={[color.brand]} progressBackgroundColor={color.raised} />;
}

// A page that scrolls; the field being typed in stays above the keyboard. iOS moves the content by itself.
export function Scroller(props: ScrollViewProps & { ref?: Ref<ScrollViewInstance> }) {
  const header = useHeaderHeight(); // the page's own frame begins below it
  return (
    <KeyboardAvoidingView enabled={process.env.EXPO_OS === "android"} behavior="padding" keyboardVerticalOffset={header} style={{ flex: 1, backgroundColor: color.bg }}>
      <ScrollView automaticallyAdjustKeyboardInsets contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" {...props} />
    </KeyboardAvoidingView>
  );
}

// A scrolling page of one answer; `head` stays above it while another answer is on its way.
export function Page<T>({ asked, head, children, ...props }: Omit<ScrollViewProps, "children"> & { asked: Asked<T>; head?: ReactNode; children: (data: T) => ReactNode }) {
  return (
    <Scroller {...props} contentContainerStyle={[styles.page, props.contentContainerStyle]} refreshControl={usePull(asked)}>
      <Old asked={asked} />
      {head}
      {asked.data === undefined ? <Waiting asked={asked} /> : children(asked.data)}
    </Scroller>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: gap.screen, paddingTop: 8, paddingBottom: 40, gap: 26 },
  button: { minHeight: 52, borderRadius: 16, borderCurve: "continuous", paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9 },
  lit: { boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 10px 26px -10px rgba(109, 64, 210, 0.75)" },
  action: { flex: 1, alignItems: "center", gap: 7 },
  actionMark: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: color.raised },
  card: { backgroundColor: color.card, borderRadius: 22, borderCurve: "continuous", padding: gap.card, gap: 12, boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.05)" },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: color.line, marginLeft: gap.card },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: gap.card, paddingVertical: 12, minHeight: 56 },
  badge: { borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" },
  mark: { alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", gap: 8, paddingVertical: 44, paddingHorizontal: 24 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, borderCurve: "continuous", paddingHorizontal: 14, paddingVertical: 12 },
});
