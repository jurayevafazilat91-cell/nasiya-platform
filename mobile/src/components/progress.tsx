import { useEffect } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { percent } from "@/lib/money";
import { gradient } from "~/lib/theme";

// How much of the whole is paid.
export function Progress({ part, whole, height = 8 }: { part: bigint; whole: bigint; height?: number }) {
  const done = Math.min(100, Number(percent(part, whole)));
  const width = useSharedValue(0);
  useEffect(() => {
    width.set(withTiming(done, { duration: 600 }));
  }, [width, done]);
  const style = useAnimatedStyle(() => ({ width: `${width.get()}%` }));
  return (
    <View role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={100} style={{ height, borderRadius: height / 2, backgroundColor: "#ffffff1a", overflow: "hidden" }}>
      <Animated.View style={[{ height, borderRadius: height / 2 }, gradient("linear-gradient(90deg, #846ecc, #cfc2f7)"), style]} />
    </View>
  );
}
