import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, TouchableOpacity, View } from "react-native";

type SpotlightStep = "scan" | "archive" | "synthesis" | "done";

const STEP_MESSAGES: Record<SpotlightStep, string> = {
  scan: "Hold phone at waist level and tap Start to capture your proportions.",
  archive: "Swipe up to open the Archive and pick a piece to try on.",
  synthesis: "Tap Generate Synthesis to see yourself in the outfit.",
  done: "",
};

type Props = {
  step: SpotlightStep;
  visible: boolean;
  onDismiss: () => void;
  onNext?: () => void;
};

export default function StudioSpotlight({ step, visible, onDismiss, onNext }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible) {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start();
      return;
    }
    Animated.timing(opacity, { toValue: 1, duration: 280, useNativeDriver: true }).start();
  }, [visible, opacity]);

  useEffect(() => {
    if (!visible || step === "done") return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.04,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.98,
          duration: 1200,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible, step, pulse]);

  if (!visible || step === "done") return null;

  const message = STEP_MESSAGES[step];

  return (
    <Animated.View style={[styles.overlay, { opacity }]} pointerEvents="box-none">
      <View style={styles.backdrop} />
      <View style={styles.content}>
        <Animated.View style={[styles.spotlightRing, { transform: [{ scale: pulse }] }]} />
        <View style={styles.tooltip}>
          <Text style={styles.tooltipText}>{message}</Text>
          <View style={styles.tooltipActions}>
            <TouchableOpacity style={styles.gotItButton} onPress={onDismiss}>
              <Text style={styles.gotItText}>Got it</Text>
            </TouchableOpacity>
            {onNext && step !== "synthesis" && (
              <TouchableOpacity style={styles.nextButton} onPress={onNext}>
                <Text style={styles.nextText}>Next</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  spotlightRing: {
    width: 240,
    height: 64,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "rgba(169, 144, 255, 0.7)",
    backgroundColor: "rgba(169, 144, 255, 0.12)",
    marginBottom: 24,
  },
  tooltip: {
    maxWidth: 320,
    backgroundColor: "rgba(18,18,28,0.95)",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(169, 144, 255, 0.25)",
  },
  tooltipText: {
    color: "#e8e8f6",
    fontSize: 14,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 14,
  },
  tooltipActions: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
  },
  gotItButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: "#A990FF",
  },
  gotItText: {
    color: "#000",
    fontSize: 13,
    fontWeight: "700",
  },
  nextButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#4a4a6a",
  },
  nextText: {
    color: "#d0d0e8",
    fontSize: 13,
    fontWeight: "600",
  },
});
