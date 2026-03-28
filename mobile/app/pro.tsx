import React from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { usePro } from "@/context/ProContext";
import type { PurchasesPackage } from "@/utils/purchases";

const FEATURES = [
  "Infinite generations (no daily cap)",
  "4K high-fidelity render queue",
  "Early access to brand drops",
];

export default function ProScreen() {
  const { isPro, isLoading, error, offerings, purchasePackage: doPurchase, restorePurchases } = usePro();

  const defaultPackage: PurchasesPackage | null = offerings?.length
    ? offerings[0]
    : { identifier: "default", packageType: "MONTHLY", product: { priceString: "$9.99", title: "Monthly" } };

  const handleSubscribe = async () => {
    if (isPro) return;
    if (defaultPackage && offerings?.length) {
      const ok = await doPurchase(defaultPackage);
      if (ok) return;
      Alert.alert("Purchase failed", "Could not complete. Try Restore if you already subscribed.");
      return;
    }
    Alert.alert(
      "Subscribe",
      "Set EXPO_PUBLIC_REVENUECAT_API_KEY and use a development build (expo run:ios/android) for in-app purchase. Web uses backend placeholder.",
      [{ text: "OK" }]
    );
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>Aestha+</Text>
      <Text style={styles.title}>Unlock the Ultimate Stylist</Text>
      <Text style={styles.subtitle}>
        Designed to fund premium AI compute and keep your try-ons photoreal.
      </Text>

      {isPro && (
        <View style={styles.proBadge}>
          <Text style={styles.proBadgeText}>You are a Pro member</Text>
        </View>
      )}

      <View style={styles.heroCard}>
        <Text style={styles.heroCardTitle}>Pro Membership</Text>
        <Text style={styles.heroCardPrice}>
          {defaultPackage?.product?.priceString ?? "$9.99"} / month
        </Text>
        <Text style={styles.heroCardBody}>Cancel anytime. One subscription across mobile and web.</Text>
      </View>

      <View style={styles.featureCard}>
        {FEATURES.map((feature) => (
          <Text key={feature} style={styles.featureLine}>
            • {feature}
          </Text>
        ))}
      </View>

      {!!error && (
        <Text style={styles.errorText}>{error}</Text>
      )}

      <TouchableOpacity
        style={[styles.primaryButton, isPro && styles.primaryButtonDisabled]}
        onPress={handleSubscribe}
        disabled={isPro || isLoading}
      >
        {isLoading ? (
          <ActivityIndicator color="#000" />
        ) : (
          <Text style={styles.primaryText}>{isPro ? "PRO ACTIVE" : "SUBSCRIBE NOW"}</Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryButton} onPress={restorePurchases} disabled={isLoading}>
        <Text style={styles.secondaryText}>RESTORE PURCHASES</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryButton} onPress={() => router.back()}>
        <Text style={styles.secondaryText}>BACK</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#040407" },
  content: { padding: 20, paddingBottom: 40 },
  kicker: { color: "#A990FF", fontSize: 11, fontWeight: "700", letterSpacing: 1.4, marginBottom: 8 },
  title: { color: "#fff", fontSize: 30, fontWeight: "800", marginBottom: 8 },
  subtitle: { color: "#a4a7c8", fontSize: 13, lineHeight: 20, marginBottom: 18 },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#4a3d73",
    backgroundColor: "#161028",
    padding: 16,
    marginBottom: 12,
  },
  heroCardTitle: { color: "#efe9ff", fontSize: 15, fontWeight: "700", marginBottom: 8 },
  heroCardPrice: { color: "#fff", fontSize: 28, fontWeight: "800", marginBottom: 8 },
  heroCardBody: { color: "#c4bce7", fontSize: 12, lineHeight: 18 },
  featureCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#27273d",
    backgroundColor: "#0f1020",
    padding: 14,
    marginBottom: 18,
    gap: 8,
  },
  featureLine: { color: "#d8daf4", fontSize: 13, lineHeight: 18 },
  primaryButton: {
    height: 50,
    borderRadius: 999,
    backgroundColor: "#A990FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  primaryText: { color: "#000", fontWeight: "800", fontSize: 12, letterSpacing: 1 },
  primaryButtonDisabled: { opacity: 0.7 },
  proBadge: {
    marginBottom: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "rgba(169, 144, 255, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(169, 144, 255, 0.4)",
  },
  proBadgeText: { color: "#e8e0ff", fontSize: 14, fontWeight: "700" },
  errorText: { color: "#ff9aa8", fontSize: 12, marginBottom: 10 },
  secondaryButton: {
    height: 46,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#3a3a59",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { color: "#d5d6f4", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
