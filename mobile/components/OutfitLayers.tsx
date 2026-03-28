import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { AppTheme } from "@/constants/theme";

const t = AppTheme.dark;

export type OutfitSlot<T = { id: string; name: string; image: string; brand: string }> = {
  id: string;
  label: string;
  garment: T | null;
};

type Props<T = { id: string; name: string; image: string; brand: string }> = {
  slots: OutfitSlot<T>[];
  activeSlotId: string | null;
  onSlotPress: (slotId: string) => void;
  onSlotsChange: (slots: OutfitSlot<T>[]) => void;
  onAddLayer: () => void;
};

const CORE_SLOT_IDS = ["top", "bottom", "outer"];

export default function OutfitLayers<T = { id: string; name: string; image: string; brand: string }>({
  slots,
  activeSlotId,
  onSlotPress,
  onSlotsChange,
  onAddLayer,
}: Props<T>) {
  const removeSlot = (slotId: string) => {
    if (CORE_SLOT_IDS.includes(slotId)) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onSlotsChange(slots.filter((s) => s.id !== slotId) as OutfitSlot<T>[]);
  };

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Outfit layers</Text>
      <Text style={styles.sub}>Tap a slot, then pick from the categories below.</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.slotsScroll}
        style={styles.slotsScrollView}
      >
        {slots.map((slot) => {
          const isActive = activeSlotId === slot.id;
          const isExtra = !CORE_SLOT_IDS.includes(slot.id);
          return (
            <TouchableOpacity
              key={slot.id}
              style={[styles.slotCard, isActive && styles.slotCardActive]}
              onPress={() => {
                onSlotPress(slot.id);
                Haptics.selectionAsync().catch(() => {});
              }}
              activeOpacity={0.8}
            >
              {slot.garment ? (
                <>
                  <Image source={{ uri: slot.garment.image }} style={styles.slotImage} />
                  <Text style={styles.slotLabel} numberOfLines={1}>{slot.label}</Text>
                  <Text style={styles.slotName} numberOfLines={1}>{slot.garment.name}</Text>
                </>
              ) : (
                <>
                  <View style={styles.slotPlaceholder}>
                    <Ionicons name="shirt-outline" size={28} color={t.textMuted} />
                  </View>
                  <Text style={styles.slotLabel}>{slot.label}</Text>
                  <Text style={styles.slotHint}>Tap to select</Text>
                </>
              )}
              {isExtra && (
                <TouchableOpacity
                  style={styles.removeSlotBtn}
                  onPress={() => removeSlot(slot.id)}
                  hitSlop={8}
                  accessibilityLabel="Remove layer"
                >
                  <Ionicons name="close-circle" size={20} color={t.danger} />
                </TouchableOpacity>
              )}
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          style={styles.addSlotCard}
          onPress={() => {
            onAddLayer();
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          }}
          accessibilityLabel="Add layer"
        >
          <Ionicons name="add-circle-outline" size={32} color={t.primary} />
          <Text style={styles.addSlotText}>Add layer</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    marginBottom: 16,
  },
  title: {
    color: t.text,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  sub: {
    color: t.textMuted,
    fontSize: 12,
    marginBottom: 12,
  },
  slotsScroll: {
    flexDirection: "row",
    gap: 12,
    paddingRight: 8,
  },
  slotsScrollView: {
    minHeight: 140,
  },
  slotCard: {
    width: 120,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: t.surfaceRaised,
    borderWidth: 2,
    borderColor: t.border,
  },
  slotCardActive: {
    borderColor: t.primary,
    backgroundColor: "rgba(169, 144, 255, 0.08)",
  },
  slotImage: {
    width: "100%",
    height: 90,
    backgroundColor: "#1a1a24",
  },
  slotPlaceholder: {
    width: "100%",
    height: 90,
    backgroundColor: "#1a1a24",
    justifyContent: "center",
    alignItems: "center",
  },
  slotLabel: {
    color: t.primary,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
    paddingHorizontal: 8,
    paddingTop: 6,
  },
  slotName: {
    color: t.textMuted,
    fontSize: 11,
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  slotHint: {
    color: t.textSubtle,
    fontSize: 10,
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  removeSlotBtn: {
    position: "absolute",
    top: 4,
    right: 4,
  },
  addSlotCard: {
    width: 100,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: t.border,
    borderStyle: "dashed",
    backgroundColor: "transparent",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 12,
  },
  addSlotText: {
    color: t.primary,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
  },
});
