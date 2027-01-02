import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";
import { color } from "~/lib/theme";

// Apple's symbol on an iPhone, Google's on Android.
type Name = Exclude<SymbolViewProps["name"], string>;
const pair = (ios: Name["ios"], android: Name["android"]): Name => ({ ios, android, web: android });

const NAMES = {
  phone: pair("phone.fill", "call"),
  sms: pair("message.fill", "sms"),
  bell: pair("bell.fill", "notifications"),
  cash: pair("banknote.fill", "payments"),
  card: pair("creditcard.fill", "credit_card"),
  transfer: pair("arrow.left.arrow.right", "swap_horiz"),
  wallet: pair("wallet.pass.fill", "account_balance_wallet"),
  add: pair("plus", "add"),
  edit: pair("pencil", "edit"),
  check: pair("checkmark", "check"),
  checkCircle: pair("checkmark.circle.fill", "check_circle"),
  chevron: pair("chevron.right", "chevron_right"),
  share: pair("square.and.arrow.up", "share"),
  lock: pair("lock.fill", "lock"),
  signOut: pair("rectangle.portrait.and.arrow.right", "logout"),
  globe: pair("globe", "language"),
  store: pair("storefront.fill", "storefront"),
  offline: pair("wifi.slash", "wifi_off"),
  warning: pair("exclamationmark.triangle.fill", "warning"),
  device: pair("iphone", "smartphone"),
  box: pair("shippingbox.fill", "package_2"),
  people: pair("person.2.fill", "group"),
  cart: pair("cart.fill", "shopping_cart"),
  calendar: pair("calendar", "calendar_month"),
  search: pair("magnifyingglass", "search"),
  minus: pair("minus", "remove"),
  trash: pair("trash.fill", "delete"),
  close: pair("xmark", "close"),
  undo: pair("arrow.uturn.backward", "undo"),
  up: pair("arrow.up.right", "trending_up"),
  down: pair("arrow.down.right", "trending_down"),
  eye: pair("eye.fill", "visibility"),
  camera: pair("camera.fill", "photo_camera"),
  photo: pair("photo.fill", "image"),
  print: pair("printer.fill", "print"),
  ai: pair("sparkles", "auto_awesome"),
  chart: pair("chart.bar.fill", "bar_chart"),
  link: pair("link", "link"),
  send: pair("paperplane.fill", "send"),
  key: pair("key.fill", "key"),
  doc: pair("doc.text.fill", "description"),
  merge: pair("arrow.triangle.merge", "merge"),
  gear: pair("gearshape.fill", "settings"),
  scan: pair("barcode.viewfinder", "barcode_scanner"),
  download: pair("square.and.arrow.down", "download"),
  earlier: pair("chevron.left", "chevron_left"),
  pin: pair("mappin.and.ellipse", "location_on"),
} as const;
export type IconName = keyof typeof NAMES;

export function Icon({ name, size = 20, c = color.text }: { name: IconName; size?: number; c?: ColorValue }) {
  return <SymbolView name={NAMES[name]} size={size} tintColor={c} style={{ width: size, height: size }} />;
}
