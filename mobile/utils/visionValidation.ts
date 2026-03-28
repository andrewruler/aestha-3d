import { Platform } from "react-native";
import * as tf from "@tensorflow/tfjs";
import * as poseDetection from "@tensorflow-models/pose-detection";

export type StepId = "front" | "front_upper" | "front_lower" | "side" | "side_upper" | "side_lower" | "face" | "measurements" | "survey";
export type ValidationResult = {
  valid: boolean;
  error?: string;
  hint?: string;
  meta?: Record<string, number>;
  overlay?: Array<{ x: number; y: number; score: number; name?: string }>;
};

type VisionGlobalState = {
  detectorPromise: Promise<poseDetection.PoseDetector | null> | null;
  webglLoaded: boolean;
  backendInitialized: boolean;
};

const visionState: VisionGlobalState =
  ((globalThis as any).__AESTHA_VISION_STATE__ as VisionGlobalState | undefined) ??
  {
    detectorPromise: null,
    webglLoaded: false,
    backendInitialized: false,
  };
(globalThis as any).__AESTHA_VISION_STATE__ = visionState;

let detectorPromise: Promise<poseDetection.PoseDetector | null> | null = visionState.detectorPromise;

const CORE_CONFIDENCE = 0.5;
const EXTREMITY_CONFIDENCE = 0.35;
const DARK_THRESHOLD = 40;
const BRIGHT_THRESHOLD = 240;

const loadImage = (imageUri: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imageUri;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to read image data."));
  });

const getScore = (keypoints: any[], name: string, fallbackIndex: number) =>
  keypoints.find((kp) => kp.name === name)?.score ?? keypoints[fallbackIndex]?.score ?? 0;

