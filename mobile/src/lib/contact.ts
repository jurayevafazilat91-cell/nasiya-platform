import { Alert, Linking } from "react-native";

export const call = (phone: string) => Linking.openURL(`tel:+${phone}`).catch(() => {});

// The seller sees the text in the phone's own messages and sends it from there.
export const sms = (phone: string, text = "") => Linking.openURL(`sms:+${phone}${text && `${process.env.EXPO_OS === "ios" ? "&" : "?"}body=${encodeURIComponent(text)}`}`).catch(() => {});

export function sure(question: string, yes: string, no: string, then: () => void) {
  if (process.env.EXPO_OS === "web") return window.confirm(question) && then(); // the preview has no Alert
  Alert.alert(question, undefined, [{ text: no, style: "cancel" }, { text: yes, style: "destructive", onPress: then }]);
}
