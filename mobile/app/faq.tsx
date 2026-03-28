import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";

const FAQ = [
  {
    q: "Do I need to log in to use Aestha?",
    a: "No. Guest mode lets you scan and explore. Login is required for cloud analysis, try-on rendering, and syncing wardrobe history.",
  },
  {
    q: "Why does try-on fail sometimes?",
    a: "Most failures come from missing auth, invalid garment image URLs, or temporary third-party service errors. Retry after confirming your session is active.",
  },
  {
    q: "How can I improve measurement quality?",
    a: "Use bright, even lighting and keep your full body in frame on the front scan. Entering hip measurements improves estimate precision on mobile.",
  },
];

export default function FaqScreen() {
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>FAQ</Text>
      {FAQ.map((item) => (
        <View key={item.q} style={styles.card}>
          <Text style={styles.q}>{item.q}</Text>
          <Text style={styles.a}>{item.a}</Text>
        </View>
      ))}
      <TouchableOpacity style={styles.button} onPress={() => router.back()}>
        <Text style={styles.buttonText}>GO BACK</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#060609" },
  content: { padding: 24, gap: 10 },
  title: { color: "#fff", fontSize: 28, fontWeight: "800", marginBottom: 6 },
  card: {
    borderWidth: 1,
    borderColor: "#25253a",
    borderRadius: 14,
    backgroundColor: "#101018",
    padding: 12,
    gap: 6,
  },
  q: { color: "#f0f0ff", fontSize: 14, fontWeight: "700" },
  a: { color: "#c6c6e3", fontSize: 12, lineHeight: 18 },
  button: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#dcdcff", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
