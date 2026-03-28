import { useCallback, useEffect, useState } from "react";
import { BACKEND_URL } from "@/src/config";
import { normalizeCatalogPayload, type CatalogItemGuard } from "@/utils/apiGuards";

const parseJsonSafe = (raw: string) => {
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export function useCatalog(onActivity: (text: string, tone?: "info" | "success" | "error") => void) {
  const [catalog, setCatalog] = useState<CatalogItemGuard[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogReloadTick, setCatalogReloadTick] = useState(0);

  const reloadCatalog = useCallback(() => {
    setCatalogReloadTick((prev) => prev + 1);
  }, []);

  useEffect(() => {
    const fetchCatalog = async () => {
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const response = await fetch(`${BACKEND_URL}/catalog`);
        const raw = await response.text();
        const data = parseJsonSafe(raw);
        if (!response.ok) {
          throw new Error(data?.message || `Catalog failed (HTTP ${response.status})`);
        }
        const normalized = normalizeCatalogPayload(data);
        if (!normalized.ok) {
          setCatalogError(normalized.error || "Catalog response was invalid.");
          onActivity("Catalog payload was invalid.", "error");
          return;
        }
        setCatalog(normalized.catalog);
        onActivity("Catalog synced from server.", "success");
      } catch (error) {
        setCatalogError(`Failed to load catalog: ${String(error)}`);
        onActivity("Catalog fetch failed.", "error");
      } finally {
        setCatalogLoading(false);
      }
    };
    fetchCatalog();
  }, [catalogReloadTick, onActivity]);

  return { catalog, catalogLoading, catalogError, reloadCatalog };
}
