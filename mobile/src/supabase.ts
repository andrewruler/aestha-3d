import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

const storageKeyPrefix = "aestha-auth";
const hasWebStorage = () =>
  typeof window !== "undefined" && typeof window.localStorage !== "undefined";

const crossPlatformStorage = {
  getItem: async (key: string) => {
    if (Platform.OS === "web") {
      if (!hasWebStorage()) return null;
      return localStorage.getItem(key);
    }
    return SecureStore.getItemAsync(`${storageKeyPrefix}:${key}`);
  },
  setItem: async (key: string, value: string) => {
    if (Platform.OS === "web") {
      if (!hasWebStorage()) return;
      localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(`${storageKeyPrefix}:${key}`, value);
  },
  removeItem: async (key: string) => {
    if (Platform.OS === "web") {
      if (!hasWebStorage()) return;
      localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(`${storageKeyPrefix}:${key}`);
  },
};

export const IS_SUPABASE_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

if (!IS_SUPABASE_CONFIGURED) {
  console.warn(
    "Supabase auth is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY."
  );
}

const resolvedSupabaseUrl = SUPABASE_URL || "https://placeholder.supabase.co";
const resolvedSupabaseAnonKey = SUPABASE_ANON_KEY || "public-anon-placeholder";

// Session persists across app restarts on native via SecureStore (no "always logged out" bug).
export const supabase = createClient(resolvedSupabaseUrl, resolvedSupabaseAnonKey, {
  auth: {
    storage: crossPlatformStorage as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web" && typeof window !== "undefined",
  },
});
