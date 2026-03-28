/**
 * Persists scan state to AsyncStorage for survival across page refresh / app restart.
 * Also supports backend sync when user is logged in (handled in index.tsx).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { CapturePayload } from "@/components/CaptureWizard";
import type { OutfitSlot } from "@/components/OutfitLayers";

const STORAGE_KEY = "aestha_scan_state";
const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024; // ~5MB - AsyncStorage limit varies

export type PersistedScanState = {
  version: number;
  hasScanned: boolean;
  capturedPayload: CapturePayload | null;
  outfitLayers: OutfitSlot<{ id: string; brand: string; name: string; price: string; image: string; label: string; category?: string; tryon_image_url?: string }>[];
  analysisResult: Record<string, unknown> | null;
  savedAt: number;
};

export async function loadScanState(): Promise<PersistedScanState | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedScanState;
    if (!parsed || typeof parsed.version !== "number") return null;
    if (parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function saveScanState(state: PersistedScanState): Promise<void> {
  try {
    const str = JSON.stringify(state);
    if (str.length > MAX_PAYLOAD_BYTES) {
      // Fallback: save without image data (user will need to re-capture for try-on)
      const light: PersistedScanState = {
        ...state,
        capturedPayload: state.capturedPayload
          ? {
              front: null,
              side: null,
              face: null,
              front_upper: null,
              front_lower: null,
              side_upper: null,
              side_lower: null,
              measurements: state.capturedPayload.measurements,
              calculatedMath: state.capturedPayload.calculatedMath,
              liveBodyRatio: state.capturedPayload.liveBodyRatio,
              survey: state.capturedPayload.survey,
            }
          : null,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(light));
      return;
    }
    await AsyncStorage.setItem(STORAGE_KEY, str);
  } catch {
    // Non-blocking; app continues without persistence
  }
}

export async function clearScanState(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
