import React, { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

export type ProductDetailItem = {
  id: string;
  brand: string;
  name: string;
  price: string;
  image: string;
  label: string;
  category?: "tops" | "bottoms" | "one-pieces";
  gallery_urls?: string[];
  materials?: unknown[];
  fit_profile?: Record<string, unknown>;
  technical_features?: string[];
};

type Props = {
  visible: boolean;
  item: ProductDetailItem | null;
  onClose: () => void;
};

function formatMaterial(m: unknown): string {
  if (m === null || m === undefined) return "";
  if (typeof m === "string") return m;
  if (typeof m === "object" && m !== null && "name" in m) {
    const name = (m as { name?: string }).name;
    const pct = (m as { percentage?: number | string }).percentage;
    if (pct != null && pct !== "") return `${name ?? "Unknown"} ${pct}%`;
    return typeof name === "string" ? name : "Unknown";
  }
  return String(m);
}

export default function ProductDetailSheet({ visible, item, onClose }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const windowHeight = Dimensions.get("window").height;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: visible ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [visible, opacity]);

  if (!item) return null;

  const materials = Array.isArray(item.materials) ? item.materials : [];
  const features = Array.isArray(item.technical_features) ? item.technical_features : [];
  const fitProfile = item.fit_profile && typeof item.fit_profile === "object" ? item.fit_profile : {};

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        activeOpacity={1}
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      >
        <Animated.View style={[styles.backdrop, { opacity }]} />
      </TouchableOpacity>
      <Animated.View
        style={[
          styles.sheet,
          {
            maxHeight: windowHeight * 0.82,
            opacity,
          },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.handleRow}>
          <View style={styles.handle} />
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.brand}>{item.brand}</Text>
            <Text style={styles.name}>{item.name}</Text>
            {item.price ? <Text style={styles.price}>{item.price}</Text> : null}
          </View>

          {materials.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Materials</Text>
              <View style={styles.listBlock}>
                {materials.map((m, i) => (
                  <View key={i} style={styles.row}>
                    <Text style={styles.rowText}>{formatMaterial(m)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {features.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Technical features</Text>
              <View style={styles.listBlock}>
                {features.map((f, i) => (
                  <View key={i} style={styles.row}>
                    <Ionicons name="checkmark-circle" size={16} color="#A990FF" style={styles.rowIcon} />
                    <Text style={styles.rowText}>{String(f)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {Object.keys(fitProfile).length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Fit profile</Text>
              <View style={styles.listBlock}>
                {Object.entries(fitProfile).map(([key, value]) => (
                  <View key={key} style={styles.row}>
                    <Text style={styles.rowLabel}>{key.replace(/_/g, " ")}</Text>
                    <Text style={styles.rowText}>
                      {typeof value === "object" ? JSON.stringify(value) : String(value)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {materials.length === 0 && features.length === 0 && Object.keys(fitProfile).length === 0 && (
            <Text style={styles.placeholder}>No additional details for this garment.</Text>
          )}

          <View style={styles.footer} />
        </ScrollView>
        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
          <Text style={styles.closeButtonText}>Close</Text>
        </TouchableOpacity>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#0f0f14",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: "#1a1a24",
    overflow: "hidden",
  },
  handleRow: {
    alignItems: "center",
    paddingVertical: 10,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3a3a52",
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  header: {
    marginBottom: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#222",
  },
  brand: {
    color: "#A990FF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  name: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 6,
  },
  price: {
    color: "#888",
    fontSize: 14,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    color: "#888",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 10,
  },
  listBlock: {
    backgroundColor: "#121218",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#222",
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#1a1a22",
  },
  rowIcon: { marginRight: 10 },
  rowLabel: {
    color: "#666",
    fontSize: 12,
    marginRight: 8,
    minWidth: 80,
  },
  rowText: {
    color: "#e0e0e8",
    fontSize: 14,
    flex: 1,
  },
  placeholder: {
    color: "#666",
    fontSize: 13,
    fontStyle: "italic",
    marginBottom: 20,
  },
  footer: { height: 20 },
  closeButton: {
    marginHorizontal: 20,
    marginBottom: 24,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: "#1e1e2a",
    borderWidth: 1,
    borderColor: "#333",
    alignItems: "center",
  },
  closeButtonText: {
    color: "#d0d0e0",
    fontSize: 15,
    fontWeight: "600",
  },
});
