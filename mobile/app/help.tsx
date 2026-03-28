import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";

export default function HelpScreen() {
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>Setup Guide</Text>
      <Text style={styles.title}>Catalog and Try-On Checklist</Text>
      <Text style={styles.body}>
        Follow this checklist to ensure the Archive loads garments and synthesis can run end-to-end.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>1) Catalog data pipeline</Text>
        <Text style={styles.row}>- Run `backend/db_schema_sprint1.sql` in Supabase SQL Editor.</Text>
        <Text style={styles.row}>- Ensure `garments` table has active rows (`is_active = true`).</Text>
        <Text style={styles.row}>- Confirm backend env has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>2) Sync products from Printful</Text>
        <Text style={styles.row}>- Set `PRINTFUL_API_KEY` in backend runtime environment.</Text>
        <Text style={styles.row}>- Run dry run: `python backend/scripts/sync_printful.py --dry-run --max-products 20 --debug`.</Text>
        <Text style={styles.row}>- Run full sync: `python backend/scripts/sync_printful.py --max-products 300`.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>3) Verify app behavior</Text>
        <Text style={styles.row}>- Refresh app and confirm Archive cards are visible.</Text>
        <Text style={styles.row}>- Complete scan, choose a garment, and run synthesis.</Text>
        <Text style={styles.row}>- Save look and confirm it appears in Wardrobe.</Text>
      </View>

      <TouchableOpacity style={styles.button} onPress={() => router.replace("/")}>
        <Text style={styles.buttonText}>BACK TO STUDIO</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.button} onPress={() => router.push("/contact-us" as any)}>
        <Text style={styles.buttonText}>CONTACT SUPPORT</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#060609" },
  content: { padding: 24, gap: 12 },
  kicker: {
    color: "#A990FF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
    textTransform: "uppercase",
  },
  title: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "800",
  },
  body: { color: "#a9a9c0", fontSize: 13, lineHeight: 20 },
  card: {
    borderWidth: 1,
    borderColor: "#25253a",
    borderRadius: 14,
    backgroundColor: "#101018",
    padding: 12,
    gap: 7,
  },
  cardTitle: { color: "#efefff", fontSize: 14, fontWeight: "700" },
  row: { color: "#c8c8e6", fontSize: 12, lineHeight: 18 },
  button: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#11111b",
  },
  buttonText: { color: "#dcdcff", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
});
