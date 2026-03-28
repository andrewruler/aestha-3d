import React, { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { BACKEND_URL } from "@/src/config";
import { AppTheme } from "@/constants/theme";

export default function SettingsScreen() {
  const { user, accessToken } = useAuth();
  const [notifications, setNotifications] = useState(true);
  const [qualityMode, setQualityMode] = useState(true);
  const [saveHistory, setSaveHistory] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user || !accessToken) return;

    const loadPreferences = async () => {
      setLoading(true);
      try {
        const response = await fetch(`${BACKEND_URL}/me/preferences`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
        });
        const raw = await response.text();
        const json = raw ? JSON.parse(raw) : {};
        if (response.ok && json?.preferences) {
          setNotifications(Boolean(json.preferences.notifications));
          setQualityMode(Boolean(json.preferences.quality_mode));
          setSaveHistory(Boolean(json.preferences.save_history));
        }
      } catch {
        // keep local defaults
      } finally {
        setLoading(false);
      }
    };
    loadPreferences();
  }, [user, accessToken]);

  const handleSave = async () => {
    if (!user || !accessToken) {
      Alert.alert("Saved locally", "Log in to sync preferences across devices.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`${BACKEND_URL}/me/preferences`, {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          notifications,
          quality_mode: qualityMode,
          save_history: saveHistory,
        }),
      });
      if (!response.ok) {
        throw new Error(`Save failed (HTTP ${response.status})`);
      }
      Alert.alert("Settings saved", "Your cloud preferences have been updated.");
    } catch (error) {
      Alert.alert("Save failed", String(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.replace("/")}>
          <Text style={styles.headerButtonText}>← Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.push("/profile" as any)}>
          <Text style={styles.headerButtonText}>Profile</Text>
        </TouchableOpacity>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Experience</Text>
          <SettingRow label="AI processing notifications" value={notifications} onValueChange={setNotifications} />
          <SettingRow label="High-fidelity synthesis mode" value={qualityMode} onValueChange={setQualityMode} />
          <SettingRow label="Save local wardrobe history" value={saveHistory} onValueChange={setSaveHistory} />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Workspace</Text>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/tutorial" as any)}>
            <Text style={styles.linkText}>Replay onboarding tutorial</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/body-id" as any)}>
            <Text style={styles.linkText}>Body ID profile</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/pro" as any)}>
            <Text style={styles.linkText}>Aestha+ membership</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/lookbook" as any)}>
            <Text style={styles.linkText}>Lookbook</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/help" as any)}>
            <Text style={styles.linkText}>Catalog setup and troubleshooting</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/contact-us" as any)}>
            <Text style={styles.linkText}>Contact support</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>Legal</Text>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/faq" as any)}>
            <Text style={styles.linkText}>FAQ</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/privacy" as any)}>
            <Text style={styles.linkText}>Privacy policy</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.linkRow} onPress={() => router.push("/terms" as any)}>
            <Text style={styles.linkText}>Terms of use</Text>
            <Text style={styles.linkChevron}>›</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <TouchableOpacity style={[styles.primaryButton, loading && styles.primaryButtonDisabled]} onPress={handleSave} disabled={loading}>
        <Text style={styles.primaryText}>{loading ? "SAVING..." : "SAVE PREFERENCES"}</Text>
      </TouchableOpacity>
    </View>
  );
}

function SettingRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.settingText}>{label}</Text>
      <Switch value={value} onValueChange={onValueChange} />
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
  sectionLabel: {
    color: AppTheme.dark.textSubtle,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.dark.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: AppTheme.dark.surfaceRaised,
  },
  linkText: {
    color: AppTheme.dark.text,
    fontSize: 12,
    flex: 1,
    marginRight: 8,
  },
  linkChevron: {
    color: AppTheme.dark.textSubtle,
    fontSize: 18,
    lineHeight: 18,
  },
  title: { color: AppTheme.dark.text, fontSize: 28, fontWeight: "800" },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: AppTheme.dark.border,
    backgroundColor: AppTheme.dark.surface,
    padding: 14,
    gap: 10,
    marginBottom: 14,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  settingText: {
    color: AppTheme.dark.text,
    fontSize: 13,
    flex: 1,
    marginRight: 10,
  },
  primaryButton: {
    marginTop: 8,
    maxWidth: 980,
    width: "100%",
    alignSelf: "center",
    backgroundColor: "#A990FF",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    height: 50,
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  primaryText: { color: "#000", fontSize: 12, fontWeight: "800", letterSpacing: 1 },
});