const validateKeypointsForStep = (keypoints: any[], stepId: StepId): ValidationResult => {
  const nose = getScore(keypoints, "nose", 0);
  const leftEye = getScore(keypoints, "left_eye", 1);
  const rightEye = getScore(keypoints, "right_eye", 2);
  const leftShoulder = getScore(keypoints, "left_shoulder", 5);
  const rightShoulder = getScore(keypoints, "right_shoulder", 6);
  const leftWrist = getScore(keypoints, "left_wrist", 9);
  const rightWrist = getScore(keypoints, "right_wrist", 10);
  const leftHip = getScore(keypoints, "left_hip", 11);
  const rightHip = getScore(keypoints, "right_hip", 12);
  const leftAnkle = getScore(keypoints, "left_ankle", 15);
  const rightAnkle = getScore(keypoints, "right_ankle", 16);

  // --- Split steps: keep precision high (many points, same thresholds as full-body where applicable) ---
  if (stepId === "front_upper") {
    if (nose < CORE_CONFIDENCE) {
      return {
        valid: false,
        error: "Head is cut off.",
        hint: "Frame from head to chest. Include your face and shoulders.",
      };
    }
    if (leftShoulder < CORE_CONFIDENCE || rightShoulder < CORE_CONFIDENCE) {
      return {
        valid: false,
        error: "Both shoulders must be clearly visible.",
        hint: "Include both shoulders in frame (upper body only). Same precision as full-body scan.",
      };
    }
    const leftElbow = getScore(keypoints, "left_elbow", 7);
    const rightElbow = getScore(keypoints, "right_elbow", 8);
    if (leftElbow < EXTREMITY_CONFIDENCE || rightElbow < EXTREMITY_CONFIDENCE) {
      return {
        valid: false,
        error: "Arms not fully in frame.",
        hint: "Keep both arms visible from shoulder to elbow for accurate proportions.",
      };
    }
    if (leftWrist < EXTREMITY_CONFIDENCE || rightWrist < EXTREMITY_CONFIDENCE) {
      return {
        valid: false,
        error: "Hands/wrists not visible.",
        hint: "Drop arms naturally so wrists are detectable.",
      };
    }
    return { valid: true };
  }

  if (stepId === "front_lower") {
    if (leftHip < CORE_CONFIDENCE || rightHip < CORE_CONFIDENCE) {
      return {
        valid: false,
        error: "Both hips must be clearly visible.",
        hint: "Frame from waist down. Include hips and legs. Same precision as full-body scan.",
      };
    }
    const leftKnee = getScore(keypoints, "left_knee", 13);
    const rightKnee = getScore(keypoints, "right_knee", 14);
    const kneeOk = leftKnee >= EXTREMITY_CONFIDENCE && rightKnee >= EXTREMITY_CONFIDENCE;
    if (!kneeOk) {
      return {
        valid: false,
        error: "Both knees must be in frame.",
        hint: "Include hips and both knees for accurate lower-body proportions.",
      };
    }
    const ankleOk = leftAnkle >= EXTREMITY_CONFIDENCE && rightAnkle >= EXTREMITY_CONFIDENCE;
    if (!ankleOk) {
      return {
        valid: false,
        error: "Both ankles/feet must be visible.",
        hint: "Step back slightly or tilt camera so both feet are in frame.",
      };
    }
    return { valid: true };
  }

  if (stepId === "side_upper") {
    const leftSideOk =
      leftShoulder >= CORE_CONFIDENCE && leftHip >= CORE_CONFIDENCE;
    const rightSideOk =
      rightShoulder >= CORE_CONFIDENCE && rightHip >= CORE_CONFIDENCE;
    if (!leftSideOk && !rightSideOk) {
      return {
        valid: false,
        error: "Full upper side profile required.",
        hint: "Turn 90° so one full side (shoulder through hip) is visible.",
      };
    }
    const leftElbow = getScore(keypoints, "left_elbow", 7);
    const rightElbow = getScore(keypoints, "right_elbow", 8);
    const armOk = leftSideOk ? leftElbow >= EXTREMITY_CONFIDENCE : rightElbow >= EXTREMITY_CONFIDENCE;
    if (!armOk) {
      return {
        valid: false,
        error: "Arm on camera side not fully visible.",
        hint: "Keep the arm closest to the camera in frame from shoulder to elbow.",
      };
    }
    return { valid: true };
  }

  if (stepId === "side_lower") {
    const leftKnee = getScore(keypoints, "left_knee", 13);
    const rightKnee = getScore(keypoints, "right_knee", 14);
    const leftSideOk =
      leftHip >= CORE_CONFIDENCE &&
      (leftKnee >= EXTREMITY_CONFIDENCE || leftAnkle >= EXTREMITY_CONFIDENCE);
    const rightSideOk =
      rightHip >= CORE_CONFIDENCE &&
      (rightKnee >= EXTREMITY_CONFIDENCE || rightAnkle >= EXTREMITY_CONFIDENCE);
    if (!leftSideOk && !rightSideOk) {
      return {
        valid: false,
        error: "Full lower side profile required.",
        hint: "Frame from waist down so hip and leg (knee or ankle) on one side are visible.",
      };
    }
    return { valid: true };
  }

  if (stepId === "front") {
    if (nose < CORE_CONFIDENCE) {
      return {
        valid: false,
        error: "Head is cut off.",
        hint: "Tilt the camera up slightly to include your face.",
      };
    }

    if (leftAnkle < EXTREMITY_CONFIDENCE || rightAnkle < EXTREMITY_CONFIDENCE) {
      const missing =
        leftAnkle < EXTREMITY_CONFIDENCE
          ? rightAnkle < EXTREMITY_CONFIDENCE
            ? "both feet"
            : "left foot"
          : "right foot";
      return {
        valid: false,
        error: `Cannot see your ${missing}.`,
        hint: "Step backward so your ankles are in the frame.",
      };
    }

    if (leftShoulder < CORE_CONFIDENCE || rightShoulder < CORE_CONFIDENCE) {
      const missing = leftShoulder < CORE_CONFIDENCE ? "left shoulder" : "right shoulder";
      return {
        valid: false,
        error: `Cannot see your ${missing}.`,
        hint: "Ensure your upper body is fully in the frame.",
      };
    }

    if (leftHip < CORE_CONFIDENCE || rightHip < CORE_CONFIDENCE) {
      return {
        valid: false,
        error: "Hips are obscured.",
        hint: "Move objects blocking your waist/hips.",
      };
    }

    if (leftWrist < EXTREMITY_CONFIDENCE || rightWrist < EXTREMITY_CONFIDENCE) {
      const missing = leftWrist < EXTREMITY_CONFIDENCE ? "left hand" : "right hand";
      return {
        valid: false,
        error: `Cannot track your ${missing}.`,
        hint: "Drop your arms naturally at your sides.",
      };
    }
  }

  if (stepId === "side") {
    if (nose < CORE_CONFIDENCE) {
      return {
        valid: false,
        error: "Head is cut off.",
        hint: "Keep your side profile fully framed.",
      };
    }

    const leftSideVisible =
      leftShoulder >= CORE_CONFIDENCE &&
      leftHip >= CORE_CONFIDENCE &&
      leftAnkle >= EXTREMITY_CONFIDENCE;
    const rightSideVisible =
      rightShoulder >= CORE_CONFIDENCE &&
      rightHip >= CORE_CONFIDENCE &&
      rightAnkle >= EXTREMITY_CONFIDENCE;

    if (!leftSideVisible && !rightSideVisible) {
      return {
        valid: false,
        error: "Side profile is incomplete.",
        hint: "Ensure your shoulder, hip, and foot are all visible from the side.",
      };
    }

    const activeWristScore = leftSideVisible ? leftWrist : rightWrist;
    if (activeWristScore < EXTREMITY_CONFIDENCE) {
      return {
        valid: false,
        error: "Arm is hidden.",
        hint: "Relax the arm closest to the camera so it is visible.",
      };
    }
  }

  if (stepId === "face") {
    if (nose < CORE_CONFIDENCE || (leftEye < CORE_CONFIDENCE && rightEye < CORE_CONFIDENCE)) {
      return {
        valid: false,
        error: "Face is not clear. Move closer and keep your face centered.",
        hint: "Bring your face to center and avoid backlighting.",
      };
    }
  }

  return {
    valid: true,
    meta: {
      nose,
      leftEye,
      rightEye,
      leftShoulder,
      rightShoulder,
      leftWrist,
      rightWrist,
      leftHip,
      rightHip,
      leftAnkle,
      rightAnkle,
    },
  };
};

