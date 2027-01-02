import * as SecureStore from "expo-secure-store";

// The phone's keychain. The browser preview has none and forgets with its tab.
const web = process.env.EXPO_OS === "web";

export const load = async (key: string) => (web ? sessionStorage.getItem(key) : SecureStore.getItemAsync(key));

export async function save(key: string, value: string | null) {
  if (web) return value === null ? sessionStorage.removeItem(key) : sessionStorage.setItem(key, value);
  return value === null ? SecureStore.deleteItemAsync(key) : SecureStore.setItemAsync(key, value);
}
