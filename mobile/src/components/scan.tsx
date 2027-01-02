import { CameraView, useCameraPermissions } from "expo-camera";
import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { codeOf, isValidImei } from "@/lib/imei";
import { CloseButton } from "~/components/close-button";
import { Icon } from "~/components/icon";
import { CameraOff } from "~/components/photo-buttons";
import { Txt } from "~/components/txt";
import { buzz, Row, Rows, Scroller, tap } from "~/components/ui";
import { color, gap } from "~/lib/theme";

// Reads the IMEI or serial number off a phone's box. The picture stays on the phone.
export function Scan({ onCode }: { onCode: (code: string) => void }) {
  const t = useTranslations("pos.scan");
  const [permission, ask] = useCameraPermissions();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("open")}
        hitSlop={8}
        onPress={() => {
          tap();
          if (!permission?.granted) ask();
          setOpen(true);
        }}
        style={{ paddingHorizontal: 14, paddingVertical: 12 }}
      >
        <Icon name="scan" size={23} c={color.brandPale} />
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        {open && (
          <Reader
            granted={!permission || permission.status === "undetermined" ? null : permission.granted} // still being asked
            onClose={() => setOpen(false)}
            onCode={(code) => {
              setOpen(false);
              onCode(code);
            }}
          />
        )}
      </Modal>
    </>
  );
}

function Reader({ granted, onClose, onCode }: { granted: boolean | null; onClose: () => void; onCode: (code: string) => void }) {
  const t = useTranslations("pos.scan");
  const insets = useSafeAreaInsets();
  const [codes, setCodes] = useState<string[]>([]);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: process.env.EXPO_OS === "ios" ? 8 : insets.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, padding: 8 }}>
        <CloseButton onPress={onClose} />
        <Txt v="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {t("open")}
        </Txt>
      </View>
      <Scroller contentContainerStyle={{ padding: gap.screen, gap: 16 }}>
        {granted === false && <CameraOff />}
        {granted && (
          <View style={{ height: 260, borderRadius: 22, borderCurve: "continuous", overflow: "hidden", backgroundColor: color.card }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["code128", "code39", "datamatrix"] }}
              onBarcodeScanned={({ data }) => {
                // A box has several codes (two SIMs, the serial number): the seller picks, so none is taken by chance.
                const code = codeOf(data);
                if (!code || codes.includes(code)) return;
                buzz("Success");
                setCodes((old) => (old.includes(code) ? old : [...old, code]));
              }}
            />
          </View>
        )}
        {granted && (
          <Txt v="sub" role="status" c={color.dim} style={{ textAlign: "center" }}>
            {codes.length ? t("pick") : t("lead")}
          </Txt>
        )}
        {codes.length > 0 && (
          <Rows>
            {codes.map((code) => (
              <Row key={code} title={code} value={<Txt v="small" c={color.dim}>{isValidImei(code) ? "IMEI" : "S/N"}</Txt>} onPress={() => onCode(code)} />
            ))}
          </Rows>
        )}
      </Scroller>
    </View>
  );
}
