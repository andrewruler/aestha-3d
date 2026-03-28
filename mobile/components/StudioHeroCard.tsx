import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppTheme } from "@/constants/theme";

export type ScanMode = "face_only" | "full_body" | "all_profiles";

type Props = {
  onStartScan: (scanMode: ScanMode) => void;
  onUpload: (scanMode: ScanMode) => void;
};

const SCAN_MODES: { id: ScanMode; label: string; desc: string; recommended?: boolean }[] = [
  { id: "face_only", label: "Face only", desc: "Quick style & color analysis" },
  { id: "full_body", label: "Full body", desc: "Front + optional side for try-on" },
  { id: "all_profiles", label: "All profiles", desc: "Front, side & face — best results", recommended: true },
];

export default function StudioHeroCard({ onStartScan, onUpload }: Props) {
  const [scanMode, setScanMode] = useState<ScanMode>("all_profiles");

  return (
    <View style={styles.heroScanner}>
      <View style={styles.scannerReticle}>
        <Ionicons name="scan-outline" size={46} color={AppTheme.dark.primary} />
      </View>
      <Text style={styles.heroTitle}>Initialize Studio</Text>
      <Text style={styles.heroSub}>
        Choose what to scan. All profiles recommended for best synthesis.
      </Text>

      <View style={styles.scanModeRow}>
        {SCAN_MODES.map((m) => (
          <TouchableOpacity
            key={m.id}
            style={[styles.scanModeChip, scanMode === m.id && styles.scanModeChipActive]}
            onPress={() => setScanMode(m.id)}
            activeOpacity={0.85}
          >
            <Text style={[styles.scanModeLabel, scanMode === m.id && styles.scanModeLabelActive]}>
              {m.label}
            </Text>
            <Text style={[styles.scanModeDesc, scanMode === m.id && styles.scanModeDescActive]}>
              {m.desc}
            </Text>
            {m.recommended && (
              <View style={styles.recommendedBadge}>
                <Text style={styles.recommendedBadgeText}>Recommended</Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.heroButton} onPress={() => onStartScan(scanMode)} activeOpacity={0.85}>
        <Text style={styles.heroButtonText}>START LIVE SCAN</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.altHeroButton} onPress={() => onUpload(scanMode)} activeOpacity={0.85}>
        <Text style={styles.altHeroButtonText}>OR UPLOAD PHOTOS MANUALLY</Text>
      </TouchableOpacity>
      <View style={styles.onboardingRail}>
        <View style={styles.onboardingStep}>
          <Text style={styles.onboardingStepIndex}>01</Text>
          <Text style={styles.onboardingStepText}>Capture profile</Text>
        </View>
        <View style={styles.onboardingStep}>
          <Text style={styles.onboardingStepIndex}>02</Text>
          <Text style={styles.onboardingStepText}>Analyze style archetype</Text>
        </View>
        <View style={styles.onboardingStep}>
          <Text style={styles.onboardingStepIndex}>03</Text>
          <Text style={styles.onboardingStepText}>Generate and save look</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroScanner: {
    backgroundColor: AppTheme.dark.surface,
    borderRadius: AppTheme.radius.lg,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: AppTheme.dark.borderSoft,
  },
  scannerReticle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(169, 144, 255, 0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "rgba(169, 144, 255, 0.3)",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "700", marginBottom: 8 },
  heroSub: { color: AppTheme.dark.textMuted, fontSize: 14, textAlign: "center", marginBottom: 24, lineHeight: 20 },
  heroButton: {
    backgroundColor: AppTheme.dark.primary,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: AppTheme.radius.pill,
  },
  heroButtonText: { color: "#07070b", fontWeight: "800", fontSize: 12, letterSpacing: 0.9 },
  altHeroButton: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#353a58",
    borderRadius: AppTheme.radius.pill,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: "#14182a",
  },
  altHeroButtonText: {
    color: "#d7d7ef",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  onboardingRail: {
    width: "100%",
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: "#2b2b40",
    paddingTop: 14,
    gap: 8,
  },
  onboardingStep: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  onboardingStepIndex: {
    color: AppTheme.dark.primary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  onboardingStepText: {
    color: "#b8b8d2",
    fontSize: 11,
  },
  scanModeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 20,
    justifyContent: "center",
  },
  scanModeChip: {
    minWidth: 100,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: AppTheme.radius.md,
    borderWidth: 1,
    borderColor: AppTheme.dark.border,
    backgroundColor: AppTheme.dark.surface,
  },
  scanModeChipActive: {
    borderColor: AppTheme.dark.primary,
    backgroundColor: "rgba(169, 144, 255, 0.15)",
  },
  scanModeLabel: {
    color: AppTheme.dark.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  scanModeLabelActive: {
    color: AppTheme.dark.primary,
  },
  scanModeDesc: {
    color: AppTheme.dark.textSubtle,
    fontSize: 10,
    marginTop: 2,
  },
  scanModeDescActive: {
    color: AppTheme.dark.textMuted,
  },
  recommendedBadge: {
    marginTop: 6,
    alignSelf: "flex-start",
    backgroundColor: "rgba(61, 214, 140, 0.2)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  recommendedBadgeText: {
    color: AppTheme.dark.success,
    fontSize: 9,
    fontWeight: "700",
  },
});
