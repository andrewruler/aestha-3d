import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Button,
  ActivityIndicator,
  Alert,
  StyleSheet,
  TextInput,
  Image,
  Platform,
  TouchableOpacity,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { initializeValidationEngine, validateCapturedShot } from "../utils/visionValidation";
import LiveScanner from "./LiveScanner";
import { BodyMeasurements, calculateBodyMath } from "../utils/bodyMath";
import * as ImagePicker from "expo-image-picker";
import { stitchImagesWeb, stitchImagesNative } from "../utils/imageStitch";
import type { StepId } from "../utils/visionValidation";

const ALL_STEPS = [
  { id: "front_upper", label: "Front – Upper Body", desc: "Frame from head to waist. No need to step back." },
  { id: "front_lower", label: "Front – Lower Body", desc: "Same pose; frame from waist to feet." },
  { id: "side_upper", label: "Side – Upper (Optional)", desc: "Turn 90°; frame head to waist." },
  { id: "side_lower", label: "Side – Lower (Optional)", desc: "Same side; frame waist to feet." },
  { id: "face", label: "Face Scan (Optional)", desc: "Move closer: face and shoulders centered with good light." },
  { id: "measurements", label: "Exact Measurements", desc: "Required: height (cm). Chest, waist, hips optional for precision." },
  { id: "survey", label: "Style Survey (Optional)", desc: "Help us refine recommendations to your taste." },
] as const;

function getStepsForMode(scanMode: "face_only" | "full_body" | "all_profiles") {
  if (scanMode === "face_only") {
    return [
      { id: "face", label: "Face Scan", desc: "Move closer: face and shoulders centered with good light." },
      { id: "measurements", label: "Exact Measurements", desc: "Required: height (cm) for body proportions." },
      { id: "survey", label: "Style Survey (Optional)", desc: "Help us refine recommendations to your taste." },
    ];
  }
  if (scanMode === "full_body" || scanMode === "all_profiles") {
    return [
      { id: "front_upper", label: "Front – Upper Body", desc: "Frame from head to waist. No need to step back." },
      { id: "front_lower", label: "Front – Lower Body", desc: "Same pose; frame from waist to feet." },
      { id: "side_upper", label: "Side – Upper (Optional)", desc: "Turn 90°; frame head to waist." },
      { id: "side_lower", label: "Side – Lower (Optional)", desc: "Same side; frame waist to feet." },
      ...(scanMode === "all_profiles"
        ? [{ id: "face" as const, label: "Face Scan (Optional)", desc: "Move closer: face and shoulders centered with good light." }]
        : []),
      { id: "measurements", label: "Exact Measurements", desc: "Required: height (cm). Chest, waist, hips optional." },
      { id: "survey", label: "Style Survey (Optional)", desc: "Help us refine recommendations to your taste." },
    ];
  }
  return [...ALL_STEPS];
}

type ScanStepId = "front_upper" | "front_lower" | "side_upper" | "side_lower" | "face";

export type UserMeasurements = { height: string; chest: string; waist: string; hips: string };
export type StyleSurvey = {
  preferredFit: "baggy" | "regular" | "slim" | "";
  preferredPalette: "neutrals" | "darks" | "pastels" | "";
  preferredAesthetic: "streetwear" | "minimalist" | "techwear" | "";
  customInstructions?: string;
};
export type CapturePayload = {
  front: string | null;
  side: string | null;
  face: string | null;
  front_upper?: string | null;
  front_lower?: string | null;
  side_upper?: string | null;
  side_lower?: string | null;
  measurements: UserMeasurements;
  calculatedMath: BodyMeasurements | null;
  liveBodyRatio: string | null;
  survey: StyleSurvey;
};

interface Props {
  onComplete: (payload: CapturePayload) => void;
  mode?: "scan" | "upload";
  scanMode?: "face_only" | "full_body" | "all_profiles";
  backendUrl?: string | null;
  accessToken?: string | null;
}

