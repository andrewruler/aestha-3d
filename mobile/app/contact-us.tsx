import React, { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { AppTheme } from "@/constants/theme";

export default function ContactUsScreen() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  const submit = () => {
    if (!message.trim()) {
      Alert.alert("Message required", "Please tell us what you need help with.");
      return;
    }
    Alert.alert("Sent", "Thanks. We received your message and will follow up shortly.");
    setMessage("");
  };

  return (
    <View style={styles.root}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.replace("/")}>
          <Text style={styles.headerAction}>← Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Contact Support</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.headerAction}>Close</Text>
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.label}>Email (optional)</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={AppTheme.dark.textSubtle}
            style={styles.input}
          />
          <Text style={styles.label}>How can we help?</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            placeholder="Describe the issue, expected behavior, and any screenshot details."
            placeholderTextColor={AppTheme.dark.textSubtle}
            multiline
            style={[styles.input, styles.messageInput]}
          />
          <TouchableOpacity style={styles.primaryButton} onPress={submit}>
            <Text style={styles.primaryText}>SEND MESSAGE</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppTheme.dark.bg, padding: 18 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  headerAction: { color: AppTheme.dark.textMuted, fontSize: 13, fontWeight: "600" },
  title: { color: AppTheme.dark.text, fontSize: 24, fontWeight: "800" },
  content: { maxWidth: 980, width: "100%", alignSelf: "center" },
  card: {
    borderWidth: 1,
    borderColor: AppTheme.dark.border,
    backgroundColor: AppTheme.dark.surface,
    borderRadius: AppTheme.radius.md,
    padding: 14,
    gap: 10,
  },
  label: { color: AppTheme.dark.textMuted, fontSize: 12, fontWeight: "700" },
  input: {
    borderWidth: 1,
    borderColor: AppTheme.dark.borderSoft,
    backgroundColor: AppTheme.dark.surfaceRaised,
    color: AppTheme.dark.text,
    borderRadius: AppTheme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  messageInput: { minHeight: 130, textAlignVertical: "top" },
  primaryButton: {
    marginTop: 6,
    backgroundColor: AppTheme.dark.primary,
    borderRadius: AppTheme.radius.md,
    alignItems: "center",
    justifyContent: "center",
    height: 50,
  },
  primaryText: { color: "#07070b", fontSize: 12, fontWeight: "800", letterSpacing: 1 },
});
