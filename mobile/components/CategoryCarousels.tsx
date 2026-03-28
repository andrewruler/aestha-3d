import React from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import { AppTheme } from "@/constants/theme";

export type GarmentItem = {
  id: string;
  brand: string;
  name: string;
  price: string;
  image: string;
  label: string;
  category?: "tops" | "bottoms" | "one-pieces";
  tryon_image_url?: string;
};

type Props = {
  tops: GarmentItem[];
  bottoms: GarmentItem[];
  outer: GarmentItem[];
  selectedId: string | null;
  onSelect: (item: GarmentItem) => void;
};

function CategoryRow({
  label,
  items,
  selectedId,
  onSelect,
}: {
  label: string;
  items: GarmentItem[];
  selectedId: string | null;
  onSelect: (item: GarmentItem) => void;
}) {
  if (!items.length) return null;
  return (
    <>
      <Text style={styles.categoryLabel}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.recommendedCarousel}
        style={styles.recommendedScrollView}
      >
        {items.map((item) => {
          const isSelected = selectedId === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.card, isSelected && styles.cardSelected]}
              onPress={() => {
                onSelect(item);
                Haptics.selectionAsync().catch(() => {});
              }}
            >
              <Image source={{ uri: item.image }} style={styles.cardImage} />
              <Text style={styles.cardBrand}>{item.brand}</Text>
              <Text style={styles.cardName} numberOfLines={1}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </>
  );
}

export default function CategoryCarousels({ tops, bottoms, outer, selectedId, onSelect }: Props) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>Closet Picks</Text>
      <Text style={styles.sub}>Select by category</Text>
      <CategoryRow label="Tops" items={tops} selectedId={selectedId} onSelect={onSelect} />
      <CategoryRow label="Bottoms" items={bottoms} selectedId={selectedId} onSelect={onSelect} />
      <CategoryRow label="Outer Layer" items={outer} selectedId={selectedId} onSelect={onSelect} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    marginHorizontal: 4,
    marginTop: 12,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 0,
  },
  title: {
    color: AppTheme.dark.text,
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  sub: {
    color: AppTheme.dark.textMuted,
    fontSize: 12,
    marginBottom: 14,
  },
  categoryLabel: {
    color: AppTheme.dark.primary,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 4,
  },
  recommendedCarousel: {
    paddingRight: 16,
    gap: 12,
    paddingBottom: 12,
    flexDirection: "row",
  },
  recommendedScrollView: {
    minHeight: 200,
  },
  card: {
    width: 150,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: AppTheme.dark.surfaceRaised,
    borderWidth: 1,
    borderColor: AppTheme.dark.border,
  },
  cardSelected: {
    borderColor: AppTheme.dark.primary,
  },
  cardImage: {
    width: "100%",
    height: 140,
    backgroundColor: "#1a1a24",
  },
  cardBrand: {
    color: AppTheme.dark.primary,
    fontSize: 10,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  cardName: {
    color: "#e0e0e8",
    fontSize: 12,
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
});
