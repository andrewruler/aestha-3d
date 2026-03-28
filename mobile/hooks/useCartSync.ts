import { useCallback, useEffect, useRef } from "react";
import { BACKEND_URL } from "@/src/config";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import type { CartItem } from "@/context/CartContext";

const DEBOUNCE_MS = 1200;

function parseJsonSafe(raw: string): Record<string, unknown> {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function useCartSync() {
  const { user, accessToken } = useAuth();
  const { items, replaceItems } = useCart();
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<string>("");

  useEffect(() => {
    if (!user || !accessToken || !BACKEND_URL) return;

    const load = async () => {
      try {
        const response = await fetch(`${BACKEND_URL}/me/cart`, {
          headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
        });
        const raw = await response.text();
        const data = parseJsonSafe(raw);
        if (response.ok && Array.isArray(data?.items)) {
          const cartItems = (data.items as Record<string, unknown>[]).map((x) => ({
            id: String(x?.id ?? ""),
            title: String(x?.title ?? ""),
            price: String(x?.price ?? ""),
            image: String(x?.image ?? ""),
            createdAt: typeof x?.createdAt === "number" ? x.createdAt : Date.now(),
          })).filter((x) => x.id && x.title);
          if (cartItems.length) replaceItems(cartItems);
        }
      } catch {
        // Non-blocking
      }
    };

    load();
  }, [user?.id, accessToken, replaceItems]);

  const save = useCallback(async () => {
    if (!user || !accessToken || !BACKEND_URL) return;
    const payload = JSON.stringify({ items });
    if (payload === lastSavedRef.current) return;
    lastSavedRef.current = payload;
    try {
      await fetch(`${BACKEND_URL}/me/cart`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: payload,
      });
    } catch {
      lastSavedRef.current = "";
    }
  }, [user, accessToken, items]);

  useEffect(() => {
    if (!user || !accessToken) return;

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }

    saveTimeoutRef.current = setTimeout(() => {
      saveTimeoutRef.current = null;
      save();
    }, DEBOUNCE_MS);

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
    };
  }, [items, user, accessToken, save]);
}
