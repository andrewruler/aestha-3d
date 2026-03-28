import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity } from "react-native";
import { router } from "expo-router";

export default function PrivacyScreen() {
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Privacy Policy</Text>
      <Text style={styles.body}>
        Aestha processes scan photos and profile data to provide styling analysis and virtual try-on features.
        Account-linked data (wardrobe, preferences, activity, try-on jobs) is stored in your configured backend
        services. Keep API keys and admin credentials private and never expose them in client builds.
      </Text>
      <Text style={styles.body}>
        Guest mode keeps interaction local where possible. Signed-in mode enables cloud processing and persistence.
        You can remove saved wardrobe items from your account and sign out any time.
      </Text>
      <TouchableOpacity style={styles.button} onPress={() => router.back()}>
        <Text style={styles.buttonText}>GO BACK</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#060609" },
  content: { padding: 24, gap: 10 },
  title: { color: "#fff", fontSize: 28, fontWeight: "800", marginBottom: 4 },
  body: { color: "#c6c6e3", fontSize: 13, lineHeight: 20 },
  button: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#dcdcff", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
