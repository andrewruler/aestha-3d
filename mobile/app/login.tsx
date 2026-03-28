import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Link, router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Haptics from "expo-haptics";
import { useAuth } from "@/context/AuthContext";
import { AUTH_REDIRECT_URL } from "@/src/config";

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen() {
  const { signIn, signInWithMagicLink, signInWithOAuth } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "apple" | null>(null);
  const [magicLoading, setMagicLoading] = useState(false);
  const canSubmit = useMemo(() => email.trim().length > 3, [email]);

  const handleLogin = async () => {
    setLoading(true);
    try {
      await signIn(email, password);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      router.replace("/");
    } catch (error) {
      Alert.alert("Login failed", String(error));
    } finally {
      setLoading(false);
    }
  };

  const handleMagicLink = async () => {
    if (!canSubmit) {
      Alert.alert("Email required", "Enter your email to receive a magic link.");
      return;
    }
    setMagicLoading(true);
    try {
      await signInWithMagicLink(email);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert("Magic link sent", "Check your inbox. Tap the link to return to Aestha.");
    } catch (error) {
      Alert.alert("Magic link failed", String(error));
    } finally {
      setMagicLoading(false);
    }
  };

  const handleOAuth = async (provider: "google" | "apple") => {
    setOauthLoading(provider);
    try {
      const authUrl = await signInWithOAuth(provider);
      if (!authUrl) throw new Error("Provider did not return a login URL.");
      if (Platform.OS === "web") {
        (globalThis as any).location.href = authUrl;
        return;
      }
      if (!AUTH_REDIRECT_URL) {
        throw new Error("AUTH_REDIRECT_URL is missing. Configure EXPO_PUBLIC_AUTH_REDIRECT_URL.");
      }
      await WebBrowser.openAuthSessionAsync(authUrl, AUTH_REDIRECT_URL);
    } catch (error) {
      Alert.alert(`${provider === "apple" ? "Apple" : "Google"} sign-in failed`, String(error));
    } finally {
      setOauthLoading(null);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.heroBg}>
        <View style={styles.glowOrbA} />
        <View style={styles.glowOrbB} />
      </View>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardWrap}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
      <View style={styles.glassPane}>
        <Text style={styles.title}>Enter the mirror</Text>
        <Text style={styles.subtitle}>
          Continue in seconds. Passwords are optional - use Apple, Google, or a magic link.
        </Text>

        <Pressable
          style={[styles.oauthButton, styles.appleButton]}
          onPress={() => handleOAuth("apple")}
          disabled={oauthLoading !== null}
        >
          {oauthLoading === "apple" ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.oauthText}>Continue with Apple</Text>
          )}
        </Pressable>

        <Pressable
          style={[styles.oauthButton, styles.googleButton]}
          onPress={() => handleOAuth("google")}
          disabled={oauthLoading !== null}
        >
          {oauthLoading === "google" ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.googleText}>Continue with Google</Text>
          )}
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or continue with email</Text>
          <View style={styles.dividerLine} />
        </View>

        <View style={styles.form}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            placeholderTextColor="#777"
            autoCapitalize="none"
            style={styles.input}
            keyboardType="email-address"
          />
          <TouchableOpacity
            style={[styles.magicButton, (!canSubmit || magicLoading) && styles.dimButton]}
            onPress={handleMagicLink}
            disabled={!canSubmit || magicLoading}
          >
            {magicLoading ? <ActivityIndicator color="#d9cffd" /> : <Text style={styles.magicText}>Send Magic Link</Text>}
          </TouchableOpacity>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password (optional)"
            placeholderTextColor="#777"
            secureTextEntry
            style={styles.input}
          />
          <TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
            {loading ? <ActivityIndicator color="#000" /> : <Text style={styles.buttonText}>LOG IN WITH PASSWORD</Text>}
          </TouchableOpacity>
        </View>

        <Link href="/forgot-password" asChild>
          <TouchableOpacity>
            <Text style={styles.linkText}>Forgot password?</Text>
          </TouchableOpacity>
        </Link>
        <Link href="/signup" asChild>
          <TouchableOpacity>
            <Text style={styles.linkText}>Create account</Text>
          </TouchableOpacity>
        </Link>
        <Link href="/" asChild>
          <TouchableOpacity>
            <Text style={styles.subtleLink}>Continue as guest</Text>
          </TouchableOpacity>
        </Link>
      </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000",
  },
  keyboardWrap: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    paddingBottom: 40,
    justifyContent: "flex-end",
  },
  heroBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#050507",
  },
  glowOrbA: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    top: 60,
    right: -40,
    backgroundColor: "rgba(169, 144, 255, 0.18)",
  },
  glowOrbB: {
    position: "absolute",
    width: 240,
    height: 240,
    borderRadius: 120,
    left: -80,
    bottom: 180,
    backgroundColor: "rgba(92, 196, 255, 0.14)",
  },
  glassPane: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    backgroundColor: "rgba(12,12,18,0.82)",
    borderRadius: 24,
    padding: 18,
  },
  title: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "800",
    marginBottom: 8,
  },
  subtitle: {
    color: "#b8b8cf",
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  oauthButton: {
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  appleButton: {
    backgroundColor: "#151520",
    borderWidth: 1,
    borderColor: "#313147",
  },
  googleButton: {
    backgroundColor: "#F3F5FF",
  },
  oauthText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  googleText: {
    color: "#000",
    fontWeight: "700",
    fontSize: 14,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginVertical: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#2c2c3f",
  },
  dividerText: {
    color: "#7d7d97",
    fontSize: 11,
  },
  form: {
    gap: 10,
    marginBottom: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: "#2b2b3f",
    backgroundColor: "#11111a",
    color: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  magicButton: {
    borderWidth: 1,
    borderColor: "#56428f",
    borderRadius: 999,
    paddingVertical: 11,
    alignItems: "center",
    backgroundColor: "#1a1530",
  },
  magicText: {
    color: "#e5dbff",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  button: {
    marginTop: 2,
    backgroundColor: "#A990FF",
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    height: 48,
  },
  buttonText: {
    color: "#000",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
  },
  dimButton: {
    opacity: 0.5,
  },
  linkText: {
    color: "#d5cfff",
    fontSize: 13,
    marginTop: 10,
    fontWeight: "600",
  },
  subtleLink: {
    color: "#8e8ea9",
    fontSize: 12,
    marginTop: 12,
  },
});
