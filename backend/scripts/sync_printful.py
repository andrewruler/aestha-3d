#!/usr/bin/env python3
"""
Sync Printful catalog products into Supabase garments table.

Usage:
  python backend/scripts/sync_printful.py
  python backend/scripts/sync_printful.py --dry-run --max-products 50
"""

from __future__ import annotations

import argparse
import os
from typing import Any, Dict, List, Optional

import requests
try:
    import google.generativeai as genai  # type: ignore
except Exception:
    genai = None

PRINTFUL_API_BASE = os.environ.get("PRINTFUL_API_BASE", "https://api.printful.com")
PRINTFUL_API_KEY = os.environ.get("PRINTFUL_API_KEY")
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_API_KEY")
GARMENT_SOURCE = os.environ.get("PRINTFUL_SOURCE_NAME", "printful_api")
EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "models/text-embedding-004")
EMBEDDINGS_ENABLED = os.environ.get("ENABLE_EMBEDDINGS", "true").strip().lower() != "false"
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")

ALLOWED_CATEGORIES = {"tops", "bottoms", "one-pieces"}
DEBUG = False
if GEMINI_API_KEY and genai is not None:
    genai.configure(api_key=GEMINI_API_KEY)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Sync Printful catalog to Supabase garments.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch/transform only; do not write to Supabase.")
    parser.add_argument("--max-products", type=int, default=300, help="Maximum products to process.")
    parser.add_argument("--page-size", type=int, default=100, help="Printful API page size.")
    parser.add_argument("--debug", action="store_true", help="Print verbose information about skipped products.")
    return parser.parse_args()


def normalize_label(label: str) -> str:
    cleaned = (label or "").lower().replace("_", " ").replace("-", " ")
    return " ".join(cleaned.split())


def _extract_embedding_vector(payload: Any) -> Optional[List[float]]:
    if payload is None:
        return None
    if isinstance(payload, dict):
        if isinstance(payload.get("embedding"), list):
            return payload["embedding"]
        if isinstance(payload.get("values"), list):
            return payload["values"]
    if isinstance(payload, list) and payload and isinstance(payload[0], (int, float)):
        return payload
    return None


def get_document_embedding(content: str) -> Optional[List[float]]:
    if not EMBEDDINGS_ENABLED or not GEMINI_API_KEY or genai is None:
        return None
    if not content.strip():
        return None
    try:
        response = genai.embed_content(
            model=EMBEDDING_MODEL,
            content=content.strip(),
            task_type="retrieval_document",
        )
        vector = _extract_embedding_vector(response)
        if vector and len(vector) >= 8:
            return [float(x) for x in vector]
        return None
    except Exception:
        return None


def classify_category(name: str, product_type: str, raw: Dict[str, Any]) -> Optional[str]:
    """
    Map a Printful catalog product into Aestha categories.

    Strategy:
    - Hard-exclude obvious non-wearables (stickers, mugs, posters, phone cases, etc.).
    - Use broad garment keywords across name/type fields.
    - This will automatically include new apparel SKUs as soon as you add them.
    """
    base_text = f"{name} {product_type} {raw.get('type', '')} {raw.get('product_type', '')}".lower()

    non_wearable_keywords = [
        "sticker",
        "sticker sheet",
        "mug",
        "poster",
        "canvas",
        "wall art",
        "phone case",
        "iphone case",
        "samsung case",
        "laptop case",
        "mouse pad",
        "mousepad",
        "pillow",
        "cushion",
        "blanket",
        "towel",
        "tote bag",
        "backpack",
        "bag",
        "hat",
        "cap",
        "beanie",
        "keychain",
    ]
    if any(x in base_text for x in non_wearable_keywords):
        if DEBUG:
            print(f"[printful-sync] skip non-wearable: name={name!r} type={product_type!r}")
        return None

    # Exclude garments that are not outwardly visible (underwear, intimate, socks).
    # Only outwardly visible clothing should appear in the catalog.
    non_visible_garment_keywords = [
        "underwear",
        "panties",
        "boxers",
        "briefs",
        "thong",
        "lingerie",
        "bra ",
        " bra",
        "sports bra",
        "bralette",
        "socks",
        "ankle socks",
        "crew socks",
        "hosiery",
        "stockings",
        "undershirt",
        "undershorts",
        "base layer",
        "thermal underwear",
    ]
    if any(x in base_text for x in non_visible_garment_keywords):
        if DEBUG:
            print(f"[printful-sync] skip non-visible garment: name={name!r} type={product_type!r}")
        return None

    text = base_text

    # One-pieces first so "dress"/"bodysuit" don't get misclassified as tops.
    if any(x in text for x in ["dress", "jumpsuit", "romper", "one-piece", "one piece", "bodysuit", "onesie"]):
        return "one-pieces"
    if any(x in text for x in ["pants", "jean", "trouser", "shorts", "skirt", "bottom"]):
        return "bottoms"
    if any(
        x in text
        for x in [
            "shirt",
            "tee",
            "t-shirt",
            "tank",
            "hoodie",
            "sweatshirt",
            "pullover",
            "top",
            "bra",
            "sports bra",
            "jacket",
            "coat",
            "sweater",
        ]
    ):
        return "tops"
    return None


