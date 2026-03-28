// Set EXPO_PUBLIC_BACKEND_URL in production. Dev default avoids "undefined/..." requests.
export const BACKEND_URL =
  process.env.EXPO_PUBLIC_BACKEND_URL || "http://localhost:8000";
export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
export const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
export const AUTH_REDIRECT_URL =
  process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL ||
  process.env.EXPO_PUBLIC_SITE_URL ||
  (typeof window !== "undefined" ? `${window.location.origin}/` : "http://localhost:8081/");
export const AVATAR_MODEL_URL = process.env.EXPO_PUBLIC_AVATAR_MODEL_URL || "";
export const REVENUECAT_API_KEY =
  process.env.EXPO_PUBLIC_REVENUECAT_API_KEY || process.env.REVENUECAT_API_KEY || "";