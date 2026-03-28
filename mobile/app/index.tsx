import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import CaptureWizard, { CapturePayload } from "../components/CaptureWizard";
import { BACKEND_URL } from "../src/config";
import Avatar3D from "../components/Avatar3D";
import CartBottomSheet from "@/components/CartBottomSheet";
import InsightsWorkspace from "@/components/InsightsWorkspace";
import StudioSpotlight from "@/components/StudioSpotlight";
import StudioHeroCard from "@/components/StudioHeroCard";
import CategoryCarousels from "@/components/CategoryCarousels";
import OutfitLayers, { OutfitSlot } from "@/components/OutfitLayers";
import { useCatalog } from "@/hooks/useCatalog";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { normalizeAnalysisPayload } from "@/utils/apiGuards";
import { AppTheme } from "@/constants/theme";
import { loadScanState, saveScanState, clearScanState } from "@/utils/scanPersistence";

type CatalogItem = {
  id: string;
  brand: string;
  name: string;
  price: string;
  image: string;
  label: string;
  category?: "tops" | "bottoms" | "one-pieces";
  tryon_image_url?: string;
};

type SavedLook = {
  id: string;
  image: string;
  garmentName: string;
  createdAt: number;
  jobId?: string;
};

type ActivityEntry = {
  id: string;
  text: string;
  tone: "info" | "success" | "error";
  createdAt: number;
  meta?: Record<string, unknown>;
};

type AppTab = "studio" | "insights" | "wardrobe";

export type OutfitConcept = {
  aesthetic_archetype?: string;
  description?: string;
  ideal_specs?: {
    top?: { material?: string; cut?: string; color_palette?: string };
    bottom?: { material?: string; cut?: string; color_palette?: string };
  };
  semantic_matches?: { top?: CatalogItem[]; bottom?: CatalogItem[] };
};

type AnalysisResponse = {
  status?: string;
  avatar_url?: string | null;
  analysis?: {
    style_archetype?: {
      mbti_equivalent?: string;
      color_season?: string;
      silhouette_geometry?: string;
    };
    idealized_outfit?: {
      top?: { concept?: string; search_vector?: string };
      bottom?: { concept?: string; search_vector?: string };
    };
    spatial_analysis?: {
      body_shape?: string;
      color_season?: string;
      geometry_advice?: string;
      fit_advice?: string;
    };
    style_synthesis?: {
      overall_vibe?: string;
      stylist_rationale?: string;
      outfit?: { category?: string; description?: string; search_term?: string }[];
    };
  };
  semantic_matches?: {
    top?: CatalogItem[];
    bottom?: CatalogItem[];
  };
  auto_selected_garment?: CatalogItem | null;
  outfit_concepts?: OutfitConcept[];
};

type TryOnStartResponse = {
  status?: string;
  job_id?: string;
  result_image_url?: string;
  message?: string;
  details?: { message?: string };
};

const parseJsonSafe = (raw: string) => {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const dedupeCatalog = (items: CatalogItem[]) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!item?.id) return false;
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
};

const isOuterLayer = (item: CatalogItem) => {
  const text = `${item.name || ""} ${item.label || ""}`.toLowerCase();
  return (
    text.includes("jacket") ||
    text.includes("coat") ||
    text.includes("blazer") ||
    text.includes("cardigan") ||
    text.includes("hoodie") ||
    text.includes("sweater") ||
    (item.category || "") === "one-pieces"
  );
};

type SpotlightStep = "scan" | "archive" | "synthesis" | "done";

