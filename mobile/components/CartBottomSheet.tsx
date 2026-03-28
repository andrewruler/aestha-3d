import React, { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  Image,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useCart } from "@/context/CartContext";
import type { CartItem } from "@/context/CartContext";

const SHEET_RATIO = 0.52;

type Props = {
  visible: boolean;
  onClose: () => void;
  onCheckout: () => void;
  onOpenFullCart: () => void;
};

export default function CartBottomSheet({ visible, onClose, onCheckout, onOpenFullCart }: Props) {
  const { items, removeItem, clear } = useCart();
  const windowHeight = Dimensions.get("window").height;
  const sheetHeight = Math.max(280, Math.round(windowHeight * SHEET_RATIO));
  const translateY = useRef(new Animated.Value(windowHeight)).current;

  useEffect(() => {
    Animated.timing(translateY, {
      toValue: visible ? 0 : windowHeight,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [visible, translateY, windowHeight]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy > 80 || gestureState.vy > 0.4) {
          onClose();
        }
      },
    })
  ).current;

  if (!visible) return null;

  return (
    <Animated.View
      style={[styles.overlay, { opacity: visible ? 1 : 0 }]}
      pointerEvents={visible ? "auto" : "none"}
    >
      <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} activeOpacity={1} />
      <Animated.View
        style={[
          styles.sheet,
          {
            height: sheetHeight,
            transform: [{ translateY }],
          },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.handleRow} {...panResponder.panHandlers}>
          <View style={styles.handle} />
        </View>
        <View style={styles.header}>
          <Text style={styles.title}>The Bag</Text>
          <TouchableOpacity onPress={onOpenFullCart}>
            <Text style={styles.openFull}>See full page</Text>
          </TouchableOpacity>
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {items.length ? (
            items.map((item) => (
              <CartRow key={`${item.id}-${item.createdAt}`} item={item} onRemove={() => removeItem(item.id)} />
            ))
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>Your bag is empty</Text>
              <Text style={styles.emptySub}>Add try-ons from the Studio.</Text>
            </View>
          )}
        </ScrollView>
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.payButton, !items.length && styles.payDisabled]}
            onPress={onCheckout}
            disabled={!items.length}
          >
            <Text style={styles.payText}>PAY WITH APPLE PAY / G PAY</Text>
          </TouchableOpacity>
          {items.length > 0 && (
            <TouchableOpacity style={styles.clearButton} onPress={clear}>
              <Text style={styles.clearText}>Clear bag</Text>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

function CartRow({ item, onRemove }: { item: CartItem; onRemove: () => void }) {
  return (
    <View style={styles.row}>
      <Image source={{ uri: item.image }} style={styles.thumb} />
      <View style={styles.meta}>
        <Text style={styles.itemTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.itemPrice}>{item.price || "$--"}</Text>
      </View>
      <TouchableOpacity style={styles.removeBtn} onPress={onRemove}>
        <Text style={styles.removeText}>Remove</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    zIndex: 200,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#0c0c12",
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
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#3a3a52",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  title: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "800",
  },
  openFull: {
    color: "#A990FF",
    fontSize: 12,
    fontWeight: "600",
  },
  scroll: { flex: 1, maxHeight: 240 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 12, gap: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1f1f2e",
  },
  thumb: { width: 56, height: 72, borderRadius: 8, backgroundColor: "#111" },
  meta: { flex: 1, gap: 2 },
  itemTitle: { color: "#ececff", fontSize: 13, fontWeight: "600" },
  itemPrice: { color: "#9090b0", fontSize: 12 },
  removeBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#3f385e",
  },
  removeText: { color: "#c8c6e8", fontSize: 11, fontWeight: "700" },
  empty: {
    paddingVertical: 24,
    alignItems: "center",
    gap: 4,
  },
  emptyText: { color: "#e0e0f0", fontSize: 15, fontWeight: "700" },
  emptySub: { color: "#8a8aa8", fontSize: 12 },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderTopColor: "#1a1a28",
  },
  payButton: {
    height: 50,
    borderRadius: 999,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  payDisabled: { opacity: 0.5 },
  payText: { color: "#000", fontWeight: "800", fontSize: 12, letterSpacing: 0.8 },
  clearButton: {
    alignItems: "center",
    paddingVertical: 8,
  },
  clearText: { color: "#8a8ab0", fontSize: 12, fontWeight: "600" },
});
