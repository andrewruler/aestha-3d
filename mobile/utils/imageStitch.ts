/**
 * Stitch two images (upper + lower) into one vertical composite.
 * Used for split-capture body scan so the user doesn't need to stand far from the camera.
 */

const loadImage = (uri: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = uri;
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image for stitching."));
  });

/**
 * Stitch upper and lower images vertically (upper on top, lower below).
 * Overlap: 0 = no overlap; use a small overlap (e.g. 5% of height) to reduce seam.
 * Only works on web (uses Canvas). On native, use backend POST /stitch.
 */
export async function stitchImagesWeb(
  upperUri: string,
  lowerUri: string,
  overlapRatio = 0.05
): Promise<string> {
  const upper = await loadImage(upperUri);
  const lower = await loadImage(lowerUri);

  const maxWidth = Math.max(upper.width, lower.width);
  const overlap = Math.min(upper.height, lower.height) * overlapRatio;
  const totalHeight = upper.height + lower.height - overlap;

  const canvas = document.createElement("canvas");
  canvas.width = maxWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2d not available.");

  ctx.drawImage(upper, 0, 0, upper.width, upper.height, 0, 0, maxWidth, upper.height);
  ctx.drawImage(
    lower,
    0, overlap, lower.width, lower.height - overlap,
    0, upper.height - overlap, maxWidth, lower.height - overlap
  );

  return canvas.toDataURL("image/jpeg", 0.9);
}

/**
 * Stitch upper + lower on native by calling backend POST /stitch.
 * Requires backendUrl and accessToken (for auth).
 */
export async function stitchImagesNative(
  upperUri: string,
  lowerUri: string,
  backendUrl: string,
  accessToken: string | null
): Promise<string> {
  const formData = new FormData();
  (formData as any).append("image_upper", {
    uri: upperUri,
    type: "image/jpeg",
    name: "upper.jpg",
  });
  (formData as any).append("image_lower", {
    uri: lowerUri,
    type: "image/jpeg",
    name: "lower.jpg",
  });
  const headers: Record<string, string> = {};
  if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  const res = await fetch(`${backendUrl}/stitch`, { method: "POST", body: formData, headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Stitch failed: ${res.status} ${text}`);
  }
  const json = await res.json();
  const dataUrl = json.stitched_data_url;
  if (!dataUrl || typeof dataUrl !== "string") throw new Error("No stitched_data_url in response");
  return dataUrl;
}
