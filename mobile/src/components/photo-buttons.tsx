import { useState } from "react";
import { Linking, View } from "react-native";
import { useTranslations } from "use-intl";
import { Button, Notice } from "~/components/ui";
import { takePhoto } from "~/lib/photo";

// A photo taken now or one from the phone. `onPhoto` gets null when the picture could not be opened.
export function PhotoButtons({ busy, onPhoto }: { busy: boolean; onPhoto: (jpeg: string | null) => void }) {
  const m = useTranslations("mobile");
  const [denied, setDenied] = useState(false);
  const take = async (from: "camera" | "gallery") => {
    const photo = await takePhoto(from).catch(() => "failed" as const);
    setDenied(photo === "denied");
    if (photo === null || photo === "denied") return;
    onPhoto(photo === "failed" ? null : photo);
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button kind="quiet" icon="camera" label={m("camera")} disabled={busy} onPress={() => take("camera")} />
        </View>
        <View style={{ flex: 1 }}>
          <Button kind="quiet" icon="photo" label={m("gallery")} disabled={busy} onPress={() => take("gallery")} />
        </View>
      </View>
      {denied && <CameraOff />}
    </View>
  );
}

export function CameraOff() {
  const m = useTranslations("mobile");
  return (
    <>
      <Notice kind="warn">{m("cameraOff")}</Notice>
      <Button kind="quiet" icon="gear" label={m("openSettings")} onPress={() => Linking.openSettings()} />
    </>
  );
}
