import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity } from "react-native";
import { router } from "expo-router";

export default function TermsScreen() {
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Terms of Use</Text>
      <Text style={styles.body}>
        Aestha is provided as-is for fashion experimentation and style guidance. Generated outputs are advisory and
        may vary depending on input quality, garment imagery, and third-party service availability.
      </Text>
      <Text style={styles.body}>
        You are responsible for uploaded content and ensuring you have permission to use images provided to the app.
        Do not upload sensitive content you do not want processed by connected AI services.
      </Text>
      <Text style={styles.body}>
        Abuse of admin endpoints, leaked credentials, and unauthorized automation may result in restricted access.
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
