import React from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { AppTheme } from "@/constants/theme";

export default function ProfileScreen() {
  const { user, signOut, hasSeenTutorial } = useAuth();

  if (!user) {
    return (
      <View style={styles.root}>
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.headerButton} onPress={() => router.replace("/")}>
            <Text style={styles.headerButtonText}>← Home</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Profile</Text>
          <View style={styles.headerButton} />
        </View>
        <Text style={styles.info}>You are browsing as guest.</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => router.push("/login" as any)}>
          <Text style={styles.primaryText}>LOG IN</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSignOut = async () => {
    await signOut();
    Alert.alert("Signed out", "You are now in guest mode.");
    router.replace("/");
  };

  return (
    <View style={styles.root}>
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.replace("/")}>
          <Text style={styles.headerButtonText}>← Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Profile</Text>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.push("/settings" as any)}>
          <Text style={styles.headerButtonText}>Settings</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <Text style={styles.label}>Name</Text>
          <Text style={styles.value}>{user.name}</Text>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{user.email}</Text>
          <Text style={styles.label}>Tutorial</Text>
          <Text style={styles.value}>{hasSeenTutorial ? "Completed" : "Not completed"}</Text>
        </View>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => router.push("/settings" as any)}>
          <Text style={styles.secondaryText}>OPEN SETTINGS</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => router.push("/body-id" as any)}>
          <Text style={styles.secondaryText}>BODY ID</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => router.push("/cart" as any)}>
          <Text style={styles.secondaryText}>OPEN BAG</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => router.push("/help" as any)}>
          <Text style={styles.secondaryText}>OPEN HELP</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={() => router.push("/contact-us" as any)}>
          <Text style={styles.secondaryText}>CONTACT SUPPORT</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.primaryButton} onPress={handleSignOut}>
          <Text style={styles.primaryText}>SIGN OUT</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AppTheme.dark.bg,
    padding: 18,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerButton: {
    minWidth: 68,
  },
  headerButtonText: {
    color: AppTheme.dark.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  scrollContent: {
    paddingBottom: 24,
    maxWidth: 980,
    width: "100%",
    alignSelf: "center",
  },
  title: { color: AppTheme.dark.text, fontSize: 28, fontWeight: "800" },
  info: { color: AppTheme.dark.textMuted, fontSize: 13, marginBottom: 18 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppTheme.dark.border,
    backgroundColor: AppTheme.dark.surface,
    padding: 14,
    gap: 4,
    marginBottom: 14,
  },
  label: { color: AppTheme.dark.textSubtle, fontSize: 11, marginTop: 6 },
  value: { color: AppTheme.dark.text, fontSize: 14, fontWeight: "600" },
  primaryButton: {
    marginTop: 8,
    borderRadius: 14,
    height: 50,
    borderWidth: 1,
    borderColor: "#b8a4ff",
    backgroundColor: AppTheme.dark.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: "#000", fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  secondaryButton: {
    borderWidth: 1,
    borderColor: AppTheme.dark.border,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    height: 50,
    backgroundColor: AppTheme.dark.surface,
    marginBottom: 10,
  },
  secondaryText: { color: "#d4d4f5", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