def _collect_image_urls(product: Dict[str, Any]) -> List[str]:
    """Collect all image URLs from a Printful product (no dedup by URL)."""
    candidate_urls: List[str] = []
    for direct_key in ("image_url", "image"):
        direct = product.get(direct_key)
        if isinstance(direct, str) and direct.strip():
            candidate_urls.append(direct.strip())

    for key in ("images", "files", "product_images"):
        values = product.get(key)
        if isinstance(values, list):
            for entry in values:
                if isinstance(entry, str):
                    candidate_urls.append(entry.strip())
                elif isinstance(entry, dict):
                    for url_key in ("url", "thumbnail_url", "preview_url"):
                        url = entry.get(url_key)
                        if isinstance(url, str) and url.strip():
                            candidate_urls.append(url.strip())

    seen: set = set()
    filtered: List[str] = []
    for u in candidate_urls:
        if u and u not in seen:
            seen.add(u)
            filtered.append(u)
    return filtered


def pick_best_image(product: Dict[str, Any]) -> Optional[str]:
    """Single best image (flat-lay preferred). Kept for backward compat."""
    tryon, _ = pick_flatlay_and_gallery(product)
    return tryon


def pick_flatlay_and_gallery(product: Dict[str, Any]) -> tuple[Optional[str], List[str]]:
    """
    Split product images into tryon (flat-lay/ghost mannequin only) and gallery (rest).
    Returns (tryon_image_url, gallery_urls). Gallery order preserves original except tryon.
    """
    filtered = _collect_image_urls(product)
    if not filtered:
        return None, []

    scored: List[tuple[int, str]] = []
    for url in filtered:
        lowered = url.lower()
        score = 0
        if "flat" in lowered or "lay" in lowered:
            score += 6
        if "ghost" in lowered or "mannequin" in lowered:
            score += 5
        if "front" in lowered:
            score += 2
        if "model" in lowered or "lifestyle" in lowered:
            score -= 3
        scored.append((score, url))
    scored.sort(key=lambda x: x[0], reverse=True)
    tryon_url = scored[0][1]
    gallery = [u for _, u in scored[1:]]
    return tryon_url, gallery


def list_printful_products(max_products: int, page_size: int) -> List[Dict[str, Any]]:
    if not PRINTFUL_API_KEY:
        raise RuntimeError("Missing PRINTFUL_API_KEY (set it in your environment before running).")

    headers = {"Authorization": f"Bearer {PRINTFUL_API_KEY}"}
    items: List[Dict[str, Any]] = []
    offset = 0

    last_status: Optional[int] = None
    last_body: Optional[Any] = None

    while len(items) < max_products:
        limit = min(page_size, max_products - len(items))
        try:
            response = requests.get(
                f"{PRINTFUL_API_BASE}/catalog/products",
                headers=headers,
                params={"limit": limit, "offset": offset},
                timeout=30,
            )
            last_status = response.status_code
            payload = response.json() or {}
        except Exception as exc:
            print(f"[printful-sync] error talking to Printful: {exc}")
            break

        # Printful usually returns:
        # {"code": 200, "result": {"products": [...], "paging": {...}}}
        result_block = payload.get("result")
        products: List[Dict[str, Any]] = []
        if isinstance(result_block, list):
            products = result_block
        elif isinstance(result_block, dict):
            raw_products = result_block.get("products") or []
            products = raw_products if isinstance(raw_products, list) else []
        else:
            # Some error responses return a string in "result".
            if DEBUG:
                print(
                    "[printful-sync] unexpected result payload type:",
                    type(result_block).__name__,
                    "value=",
                    str(result_block)[:220],
                )

        last_body = payload
        if not isinstance(products, list) or not products:
            break
        items.extend(products)
        if len(products) < limit:
            break
        offset += limit

    if not items:
        status_text = ""
        if isinstance(last_body, dict):
            status_text = str(last_body.get("error") or last_body.get("result") or "")[:240]
        print(
            f"[printful-sync] WARNING: Printful returned no products. "
            f"status={last_status} body_snippet={str(last_body)[:240] if last_body is not None else 'None'} "
            f"error_hint={status_text}"
        )

    return items


