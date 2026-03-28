type AnyRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is AnyRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asString = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

const asStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v : "")).filter(Boolean) : [];

export type CatalogItemGuard = {
  id: string;
  brand: string;
  name: string;
  price: string;
  image: string;
  label: string;
  category: "tops" | "bottoms" | "one-pieces";
  tryon_image_url?: string;
  gallery_urls?: string[];
  materials?: unknown[];
  fit_profile?: Record<string, unknown>;
  technical_features?: string[];
};

export const normalizeCatalogPayload = (
  payload: unknown
): { ok: boolean; catalog: CatalogItemGuard[]; error?: string } => {
  if (!isRecord(payload)) {
    return { ok: false, catalog: [], error: "Catalog payload was not a JSON object." };
  }

  const status = asString(payload.status);
  const rawCatalog = payload.catalog;
  if (status !== "success" || !Array.isArray(rawCatalog)) {
    return { ok: false, catalog: [], error: "Catalog payload shape was invalid." };
  }

  const normalized = rawCatalog
    .map((item) => {
      if (!isRecord(item)) return null;
      const id = asString(item.id);
      const name = asString(item.name);
      const tryonUrl = asString(item.tryon_image_url);
      const image = tryonUrl || asString(item.image);
      if (!id || !name) return null;
      if (!image) return null;
      const categoryRaw = asString(item.category, "tops");
      const category =
        categoryRaw === "tops" || categoryRaw === "bottoms" || categoryRaw === "one-pieces"
          ? categoryRaw
          : "tops";
      return {
        id,
        brand: asString(item.brand, "Unknown"),
        name,
        price: asString(item.price, ""),
        image,
        label: asString(item.label, name.toLowerCase()),
        category: category as "tops" | "bottoms" | "one-pieces",
        tryon_image_url: tryonUrl || undefined,
        gallery_urls: asStringArray(item.gallery_urls).length ? asStringArray(item.gallery_urls) : undefined,
        materials: Array.isArray(item.materials) ? item.materials : undefined,
        fit_profile: isRecord(item.fit_profile) ? item.fit_profile : undefined,
        technical_features: asStringArray(item.technical_features).length ? asStringArray(item.technical_features) : undefined,
      } satisfies CatalogItemGuard;
    })
    .filter((x): x is CatalogItemGuard => x !== null);

  return { ok: true, catalog: normalized };
};

export const normalizeAnalysisPayload = (
  payload: unknown
): {
  ok: boolean;
  analysis?: AnyRecord;
  semanticMatches?: AnyRecord;
  autoSelected?: AnyRecord | null;
  outfitConcepts?: Array<{
    aesthetic_archetype?: string;
    description?: string;
    ideal_specs?: AnyRecord;
    semantic_matches?: { top?: AnyRecord[]; bottom?: AnyRecord[] };
  }>;
  avatarUrl?: string | null;
  error?: string;
} => {
  if (!isRecord(payload)) {
    return { ok: false, error: "Analysis payload was not a JSON object." };
  }
  const status = asString(payload.status);
  if (status && status !== "success") {
    return { ok: false, error: asString(payload.message, "Analysis service returned an error.") };
  }
  if (!isRecord(payload.analysis)) {
    return { ok: false, error: "Analysis field is missing or invalid." };
  }
  const semanticMatches = isRecord(payload.semantic_matches) ? payload.semantic_matches : undefined;
  const autoSelected = isRecord(payload.auto_selected_garment)
    ? payload.auto_selected_garment
    : payload.auto_selected_garment === null
      ? null
      : undefined;
  const outfitConcepts = Array.isArray(payload.outfit_concepts)
    ? payload.outfit_concepts.filter((x): x is AnyRecord => isRecord(x))
    : undefined;
  const avatarUrl =
    typeof payload.avatar_url === "string" && payload.avatar_url
      ? payload.avatar_url
      : undefined;
  return { ok: true, analysis: payload.analysis, semanticMatches, autoSelected, outfitConcepts, avatarUrl };
};
