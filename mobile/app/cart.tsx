import React from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { BACKEND_URL } from "@/src/config";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";

export default function CartScreen() {
  const { user, accessToken } = useAuth();
  const { items, removeItem, clear } = useCart();

  const handleCheckout = async () => {
    if (!items.length) return;
    if (!user || !accessToken) {
      Alert.alert("Sign in", "Log in to checkout.");
      return;
    }
    try {
      const res = await fetch(`${BACKEND_URL}/checkout/create-session`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          items: items.map((i) => ({ id: i.id, title: i.title, price: i.price, image: i.image })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.url) {
        if (Platform.OS === "web" && typeof (globalThis as any).open === "function") {
          (globalThis as any).open(data.url);
        }
        return;
      }
      Alert.alert(
        "Checkout",
        data?.message || "Wire Stripe or RevenueCat to enable checkout."
      );
    } catch {
      Alert.alert("Checkout", "Could not start checkout. Try again later.");
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.root}
    >
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.kicker}>The Bag</Text>
      <Text style={styles.title}>Checkout</Text>
      <Text style={styles.subtitle}>
        Keep this as a half-sheet modal flow in v2. Current route is the baseline checkout UX.
      </Text>

      {items.length ? (
        <View style={styles.card}>
          {items.map((item) => (
            <View key={`${item.id}-${item.createdAt}`} style={styles.row}>
              <Image source={{ uri: item.image }} style={styles.thumb} />
              <View style={styles.meta}>
                <Text style={styles.itemTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.itemPrice}>{item.price || "$--"}</Text>
              </View>
              <TouchableOpacity style={styles.removeButton} onPress={() => removeItem(item.id)}>
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Your bag is empty</Text>
          <Text style={styles.emptyBody}>Generate try-ons and tap Add to Bag from the Studio.</Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.payButton, !items.length && styles.payButtonDisabled]}
        onPress={handleCheckout}
        disabled={!items.length}
      >
        <Text style={styles.payText}>PAY WITH APPLE PAY / G PAY</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryButton} onPress={clear}>
        <Text style={styles.secondaryText}>CLEAR BAG</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backText}>BACK</Text>
      </TouchableOpacity>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#060609" },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  kicker: { color: "#A990FF", fontSize: 11, fontWeight: "700", letterSpacing: 1.3, marginBottom: 8 },
  title: { color: "#fff", fontSize: 30, fontWeight: "800", marginBottom: 6 },
  subtitle: { color: "#9ea0bf", fontSize: 13, lineHeight: 19, marginBottom: 18 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#222236",
    backgroundColor: "#101018",
    padding: 12,
    gap: 10,
    marginBottom: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#1f1f34",
    paddingBottom: 10,
  },
  thumb: { width: 60, height: 80, borderRadius: 8, backgroundColor: "#09090f" },
  meta: { flex: 1, gap: 3 },
  itemTitle: { color: "#ececff", fontSize: 13, fontWeight: "600" },
  itemPrice: { color: "#a0a3c8", fontSize: 12 },
  removeButton: {
    borderWidth: 1,
    borderColor: "#3f385e",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  removeText: { color: "#d7d4ff", fontSize: 11, fontWeight: "700" },
  emptyCard: {
    borderWidth: 1,
    borderColor: "#25253a",
    borderRadius: 16,
    backgroundColor: "#101018",
    padding: 14,
    marginBottom: 16,
    gap: 6,
  },
  emptyTitle: { color: "#f2f2ff", fontSize: 14, fontWeight: "700" },
  emptyBody: { color: "#999ab8", fontSize: 12, lineHeight: 18 },
  payButton: {
    height: 52,
    borderRadius: 999,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  payButtonDisabled: { opacity: 0.45 },
  payText: { color: "#000", fontWeight: "800", fontSize: 12, letterSpacing: 0.8 },
  secondaryButton: {
    height: 46,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#3a3a57",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  secondaryText: { color: "#d8d8f4", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
  backButton: {
    height: 46,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#2f2f47",
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { color: "#b9bad8", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