def _materials_from_product(product: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Extract materials as list of {name, percentage?} from Printful product if present."""
    materials: List[Dict[str, Any]] = []
    for key in ("materials", "material", "composition"):
        raw = product.get(key)
        if isinstance(raw, list):
            for m in raw:
                if isinstance(m, dict):
                    materials.append({"name": str(m.get("name") or m.get("material") or "").strip() or "Unknown", "percentage": m.get("percentage")})
                elif isinstance(m, str) and m.strip():
                    materials.append({"name": m.strip()})
        elif isinstance(raw, str) and raw.strip():
            materials.append({"name": raw.strip()})
    if not materials and product.get("description"):
        desc = str(product.get("description", ""))[:500]
        if "cotton" in desc.lower():
            materials.append({"name": "Cotton"})
        if "polyester" in desc.lower():
            materials.append({"name": "Polyester"})
    return materials if materials else [{"name": "Unknown"}]


def _technical_features_from_product(product: Dict[str, Any], name: str, category: str) -> List[str]:
    """Build technical_features array from product type and name."""
    features: List[str] = []
    text = f"{name} {product.get('type') or ''} {product.get('category') or ''}".lower()
    if "organic" in text or "eco" in text:
        features.append("Organic / eco-friendly")
    if "slim" in text or "fitted" in text:
        features.append("Slim fit")
    if "relaxed" in text or "oversized" in text:
        features.append("Relaxed fit")
    if "stretch" in text or "flex" in text:
        features.append("Stretch")
    if "breathable" in text or "mesh" in text:
        features.append("Breathable")
    if "heavy" in text or "fleece" in text:
        features.append("Heavyweight")
    if not features:
        features.append(f"Category: {category}")
    return features


def transform_product(product: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    external_id = product.get("id")
    if external_id is None:
        if DEBUG:
            print(f"[printful-sync] skip product with no id: {product}")
        return None

    name = str(product.get("display_name") or product.get("title") or product.get("name") or "").strip()
    if not name:
        if DEBUG:
            print(f"[printful-sync] skip product with empty name: id={external_id} raw={product}")
        return None

    product_type = str(product.get("type") or product.get("category") or "").strip()
    category = classify_category(name, product_type, product)
    if category not in ALLOWED_CATEGORIES:
        if DEBUG:
            print(
                f"[printful-sync] skip product id={external_id} name={name!r} "
                f"type={product_type!r} -> category={category!r}"
            )
        return None

    tryon_image_url, gallery_urls = pick_flatlay_and_gallery(product)
    if not tryon_image_url:
        if DEBUG:
            print(f"[printful-sync] skip product id={external_id} name={name!r}: no usable image")
        return None

    price_raw = product.get("price") or product.get("retail_price") or ""
    price_text = str(price_raw).strip()
    if price_text and not price_text.startswith("$"):
        price_text = f"${price_text}"

    materials = _materials_from_product(product)
    technical_features = _technical_features_from_product(product, name, category)
    fit_profile: Dict[str, Any] = {"category": category, "description": f"Printful: {product_type or 'apparel'}"}

    return {
        "external_id": str(external_id),
        "brand": "Printful",
        "name": name,
        "price": price_text,
        "tryon_image_url": tryon_image_url,
        "gallery_urls": gallery_urls,
        "technical_features": technical_features,
        "materials": materials,
        "fit_profile": fit_profile,
        "label": normalize_label(name),
        "category": category,
        "source": GARMENT_SOURCE,
        "is_active": True,
        "metadata": {
            "printful_type": product_type,
            "printful_currency": product.get("currency"),
        },
    }


def upsert_garments(rows: List[Dict[str, Any]]) -> int:
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
    if not rows:
        return 0

    # Upsert in small batches via PostgREST for reliability.
    # Requires a unique constraint/index on (source, external_id).
    endpoint = f"{SUPABASE_URL}/rest/v1/garments"
    headers = {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    batch_size = 100
    written = 0
    for i in range(0, len(rows), batch_size):
        chunk = rows[i : i + batch_size]
        response = requests.post(
            endpoint,
            params={"on_conflict": "source,external_id"},
            headers=headers,
            json=chunk,
            timeout=45,
        )
        if not response.ok:
            print(
                "[printful-sync] batch upsert failed; retrying without embeddings.",
                f"status={response.status_code}",
                f"body={response.text[:500]}",
            )
            # Retry without embedding if database migration is not applied yet.
            sanitized = []
            for row in chunk:
                no_embedding = dict(row)
                no_embedding.pop("embedding", None)
                sanitized.append(no_embedding)
            retry = requests.post(
                endpoint,
                params={"on_conflict": "source,external_id"},
                headers=headers,
                json=sanitized,
                timeout=45,
            )
            if not retry.ok:
                print(
                    "[printful-sync] retry without embeddings failed.",
                    f"status={retry.status_code}",
                    f"body={retry.text[:800]}",
                )
            retry.raise_for_status()
        written += len(chunk)
    return written


def upsert_garments_pro(rows: List[Dict[str, Any]]) -> int:
    """Upsert into garments_pro (tryon_image_url, gallery_urls, materials, fit_profile, technical_features)."""
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
    if not rows:
        return 0

    endpoint = f"{SUPABASE_URL}/rest/v1/garments_pro"
    headers = {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    batch_size = 100
    written = 0
    for i in range(0, len(rows), batch_size):
        chunk = rows[i : i + batch_size]
        response = requests.post(
            endpoint,
            params={"on_conflict": "source,external_id"},
            headers=headers,
            json=chunk,
            timeout=45,
        )
        if not response.ok:
            print(
                "[printful-sync] garments_pro batch upsert failed; retrying without embeddings.",
                f"status={response.status_code}",
                f"body={response.text[:500]}",
            )
            sanitized = []
            for row in chunk:
                no_embedding = dict(row)
                no_embedding.pop("embedding", None)
                sanitized.append(no_embedding)
            retry = requests.post(
                endpoint,
                params={"on_conflict": "source,external_id"},
                headers=headers,
                json=sanitized,
                timeout=45,
            )
            if not retry.ok:
                print(
                    "[printful-sync] garments_pro retry failed.",
                    f"status={retry.status_code}",
                    f"body={retry.text[:800]}",
                )
            retry.raise_for_status()
        written += len(chunk)
    return written


def main() -> None:
    global DEBUG
    args = parse_args()
    DEBUG = bool(args.debug)
    products = list_printful_products(max_products=max(1, args.max_products), page_size=max(1, args.page_size))

    transformed: List[Dict[str, Any]] = []
    skipped = 0
    for product in products:
        row = transform_product(product)
        if row:
            embedding_text = f"{row.get('brand','')} | {row.get('name','')} | {row.get('category','')} | {row.get('label','')}"
            embedding = get_document_embedding(embedding_text)
            if embedding:
                row["embedding"] = embedding
            transformed.append(row)
        else:
            skipped += 1

    print(
        f"[printful-sync] fetched={len(products)} transformed={len(transformed)} skipped={skipped} "
        f"dry_run={args.dry_run}"
    )

    if args.dry_run:
        for preview in transformed[:5]:
            print(f"[preview] {preview['external_id']} | {preview['category']} | {preview['name']} | tryon={preview.get('tryon_image_url','')[:50]}... | gallery={len(preview.get('gallery_urls') or [])}")
        return

    written = upsert_garments_pro(transformed)
    print(f"[printful-sync] upserted garments_pro={written}")


if __name__ == "__main__":
    main()