const computeAverageLuminance = (
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number
): number => {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to initialize canvas context.");
  }

  const targetWidth = 256;
  const ratio = sourceHeight / sourceWidth;
  canvas.width = targetWidth;
  canvas.height = Math.max(1, Math.round(targetWidth * ratio));

  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  let totalLuminance = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    totalLuminance += 0.299 * r + 0.587 * g + 0.114 * b;
  }

  return totalLuminance / (data.length / 4);
};

const ensureDetector = async (): Promise<poseDetection.PoseDetector | null> => {
  if (Platform.OS !== "web") return null;
  if (!detectorPromise) {
    detectorPromise = (async () => {
      if (!visionState.webglLoaded) {
        await import("@tensorflow/tfjs-backend-webgl");
        visionState.webglLoaded = true;
      }
      await tf.ready();
      if (!visionState.backendInitialized && tf.getBackend() !== "webgl") {
        await tf.setBackend("webgl");
        visionState.backendInitialized = true;
      }
      return poseDetection.createDetector(
        poseDetection.SupportedModels.MoveNet,
        {
          modelType: poseDetection.movenet.modelType.SINGLEPOSE_LIGHTNING,
          enableSmoothing: true,
        }
      );
    })();
    visionState.detectorPromise = detectorPromise;
  }
  return detectorPromise;
};