export default function HomeScreen() {
  const { user, accessToken, isAuthReady, hasSeenTutorial, markTutorialSeen } = useAuth();
  const { addItem: addToBag, items: cartItems } = useCart();
  const { width } = useWindowDimensions();
  const isDesktop = width > 980;
  const [activeTab, setActiveTab] = useState<AppTab>("studio");
  const [spotlightStep, setSpotlightStep] = useState<SpotlightStep>("scan");
  const [cartSheetOpen, setCartSheetOpen] = useState(false);

  const [hasScanned, setHasScanned] = useState(false);
  const [wizardActive, setWizardActive] = useState(false);
  const [wizardMode, setWizardMode] = useState<"scan" | "upload">("scan");
  const [wizardScanMode, setWizardScanMode] = useState<"face_only" | "full_body" | "all_profiles">("all_profiles");
  const [capturedPayload, setCapturedPayload] = useState<CapturePayload | null>(null);
  const [outfitLayers, setOutfitLayers] = useState<OutfitSlot<CatalogItem>[]>(() => [
    { id: "top", label: "Top", garment: null },
    { id: "bottom", label: "Bottom", garment: null },
    { id: "outer", label: "Outer Layer", garment: null },
  ]);
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPollingTryOn, setIsPollingTryOn] = useState(false);
  const [tryOnJobId, setTryOnJobId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResponse | null>(null);
  const [tryOnResult, setTryOnResult] = useState<string | null>(null);
  const [tryOnError, setTryOnError] = useState<string | null>(null);
  const [tryOnGuestMessage, setTryOnGuestMessage] = useState<string | null>(null);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollingMountedRef = useRef(true);
  const hasHydratedRef = useRef(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (spotlightStep === "done") {
      markTutorialSeen();
    }
  }, [spotlightStep, markTutorialSeen]);

  // Hydrate from AsyncStorage on mount (instant restore)
  useEffect(() => {
    if (hasHydratedRef.current) return;
    hasHydratedRef.current = true;
    loadScanState().then((s) => {
      if (!s || !s.hasScanned) return;
      setHasScanned(s.hasScanned);
      if (s.capturedPayload) setCapturedPayload(s.capturedPayload);
      if (s.outfitLayers?.length) setOutfitLayers(s.outfitLayers as OutfitSlot<CatalogItem>[]);
      if (s.analysisResult) setAnalysisResult(s.analysisResult as AnalysisResponse);
    }).catch(() => {});
  }, []);

  // Save to AsyncStorage when scan state changes (debounced)
  useEffect(() => {
    if (!hasScanned && !capturedPayload) return;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      saveScanState({
        version: 1,
        hasScanned,
        capturedPayload,
        outfitLayers,
        analysisResult,
        savedAt: Date.now(),
      }).catch(() => {});
      saveTimeoutRef.current = null;
    }, 500);
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [hasScanned, capturedPayload, outfitLayers, analysisResult]);

  // Sync outfit/analysis to backend when logged in (debounced, skip initial load to avoid overwriting)
  const hasLoadedProfileRef = useRef(false);
  useEffect(() => {
    if (!user || !accessToken || !hasScanned) return;
    if (!hasLoadedProfileRef.current) {
      hasLoadedProfileRef.current = true;
      return;
    }
    const t = setTimeout(() => {
      fetch(`${BACKEND_URL}/me/profile`, {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ outfit_layers: outfitLayers, analysis_result: analysisResult }),
      }).catch(() => {});
    }, 1000);
    return () => clearTimeout(t);
  }, [user, accessToken, hasScanned, outfitLayers, analysisResult]);

  const toSavedLook = (item: any): SavedLook => ({
    id: item?.id || `${Date.now()}-${Math.random()}`,
    image: item?.image_url || item?.image || "",
    garmentName: item?.garment_name || item?.garmentName || "Untitled Look",
    createdAt: item?.created_at ? Date.parse(item.created_at) : item?.createdAt || Date.now(),
    jobId: item?.job_id || item?.jobId || undefined,
  });

  const toActivityEntry = (item: any): ActivityEntry => ({
    id: item?.id || `${Date.now()}-${Math.random()}`,
    text: item?.text || "Activity",
    tone: (item?.tone as ActivityEntry["tone"]) || "info",
    createdAt: item?.created_at ? Date.parse(item.created_at) : item?.createdAt || Date.now(),
    meta: item?.meta || undefined,
  });

  const primaryImageUri =
    capturedPayload?.front ?? capturedPayload?.side ?? capturedPayload?.face ?? null;

  const addActivity = useCallback((
    text: string,
    tone: ActivityEntry["tone"] = "info",
    persist = true
  ) => {
    setActivity((prev) =>
      [{ id: `${Date.now()}-${Math.random()}`, text, tone, createdAt: Date.now() }, ...prev].slice(
        0,
        12
      )
    );

    if (persist && user && accessToken) {
      fetch(`${BACKEND_URL}/me/activity`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ text, tone }),
      }).catch(() => {
        // Non-blocking best-effort sync; local activity still works.
      });
    }
  }, [user, accessToken]);

  const { catalog, catalogLoading, catalogError, reloadCatalog } = useCatalog(addActivity);

  useEffect(() => {
    if (!user || !accessToken) return;

    const loadPersistedData = async () => {
      try {
        const [wardrobeRes, activityRes, profileRes] = await Promise.all([
          fetch(`${BACKEND_URL}/me/wardrobe`, {
            headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
          }),
          fetch(`${BACKEND_URL}/me/activity?limit=50`, {
            headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
          }),
          fetch(`${BACKEND_URL}/me/profile`, {
            headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
          }),
        ]);

        const wardrobeRaw = await wardrobeRes.text();
        const activityRaw = await activityRes.text();
        const profileRaw = await profileRes.text();
        const wardrobeJson = parseJsonSafe(wardrobeRaw);
        const activityJson = parseJsonSafe(activityRaw);
        const profileJson = parseJsonSafe(profileRaw);

        if (wardrobeRes.ok && Array.isArray(wardrobeJson?.looks)) {
          setSavedLooks(wardrobeJson.looks.map(toSavedLook));
        }
        if (activityRes.ok && Array.isArray(activityJson?.events)) {
          setActivity(activityJson.events.map(toActivityEntry));
        }
        if (profileRes.ok && profileJson?.profile) {
          const p = profileJson.profile;
          setHasScanned(true);
          if (p.front_url || p.side_url || p.face_url) {
            setCapturedPayload({
              front: p.front_url || null,
              side: p.side_url || null,
              face: p.face_url || null,
              front_upper: null,
              front_lower: null,
              side_upper: null,
              side_lower: null,
              measurements: p.measurements || { height: "", chest: "", waist: "", hips: "" },
              calculatedMath: p.calculated_math || null,
              liveBodyRatio: p.live_body_ratio || null,
              survey: p.survey || { preferredFit: "", preferredPalette: "", preferredAesthetic: "" },
            });
          }
          if (p.analysis_result) setAnalysisResult(p.analysis_result as AnalysisResponse);
          if (Array.isArray(p.outfit_layers) && p.outfit_layers.length > 0) {
            setOutfitLayers(p.outfit_layers as OutfitSlot<CatalogItem>[]);
          }
        }
      } catch {
        // Silent fallback to local-only state.
      }
    };

    loadPersistedData();
  }, [user, accessToken]);

  const resetSession = useCallback(() => {
    setHasScanned(false);
    setWizardActive(false);
    setCapturedPayload(null);
    setOutfitLayers([
      { id: "top", label: "Top", garment: null as CatalogItem | null },
      { id: "bottom", label: "Bottom", garment: null },
      { id: "outer", label: "Outer Layer", garment: null },
    ]);
    setActiveSlotId(null);
    setAnalysisResult(null);
    setTryOnResult(null);
    setTryOnError(null);
    setTryOnJobId(null);
    setIsPollingTryOn(false);
    clearScanState();
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  const primaryGarment = useMemo((): CatalogItem | null => {
    const top = outfitLayers.find((s) => s.id === "top")?.garment;
    const outer = outfitLayers.find((s) => s.id === "outer")?.garment;
    const bottom = outfitLayers.find((s) => s.id === "bottom")?.garment;
    const firstExtra = outfitLayers.find((s) => !["top", "bottom", "outer"].includes(s.id))?.garment;
    return (top ?? outer ?? bottom ?? firstExtra ?? null) as CatalogItem | null;
  }, [outfitLayers]);

  const handleStartScan = (
    mode: "scan" | "upload" = "scan",
    scanMode: "face_only" | "full_body" | "all_profiles" = "all_profiles"
  ) => {
    setWizardMode(mode);
    setWizardScanMode(scanMode);
    resetSession();
    setWizardActive(true);
    setActiveTab("studio");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    addActivity(mode === "scan" ? "Started live scan wizard." : "Started upload-based wizard.");
  };

  const appendImage = async (
    formData: FormData,
    uri: string,
    filename: string,
    key: string
  ) => {
    if (Platform.OS === "web") {
      const response = await fetch(uri);
      const blob = await response.blob();
      const file =
        typeof File !== "undefined"
          ? new File([blob], filename, { type: blob.type || "image/jpeg" })
          : blob;
      formData.append(key, file as any);
    } else {
      formData.append(key, {
        uri,
        name: filename,
        type: "image/jpeg",
      } as any);
    }
  };

  const handleScanComplete = async (payload: CapturePayload) => {
    try {
      setCapturedPayload(payload);
      setWizardActive(false);
      setHasScanned(true);
      setTryOnResult(null);
      setTryOnError(null);
      setTryOnGuestMessage(null);
      addActivity("Spatial profile captured.", "success");

      if (!user || !accessToken) {
        addActivity(
          user
            ? "Session refreshing. Please wait a moment and try Submit again."
            : "Guest mode: profile saved locally. Log in anytime to run cloud AI analysis."
        );
        return;
      }

    const primaryUri = payload.front ?? payload.side ?? payload.face ?? null;
    if (!primaryUri) return;

    setIsAnalyzing(true);
    try {
      const formData = new FormData();
      await appendImage(formData, primaryUri, "profile.jpg", "image");
      if (payload.front) await appendImage(formData, payload.front, "front.jpg", "front_image");
      if (payload.side) await appendImage(formData, payload.side, "side.jpg", "side_image");
      if (payload.face) await appendImage(formData, payload.face, "face.jpg", "face_image");

      if (payload.measurements.height) formData.append("height_cm", payload.measurements.height);
      if (payload.measurements.chest) formData.append("chest_cm", payload.measurements.chest);
      if (payload.measurements.waist) formData.append("waist_cm", payload.measurements.waist);
      if (payload.calculatedMath?.shoulderCm) {
        formData.append("shoulder_cm", String(payload.calculatedMath.shoulderCm));
      }
      if (payload.calculatedMath?.hipCm) {
        formData.append("hip_cm", String(payload.calculatedMath.hipCm));
      }
      if (payload.liveBodyRatio) {
        formData.append("shoulder_hip_ratio", payload.liveBodyRatio);
      }
      formData.append("gender", "unknown");
      if (payload.survey?.preferredFit) {
        formData.append("fit_preference", payload.survey.preferredFit);
        formData.append("preferred_fit", payload.survey.preferredFit);
      }
      if (payload.survey?.preferredPalette) {
        formData.append("preferred_palette", payload.survey.preferredPalette);
      }
      if (payload.survey?.preferredAesthetic) {
        formData.append("aesthetic", payload.survey.preferredAesthetic);
        formData.append("preferred_aesthetic", payload.survey.preferredAesthetic);
      }
      if (payload.survey?.customInstructions?.trim()) {
        formData.append("custom_instructions", payload.survey.customInstructions.trim());
      }

      const response = await fetch(`${BACKEND_URL}/analyze`, {
        method: "POST",
        body: formData,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const raw = await response.text();
      const parsed = parseJsonSafe(raw);
      const normalized = normalizeAnalysisPayload(parsed);
      if (!response.ok || !normalized.ok) {
        throw new Error(normalized.error || `Analysis failed (HTTP ${response.status})`);
      }
      const safeResponse = {
        status: "success",
        analysis: normalized.analysis as AnalysisResponse["analysis"],
        avatar_url: normalized.avatarUrl ?? null,
        semantic_matches: normalized.semanticMatches as AnalysisResponse["semantic_matches"],
        auto_selected_garment: (normalized.autoSelected as CatalogItem | null | undefined) ?? null,
        outfit_concepts: (normalized.outfitConcepts as OutfitConcept[] | undefined) ?? undefined,
      } as AnalysisResponse;
      setAnalysisResult(safeResponse);
      const autoSelected = safeResponse?.auto_selected_garment;
      let layersToSave = outfitLayers;
      if (autoSelected?.id) {
        layersToSave = outfitLayers.map((s) =>
          s.id === "top" ? { ...s, garment: autoSelected as CatalogItem | null } : s
        );
        setOutfitLayers(layersToSave);
        addActivity(`Auto-selected garment from semantic stylist: ${autoSelected.name}.`, "success");
      }
      addActivity("AI stylist analysis completed.", "success");
      setActiveTab("insights");

      // Persist profile to backend for cross-device/session restore
      try {
        const profileForm = new FormData();
        if (payload.front) await appendImage(profileForm, payload.front, "front.jpg", "front_image");
        if (payload.side) await appendImage(profileForm, payload.side, "side.jpg", "side_image");
        if (payload.face) await appendImage(profileForm, payload.face, "face_image.jpg", "face_image");
        profileForm.append(
          "payload_json",
          JSON.stringify({
            measurements: payload.measurements,
            calculated_math: payload.calculatedMath,
            survey: payload.survey,
            live_body_ratio: payload.liveBodyRatio,
            analysis_result: safeResponse,
            outfit_layers: layersToSave,
          })
        );
        await fetch(`${BACKEND_URL}/me/profile`, {
          method: "POST",
          headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` },
          body: profileForm,
        });
      } catch {
        // Non-blocking; local persistence already saved
      }
    } catch (e) {
      Alert.alert("Analysis Failed", String(e));
      addActivity("AI analysis failed.", "error");
    } finally {
      setIsAnalyzing(false);
    }
    } catch (outer) {
      setIsAnalyzing(false);
      Alert.alert("Error", String(outer));
    }
  };

  const handleGenerateTryOn = async () => {
    setTryOnGuestMessage(null);
    setTryOnError(null);
    try {
      if (!user || !accessToken) {
        const msg = "Try-on synthesis uses secure cloud processing. Log in to generate synthesis.";
        setTryOnGuestMessage(msg);
        Alert.alert("Login required", msg);
        return;
      }
      if (!capturedPayload?.front || !primaryGarment) {
        Alert.alert("Missing Data", "Complete your scan and add at least one garment to your outfit layers.");
        return;
      }
      setTryOnResult(null);
      setIsProcessing(true);
      setTryOnJobId(null);
      addActivity(`Starting try-on for ${primaryGarment.name}.`);
      const formData = new FormData();
      await appendImage(formData, capturedPayload.front, "user_highres.jpg", "user_image");
      formData.append("garment_image_url", primaryGarment.tryon_image_url ?? primaryGarment.image);
      if (primaryGarment.id) formData.append("garment_id", primaryGarment.id);
      formData.append("category", primaryGarment.category || "tops");
      formData.append("clothing_item", primaryGarment.label); // compatibility fallback

      const response = await fetch(`${BACKEND_URL}/try-on`, {
        method: "POST",
        body: formData,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const raw = await response.text();
      const json = parseJsonSafe(raw) as TryOnStartResponse;

      if (!response.ok) {
        const message =
          json?.message ||
          json?.details?.message ||
          `Try-on failed (HTTP ${response.status})`;
        throw new Error(message);
      }

      // Backward-compatible: some backends may still respond synchronously.
      if (json?.status === "completed" && json?.result_image_url) {
        setTryOnResult(json.result_image_url);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        addActivity(`Try-on completed for ${primaryGarment.name}.`, "success");
        setActiveTab("wardrobe");
        return;
      }

      if (!json?.job_id) {
        throw new Error(json?.message || "Try-on did not return a job id.");
      }

      setTryOnJobId(json.job_id);
      setIsPollingTryOn(true);
      addActivity(`Try-on job queued: ${json.job_id}`);
    } catch (e) {
      const msg = String(e);
      setTryOnError(msg);
      Alert.alert("Synthesis Failed", msg);
      addActivity("Try-on synthesis failed.", "error");
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    if (!tryOnJobId || !accessToken || !user) return;

    pollingMountedRef.current = true;
    let inFlight = false;
    const stopPolling = () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (pollingMountedRef.current) setIsPollingTryOn(false);
    };

    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch(`${BACKEND_URL}/try-on/status/${tryOnJobId}`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
        });
        const raw = await response.text();
        const json = parseJsonSafe(raw) as TryOnStartResponse;

        if (!pollingMountedRef.current) return;
        if (!response.ok || json?.status === "error") {
          const message =
            json?.message ||
            json?.details?.message ||
            `Try-on status failed (HTTP ${response.status})`;
          throw new Error(message);
        }

        if (json?.status === "completed" && json?.result_image_url) {
          if (!pollingMountedRef.current) return;
          setTryOnResult(json.result_image_url);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          addActivity("Try-on rendering finished.", "success");
          setActiveTab("wardrobe");
          stopPolling();
          setTryOnJobId(null);
          return;
        }
      } catch (error) {
        if (!pollingMountedRef.current) return;
        const msg = String(error);
        setTryOnError(msg);
        addActivity("Try-on polling failed.", "error");
        stopPolling();
        setTryOnJobId(null);
      } finally {
        inFlight = false;
      }
    };

    tick();
    pollIntervalRef.current = setInterval(tick, 3000);

    return () => {
      pollingMountedRef.current = false;
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [tryOnJobId, accessToken, user, addActivity]);

  const spatial = analysisResult?.analysis?.spatial_analysis;
  const synthesis = analysisResult?.analysis?.style_synthesis;
  const styleArchetype = analysisResult?.analysis?.style_archetype;
  const semanticMatches = analysisResult?.semantic_matches;
  const categorizedCatalog = useMemo(() => {
    const semanticTop = semanticMatches?.top || [];
    const semanticBottom = semanticMatches?.bottom || [];
    const catalogTop = catalog.filter((x) => x.category === "tops" && !isOuterLayer(x));
    const catalogBottom = catalog.filter((x) => x.category === "bottoms");
    const catalogOuter = catalog.filter((x) => isOuterLayer(x));
    return {
      tops: dedupeCatalog([...semanticTop, ...catalogTop]),
      bottoms: dedupeCatalog([...semanticBottom, ...catalogBottom]),
      outer: dedupeCatalog(catalogOuter),
    };
  }, [catalog, semanticMatches]);
  const completionScore = [
    !!capturedPayload?.front,
    !!analysisResult,
    !!primaryGarment,
    !!tryOnResult,
  ].filter(Boolean).length;

  const milestoneText = useMemo(() => {
    if (completionScore >= 4) return "Studio cycle complete";
    if (completionScore >= 2) return "Profile in progress";
    return "Setup pending";
  }, [completionScore]);

  const handleOpenMenu = () => {
    router.push("/settings");
  };

  const handleOpenProfile = () => {
    if (user) {
      router.push("/profile");
      return;
    }
    router.push("/login");
  };

  const handleSaveCurrentLook = () => {
    if (!tryOnResult) return;
    const garmentName = primaryGarment?.name || "Untitled Look";
    const localLook: SavedLook = {
      id: `${Date.now()}`,
      image: tryOnResult,
      garmentName,
      createdAt: Date.now(),
      jobId: tryOnJobId || undefined,
    };
    setSavedLooks((prev) => [localLook, ...prev]);
    addActivity(`Saved look: ${garmentName}.`, "success", false);

    if (user && accessToken) {
      fetch(`${BACKEND_URL}/me/wardrobe`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          image_url: tryOnResult,
          garment_name: garmentName,
          job_id: tryOnJobId,
          aesthetic: styleArchetype?.mbti_equivalent ?? styleArchetype?.silhouette_geometry ?? undefined,
        }),
      })
        .then((res) => res.text())
        .then((raw) => {
          const json = parseJsonSafe(raw);
          if (json?.look) {
            const synced = toSavedLook(json.look);
            setSavedLooks((prev) => [synced, ...prev.filter((x) => x.id !== localLook.id)]);
          }
        })
        .catch(() => {
          // Keep local look if network sync fails.
        });
    }
  };

  const pickFromInsights = (category: "tops" | "bottoms" | "one-pieces") => {
    const match = catalog.find((item) => (item.category || "tops") === category);
    if (!match) {
      Alert.alert("No match", `No ${category} items are available in the archive right now.`);
      return;
    }
    const slotId = category === "bottoms" ? "bottom" : category === "one-pieces" ? "outer" : "top";
    setOutfitLayers((prev) => prev.map((s) => (s.id === slotId ? { ...s, garment: match } : s)));
    setActiveTab("studio");
    addActivity(`Selected ${match.name} from AI insights.`);
  };

  return (
    <View style={styles.root}>
      <View style={styles.authStrip}>
        <Text style={styles.authStripText}>
          {!isAuthReady
            ? "Loading secure session..."
            : user
            ? `Signed in as ${user.name}${hasSeenTutorial ? "" : " • tutorial recommended"}`
            : "Guest mode active. Log in to persist wardrobe and profile preferences."}
        </Text>
        <TouchableOpacity
          style={styles.authStripButton}
          onPress={() => {
            if (!user) {
              router.push("/login");
              return;
            }
            if (!hasSeenTutorial) {
              router.push("/tutorial");
              return;
            }
            router.push("/profile");
          }}
        >
          <Text style={styles.authStripButtonText}>
            {!user ? "LOGIN" : !hasSeenTutorial ? "TUTORIAL" : "PROFILE"}
          </Text>
        </TouchableOpacity>
      </View>
      <View style={styles.topNav}>
        {[
          { id: "studio", icon: "cube-outline", label: "Studio" },
          { id: "insights", icon: "bulb-outline", label: "Insights" },
          { id: "wardrobe", icon: "shirt-outline", label: "Wardrobe" },
        ].map((tab) => {
          if (tab.id === "wardrobe" && !hasScanned) return null;
          const selected = activeTab === (tab.id as AppTab);
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.navPill, selected && styles.navPillActive]}
              onPress={() => setActiveTab(tab.id as AppTab)}
            >
              <Ionicons
                name={tab.icon as any}
                size={14}
                color={selected ? "#000" : "#d2d2ea"}
                style={{ marginRight: 6 }}
              />
              <Text style={[styles.navPillText, selected && styles.navPillTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Workflow</Text>
            <Text style={styles.kpiValue}>{milestoneText}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Completion</Text>
            <Text style={styles.kpiValue}>{completionScore}/4</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Saved Looks</Text>
            <Text style={styles.kpiValue}>{savedLooks.length}</Text>
          </View>
        </View>

        <View style={[
          styles.mainContainer,
          isDesktop && !wizardActive && styles.mainContainerDesktop,
        ]}>
          <View style={[styles.column, wizardActive && styles.columnFullWidth]}>
            {!hasScanned ? (
              <StudioHeroCard
                onStartScan={(scanMode) => handleStartScan("scan", scanMode)}
                onUpload={(scanMode) => handleStartScan("upload", scanMode)}
              />
            ) : (
              <View style={styles.profileCard}>
                <View style={styles.profileHeader}>
                  <Text style={styles.sectionTitle}>SPATIAL PROFILE</Text>
                  <TouchableOpacity onPress={resetSession}>
                    <Text style={styles.recalText}>Recalibrate</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.avatarPlaceholder}>
                  {primaryImageUri ? (
                    <Image source={{ uri: primaryImageUri }} style={styles.profilePreview} />
                  ) : (
                    <Ionicons name="body-outline" size={80} color="#333" />
                  )}
                  <Text style={styles.avatarLabel}>Mesh Locked: Active</Text>
                </View>

                <View style={styles.mathRow}>
                  <View style={styles.mathStat}>
                    <Text style={styles.mathLabel}>HEIGHT</Text>
                    <Text style={styles.mathValue}>{capturedPayload?.measurements.height || "--"} cm</Text>
                  </View>
                  <View style={styles.mathStat}>
                    <Text style={styles.mathLabel}>SHOULDER</Text>
                    <Text style={styles.mathValue}>
                      {capturedPayload?.calculatedMath?.shoulderCm || "--"} cm
                    </Text>
                  </View>
                  <View style={styles.mathStat}>
                    <Text style={styles.mathLabel}>WAIST</Text>
                    <Text style={styles.mathValue}>{capturedPayload?.measurements.waist || "--"} cm</Text>
                  </View>
                  <View style={styles.mathStat}>
                    <Text style={styles.mathLabel}>HIP</Text>
                    <Text style={styles.mathValue}>{capturedPayload?.calculatedMath?.hipCm || "--"} cm</Text>
                  </View>
                </View>

                {!capturedPayload?.calculatedMath && (
                  <View style={styles.mathWarningBadge}>
                    <Ionicons name="warning-outline" size={14} color="#ffc57a" />
                    <Text style={styles.mathWarningText}>
                      Shoulder/hip math is missing. Recalibrate in brighter light and keep full body visible.
                    </Text>
                  </View>
                )}
                {capturedPayload?.calculatedMath?.source === "ratio_estimate" && (
                  <View style={styles.mathInfoBadge}>
                    <Ionicons name="information-circle-outline" size={14} color="#9ec7ff" />
                    <Text style={styles.mathInfoText}>
                      Using native ratio-based estimate. Entering hip size improves precision.
                    </Text>
                  </View>
                )}

                <View style={{ marginTop: 16 }}>
                  <Suspense
                    fallback={
                      <View style={[styles.avatarPlaceholder, { justifyContent: "center" }]}>
                        <ActivityIndicator size="large" color="#A990FF" />
                      </View>
                    }
                  >
                    <Avatar3D
                      shoulderCm={capturedPayload?.calculatedMath?.shoulderCm}
                      hipCm={capturedPayload?.calculatedMath?.hipCm}
                      bodyRatio={
                        Number(
                          capturedPayload?.calculatedMath?.calculatedRatio ||
                            capturedPayload?.liveBodyRatio ||
                            0
                        ) || undefined
                      }
                      modelUrl={
                        analysisResult?.avatar_url && BACKEND_URL
                          ? `${BACKEND_URL}${analysisResult.avatar_url}`
                          : undefined
                      }
                    />
                  </Suspense>
                </View>

                {isAnalyzing && (
                  <View style={styles.loadingInline}>
                    <ActivityIndicator color="#A990FF" />
                    <Text style={styles.loadingInlineText}>Running stylist intelligence...</Text>
                  </View>
                )}

                {!!spatial && (
                  <View style={styles.analysisCard}>
                    <Text style={styles.analysisTitle}>{spatial.body_shape || "Body Profile"}</Text>
                    {!!spatial.color_season && (
                      <Text style={styles.analysisChip}>Color Season: {spatial.color_season}</Text>
                    )}
                    <Text style={styles.analysisText}>
                      {spatial.geometry_advice || spatial.fit_advice || "No geometry advice generated yet."}
                    </Text>
                  </View>
                )}

                {!!synthesis && (
                  <View style={styles.analysisCard}>
                    <Text style={styles.analysisTitle}>{synthesis.overall_vibe || "Style Synthesis"}</Text>
                    {(synthesis.outfit || []).map((item, idx) => (
                      <Text key={`${item.category}-${idx}`} style={styles.analysisText}>
                        • {item.category || "item"}: {item.description || item.search_term || "suggestion"}
                      </Text>
                    ))}
                    {!!synthesis.stylist_rationale && (
                      <Text style={[styles.analysisText, { marginTop: 8 }]}>
                        {synthesis.stylist_rationale}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            )}

            {wizardActive && (
              <View style={styles.wizardCard}>
                <CaptureWizard
                  onComplete={handleScanComplete}
                  mode={wizardMode}
                  scanMode={wizardScanMode}
                  backendUrl={BACKEND_URL}
                  accessToken={accessToken ?? null}
                />
              </View>
            )}

            {!!tryOnGuestMessage && (
              <View style={styles.guestMessageWrap}>
                <Text style={styles.guestMessageText}>{tryOnGuestMessage}</Text>
              </View>
            )}
            {!!tryOnError && <Text style={styles.errorText}>{tryOnError}</Text>}

            {!!tryOnResult && (
              <View style={styles.resultCard}>
                <Text style={styles.sectionTitle}>SYNTHESIS COMPLETE</Text>
                <Image source={{ uri: tryOnResult }} style={styles.resultImage} />
                <TouchableOpacity style={styles.secondaryButton} onPress={handleSaveCurrentLook}>
                  <Text style={styles.secondaryButtonText}>Save to Wardrobe</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={() => {
                    if (!primaryGarment) return;
                    addToBag({
                      id: primaryGarment.id,
                      title: primaryGarment.name,
                      image: tryOnResult,
                      price: primaryGarment.price || "$--",
                    });
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                    addActivity("Added synthesized look to bag.", "success", false);
                    router.push("/cart" as any);
                  }}
                >
                  <Text style={styles.secondaryButtonText}>Add to Bag</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryButton} onPress={() => setTryOnResult(null)}>
                  <Text style={styles.secondaryButtonText}>Discard & Try Another</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {!wizardActive && (
          <View style={[styles.column, { opacity: hasScanned ? 1 : 0.95 }]}>
            {activeTab === "studio" && (
              <>
                {!hasScanned ? (
                  <View style={styles.scanPromptCard}>
                    <Ionicons name="scan-outline" size={48} color={AppTheme.dark.primary} style={{ marginBottom: 12 }} />
                    <Text style={styles.scanPromptTitle}>Complete Your Scan First</Text>
                    <Text style={styles.scanPromptText}>
                      Closet picks and synthesis will appear here once you finish capturing your profile.
                    </Text>
                    <Text style={styles.scanPromptSub}>
                      Choose face-only, full body, or all profiles when you start.
                    </Text>
                  </View>
                ) : (
                  <>
                    {!!catalogError && (
                      <View style={styles.inlineErrorCard}>
                        <Text style={styles.inlineErrorText}>{catalogError}</Text>
                        <TouchableOpacity style={styles.inlineRetryButton} onPress={reloadCatalog}>
                          <Text style={styles.inlineRetryText}>RETRY</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                    {catalogLoading ? (
                      <ActivityIndicator color="#A990FF" style={{ margin: 20 }} />
                    ) : (
                      <>
                        <OutfitLayers<CatalogItem>
                          slots={outfitLayers}
                          activeSlotId={activeSlotId}
                          onSlotPress={setActiveSlotId}
                          onSlotsChange={setOutfitLayers}
                          onAddLayer={() =>
                            setOutfitLayers((prev) => [
                              ...prev,
                              {
                                id: `extra-${Date.now()}`,
                                label: `Layer ${prev.length + 1}`,
                                garment: null,
                              },
                            ])
                          }
                        />
                        <CategoryCarousels
                          tops={categorizedCatalog.tops}
                          bottoms={categorizedCatalog.bottoms}
                          outer={categorizedCatalog.outer}
                          selectedId={activeSlotId ? outfitLayers.find((s) => s.id === activeSlotId)?.garment?.id ?? null : primaryGarment?.id ?? null}
                          onSelect={(item) => {
                            const garment = item as CatalogItem;
                            if (activeSlotId) {
                              setOutfitLayers((prev) =>
                                prev.map((s) => (s.id === activeSlotId ? { ...s, garment } : s))
                              );
                              setActiveSlotId(null);
                            } else {
                              const slotId = garment.category === "bottoms" ? "bottom" : isOuterLayer(garment) ? "outer" : "top";
                              setOutfitLayers((prev) =>
                                prev.map((s) => (s.id === slotId ? { ...s, garment } : s))
                              );
                            }
                          }}
                        />
                      </>
                    )}
                    {!!tryOnGuestMessage && (
                      <View style={styles.guestMessageWrap}>
                        <Text style={styles.guestMessageText}>{tryOnGuestMessage}</Text>
                      </View>
                    )}
                    {!!tryOnError && (
                      <View style={styles.inlineErrorCard}>
                        <Text style={styles.inlineErrorText}>{tryOnError}</Text>
                        <TouchableOpacity style={styles.inlineRetryButton} onPress={handleGenerateTryOn}>
                          <Text style={styles.inlineRetryText}>RETRY TRY-ON</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                    <View style={styles.actionCard}>
                      <Text style={styles.actionHint}>
                        {!isAuthReady
                          ? "Checking session..."
                          : isPollingTryOn
                            ? `Rendering try-on job ${tryOnJobId ?? ""}...`
                            : !user
                              ? "Guest mode active. Login is optional, but required for cloud try-on."
                              : primaryGarment
                                ? "Ready to synthesize. Try-on uses your primary layer (top preferred)."
                                : "Tap a layer slot, then pick a garment from the categories below."}
                      </Text>
                      <TouchableOpacity
                        style={[
                          styles.primaryAction,
                          (!isAuthReady || !primaryGarment || isProcessing || isPollingTryOn) && styles.primaryActionDisabled,
                        ]}
                        onPress={handleGenerateTryOn}
                        disabled={!isAuthReady || !primaryGarment || isProcessing || isPollingTryOn}
                      >
                        {isProcessing || isPollingTryOn ? (
                          <ActivityIndicator color="#000" />
                        ) : (
                          <>
                            <Ionicons name="sparkles" size={20} color="#000" style={{ marginRight: 8 }} />
                            <Text style={styles.primaryActionText}>GENERATE SYNTHESIS</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </>
            )}

            {activeTab === "insights" && (
              <InsightsWorkspace
                styleArchetype={styleArchetype}
                synthesisOutfit={synthesis?.outfit}
                outfitConcepts={analysisResult?.outfit_concepts}
                semanticTop={(semanticMatches?.top || []).map((x) => ({
                  id: x.id,
                  name: x.name,
                  brand: x.brand,
                  image: x.image,
                }))}
                semanticBottom={(semanticMatches?.bottom || []).map((x) => ({
                  id: x.id,
                  name: x.name,
                  brand: x.brand,
                  image: x.image,
                }))}
                onPickCategory={pickFromInsights}
                onSelectSemantic={(itemId: string, itemFromConcept?) => {
                  const match = itemFromConcept ?? [...(semanticMatches?.top || []), ...(semanticMatches?.bottom || [])].find(
                    (x) => x.id === itemId
                  );
                  if (!match) return;
                  const slotId = (match as CatalogItem).category === "bottoms" ? "bottom" : isOuterLayer(match as CatalogItem) ? "outer" : "top";
                  setOutfitLayers((prev) => prev.map((s) => (s.id === slotId ? { ...s, garment: match as CatalogItem } : s)));
                  setActiveTab("studio");
                  addActivity(`Selected ${match.name} from semantic matches.`, "success");
                }}
              />
            )}

            {activeTab === "wardrobe" && (
              <>
                <View style={styles.workspaceCard}>
                  <Text style={styles.workspaceTitle}>Saved Wardrobe Looks</Text>
                  {!!savedLooks.length ? (
                    <View style={styles.savedGrid}>
                      {savedLooks.map((look) => (
                        <View key={look.id} style={styles.savedItem}>
                          <Image source={{ uri: look.image }} style={styles.savedItemImage} />
                          <Text style={styles.savedItemText} numberOfLines={1}>
                            {look.garmentName}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.workspaceEmpty}>
                      No saved looks yet. Generate a synthesis, then save it here.
                    </Text>
                  )}
                  <TouchableOpacity
                    style={styles.lookbookLink}
                    onPress={() => router.push("/lookbook" as any)}
                  >
                    <Text style={styles.lookbookLinkText}>Open The Lookbook →</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.workspaceCard}>
                  <Text style={styles.workspaceTitle}>Recent Activity</Text>
                  {!!activity.length ? (
                    activity.map((entry) => (
                      <View key={entry.id} style={styles.activityLine}>
                        <View
                          style={[
                            styles.activityDot,
                            entry.tone === "success"
                              ? styles.activityDotSuccess
                              : entry.tone === "error"
                                ? styles.activityDotError
                                : styles.activityDotInfo,
                          ]}
                        />
                        <Text style={styles.activityText}>{entry.text}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.workspaceEmpty}>No activity yet in this session.</Text>
                  )}
                </View>
              </>
            )}
          </View>
          )}
        </View>
      </ScrollView>

      {!hasSeenTutorial && spotlightStep !== "done" && (
        <StudioSpotlight
          step={spotlightStep}
          visible
          onDismiss={() => setSpotlightStep("done")}
          onNext={() => {
            if (spotlightStep === "scan") setSpotlightStep("archive");
            else if (spotlightStep === "archive") setSpotlightStep("synthesis");
            else setSpotlightStep("done");
          }}
        />
      )}

      <CartBottomSheet
        visible={cartSheetOpen}
        onClose={() => setCartSheetOpen(false)}
        onCheckout={async () => {
          setCartSheetOpen(false);
          if (!user || !accessToken) {
            Alert.alert("Sign in", "Log in to checkout.");
            return;
          }
          try {
            const res = await fetch(`${BACKEND_URL}/checkout/create-session`, {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                Authorization: `Bearer ${accessToken}`,
              },
              body: JSON.stringify({
                items: cartItems.map((i) => ({
                  id: i.id,
                  title: i.title,
                  price: i.price,
                  image: i.image,
                })),
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (data?.url) {
              if (Platform.OS === "web" && typeof (globalThis as any).open === "function") {
                (globalThis as any).open(data.url);
              }
              return;
            }
            Alert.alert(
              "Checkout",
              data?.message || "Wire Stripe or RevenueCat to enable checkout."
            );
          } catch {
            Alert.alert("Checkout", "Could not start checkout. Try again later.");
          }
        }}
        onOpenFullCart={() => {
          setCartSheetOpen(false);
          router.push("/cart" as any);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: AppTheme.dark.bg },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "web" ? 20 : 56,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.dark.borderSoft,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  topNav: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.dark.borderSoft,
  },
  authStrip: {
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.dark.borderSoft,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  authStripText: {
    color: "#9b9bb6",
    fontSize: 11,
    flex: 1,
  },
  authStripButton: {
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#11111b",
  },
  authStripButtonText: {
    color: "#dcdcff",
    fontSize: 10,
    letterSpacing: 0.8,
    fontWeight: "700",
  },
  navPill: {
    borderWidth: 1,
    borderColor: "#2c2c44",
    backgroundColor: "#11111b",
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  navPillActive: {
    backgroundColor: "#A990FF",
    borderColor: "#A990FF",
  },
  navPillText: {
    color: "#d2d2ea",
    fontSize: 12,
    fontWeight: "700",
  },
  navPillTextActive: {
    color: "#000",
  },
  logo: { color: "#FFFFFF", fontSize: 16, fontWeight: "800", letterSpacing: 5.5 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 36 },
  kpiRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 18,
    flexWrap: "wrap",
  },
  kpiCard: {
    backgroundColor: "#10101a",
    borderWidth: 1,
    borderColor: "#202036",
    borderRadius: 14,
    padding: 12,
    minWidth: 160,
    flexGrow: 1,
  },
  kpiLabel: {
    color: "#8f8fb4",
    fontSize: 11,
    marginBottom: 6,
  },
  kpiValue: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  mainContainer: { gap: 24 },
  columnFullWidth: { flex: 1, width: "100%" },
  scanPromptCard: {
    backgroundColor: AppTheme.dark.surface,
    borderRadius: AppTheme.radius.lg,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: AppTheme.dark.borderSoft,
  },
  scanPromptTitle: {
    color: AppTheme.dark.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  scanPromptText: {
    color: AppTheme.dark.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 8,
  },
  scanPromptSub: {
    color: AppTheme.dark.textSubtle,
    fontSize: 12,
    textAlign: "center",
  },
  mainContainerDesktop: {
    flexDirection: "row",
    alignItems: "flex-start",
    maxWidth: 1200,
    alignSelf: "center",
    width: "100%",
  },
  column: { flex: 1, gap: 24 },
  sectionTitle: {
    color: "#666666",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
    marginBottom: 12,
  },
  heroScanner: {
    backgroundColor: "#0f1018",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#24263a",
  },
  scannerReticle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(169, 144, 255, 0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "rgba(169, 144, 255, 0.3)",
  },
  heroTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "700", marginBottom: 8 },
  heroSub: { color: "#a3a6c2", fontSize: 14, textAlign: "center", marginBottom: 24, lineHeight: 20 },
  heroButton: {
    backgroundColor: "#A990FF",
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 100,
  },
  heroButtonText: { color: "#07070b", fontWeight: "800", fontSize: 12, letterSpacing: 0.9 },
  spotlightRing: {
    position: "absolute",
    top: 195,
    width: 220,
    height: 52,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(169, 144, 255, 0.52)",
    backgroundColor: "rgba(169, 144, 255, 0.08)",
  },
  altHeroButton: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#353a58",
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: "#14182a",
  },
  altHeroButtonText: {
    color: "#d7d7ef",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  onboardingRail: {
    width: "100%",
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: "#2b2b40",
    paddingTop: 14,
    gap: 8,
  },
  onboardingStep: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  onboardingStepIndex: {
    color: "#A990FF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  onboardingStepText: {
    color: "#b8b8d2",
    fontSize: 11,
  },
  wizardCard: {
    backgroundColor: "#0f1018",
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: "#24263a",
  },
  profileCard: {
    backgroundColor: "#0f1018",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "#24263a",
  },
  profileHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  recalText: { color: "#A990FF", fontSize: 12, fontWeight: "600" },
  avatarPlaceholder: {
    height: 220,
    backgroundColor: "#0a0b12",
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#20243a",
    overflow: "hidden",
  },
  profilePreview: { width: "100%", height: "100%", resizeMode: "cover" },
  avatarLabel: {
    color: "#444",
    fontSize: 10,
    letterSpacing: 1,
    marginTop: 12,
    textTransform: "uppercase",
    position: "absolute",
    bottom: 12,
  },
  mathRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#101522",
    paddingHorizontal: 10,
    paddingVertical: 14,
    borderRadius: 16,
  },
  mathStat: { alignItems: "center" },
  mathLabel: { color: "#666", fontSize: 10, letterSpacing: 1, marginBottom: 4 },
  mathValue: { color: "#FFF", fontSize: 16, fontWeight: "600" },
  carouselContainer: { paddingHorizontal: 10, gap: 16 },
  catalogErrorText: {
    color: "#8f8fa8",
    fontSize: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  inlineErrorCard: {
    borderWidth: 1,
    borderColor: "rgba(255,123,146,0.4)",
    backgroundColor: "rgba(255,123,146,0.1)",
    borderRadius: 12,
    padding: 10,
    marginHorizontal: 10,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  inlineErrorText: {
    color: "#ffd0d9",
    fontSize: 12,
    flex: 1,
  },
  inlineRetryButton: {
    borderWidth: 1,
    borderColor: "#6a3e49",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#2a1418",
  },
  inlineRetryText: {
    color: "#ffd3dc",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  emptyStateCard: {
    marginHorizontal: 10,
    borderWidth: 1,
    borderColor: "#2a2a3d",
    backgroundColor: "#10101a",
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  emptyStateTitle: {
    color: "#f0f0ff",
    fontSize: 14,
    fontWeight: "700",
  },
  emptyStateText: {
    color: "#9ea0bf",
    fontSize: 12,
    lineHeight: 18,
  },
  secondaryButtonPill: {
    marginTop: 2,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#1a1a28",
  },
  secondaryButtonPillText: {
    color: "#dcdcff",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  garmentCard: {
    width: 220,
    backgroundColor: "#121212",
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#222",
  },
  garmentCardSelected: { borderColor: "#A990FF" },
  garmentImage: { width: "100%", height: 260, backgroundColor: "#1A1A1A" },
  garmentInfo: { padding: 16 },
  garmentBrand: {
    color: "#A990FF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 4,
  },
  garmentName: { color: "#FFFFFF", fontSize: 14, fontWeight: "500", marginBottom: 8 },
  garmentPrice: { color: "#888888", fontSize: 13 },
  selectedBadge: {
    position: "absolute",
    top: 12,
    right: 12,
    backgroundColor: "#A990FF",
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  resultCard: {
    backgroundColor: "#121212",
    borderRadius: 24,
    padding: 16,
    marginTop: 4,
    borderWidth: 1,
    borderColor: "#A990FF",
    alignItems: "center",
  },
  resultImage: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: 16,
    backgroundColor: "#050505",
    marginBottom: 16,
  },
  secondaryButton: { paddingVertical: 12 },
  secondaryButtonText: { color: "#888", fontSize: 14, fontWeight: "600" },
  actionCard: {
    backgroundColor: "#10101a",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#282b44",
    padding: 14,
    marginTop: 12,
  },
  actionHint: {
    color: "#a6a6be",
    fontSize: 12,
    marginBottom: 10,
  },
  primaryAction: {
    backgroundColor: "#A990FF",
    flexDirection: "row",
    height: 54,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#A990FF",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  primaryActionDisabled: {
    opacity: 0.45,
  },
  primaryActionText: { color: "#000000", fontSize: 14, fontWeight: "800", letterSpacing: 1 },
  errorText: { color: "#ff8aa0", fontSize: 12, marginTop: -8 },
  guestMessageWrap: {
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "rgba(169,144,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(169,144,255,0.3)",
  },
  guestMessageText: {
    color: "#e3daff",
    fontSize: 12,
    lineHeight: 18,
  },
  mathWarningBadge: {
    marginTop: 10,
    borderRadius: 10,
    padding: 10,
    backgroundColor: "rgba(255,197,122,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,197,122,0.25)",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  mathWarningText: {
    flex: 1,
    color: "#f7cf97",
    fontSize: 11,
    lineHeight: 16,
  },
  mathInfoBadge: {
    marginTop: 10,
    borderRadius: 10,
    padding: 10,
    backgroundColor: "rgba(158,199,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(158,199,255,0.3)",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  mathInfoText: {
    flex: 1,
    color: "#cde3ff",
    fontSize: 11,
    lineHeight: 16,
  },
  analysisCard: {
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#2a2a38",
    backgroundColor: "#0d0d15",
  },
  analysisTitle: {
    color: "#A990FF",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
    letterSpacing: 1,
  },
  analysisText: {
    color: "#d6d6e8",
    fontSize: 12,
    lineHeight: 18,
  },
  analysisChip: {
    color: "#c6c6ea",
    fontSize: 11,
    marginBottom: 8,
  },
  loadingInline: {
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingInlineText: {
    color: "#8a8a99",
    marginTop: 6,
    fontSize: 12,
  },
  workspaceCard: {
    backgroundColor: "#10101a",
    borderWidth: 1,
    borderColor: "#282b44",
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  workspaceTitle: {
    color: "#f0f0ff",
    fontSize: 14,
    fontWeight: "700",
  },
  workspaceSub: {
    color: "#9ea0bf",
    fontSize: 12,
    lineHeight: 18,
  },
  quickActionRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  quickActionChip: {
    borderWidth: 1,
    borderColor: "#3a3a58",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: "#1a1a28",
  },
  quickActionText: {
    color: "#dcdcff",
    fontSize: 11,
    fontWeight: "700",
  },
  workspaceLine: {
    borderTopWidth: 1,
    borderTopColor: "#232338",
    paddingTop: 10,
    gap: 4,
  },
  workspaceLineTitle: {
    color: "#bba9ff",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  workspaceLineText: {
    color: "#e3e3f6",
    fontSize: 12,
    lineHeight: 18,
  },
  semanticPick: {
    borderWidth: 1,
    borderColor: "#353552",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#161627",
    marginTop: 6,
  },
  semanticPickText: {
    color: "#e9e9ff",
    fontSize: 12,
  },
  workspaceEmpty: {
    color: "#8b8ba7",
    fontSize: 12,
    lineHeight: 18,
  },
  savedGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  savedItem: {
    width: 120,
    gap: 6,
  },
  savedItemImage: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: 10,
    backgroundColor: "#050509",
  },
  savedItemText: {
    color: "#d8d8ee",
    fontSize: 11,
  },
  lookbookLink: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#3a3a58",
    alignSelf: "flex-start",
  },
  lookbookLinkText: {
    color: "#A990FF",
    fontSize: 12,
    fontWeight: "700",
  },
  activityLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  activityDotInfo: {
    backgroundColor: "#6f6fff",
  },
  activityDotSuccess: {
    backgroundColor: "#41d98a",
  },
  activityDotError: {
    backgroundColor: "#ff7b92",
  },
  activityText: {
    color: "#d8d8ee",
    fontSize: 12,
    flex: 1,
  },
  recommendedSection: {
    marginHorizontal: 4,
    marginTop: 12,
    marginBottom: 8,
    paddingVertical: 8,
    paddingHorizontal: 0,
  },
  recommendedSectionTitle: {
    color: "#f0f0ff",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 2,
  },
  recommendedSectionSub: {
    color: "#8f8fb4",
    fontSize: 12,
    marginBottom: 14,
  },
  recommendedCategoryLabel: {
    color: "#A990FF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 4,
  },
  recommendedCarousel: {
    paddingRight: 16,
    gap: 12,
    paddingBottom: 12,
    flexDirection: "row",
  },
  recommendedScrollView: {
    minHeight: 200,
  },
  recommendedCard: {
    width: 150,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#111320",
    borderWidth: 1,
    borderColor: "#2a2d44",
  },
  recommendedCardSelected: {
    borderColor: "#A990FF",
  },
  recommendedCardImage: {
    width: "100%",
    height: 140,
    backgroundColor: "#1a1a24",
  },
  recommendedCardBrand: {
    color: "#A990FF",
    fontSize: 10,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  recommendedCardName: {
    color: "#e0e0e8",
    fontSize: 12,
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  archiveCta: {
    marginHorizontal: 10,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "rgba(18,18,28,0.9)",
    borderWidth: 1,
    borderColor: "#26263b",
  },
  archiveCtaText: {
    color: "#a6a6be",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
