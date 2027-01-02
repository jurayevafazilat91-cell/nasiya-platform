import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from "expo-image-picker";

const MAX_SIDE = 1600;

// A photo for the site to read, as text. Drawn again like on the site (lib/photo.ts): smaller, always a JPEG, and
// without the place and time a phone writes into its photos. null: the seller changed their mind.
// shortcut: Android may close the app behind the camera on a weak phone, and the photo is then taken again; expo-image-picker getPendingResultAsync would bring it back.
export async function takePhoto(from: "camera" | "gallery"): Promise<string | "denied" | null> {
  if (from === "camera" && !(await requestCameraPermissionsAsync()).granted) return "denied";
  const picked = await (from === "camera" ? launchCameraAsync : launchImageLibraryAsync)({ mediaTypes: "images" });
  if (picked.canceled) return null;
  const { uri, width, height } = picked.assets[0];
  const picture = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) picture.resize(width > height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const { base64 } = await (await picture.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  return base64!.replace(/^data:[^,]*,/, "");
}
