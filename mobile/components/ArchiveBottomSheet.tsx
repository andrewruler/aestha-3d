import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Image,
  NativeSyntheticEvent,
  NativeScrollEvent,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import ProductDetailSheet, { ProductDetailItem } from "./ProductDetailSheet";

const PEEK = 120;
const EXPANDED_RATIO = 0.58;
const CARD_IMAGE_HEIGHT = 220;

export type ArchiveItem = {
  id: string;
  brand: string;
  name: string;
  price: string;
  image: string;
  label: string;
  category?: "tops" | "bottoms" | "one-pieces";
  tryon_image_url?: string;
  gallery_urls?: string[];
  materials?: unknown[];
  fit_profile?: Record<string, unknown>;
  technical_features?: string[];
};

type Props = {
  visible: boolean;
  catalog: ArchiveItem[];
  catalogLoading: boolean;
  catalogError: string | null;
  selectedId: string | null;
  onSelect: (item: ArchiveItem) => void;
  onRetry: () => void;
  onOpenSettings: () => void;
  renderActionCard: React.ReactNode;
};

function GarmentCardGallery({
  item,
  isSelected,
  onPress,
  onPressDetail,
}: {
  item: ArchiveItem;
  isSelected: boolean;
  onPress: () => void;
  onPressDetail: () => void;
}) {
  const [pageIndex, setPageIndex] = useState(0);
  const urls = item.gallery_urls?.length
    ? [item.image, ...item.gallery_urls]
    : [item.image];

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const w = e.nativeEvent.layoutMeasurement?.width || 200;
    const i = Math.round(x / Math.max(1, w));
    if (i >= 0 && i < urls.length) setPageIndex(i);
  };

  return (
    <TouchableOpacity
      style={[styles.garmentCard, isSelected && styles.garmentCardSelected]}
      onPress={() => {
        onPress();
        Haptics.selectionAsync().catch(() => {});
      }}
      activeOpacity={0.9}
    >
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={100}
        style={styles.galleryScroll}
        contentContainerStyle={styles.galleryContent}
      >
        {urls.map((uri, i) => (
          <Image key={i} source={{ uri }} style={styles.garmentImage} />
        ))}
      </ScrollView>
      {urls.length > 1 && (
        <View style={styles.dots}>
          {urls.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === pageIndex && styles.dotActive]}
            />
          ))}
        </View>
      )}
      <TouchableOpacity
        style={styles.detailButton}
        onPress={(e) => {
          e.stopPropagation();
          Haptics.selectionAsync().catch(() => {});
          onPressDetail();
        }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="information-circle-outline" size={22} color="#888" />
      </TouchableOpacity>
      <View style={styles.garmentInfo}>
        <Text style={styles.garmentBrand}>{item.brand}</Text>
        <Text style={styles.garmentName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.garmentPrice}>{item.price}</Text>
      </View>
      {isSelected && (
        <View style={styles.selectedBadge}>
          <Ionicons name="checkmark" size={16} color="#000" />
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function ArchiveBottomSheet({
  visible,
  catalog,
  catalogLoading,
  catalogError,
  selectedId,
  onSelect,
  onRetry,
  onOpenSettings,
  renderActionCard,
}: Props) {
  const [detailItem, setDetailItem] = useState<ArchiveItem | null>(null);
  const windowHeight = Dimensions.get("window").height;
  const sheetHeightPx = Math.max(280, Math.round(windowHeight * EXPANDED_RATIO));
  const translateY = useRef(new Animated.Value(windowHeight)).current;
  const lastSnap = useRef<"peek" | "expanded">("peek");

  const expandedY = 0;
  const peekY = sheetHeightPx - PEEK;

  const snapTo = useCallback(
    (to: "peek" | "expanded") => {
      lastSnap.current = to;
      const targetY = to === "expanded" ? expandedY : peekY;
      Animated.spring(translateY, {
        toValue: targetY,
        useNativeDriver: true,
        tension: 80,
        friction: 12,
      }).start();
      if (to === "expanded") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    },
    [translateY, peekY]
  );

  useEffect(() => {
    if (visible) {
      translateY.setValue(peekY);
    } else {
      translateY.setValue(windowHeight);
    }
  }, [visible, translateY, peekY, windowHeight]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8,
      onPanResponderRelease: (_, gestureState) => {
        const { dy, vy } = gestureState;
        const current = lastSnap.current === "expanded" ? expandedY : peekY;
        const next = current + dy;
        if (vy > 0.3 || next > peekY + 30) {
          snapTo("peek");
        } else if (vy < -0.3 || next < sheetHeightPx * 0.35) {
          snapTo("expanded");
        } else {
          snapTo(lastSnap.current);
        }
      },
    })
  ).current;

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.sheet,
        {
          height: sheetHeightPx,
          transform: [{ translateY }],
        },
      ]}
      pointerEvents="box-none"
    >
      <View style={styles.handleRow} {...panResponder.panHandlers}>
        <View style={styles.handle} />
      </View>
      <View style={styles.titleRow}>
        <Text style={styles.sectionTitle}>THE ARCHIVE</Text>
      </View>
      {!!catalogError && (
        <View style={styles.inlineErrorCard}>
          <Text style={styles.inlineErrorText}>{catalogError}</Text>
          <TouchableOpacity style={styles.inlineRetryButton} onPress={onRetry}>
            <Text style={styles.inlineRetryText}>RETRY</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.scrollWrap}>
        {catalogLoading ? (
          <View style={styles.loadingWrap}>
            <Text style={styles.loadingText}>Loading catalog…</Text>
          </View>
        ) : catalog.length ? (
          <Animated.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.carouselContainer}
          >
            {catalog.map((item) => (
              <GarmentCardGallery
                key={item.id}
                item={item}
                isSelected={selectedId === item.id}
                onPress={() => onSelect(item)}
                onPressDetail={() => setDetailItem(item)}
              />
            ))}
          </Animated.ScrollView>
        ) : (
          <View style={styles.emptyStateCard}>
            <Text style={styles.emptyStateTitle}>Archive is empty</Text>
            <Text style={styles.emptyStateText}>
              Sync garments to your catalog or add manual admin uploads to unlock try-on synthesis.
            </Text>
            <TouchableOpacity style={styles.secondaryButtonPill} onPress={onOpenSettings}>
              <Text style={styles.secondaryButtonPillText}>OPEN SETTINGS</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
      <View style={styles.actionWrap}>{renderActionCard}</View>
      <ProductDetailSheet
        visible={detailItem !== null}
        item={detailItem as ProductDetailItem | null}
        onClose={() => setDetailItem(null)}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#0a0a0f",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: "#1a1a24",
    overflow: "hidden",
  },
  handleRow: {
    alignItems: "center",
    paddingVertical: 12,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3a3a52",
  },
  titleRow: { paddingHorizontal: 16, marginBottom: 8 },
  sectionTitle: {
    color: "#666666",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
  },
  inlineErrorCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,123,146,0.4)",
    backgroundColor: "rgba(255,123,146,0.1)",
  },
  inlineErrorText: { color: "#ffd0d9", fontSize: 12, flex: 1 },
  inlineRetryButton: {
    borderWidth: 1,
    borderColor: "#6a3e49",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#2a1418",
  },
  inlineRetryText: { color: "#ffd3dc", fontSize: 10, fontWeight: "800", letterSpacing: 0.8 },
  scrollWrap: { flex: 1, minHeight: 200 },
  loadingWrap: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  loadingText: { color: "#8f8fb4", fontSize: 13 },
  carouselContainer: { paddingHorizontal: 16, gap: 16, paddingBottom: 16 },
  garmentCard: {
    width: 200,
    backgroundColor: "#121218",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#222",
  },
  garmentCardSelected: { borderColor: "#A990FF" },
  galleryScroll: { width: 200 },
  galleryContent: {},
  garmentImage: { width: 200, height: CARD_IMAGE_HEIGHT, backgroundColor: "#1A1A1A" },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    backgroundColor: "#121218",
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#333",
  },
  dotActive: { backgroundColor: "#A990FF" },
  detailButton: {
    position: "absolute",
    top: 8,
    right: 8,
    zIndex: 2,
  },
  garmentInfo: { padding: 14 },
  garmentBrand: {
    color: "#A990FF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 4,
  },
  garmentName: { color: "#FFFFFF", fontSize: 13, fontWeight: "500", marginBottom: 6 },
  garmentPrice: { color: "#888888", fontSize: 12 },
  selectedBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "#A990FF",
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyStateCard: {
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2a2a3d",
    backgroundColor: "#10101a",
    gap: 8,
  },
  emptyStateTitle: { color: "#f0f0ff", fontSize: 14, fontWeight: "700" },
  emptyStateText: { color: "#9ea0bf", fontSize: 12, lineHeight: 18 },
  secondaryButtonPill: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#1a1a28",
  },
  secondaryButtonPillText: { color: "#dcdcff", fontSize: 11, fontWeight: "700", letterSpacing: 0.6 },
  actionWrap: { paddingHorizontal: 16, paddingBottom: 24, paddingTop: 8 },
});