export default function CaptureWizard({
  onComplete,
  mode = "scan",
  scanMode = "all_profiles",
  backendUrl = null,
  accessToken = null,
}: Props) {
  const STEPS = getStepsForMode(scanMode);
  const [stepIndex, setStepIndex] = useState(0);
  const [photos, setPhotos] = useState<{
    front: string | null;
    side: string | null;
    face: string | null;
    front_upper: string | null;
    front_lower: string | null;
    side_upper: string | null;
    side_lower: string | null;
  }>({
    front: null,
    side: null,
    face: null,
    front_upper: null,
    front_lower: null,
    side_upper: null,
    side_lower: null,
  });
  const [measurements, setMeasurements] = useState<UserMeasurements>({
    height: "",
    chest: "",
    waist: "",
    hips: "",
  });
  const [survey, setSurvey] = useState<StyleSurvey>({
    preferredFit: "",
    preferredPalette: "",
    preferredAesthetic: "",
    customInstructions: "",
  });
  const [captureMode, setCaptureMode] = useState<"scan" | "upload">(mode);
  const [engineLoading, setEngineLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [captureError, setCaptureError] = useState("");
  const [isCalculating, setIsCalculating] = useState(false);
  const [liveBodyRatio, setLiveBodyRatio] = useState<string | null>(null);
  const [validatingProgress, setValidatingProgress] = useState(0);
  const [submitError, setSubmitError] = useState("");
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<any>(null);
  const progressIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    (async () => {
      try {
        await initializeValidationEngine();
      } finally {
        setEngineLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web" && !permission) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  const currentStep = STEPS[stepIndex];
  const isMeasurementStep = currentStep.id === "measurements";
  const isSurveyStep = currentStep.id === "survey";

  const applyValidationError = (message: string) => {
    setValidationError(message);
    Alert.alert("Scan rejected", message);
    if (Platform.OS === "web" && typeof window !== "undefined" && window.alert) {
      window.alert(`Scan rejected: ${message}`);
    }
  };

  const handleScan = async () => {
    const currentStepId = currentStep.id as ScanStepId;

    if (!cameraRef.current) {
      setCaptureError("Camera not ready yet. Please wait a second.");
      return;
    }

    setCaptureError("");
    setValidationError("");
    setValidating(true);

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        skipProcessing: true,
      });
      const uri = photo?.uri;
      if (!uri) {
        throw new Error("Scan did not return an image URI.");
      }

      const validation = await validateCapturedShot(uri, currentStepId);
      if (!validation.valid) {
        applyValidationError(validation.error || "Invalid scan.");
        return;
      }

      setPhotos((prev) => ({ ...prev, [currentStepId]: uri }));
      setStepIndex((prev) => prev + 1);
    } catch (err) {
      const message = `Failed to capture scan: ${String(err)}`;
      setCaptureError(message);
      Alert.alert("Capture Error", message);
    } finally {
      setValidating(false);
    }
  };

  const handleWebScanComplete = (uri: string) => {
    const currentStepId = currentStep.id as ScanStepId;
    setValidationError("");
    setCaptureError("");
    setPhotos((prev) => ({ ...prev, [currentStepId]: uri }));
    setStepIndex((prev) => prev + 1);
  };

  const handleUploadImage = async () => {
    const currentStepId = currentStep.id as ScanStepId;
    setValidationError("");
    setCaptureError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const uri = result.assets[0].uri;
      setValidating(true);
      const validation = await validateCapturedShot(uri, currentStepId);
      if (!validation.valid) {
        applyValidationError(validation.error || "Invalid image.");
        return;
      }
      setPhotos((prev) => ({ ...prev, [currentStepId]: uri }));
      setStepIndex((prev) => prev + 1);
    } catch (err) {
      setCaptureError(`Upload failed: ${String(err)}`);
    } finally {
      setValidating(false);
    }
  };

  const handleSkipCurrent = () => {
    const firstStepId = STEPS[0]?.id;
    if (currentStep.id === firstStepId) return;
    setStepIndex((prev) => prev + 1);
  };

  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const handleFinish = async () => {
    setSubmitError("");
    try {
    const hasFaceOnly = scanMode === "face_only";
    const hasFrontHalves = !!(photos.front_upper && photos.front_lower);
    const hasAnyScan = hasFaceOnly ? !!photos.face : (hasFrontHalves || !!photos.face);
    if (!hasAnyScan) {
      setSubmitError("Please capture both Front – Upper Body and Front – Lower Body to continue.");
      Alert.alert(
        hasFaceOnly ? "Face scan required" : "Front scan required",
        hasFaceOnly
          ? "Please capture your face scan."
          : "Please capture both Front – Upper Body and Front – Lower Body to continue."
      );
      return;
    }

    const parsedHeight = Number(measurements.height);
    if (!hasFaceOnly) {
      if (!measurements.height) {
        setSubmitError("Height is required. Enter your height in cm to calculate body proportions.");
        Alert.alert(
          "Height Required",
          "Please enter your height so we can calculate your true proportions."
        );
        return;
      }
      if (!isFinite(parsedHeight) || parsedHeight <= 0) {
        setSubmitError("Please enter a valid numeric height in centimeters.");
        Alert.alert("Invalid Height", "Please enter a valid numeric height in centimeters.");
        return;
      }
    }

    let stitchedFront: string | null = null;
    let stitchedSide: string | null = null;
    if (photos.front_upper && photos.front_lower) {
      try {
        if (Platform.OS === "web") {
          stitchedFront = await stitchImagesWeb(photos.front_upper, photos.front_lower);
        } else if (backendUrl) {
          stitchedFront = await stitchImagesNative(
            photos.front_upper,
            photos.front_lower,
            backendUrl,
            accessToken ?? null
          );
        } else {
          Alert.alert("Stitch unavailable", "Backend URL not configured. Cannot stitch on this device.");
          return;
        }
      } catch (e) {
        setSubmitError(`Could not combine front photos: ${String(e)}`);
        Alert.alert("Stitch failed", `Could not combine front photos: ${String(e)}`);
        return;
      }
    }
    if (photos.side_upper && photos.side_lower) {
      try {
        if (Platform.OS === "web") {
          stitchedSide = await stitchImagesWeb(photos.side_upper, photos.side_lower);
        } else if (backendUrl) {
          stitchedSide = await stitchImagesNative(
            photos.side_upper,
            photos.side_lower,
            backendUrl,
            accessToken ?? null
          );
        }
      } catch {
        stitchedSide = photos.side_upper || photos.side_lower || null;
      }
    } else {
      stitchedSide = photos.side_upper || photos.side_lower || null;
    }

    const front = stitchedFront ?? photos.front ?? null;
    const side = stitchedSide ?? photos.side ?? null;

    let computedBodyMath: BodyMeasurements | null = null;
    setIsCalculating(true);
    try {
      if (front && isFinite(parsedHeight) && parsedHeight > 0) {
        const parsedLiveRatio =
          liveBodyRatio && isFinite(Number(liveBodyRatio)) ? Number(liveBodyRatio) : null;
        const declaredHipCm =
          measurements.hips && isFinite(Number(measurements.hips)) ? Number(measurements.hips) : null;
        computedBodyMath = await calculateBodyMath(front, parsedHeight, {
          fallbackRatio: parsedLiveRatio,
          declaredHipCm,
        });
      }
      const payload = {
        front,
        side,
        face: photos.face,
        front_upper: photos.front_upper,
        front_lower: photos.front_lower,
        side_upper: photos.side_upper,
        side_lower: photos.side_lower,
        measurements,
        calculatedMath: computedBodyMath,
        liveBodyRatio,
        survey,
      };
      await onComplete(payload);
    } catch (e) {
      if (mountedRef.current) {
        setSubmitError(String(e));
        Alert.alert("Submit failed", String(e));
      }
    } finally {
      if (mountedRef.current) setIsCalculating(false);
    }
    } catch (err) {
      if (mountedRef.current) {
        setIsCalculating(false);
        setSubmitError(String(err));
        Alert.alert("Submit failed", String(err));
      }
    }
  };

  if (engineLoading) {
    return (
      <View style={styles.loaderWrap}>
        <ActivityIndicator size="large" color="#ff006e" />
        <Text style={styles.loaderText}>Loading AI validation engine…</Text>
      </View>
    );
  }

  if (Platform.OS !== "web" && !permission) {
    return (
      <View style={styles.loaderWrap}>
        <ActivityIndicator size="large" color="#ff006e" />
        <Text style={styles.loaderText}>Requesting camera permissions…</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.stepCount}>Step {stepIndex + 1} of {STEPS.length}</Text>
      <Text style={styles.title}>{currentStep.label}</Text>
      <Text style={styles.desc}>{currentStep.desc}</Text>

      {validating ? (
        <View style={styles.validatingBox}>
          <ActivityIndicator color="#8338ec" size="large" />
          <Text style={styles.validatingText}>Validating pose & lighting…</Text>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: `${validatingProgress}%` }]} />
          </View>
        </View>
      ) : isMeasurementStep ? (
        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Height (cm) – required"
            placeholderTextColor="#888"
            keyboardType="numeric"
            value={measurements.height}
            onChangeText={(t) => setMeasurements({ ...measurements, height: t })}
          />
          <TextInput
            style={styles.input}
            placeholder="Chest (cm)"
            placeholderTextColor="#888"
            keyboardType="numeric"
            value={measurements.chest}
            onChangeText={(t) => setMeasurements({ ...measurements, chest: t })}
          />
          <TextInput
            style={styles.input}
            placeholder="Waist (cm)"
            placeholderTextColor="#888"
            keyboardType="numeric"
            value={measurements.waist}
            onChangeText={(t) => setMeasurements({ ...measurements, waist: t })}
          />
          <TextInput
            style={styles.input}
            placeholder="Hips (cm)"
            placeholderTextColor="#888"
            keyboardType="numeric"
            value={measurements.hips}
            onChangeText={(t) => setMeasurements({ ...measurements, hips: t })}
          />
          <View style={styles.optionalHintWrap}>
            <Text style={styles.optionalHintText}>
              Side and face scans are optional. Height is required for accurate body math.
            </Text>
          </View>
          {isCalculating ? (
            <View style={styles.calculatingWrap}>
              <ActivityIndicator color="#A990FF" />
              <Text style={styles.calculatingText}>Extracting measurements...</Text>
            </View>
          ) : (
            <>
              <Button
                title="Continue to Style Survey"
                onPress={() => setStepIndex((prev) => prev + 1)}
                color="#A990FF"
                disabled={scanMode !== "face_only" && !measurements.height?.trim()}
              />
              {scanMode !== "face_only" && !measurements.height?.trim() && (
                <Text style={styles.errorText}>Height is required. Enter your height in cm to continue.</Text>
              )}
            </>
          )}
        </View>
      ) : isSurveyStep ? (
        <View style={styles.form}>
          {scanMode !== "face_only" && (
            <>
              <Text style={styles.surveyLabel}>Height (cm) – required</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter height in cm"
                placeholderTextColor="#888"
                keyboardType="numeric"
                value={measurements.height}
                onChangeText={(t) => setMeasurements((prev) => ({ ...prev, height: t }))}
              />
            </>
          )}
          <Text style={styles.surveyLabel}>Preferred Fit</Text>
          <View style={styles.choiceRow}>
            {(["baggy", "regular", "slim"] as const).map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.choiceChip, survey.preferredFit === opt && styles.choiceChipSelected]}
                onPress={() => setSurvey((prev) => ({ ...prev, preferredFit: opt }))}
              >
                <Text style={styles.choiceChipText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.surveyLabel}>Favorite Palette</Text>
          <View style={styles.choiceRow}>
            {(["neutrals", "darks", "pastels"] as const).map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.choiceChip, survey.preferredPalette === opt && styles.choiceChipSelected]}
                onPress={() => setSurvey((prev) => ({ ...prev, preferredPalette: opt }))}
              >
                <Text style={styles.choiceChipText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.surveyLabel}>Go-to Aesthetic</Text>
          <View style={styles.choiceRow}>
            {(["streetwear", "minimalist", "techwear"] as const).map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.choiceChip, survey.preferredAesthetic === opt && styles.choiceChipSelected]}
                onPress={() => setSurvey((prev) => ({ ...prev, preferredAesthetic: opt }))}
              >
                <Text style={styles.choiceChipText}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.surveyLabel}>Custom styling notes (optional)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="e.g. Loose fit, formal event, avoid bright red"
            placeholderTextColor="#888"
            value={survey.customInstructions ?? ""}
            onChangeText={(t) => setSurvey((prev) => ({ ...prev, customInstructions: t }))}
            multiline
            numberOfLines={3}
          />

          {isCalculating ? (
            <View style={styles.calculatingWrap}>
              <ActivityIndicator color="#A990FF" />
              <Text style={styles.calculatingText}>Extracting measurements...</Text>
            </View>
          ) : (
            <>
              <Button
                title="Submit Profile"
                onPress={handleFinish}
                color="#A990FF"
              />
              {!!submitError && <Text style={styles.errorText}>{submitError}</Text>}
            </>
          )}
        </View>
      ) : (
        <View style={styles.scanBlock}>
          {captureMode === "scan" && Platform.OS === "web" ? (
            <LiveScanner
              stepId={currentStep.id as StepId}
              onCaptureSuccess={handleWebScanComplete}
            />
          ) : captureMode === "scan" && (!permission || !permission.granted) ? (
            <View style={styles.permissionBox}>
              <Text style={styles.errorText}>Camera permission is required for live scanning.</Text>
              <Button title="Enable camera access" onPress={requestPermission} color="#8338ec" />
            </View>
          ) : captureMode === "scan" ? (
            <>
              <View style={styles.cameraViewport}>
                <CameraView
                  ref={cameraRef}
                  style={styles.camera}
                  facing={currentStep.id === "side_upper" || currentStep.id === "side_lower" ? "back" : "front"}
                />
              </View>
              <Button title={`Scan ${currentStep.label}`} onPress={handleScan} color="#8338ec" />
            </>
          ) : (
            <Button title={`Upload ${currentStep.label}`} onPress={handleUploadImage} color="#8338ec" />
          )}
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeChip, captureMode === "scan" && styles.modeChipActive]}
              onPress={() => setCaptureMode("scan")}
            >
              <Text style={styles.modeChipText}>Live Scan</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeChip, captureMode === "upload" && styles.modeChipActive]}
              onPress={() => setCaptureMode("upload")}
            >
              <Text style={styles.modeChipText}>Upload Photos</Text>
            </TouchableOpacity>
            {currentStep.id !== STEPS[0]?.id && (
              <TouchableOpacity style={styles.skipChip} onPress={handleSkipCurrent}>
                <Text style={styles.skipChipText}>Skip</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {!!validationError && <Text style={styles.errorText}>{validationError}</Text>}
      {!!captureError && <Text style={styles.errorText}>{captureError}</Text>}

      <View style={styles.previewRow}>
        {(["front_upper", "front_lower", "side_upper", "side_lower", "face"] as const).map((shot) => (
          <View key={shot} style={styles.previewCell}>
            {photos[shot] ? (
              <Image source={{ uri: photos[shot] as string }} style={styles.previewThumb} />
            ) : (
              <View style={styles.previewPlaceholder}>
                <Text style={styles.previewPlaceholderText}>—</Text>
              </View>
            )}
            <Text style={styles.previewLabel}>{shot.replace("_", " ")}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  stepCount: { color: "#ff006e", fontWeight: "bold", marginBottom: 4 },
  title: { fontSize: 20, color: "#fff", fontWeight: "bold", marginBottom: 8 },
  desc: { color: "#aaaacc", marginBottom: 16 },
  loaderWrap: { alignItems: "center", paddingVertical: 20 },
  loaderText: { color: "#d6d6f0", marginTop: 8 },
  validatingBox: { alignItems: "center", paddingVertical: 20 },
  validatingText: { color: "#fff", marginTop: 10 },
  progressBarBg: {
    marginTop: 16,
    width: "100%",
    maxWidth: 280,
    height: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: "#A990FF",
    borderRadius: 999,
  },
  scanBlock: { gap: 12 },
  modeRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  modeChip: {
    borderWidth: 1,
    borderColor: "#2e2e44",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#121223",
  },
  modeChipActive: {
    borderColor: "#A990FF",
    backgroundColor: "rgba(169,144,255,0.18)",
  },
  modeChipText: {
    color: "#d6d6f0",
    fontSize: 11,
    fontWeight: "600",
  },
  skipChip: {
    borderWidth: 1,
    borderColor: "#5a3340",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "rgba(120,40,56,0.25)",
    marginLeft: "auto",
  },
  skipChipText: {
    color: "#ffb3c5",
    fontSize: 11,
    fontWeight: "700",
  },
  cameraViewport: {
    borderRadius: 0,
    overflow: "hidden",
    borderWidth: 0,
    borderColor: "transparent",
    width: "100%",
    height: 520,
    maxHeight: "75vh",
  },
  camera: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#090914",
  },
  spatialCameraWrap: {
    minHeight: 420,
    flex: 1,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    backgroundColor: "#090914",
  },
  permissionBox: { gap: 10 },
  liveRatioText: {
    color: "#a7ffd8",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  form: { gap: 12 },
  surveyLabel: {
    color: "#c9c9e6",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 8,
  },
  choiceRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  choiceChip: {
    borderWidth: 1,
    borderColor: "#32324a",
    backgroundColor: "#151526",
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  choiceChipSelected: {
    borderColor: "#A990FF",
    backgroundColor: "rgba(169,144,255,0.2)",
  },
  choiceChipText: {
    color: "#e5e5f7",
    fontSize: 11,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  optionalHintWrap: {
    marginTop: 4,
    marginBottom: 4,
  },
  optionalHintText: {
    color: "#9ca3c4",
    fontSize: 11,
  },
  input: {
    backgroundColor: "rgba(0,0,0,0.5)",
    color: "#fff",
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#333",
  },
  textArea: {
    minHeight: 72,
    textAlignVertical: "top",
  },
  errorText: {
    color: "#ff8aa0",
    marginTop: 10,
    fontSize: 12,
  },
  previewRow: {
    marginTop: 16,
    flexDirection: "row",
    gap: 8,
  },
  previewCell: {
    flex: 1,
    alignItems: "center",
  },
  previewThumb: {
    width: "100%",
    height: 70,
    borderRadius: 8,
    backgroundColor: "#121224",
  },
  previewPlaceholder: {
    width: "100%",
    height: 70,
    borderRadius: 8,
    backgroundColor: "#111122",
    alignItems: "center",
    justifyContent: "center",
  },
  previewPlaceholderText: {
    color: "#666",
  },
  previewLabel: {
    marginTop: 4,
    color: "#aaaacc",
    fontSize: 11,
    textTransform: "capitalize",
  },
  calculatingWrap: {
    alignItems: "center",
    marginTop: 20,
  },
  calculatingText: {
    color: "#fff",
    marginTop: 10,
    fontSize: 12,
  },
});