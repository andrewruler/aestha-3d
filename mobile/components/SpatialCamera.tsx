import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { validateLiveVideoFrame } from "../utils/visionValidation";

type SpatialCameraProps = {
  onCapture: (uri: string | null, bodyRatio: string | null) => void;
};

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2));
const REQUIRED_FRAMES = 20;

const SKELETON_PAIRS: [string, string][] = [
  ["left_shoulder", "right_shoulder"],
  ["left_shoulder", "left_elbow"],
  ["left_elbow", "left_wrist"],
  ["right_shoulder", "right_elbow"],
  ["right_elbow", "right_wrist"],
  ["left_shoulder", "left_hip"],
  ["right_shoulder", "right_hip"],
  ["left_hip", "right_hip"],
  ["left_hip", "left_knee"],
  ["left_knee", "left_ankle"],
  ["right_hip", "right_knee"],
  ["right_knee", "right_ankle"],
];

function calculateRatioFromOverlay(
  overlay?: { x: number; y: number; score: number; name?: string }[]
) {
  if (!overlay?.length) return null;
  const leftShoulder = overlay.find((kp) => kp.name === "left_shoulder" && kp.score > 0.35);
  const rightShoulder = overlay.find((kp) => kp.name === "right_shoulder" && kp.score > 0.35);
  const leftHip = overlay.find((kp) => kp.name === "left_hip" && kp.score > 0.35);
  const rightHip = overlay.find((kp) => kp.name === "right_hip" && kp.score > 0.35);

  if (!leftShoulder || !rightShoulder || !leftHip || !rightHip) return null;
  const shoulderWidth = distance(leftShoulder, rightShoulder);
  const hipWidth = distance(leftHip, rightHip);
  if (!isFinite(shoulderWidth) || !isFinite(hipWidth) || hipWidth <= 0) return null;
  return shoulderWidth / hipWidth;
}

type Kp = { x: number; y: number; score: number; name?: string };
const MIN_SCORE = 0.25;
const GOOD_SCORE = 0.5;

function drawKeypointOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: Kp[],
  width: number,
  height: number
) {
  ctx.clearRect(0, 0, width, height);
  if (!overlay?.length) return;

  const byName = new Map<string | undefined, Kp>();
  overlay.forEach((kp) => {
    if (kp.name != null) byName.set(kp.name, kp);
  });

  // Skeleton lines
  ctx.lineWidth = 2.5;
  SKELETON_PAIRS.forEach(([a, b]) => {
    const p1 = byName.get(a);
    const p2 = byName.get(b);
    if (!p1 || !p2 || p1.score < MIN_SCORE || p2.score < MIN_SCORE) return;
    ctx.strokeStyle = p1.score >= GOOD_SCORE && p2.score >= GOOD_SCORE ? "#22c55e" : "#ef4444";
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  });

  // Points: green = good, red = low
  overlay.forEach((p) => {
    if (p.score < MIN_SCORE) return;
    ctx.fillStyle = p.score >= GOOD_SCORE ? "#22c55e" : "#ef4444";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  });
}

function WebSpatialCamera({ onCapture }: SpatialCameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lockedFramesRef = useRef(0);
  const hasCapturedRef = useRef(false);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [feedback, setFeedback] = useState("Position your full body in frame.");

  const stopLoop = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (!mounted) return;
        streamRef.current = stream;
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      } catch (e) {
        setError(`Webcam unavailable: ${String(e)}`);
      }
    };

    const captureCurrentFrame = () => {
      try {
        const videoEl = videoRef.current;
        if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
          onCapture(null, null);
          return;
        }
        const canvas = document.createElement("canvas");
        canvas.width = videoEl.videoWidth;
        canvas.height = videoEl.videoHeight;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          onCapture(null, null);
          return;
        }
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const lastResultRatio = calculateRatioFromOverlay(lastOverlayRef.current || undefined);
        onCapture(canvas.toDataURL("image/jpeg", 0.9), lastResultRatio != null ? lastResultRatio.toFixed(2) : null);
      } catch {
        onCapture(null, null);
      }
    };

    const loop = async () => {
      const videoEl = videoRef.current;
      const canvasEl = canvasRef.current;
      if (videoEl && videoEl.readyState >= 2) {
        const result = await validateLiveVideoFrame(videoEl, "front");
        lastOverlayRef.current = (result.overlay as Kp[]) || null;

        if (canvasEl && videoEl.videoWidth && videoEl.videoHeight) {
          if (canvasEl.width !== videoEl.videoWidth || canvasEl.height !== videoEl.videoHeight) {
            canvasEl.width = videoEl.videoWidth;
            canvasEl.height = videoEl.videoHeight;
          }
          const ctx = canvasEl.getContext("2d");
          if (ctx && result.overlay?.length) {
            drawKeypointOverlay(ctx, result.overlay as Kp[], canvasEl.width, canvasEl.height);
          }
        }

        if (result.valid) {
          lockedFramesRef.current += 1;
          const pct = Math.min(100, (lockedFramesRef.current / REQUIRED_FRAMES) * 100);
          setProgress(pct);
          setFeedback(result.hint || "Great. Hold still...");
          if (lockedFramesRef.current >= REQUIRED_FRAMES && !hasCapturedRef.current) {
            hasCapturedRef.current = true;
            setFeedback("Scan locked. Capturing...");
            stopLoop();
            stopStream();
            captureCurrentFrame();
            return;
          }
        } else {
          lockedFramesRef.current = Math.max(0, lockedFramesRef.current - 2);
          const pct = Math.min(100, (lockedFramesRef.current / REQUIRED_FRAMES) * 100);
          setProgress(pct);
          setFeedback(result.hint || result.error || "Adjust your position.");
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    start();
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      mounted = false;
      stopLoop();
      stopStream();
    };
  }, [onCapture, stopLoop, stopStream]);

  return (
    <View style={styles.webRoot}>
      <View style={styles.videoContainer}>
        <video ref={videoRef} style={styles.webVideo as any} muted playsInline />
        <canvas ref={canvasRef} style={styles.keypointCanvas as any} />
      </View>
      <View style={styles.statusStrip}>
        {!!error && <Text style={styles.errorText}>{error}</Text>}
        <Text style={styles.feedbackText}>{feedback}</Text>
        <View style={styles.progressBarBg}>
          <View style={[styles.progressBarFill, { width: `${progress}%` }]} />
        </View>
      </View>
    </View>
  );
}

