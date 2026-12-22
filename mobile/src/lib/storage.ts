import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

// Keychain / Keystore on phones. The web preview falls back to localStorage.
export const tokenStore = {
  get: (key: string): Promise<string | null> => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string): Promise<void> => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.setItem(key, value)) : SecureStore.setItemAsync(key, value)),
  remove: (key: string): Promise<void> => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.removeItem(key)) : SecureStore.deleteItemAsync(key)),
};

// Saved public data is over 1 MB, more than Android's key-value stores handle well, so it goes in a file.
const publicFile = (key: string) => new File(Paths.document, `${key}.json`);

export const publicStore = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === "web") return globalThis.localStorage?.getItem(key) ?? null;
    const file = publicFile(key);
    return file.exists ? file.text() : null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (Platform.OS === "web") globalThis.localStorage?.setItem(key, value);
      else await publicFile(key).write(value);
    } catch {
      // Storage is full. The copy that ships with the app still works.
    }
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === "web") return globalThis.localStorage?.removeItem(key);
    const file = publicFile(key);
    if (file.exists) file.delete();
  },
};
