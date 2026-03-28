import React, { useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";

type BodyIdDraft = {
  heightCm: string;
  shoulderCm: string;
  hipCm: string;
  kibbeType: string;
  colorSeason: string;
};

export default function BodyIdScreen() {
  const [draft, setDraft] = useState<BodyIdDraft>({
    heightCm: "",
    shoulderCm: "",
    hipCm: "",
    kibbeType: "",
    colorSeason: "",
  });

  const completion = useMemo(() => {
    const values = Object.values(draft);
    const filled = values.filter((value) => value.trim().length > 0).length;
    return Math.round((filled / values.length) * 100);
  }, [draft]);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>Aestha Identity</Text>
      <Text style={styles.title}>Body ID</Text>
      <Text style={styles.subtitle}>
        Save your baseline profile so you can skip re-scanning every session.
      </Text>

      <View style={styles.card}>
        <Text style={styles.section}>Body Measurements</Text>
        <Input
          label="Height (cm)"
          value={draft.heightCm}
          onChangeText={(heightCm) => setDraft((prev) => ({ ...prev, heightCm }))}
          keyboardType="numeric"
        />
        <Input
          label="Shoulder (cm)"
          value={draft.shoulderCm}
          onChangeText={(shoulderCm) => setDraft((prev) => ({ ...prev, shoulderCm }))}
          keyboardType="numeric"
        />
        <Input
          label="Hip (cm)"
          value={draft.hipCm}
          onChangeText={(hipCm) => setDraft((prev) => ({ ...prev, hipCm }))}
          keyboardType="numeric"
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Styling DNA</Text>
        <Input
          label="Kibbe profile"
          value={draft.kibbeType}
          onChangeText={(kibbeType) => setDraft((prev) => ({ ...prev, kibbeType }))}
        />
        <Input
          label="Seasonal palette"
          value={draft.colorSeason}
          onChangeText={(colorSeason) => setDraft((prev) => ({ ...prev, colorSeason }))}
        />
      </View>

      <View style={styles.progressLine}>
        <Text style={styles.progressText}>Profile completion</Text>
        <Text style={styles.progressText}>{completion}%</Text>
      </View>
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${completion}%` }]} />
      </View>

      <TouchableOpacity
        style={styles.primaryButton}
        onPress={() => {
          Alert.alert("Saved locally", "Body ID scaffold is ready. Next step is backend persistence sync.");
          router.back();
        }}
      >
        <Text style={styles.primaryText}>SAVE BODY ID</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryButton} onPress={() => router.back()}>
        <Text style={styles.secondaryText}>BACK</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function Input({
  label,
  value,
  onChangeText,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  keyboardType?: "default" | "numeric";
}) {
  return (
    <View style={styles.inputWrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        style={styles.input}
        placeholder={label}
        placeholderTextColor="#6d6d8c"
        keyboardType={keyboardType || "default"}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#050507" },
  content: { padding: 20, paddingBottom: 40 },
  kicker: { color: "#A990FF", fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginBottom: 8 },
  title: { color: "#fff", fontSize: 30, fontWeight: "800", marginBottom: 6 },
  subtitle: { color: "#9ea0bf", fontSize: 13, lineHeight: 20, marginBottom: 18 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#222238",
    backgroundColor: "#11111a",
    padding: 14,
    marginBottom: 12,
    gap: 10,
  },
  section: { color: "#ececff", fontSize: 13, fontWeight: "700" },
  inputWrap: { gap: 6 },
  label: { color: "#8f8fb0", fontSize: 11 },
  input: {
    borderWidth: 1,
    borderColor: "#2f2f49",
    borderRadius: 12,
    backgroundColor: "#171726",
    color: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  progressLine: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  progressText: { color: "#b4b4d0", fontSize: 12 },
  progressBar: {
    marginTop: 6,
    height: 8,
    backgroundColor: "#1f1f32",
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 18,
  },
  progressFill: {
    height: 8,
    backgroundColor: "#A990FF",
  },
  primaryButton: {
    backgroundColor: "#A990FF",
    borderRadius: 999,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  primaryText: { color: "#000", fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#3a3a57",
    borderRadius: 999,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { color: "#dad9f9", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