const lastOverlayRef: { current: Kp[] | null } = { current: null };

let VisionCamera: any = null;
if (Platform.OS !== "web") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  VisionCamera = require("react-native-vision-camera");
}

function NativeSpatialCamera({ onCapture }: SpatialCameraProps) {
  const { Camera, useCameraDevice } = VisionCamera;
  const device = useCameraDevice("front");
  const cameraRef = useRef<any>(null);
  const [hasPermission, setHasPermission] = useState(false);
  const [countdown, setCountdown] = useState(2.5);
  const [isCapturing, setIsCapturing] = useState(false);

  useEffect(() => {
    (async () => {
      const status = await Camera.requestCameraPermission();
      setHasPermission(status === "granted");
    })();
  }, [Camera]);

  if (!hasPermission || !device) return <Text>No Camera Access</Text>;

  useEffect(() => {
    if (!hasPermission || !cameraRef.current || isCapturing) return;
    const interval = setInterval(() => {
      setCountdown((prev) => {
        const next = prev - 0.1;
        if (next <= 0 && !isCapturing) {
          setIsCapturing(true);
          (async () => {
            try {
              const photo = await cameraRef.current.takePhoto?.();
              const uri = photo?.path ? `file://${photo.path}` : null;
              onCapture(uri, null);
            } catch {
              onCapture(null, null);
            }
          })();
          clearInterval(interval);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [hasPermission, isCapturing, onCapture]);

  return (
    <View style={styles.nativeRoot}>
      <Camera ref={cameraRef} style={StyleSheet.absoluteFill} device={device} isActive photo />
      <View style={styles.nativeStatus}>
        <Text style={styles.feedbackText}>
          {isCapturing ? "Capturing..." : `Auto-capturing in ${Math.max(0, countdown).toFixed(1)}s`}
        </Text>
        <ActivityIndicator color="#A990FF" />
      </View>
    </View>
  );
}

export default function SpatialCamera(props: SpatialCameraProps) {
  if (Platform.OS === "web") {
    return <WebSpatialCamera {...props} />;
  }
  return <NativeSpatialCamera {...props} />;
}

const styles = StyleSheet.create({
  webRoot: {
    flex: 1,
    minHeight: 320,
    backgroundColor: "#090914",
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  videoContainer: {
    flex: 1,
    position: "relative",
    minHeight: 280,
  },
  webVideo: {
    width: "100%",
    height: "100%",
    minHeight: 280,
    objectFit: "cover",
    backgroundColor: "#090914",
  },
  keypointCanvas: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    pointerEvents: "none",
  },
  statusStrip: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    gap: 8,
  },
  feedbackText: {
    color: "#fff",
    fontSize: 13,
    marginBottom: 8,
  },
  progressBarBg: {
    width: "100%",
    height: 8,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: "#A990FF",
  },
  errorText: {
    color: "#ff9bb1",
    fontSize: 12,
  },
  nativeRoot: {
    flex: 1,
    minHeight: 320,
    borderRadius: 12,
    overflow: "hidden",
  },
  nativeStatus: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: "rgba(0,0,0,0.6)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});