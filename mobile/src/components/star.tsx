import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { gradient } from "~/lib/theme";

// The product's sign (app/icon.svg of the site).
export const Star = ({ size = 64 }: { size?: number }) => (
  <View aria-hidden style={[{ width: size, height: size, borderRadius: size * 0.28, borderCurve: "continuous", alignItems: "center", justifyContent: "center", boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 16px 40px -12px rgba(109, 64, 210, 0.9)" }, gradient("linear-gradient(135deg, #8a63e8, #472c89)")]}>
    <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24">
      <Path fill="#fff" d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z" />
    </Svg>
  </View>
);
