import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppTheme } from "@/constants/theme";

const t = AppTheme.dark;

export type IdealSpec = {
  material?: string;
  cut?: string;
  color_palette?: string;
};

type CatalogSpecs = {
  name?: string;
  brand?: string;
  materials?: unknown[];
  fit_profile?: Record<string, unknown>;
  technical_features?: string[];
};

type Props = {
  label: string;
  idealSpec?: IdealSpec | null;
  recommendedItem?: CatalogSpecs | null;
};

function specLine(label: string, value: string) {
  if (!value?.trim()) return null;
  return (
    <View key={label} style={styles.specRow}>
      <Text style={styles.specLabel}>{label}</Text>
      <Text style={styles.specValue}>{value}</Text>
    </View>
  );
}

function formatMaterials(materials: unknown[]): string {
  if (!Array.isArray(materials) || materials.length === 0) return "";
  return materials
    .map((m) => (typeof m === "string" ? m : (m as Record<string, string>)?.name ?? (m as Record<string, string>)?.material ?? String(m)))
    .filter(Boolean)
    .join(", ");
}

function formatFitProfile(fit?: Record<string, unknown>): string {
  if (!fit || typeof fit !== "object") return "";
  const parts: string[] = [];
  if (fit.category) parts.push(String(fit.category));
  if (fit.description) parts.push(String(fit.description));
  return parts.join(" · ");
}

export default function SpecComparisonCard({ label, idealSpec, recommendedItem }: Props) {
  const idealMaterial = idealSpec?.material ?? "";
  const idealCut = idealSpec?.cut ?? "";
  const idealColor = idealSpec?.color_palette ?? "";
  const recMaterials = recommendedItem?.materials
    ? formatMaterials(recommendedItem.materials)
    : "";
  const recFit = formatFitProfile(recommendedItem?.fit_profile);
  const recFeatures =
    Array.isArray(recommendedItem?.technical_features) &&
    recommendedItem.technical_features.length > 0
      ? recommendedItem.technical_features.join(", ")
      : "";

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{label}</Text>
      <View style={styles.columns}>
        <View style={styles.column}>
          <Text style={styles.columnHeader}>Ideal (AI)</Text>
          {specLine("Material", idealMaterial)}
          {specLine("Cut", idealCut)}
          {specLine("Color", idealColor)}
          {!idealMaterial && !idealCut && !idealColor && (
            <Text style={styles.empty}>No ideal specs</Text>
          )}
        </View>
        <View style={styles.divider} />
        <View style={styles.column}>
          <Text style={styles.columnHeader}>Recommended</Text>
          {recommendedItem?.name && (
            <Text style={styles.recommendedName} numberOfLines={1}>
              {recommendedItem.brand ? `${recommendedItem.brand} – ` : ""}
              {recommendedItem.name}
            </Text>
          )}
          {specLine("Materials", recMaterials)}
          {specLine("Fit", recFit)}
          {specLine("Features", recFeatures)}
          {!recommendedItem && (
            <Text style={styles.empty}>No match yet</Text>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: t.surfaceRaised,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    padding: 12,
    marginBottom: 10,
  },
  cardTitle: {
    color: t.primary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 10,
  },
  columns: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  column: {
    flex: 1,
  },
  columnHeader: {
    color: t.textMuted,
    fontSize: 10,
    fontWeight: "700",
    marginBottom: 6,
  },
  divider: {
    width: 1,
    backgroundColor: t.border,
    marginHorizontal: 10,
    minHeight: 40,
  },
  specRow: {
    marginBottom: 4,
  },
  specLabel: {
    color: t.textSubtle,
    fontSize: 10,
    marginBottom: 1,
  },
  specValue: {
    color: t.text,
    fontSize: 12,
  },
  recommendedName: {
    color: t.text,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
  },
  empty: {
    color: t.textSubtle,
    fontSize: 11,
    fontStyle: "italic",
  },
});