export const initializeValidationEngine = async () => {
  await ensureDetector();
};

// Backward-compatible alias for modules expecting a MediaPipe-style initializer.
export const initializeMediaPipe = async () => ensureDetector();

export const validatePose = async (imageUri: string, stepId: StepId): Promise<ValidationResult> => {
  if (Platform.OS !== "web" || stepId === "measurements") return { valid: true };

  try {
    const detector = await ensureDetector();
    if (!detector) return { valid: true };

    const img = await loadImage(imageUri);
    const poses = await detector.estimatePoses(img);

    if (!poses?.length) {
      return { valid: false, error: "No person detected. Please step into frame." };
    }

    const keypoints = poses[0].keypoints ?? [];
    return validateKeypointsForStep(keypoints, stepId);
  } catch (err) {
    return { valid: false, error: `Pose validation failed: ${String(err)}` };
  }
};

export const validateLighting = async (imageUri: string): Promise<ValidationResult> => {
  if (Platform.OS !== "web") return { valid: true };

  try {
    const img = await loadImage(imageUri);
    const avgLuminance = computeAverageLuminance(img, img.width, img.height);

    if (avgLuminance < DARK_THRESHOLD) {
      return { valid: false, error: "Photo is too dark. Turn on lights and try again.", meta: { avgLuminance } };
    }

    if (avgLuminance > BRIGHT_THRESHOLD) {
      return { valid: false, error: "Photo is too bright or washed out. Reduce direct light.", meta: { avgLuminance } };
    }

    return { valid: true, meta: { avgLuminance } };
  } catch (err) {
    return { valid: false, error: `Lighting validation failed: ${String(err)}` };
  }
};

export const validateLiveVideoFrame = async (
  videoEl: HTMLVideoElement,
  stepId: StepId
): Promise<ValidationResult> => {
  if (Platform.OS !== "web") return { valid: true };
  if (videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
    return { valid: false, error: "Waiting for camera stream..." };
  }

  try {
    const detector = await ensureDetector();
    if (!detector) return { valid: true };

    const poses = await detector.estimatePoses(videoEl);
    if (!poses?.length) {
      return { valid: false, error: "No person detected. Step fully into frame." };
    }

    const keypoints = poses[0].keypoints ?? [];
    const overlay = keypoints.map((kp: any) => ({
      x: kp.x,
      y: kp.y,
      score: kp.score ?? 0,
      name: kp.name,
    }));

    const poseResult = validateKeypointsForStep(keypoints, stepId);
    if (!poseResult.valid) return { ...poseResult, overlay };

    const avgLuminance = computeAverageLuminance(videoEl, videoEl.videoWidth, videoEl.videoHeight);
    if (avgLuminance < DARK_THRESHOLD) {
      return { valid: false, error: "Too dark. Add light to continue.", meta: { avgLuminance } };
    }
    if (avgLuminance > BRIGHT_THRESHOLD) {
      return { valid: false, error: "Too bright. Reduce harsh light.", meta: { avgLuminance } };
    }

    return {
      valid: true,
      hint: stepId === "face" ? "Hold still and keep your face centered." : "Perfect. Hold still...",
      meta: {
        ...(poseResult.meta ?? {}),
        avgLuminance,
      },
      overlay,
    };
  } catch (err) {
    return { valid: false, error: `Live scan error: ${String(err)}` };
  }
};

export const validateCapturedShot = async (
  imageUri: string,
  stepId: StepId
): Promise<ValidationResult> => {
  const poseResult = await validatePose(imageUri, stepId);
  if (!poseResult.valid) return poseResult;

  const lightResult = await validateLighting(imageUri);
  if (!lightResult.valid) return lightResult;

  return {
    valid: true,
    meta: {
      ...(poseResult.meta ?? {}),
      ...(lightResult.meta ?? {}),
    },
  };
};