import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { BACKEND_URL } from "@/src/config";
import { useAuth } from "@/context/AuthContext";

type Look = {
  id: string;
  image_url: string;
  garment_name: string;
  job_id?: string;
  created_at?: string;
  metadata?: { aesthetic?: string };
};

const AESTHETICS = ["All", "Minimalist", "Streetwear", "Classic", "Boho", "Smart", "Other"];

export default function LookbookScreen() {
  const { user, accessToken } = useAuth();
  const [looks, setLooks] = useState<Look[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("All");

  const load = useCallback(async () => {
    if (!user || !accessToken || !BACKEND_URL) {
      setLooks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/me/wardrobe`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
      });
      const raw = await res.text();
      const data = raw ? JSON.parse(raw) : {};
      if (res.ok && Array.isArray(data?.looks)) {
        setLooks(data.looks);
      } else {
        setLooks([]);
      }
    } catch {
      setLooks([]);
    } finally {
      setLoading(false);
    }
  }, [user, accessToken]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = filter === "All"
    ? looks
    : looks.filter((l) => (l.metadata?.aesthetic ?? "Other").toLowerCase() === filter.toLowerCase());

  const handleShare = async (look: Look) => {
    const url = look.image_url;
    const message = `My look: ${look.garment_name}. Try Aestha for virtual try-on.`;
    try {
      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: look.garment_name, text: message, url });
      } else {
        await Share.share({ message: `${message} ${url}`, url });
      }
    } catch (e) {
      if (String(e).includes("AbortError") || String(e).includes("User cancelled")) return;
      Alert.alert("Share", "Share sheet could not open. You can copy the image link from the look.");
    }
  };

  if (!user) {
    return (
      <View style={styles.root}>
        <Text style={styles.title}>The Lookbook</Text>
        <Text style={styles.subtitle}>Sign in to see your saved looks and share to Instagram or TikTok.</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace("/login" as any)}>
          <Text style={styles.primaryText}>SIGN IN</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>Phase 4</Text>
      <Text style={styles.title}>The Lookbook</Text>
      <Text style={styles.subtitle}>
        Your saved try-ons, organized by aesthetic. Share to Instagram or TikTok.
      </Text>

      <View style={styles.filterRow}>
        {AESTHETICS.map((a) => (
          <TouchableOpacity
            key={a}
            style={[styles.filterChip, filter === a && styles.filterChipActive]}
            onPress={() => setFilter(a)}
          >
            <Text style={[styles.filterText, filter === a && styles.filterTextActive]}>{a}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color="#A990FF" />
          <Text style={styles.loadingText}>Loading looks…</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="images-outline" size={64} color="#3a3a52" />
          <Text style={styles.emptyTitle}>
            {filter === "All" ? "No looks yet" : `No ${filter} looks`}
          </Text>
          <Text style={styles.emptySub}>
            {filter === "All"
              ? "Save try-ons from the Studio to build your lookbook."
              : "Change filter or save more looks."}
          </Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {filtered.map((look) => (
            <View key={look.id} style={styles.card}>
              <Image source={{ uri: look.image_url }} style={styles.cardImage} />
              <View style={styles.cardMeta}>
                <Text style={styles.cardName} numberOfLines={1}>
                  {look.garment_name}
                </Text>
                {(look.metadata?.aesthetic ?? "").length > 0 && (
                  <Text style={styles.cardAesthetic}>{look.metadata.aesthetic}</Text>
                )}
              </View>
              <TouchableOpacity style={styles.shareButton} onPress={() => handleShare(look)}>
                <Ionicons name="share-outline" size={20} color="#fff" />
                <Text style={styles.shareText}>Share</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backText}>BACK</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#050507" },
  content: { padding: 20, paddingBottom: 40 },
  kicker: { color: "#A990FF", fontSize: 11, fontWeight: "700", letterSpacing: 1.2, marginBottom: 6 },
  title: { color: "#fff", fontSize: 28, fontWeight: "800", marginBottom: 8 },
  subtitle: { color: "#9ea0bf", fontSize: 13, lineHeight: 20, marginBottom: 18 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  filterChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#2a2a40",
    backgroundColor: "#111118",
  },
  filterChipActive: { backgroundColor: "#A990FF", borderColor: "#A990FF" },
  filterText: { color: "#b0b0c8", fontSize: 12, fontWeight: "600" },
  filterTextActive: { color: "#000" },
  loading: { alignItems: "center", paddingVertical: 40, gap: 12 },
  loadingText: { color: "#8a8aa8", fontSize: 13 },
  empty: { alignItems: "center", paddingVertical: 48, gap: 12 },
  emptyTitle: { color: "#e0e0f0", fontSize: 18, fontWeight: "700" },
  emptySub: { color: "#8a8aa8", fontSize: 13, textAlign: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginBottom: 24 },
  card: {
    width: "47%",
    backgroundColor: "#111118",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#1e1e2c",
  },
  cardImage: { width: "100%", aspectRatio: 3 / 4, backgroundColor: "#0a0a0f" },
  cardMeta: { padding: 10, gap: 2 },
  cardName: { color: "#ececff", fontSize: 13, fontWeight: "600" },
  cardAesthetic: { color: "#A990FF", fontSize: 11, fontWeight: "600" },
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#1a1a28",
    marginHorizontal: 10,
    marginBottom: 10,
    borderRadius: 10,
  },
  shareText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  primaryButton: {
    marginTop: 20,
    height: 50,
    borderRadius: 999,
    backgroundColor: "#A990FF",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryText: { color: "#000", fontWeight: "800", fontSize: 12, letterSpacing: 1 },
  backButton: {
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#2a2a40",
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { color: "#b8b8d4", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
