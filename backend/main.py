import traceback
from pathlib import Path
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent / ".env")
except ImportError:
    pass
from fastapi import FastAPI, UploadFile, File, Form, Depends, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
import google.generativeai as genai
import time
import os
import json
import asyncio
import base64
import io
import requests
from typing import Optional, Any, Dict, List, Tuple
from datetime import datetime, timezone
from uuid import uuid4
from pydantic import BaseModel
from supabase import create_client
from PIL import Image
# --- NEW IMPORT ---
from serpapi import GoogleSearch

from segmentation import apply_strict_mask_postprocess
from services.smpl_model import generate_avatar_glb, GENERATED_DIR

app = FastAPI(title="Aestha AI Backend")


@app.exception_handler(Exception)
async def log_unhandled_exception(request, exc):
    """Log full traceback for 500 errors so we can debug."""
    if isinstance(exc, HTTPException):
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
    traceback.print_exc()
    from fastapi.responses import JSONResponse
    return JSONResponse(status_code=500, content={"detail": str(exc)})


# --- NEW API KEY ---
SERPAPI_API_KEY = os.environ.get("SERPAPI_API_KEY")

# CORS: use ALLOWED_ORIGINS in production (comma-separated). Do not use "*" with credentials.
_cors_origins = os.environ.get("ALLOWED_ORIGINS", "").strip()
if _cors_origins:
    _origins_list = [o.strip() for o in _cors_origins.split(",") if o.strip()]
    _allow_credentials = True
else:
    _origins_list = ["*"]
    _allow_credentials = False
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins_list,
    allow_credentials=_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve generated avatars (GLB files)
os.makedirs(GENERATED_DIR, exist_ok=True)
app.mount("/generated", StaticFiles(directory=GENERATED_DIR), name="generated")

# Initialize Gemini (it automatically looks for the GEMINI_API_KEY env var)
genai.configure(api_key=os.environ.get("GEMINI_API_KEY"))

# Using your specified preview model
model = genai.GenerativeModel("models/gemini-3-flash-preview")

# Supabase storage configuration
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_BUCKET = os.environ.get("SUPABASE_BUCKET", "uploads")
SUPABASE_API_KEY = os.environ.get("SUPABASE_API_KEY")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or SUPABASE_API_KEY
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY")
AUTH_REQUIRED = os.environ.get("AUTH_REQUIRED", "true").strip().lower() != "false"
DEFAULT_GARMENT_IMAGE_URL = "https://v3.fal.media/files/elephant/qXMQpeM6fVOlg7bZs0dEh_fashn-tshirt-2.png"
CATALOG_BUCKET = os.environ.get("CATALOG_BUCKET", "catalog-images")
ADMIN_API_KEY = os.environ.get("ADMIN_API_KEY")
ALLOWED_GARMENT_CATEGORIES = {"tops", "bottoms", "one-pieces"}
EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "models/text-embedding-004")
EMBEDDINGS_ENABLED = os.environ.get("ENABLE_EMBEDDINGS", "true").strip().lower() != "false"

SUPABASE_CLIENT = None
if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:
    try:
        SUPABASE_CLIENT = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    except Exception:
        SUPABASE_CLIENT = None

IN_MEMORY_DB: Dict[str, Dict[str, Any]] = {
    "preferences": {},
    "wardrobe": {},
    "activity": {},
    "tryon_jobs": {},
    "garments": {},
    "cart": {},
    "profiles": {},
}

# Upgraded Retail Catalog with UI Metadata
GARMENT_CATALOG = {
    "white t-shirt": {
        "id": "white_tshirt",
        "brand": "ESSENTIALS",
        "name": "Heavyweight Cotton Tee",
        "price": "$45",
        "url": "https://i.ibb.co/pLp1pMh/white-tshirt.png",
        "category": "tops",
        "aliases": ["white tee", "tshirt", "t-shirt", "tee shirt"],
    },
    "blue jeans": {
        "id": "blue_jeans",
        "brand": "ACNE STUDIOS",
        "name": "1989 Loose Fit Denim",
        "price": "$380",
        "url": "https://i.ibb.co/M9vGv1s/blue-jeans.png",
        "category": "bottoms",
        "aliases": ["jeans", "denim jeans", "blue denim"],
    },
    "black hoodie": {
        "id": "black_hoodie",
        "brand": "AESTHA CORE",
        "name": "Oversized Tech Hoodie",
        "price": "$120",
        "url": "https://i.ibb.co/6y4T0h9/black-hoodie.png",
        "category": "tops",
        "aliases": ["hoodie", "black sweatshirt"],
    },
    "floral dress": {
        "id": "floral_dress",
        "brand": "ZIMMERMANN",
        "name": "Botanical Silk Midi",
        "price": "$650",
        "url": "https://i.ibb.co/RQYh5Z5/floral-dress.png",
        "category": "one-pieces",
        "aliases": ["dress", "floral one piece"],
    },
    "beige chinos": {
        "id": "beige_chinos",
        "brand": "LEMAIRE",
        "name": "Pleated Wide Trousers",
        "price": "$495",
        "url": "https://i.ibb.co/vX3wVfQ/beige-chinos.png",
        "category": "bottoms",
        "aliases": ["chinos", "beige pants"],
    },
}


def upload_to_supabase(path: str, data: bytes, bucket: Optional[str] = None, content_type: str = "image/jpeg") -> str:
    """
    Upload raw bytes to a Supabase Storage bucket and return the public URL.
    """
    target_bucket = bucket or SUPABASE_BUCKET
    if SUPABASE_CLIENT is not None:
        try:
            SUPABASE_CLIENT.storage.from_(target_bucket).upload(
                path,
                data,
                {"content-type": content_type, "x-upsert": "true"},
            )
            return SUPABASE_CLIENT.storage.from_(target_bucket).get_public_url(path)
        except Exception as e:
            raise RuntimeError(f"Supabase client upload failed: {e}")

    if not SUPABASE_API_KEY:
        raise RuntimeError(
            "Supabase storage is not configured (missing SUPABASE_SERVICE_ROLE_KEY or SUPABASE_API_KEY)."
        )

    upload_url = f"{SUPABASE_URL}/storage/v1/object/{target_bucket}/{path}"
    headers = {
        "apikey": SUPABASE_API_KEY,
        "Authorization": f"Bearer {SUPABASE_API_KEY}",
        "Content-Type": "application/octet-stream",
        "x-upsert": "true",
    }
    resp = requests.put(upload_url, headers=headers, data=data, timeout=30)
    if not resp.ok:
        raise RuntimeError(
            f"Supabase upload failed (HTTP {resp.status_code}): {resp.text}"
        )
    return f"{SUPABASE_URL}/storage/v1/object/public/{target_bucket}/{path}"


def normalize_label(label: str) -> str:
    cleaned = (label or "").lower().replace("_", " ").replace("-", " ")
    return " ".join(cleaned.split())


# Substrings that indicate non-outwardly-visible garments (excluded from catalog).
_NON_VISIBLE_GARMENT_KEYWORDS = (
    "underwear", "panties", "boxers", "briefs", "thong", "lingerie",
    "sports bra", "bralette", "socks", "ankle socks", "crew socks",
    "hosiery", "stockings", "undershirt", "undershorts", "base layer",
    "thermal underwear",
)


def _is_outwardly_visible(row: dict) -> bool:
    """Return False if the garment is not outwardly visible (e.g. underwear, socks)."""
    text = normalize_label(f"{row.get('name') or ''} {row.get('label') or ''}")
    return not any(kw in text for kw in _NON_VISIBLE_GARMENT_KEYWORDS)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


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


def _embed_text(content: str, task_type: str) -> Optional[List[float]]:
    if not EMBEDDINGS_ENABLED:
        return None
    if not content or not content.strip():
        return None
    try:
        response = genai.embed_content(
            model=EMBEDDING_MODEL,
            content=content.strip(),
            task_type=task_type,
        )
        vector = _extract_embedding_vector(response)
        if vector and len(vector) >= 8:
            return [float(x) for x in vector]
        return None
    except Exception:
        return None


def get_document_embedding(content: str) -> Optional[List[float]]:
    return _embed_text(content, "retrieval_document")


def get_query_embedding(content: str) -> Optional[List[float]]:
    return _embed_text(content, "retrieval_query")


def build_garment_embedding_text(record: Dict[str, Any]) -> str:
    parts = [
        str(record.get("brand") or ""),
        str(record.get("name") or ""),
        str(record.get("category") or ""),
        str(record.get("label") or ""),
        str(record.get("price") or ""),
    ]
    metadata = record.get("metadata") or {}
    if isinstance(metadata, dict):
        parts.extend(
            [
                str(metadata.get("printful_type") or ""),
                str(metadata.get("ingestion") or ""),
            ]
        )
    return " | ".join([p for p in parts if p]).strip()


def _safe_supabase_select(table: str, filters: Dict[str, Any], order_col: Optional[str] = None):
    if SUPABASE_CLIENT is None:
        return None
    try:
        query = SUPABASE_CLIENT.table(table).select("*")
        for key, value in filters.items():
            query = query.eq(key, value)
        if order_col:
            query = query.order(order_col, desc=True)
        result = query.execute()
        return getattr(result, "data", None)
    except Exception:
        return None


def _safe_supabase_upsert(table: str, payload: Dict[str, Any], conflict: Optional[str] = None):
    if SUPABASE_CLIENT is None:
        return None
    try:
        query = SUPABASE_CLIENT.table(table).upsert(payload)
        if conflict:
            query = query.execute()
        else:
            query = query.execute()
        return getattr(query, "data", None)
    except Exception:
        return None


def _safe_supabase_insert(table: str, payload: Dict[str, Any]):
    if SUPABASE_CLIENT is None:
        return None
    try:
        result = SUPABASE_CLIENT.table(table).insert(payload).execute()
        return getattr(result, "data", None)
    except Exception:
        return None


def _safe_supabase_delete(table: str, filters: Dict[str, Any]) -> bool:
    if SUPABASE_CLIENT is None:
        return False
    try:
        query = SUPABASE_CLIENT.table(table).delete()
        for key, value in filters.items():
            query = query.eq(key, value)
        query.execute()
        return True
    except Exception:
        return False


def get_user_preferences(user_id: str) -> Dict[str, Any]:
    data = _safe_supabase_select("user_preferences", {"user_id": user_id})
    if data:
        return data[0]
    return IN_MEMORY_DB["preferences"].get(
        user_id,
        {
            "user_id": user_id,
            "notifications": True,
            "quality_mode": True,
            "save_history": True,
            "tutorial_completed": False,
            "updated_at": now_iso(),
        },
    )


def save_user_preferences(user_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
    current = get_user_preferences(user_id)
    record = {
        "user_id": user_id,
        "notifications": bool(payload["notifications"]) if payload.get("notifications") is not None else bool(current.get("notifications", True)),
        "quality_mode": bool(payload["quality_mode"]) if payload.get("quality_mode") is not None else bool(current.get("quality_mode", True)),
        "save_history": bool(payload["save_history"]) if payload.get("save_history") is not None else bool(current.get("save_history", True)),
        "tutorial_completed": bool(payload["tutorial_completed"]) if payload.get("tutorial_completed") is not None else bool(current.get("tutorial_completed", False)),
        "updated_at": now_iso(),
    }
    upsert_data = _safe_supabase_upsert("user_preferences", record)
    if upsert_data:
        return upsert_data[0] if isinstance(upsert_data, list) and upsert_data else record
    IN_MEMORY_DB["preferences"][user_id] = record
    return record


def list_user_wardrobe(user_id: str) -> List[Dict[str, Any]]:
    data = _safe_supabase_select("wardrobe_looks", {"user_id": user_id}, order_col="created_at")
    if data is not None:
        return data
    items = IN_MEMORY_DB["wardrobe"].get(user_id, [])
    return sorted(items, key=lambda x: x.get("created_at", ""), reverse=True)


def add_user_wardrobe(
    user_id: str,
    image_url: str,
    garment_name: str,
    job_id: Optional[str],
    aesthetic: Optional[str] = None,
) -> Dict[str, Any]:
    record = {
        "id": str(uuid4()),
        "user_id": user_id,
        "image_url": image_url,
        "garment_name": garment_name,
        "job_id": job_id or "",
        "created_at": now_iso(),
    }
    if aesthetic is not None:
        record["metadata"] = {"aesthetic": aesthetic}
    insert_data = _safe_supabase_insert("wardrobe_looks", record)
    if insert_data:
        return insert_data[0] if isinstance(insert_data, list) and insert_data else record
    IN_MEMORY_DB["wardrobe"].setdefault(user_id, []).append(record)
    return record


def delete_user_wardrobe(user_id: str, look_id: str) -> bool:
    if _safe_supabase_delete("wardrobe_looks", {"user_id": user_id, "id": look_id}):
        return True
    existing = IN_MEMORY_DB["wardrobe"].get(user_id, [])
    IN_MEMORY_DB["wardrobe"][user_id] = [item for item in existing if item.get("id") != look_id]
    return True


def list_user_activity(user_id: str, limit: int = 50) -> List[Dict[str, Any]]:
    data = _safe_supabase_select("activity_events", {"user_id": user_id}, order_col="created_at")
    if data is not None:
        return data[:limit]
    items = IN_MEMORY_DB["activity"].get(user_id, [])
    return sorted(items, key=lambda x: x.get("created_at", ""), reverse=True)[:limit]


def add_user_activity(user_id: str, text: str, tone: str = "info", meta: Optional[Dict[str, Any]] = None):
    record = {
        "id": str(uuid4()),
        "user_id": user_id,
        "text": text,
        "tone": tone,
        "meta": meta or {},
        "created_at": now_iso(),
    }
    insert_data = _safe_supabase_insert("activity_events", record)
    if insert_data:
        return insert_data[0] if isinstance(insert_data, list) and insert_data else record
    IN_MEMORY_DB["activity"].setdefault(user_id, []).append(record)
    return record


def upsert_tryon_job(
    user_id: str,
    job_id: str,
    status: str,
    garment_image_url: str = "",
    category: str = "",
    result_image_url: str = "",
    error_message: str = "",
    user_image_url: str = "",
):
    record = {
        "job_id": job_id,
        "user_id": user_id,
        "status": status,
        "garment_image_url": garment_image_url,
        "category": category,
        "result_image_url": result_image_url,
        "error_message": error_message,
        "user_image_url": user_image_url,
        "updated_at": now_iso(),
    }
    _safe_supabase_upsert("tryon_jobs", record)
    IN_MEMORY_DB["tryon_jobs"][job_id] = record
    return record


def list_tryon_jobs(user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
    data = _safe_supabase_select("tryon_jobs", {"user_id": user_id}, order_col="updated_at")
    if data is not None:
        return data[:limit]
    values = [row for row in IN_MEMORY_DB["tryon_jobs"].values() if row.get("user_id") == user_id]
    return sorted(values, key=lambda x: x.get("updated_at", ""), reverse=True)[:limit]


def get_tryon_job(job_id: str) -> Optional[Dict[str, Any]]:
    """Get a try-on job by job_id from memory or Supabase."""
    in_mem = IN_MEMORY_DB["tryon_jobs"].get(job_id)
    if in_mem:
        return in_mem
    data = _safe_supabase_select("tryon_jobs", {"job_id": job_id})
    if data and isinstance(data, list) and data:
        return data[0]
    return None


class PreferencesPayload(BaseModel):
    notifications: Optional[bool] = None
    quality_mode: Optional[bool] = None
    save_history: Optional[bool] = None
    tutorial_completed: Optional[bool] = None


class ActivityPayload(BaseModel):
    text: str
    tone: str = "info"
    meta: Optional[Dict[str, Any]] = None


class WardrobePayload(BaseModel):
    image_url: str
    garment_name: str = "Untitled Look"
    job_id: Optional[str] = None
    aesthetic: Optional[str] = None


def get_user_profile(user_id: str) -> Optional[Dict[str, Any]]:
    """Get latest user profile (scan + outfit state) from Supabase or in-memory."""
    data = _safe_supabase_select("user_profiles", {"user_id": user_id}, order_col="updated_at")
    if data and isinstance(data, list) and data:
        return data[0]
    return IN_MEMORY_DB["profiles"].get(user_id)


def save_user_profile(
    user_id: str,
    front_url: Optional[str] = None,
    side_url: Optional[str] = None,
    face_url: Optional[str] = None,
    measurements: Optional[Dict[str, Any]] = None,
    calculated_math: Optional[Dict[str, Any]] = None,
    survey: Optional[Dict[str, Any]] = None,
    live_body_ratio: Optional[str] = None,
    avatar_url: Optional[str] = None,
    analysis_result: Optional[Dict[str, Any]] = None,
    outfit_layers: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Save or upsert user profile. Uses latest-by-user_id semantics."""
    record = {
        "id": str(uuid4()),
        "user_id": user_id,
        "front_url": front_url or "",
        "side_url": side_url or "",
        "face_url": face_url or "",
        "measurements": measurements or {},
        "calculated_math": calculated_math,
        "survey": survey,
        "live_body_ratio": live_body_ratio or "",
        "avatar_url": avatar_url or "",
        "analysis_result": analysis_result,
        "outfit_layers": outfit_layers or [],
        "updated_at": now_iso(),
    }
    insert_data = _safe_supabase_insert("user_profiles", record)
    if insert_data:
        return insert_data[0] if isinstance(insert_data, list) and insert_data else record
    IN_MEMORY_DB["profiles"][user_id] = record
    return record


class CartItemPayload(BaseModel):
    id: str
    title: str
    price: str = ""
    image: str = ""
    createdAt: Optional[int] = None


class CartPayload(BaseModel):
    items: List[CartItemPayload] = []


def get_user_cart(user_id: str) -> List[Dict[str, Any]]:
    if SUPABASE_CLIENT is not None:
        try:
            row = (
                SUPABASE_CLIENT.table("user_cart")
                .select("items")
                .eq("user_id", user_id)
                .limit(1)
                .execute()
            )
            if row.data and len(row.data) > 0 and isinstance(row.data[0].get("items"), list):
                return row.data[0]["items"]
        except Exception:
            pass
    return IN_MEMORY_DB["cart"].get(user_id, [])


def set_user_cart(user_id: str, items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    normalized = []
    for i in items[:30]:
        if isinstance(i, dict) and i.get("id"):
            normalized.append({
                "id": str(i.get("id", "")),
                "title": str(i.get("title", "")),
                "price": str(i.get("price", "")),
                "image": str(i.get("image", "")),
                "createdAt": i.get("createdAt") if isinstance(i.get("createdAt"), (int, float)) else None,
            })
    IN_MEMORY_DB["cart"][user_id] = normalized
    if SUPABASE_CLIENT is not None:
        try:
            SUPABASE_CLIENT.table("user_cart").upsert(
                {"user_id": user_id, "items": normalized, "updated_at": "now()"},
                on_conflict="user_id",
            ).execute()
        except Exception:
            pass
    return normalized


class GarmentSyncItem(BaseModel):
    external_id: Optional[str] = None
    name: str
    brand: str
    price: str
    category: str
    image_url: Optional[str] = None
    image_urls: List[str] = []
    source: str = "brand_api"
    is_active: bool = True
    label: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None


class GarmentSyncPayload(BaseModel):
    source: str = "brand_api"
    items: List[GarmentSyncItem]


def _normalize_category(category: str) -> str:
    raw = (category or "").strip().lower()
    if raw in ("one_piece", "onepiece", "dress", "one pieces", "one piece"):
        return "one-pieces"
    if raw in ("top", "tops"):
        return "tops"
    if raw in ("bottom", "bottoms", "pants", "trousers"):
        return "bottoms"
    return raw


def _is_valid_category(category: str) -> bool:
    return _normalize_category(category) in ALLOWED_GARMENT_CATEGORIES


def _pick_best_flatlay_image(image_urls: List[str]) -> Optional[str]:
    if not image_urls:
        return None
    scored: List[Tuple[int, str]] = []
    for raw_url in image_urls:
        url = (raw_url or "").strip()
        if not url:
            continue
        lowered = url.lower()
        score = 0
        if "flat" in lowered or "lay" in lowered:
            score += 6
        if "ghost" in lowered or "mannequin" in lowered:
            score += 5
        if "packshot" in lowered or "product" in lowered:
            score += 2
        if "model" in lowered or "lookbook" in lowered or "lifestyle" in lowered:
            score -= 3
        scored.append((score, url))
    if not scored:
        return None
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[0][1]


def _catalog_fallback_items() -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []
    for label, meta in GARMENT_CATALOG.items():
        image_url = validate_or_fallback_garment_url(meta["url"])
        items.append(
            {
                "id": meta["id"],
                "brand": meta["brand"],
                "name": meta["name"],
                "price": meta["price"],
                "image": image_url,
                "label": label,
                "category": _normalize_category(meta["category"]),
                "source": "legacy_seed",
                "is_active": True,
            }
        )
    return items


def _query_garments_from_supabase(
    is_active: Optional[bool] = True,
    category: Optional[str] = None,
    query_text: Optional[str] = None,
    limit: int = 120,
) -> Optional[List[Dict[str, Any]]]:
    if SUPABASE_CLIENT is None:
        return None
    try:
        query = (
            SUPABASE_CLIENT.table("garments")
            .select(
                "id,name,brand,price,category,image_url,label,source,is_active,external_id,metadata,updated_at,created_at"
            )
            .order("updated_at", desc=True)
            .limit(max(1, min(limit, 500)))
        )
        if is_active is not None:
            query = query.eq("is_active", is_active)
        if category:
            query = query.eq("category", _normalize_category(category))
        if query_text:
            needle = f"%{query_text.strip()}%"
            query = query.or_(f"name.ilike.{needle},brand.ilike.{needle},label.ilike.{needle}")
        result = query.execute()
        data = getattr(result, "data", None)
        if isinstance(data, list):
            return data
        return []
    except Exception:
        return None


def _query_garments_pro_from_supabase(
    is_active: Optional[bool] = True,
    category: Optional[str] = None,
    query_text: Optional[str] = None,
    limit: int = 120,
) -> Optional[List[Dict[str, Any]]]:
    if SUPABASE_CLIENT is None:
        return None
    try:
        query = (
            SUPABASE_CLIENT.table("garments_pro")
            .select(
                "id,name,brand,price,category,tryon_image_url,gallery_urls,technical_features,materials,fit_profile,label,source,is_active,external_id,metadata,updated_at,created_at"
            )
            .order("updated_at", desc=True)
            .limit(max(1, min(limit, 500)))
        )
        if is_active is not None:
            query = query.eq("is_active", is_active)
        if category:
            query = query.eq("category", _normalize_category(category))
        if query_text:
            needle = f"%{query_text.strip()}%"
            query = query.or_(f"name.ilike.{needle},brand.ilike.{needle},label.ilike.{needle}")
        result = query.execute()
        data = getattr(result, "data", None)
        if isinstance(data, list):
            return data
        return []
    except Exception:
        return None


def _map_garment_pro_row_for_client(row: Dict[str, Any]) -> Dict[str, Any]:
    """Map garments_pro row to client payload (image = tryon for backward compat)."""
    tryon = row.get("tryon_image_url") or DEFAULT_GARMENT_IMAGE_URL
    mapped = {
        "id": str(row.get("id") or uuid4()),
        "brand": row.get("brand") or "Unknown",
        "name": row.get("name") or "Untitled Garment",
        "price": str(row.get("price") or ""),
        "image": tryon,
        "tryon_image_url": tryon,
        "gallery_urls": row.get("gallery_urls") if isinstance(row.get("gallery_urls"), list) else [],
        "technical_features": row.get("technical_features") if isinstance(row.get("technical_features"), list) else [],
        "materials": row.get("materials") if isinstance(row.get("materials"), (list, dict)) else [],
        "fit_profile": row.get("fit_profile") if isinstance(row.get("fit_profile"), dict) else {},
        "label": row.get("label") or normalize_label(row.get("name", "")),
        "category": _normalize_category(row.get("category") or "tops"),
        "source": row.get("source") or "manual",
        "is_active": bool(row.get("is_active", True)),
    }
    if row.get("similarity") is not None:
        mapped["similarity"] = row.get("similarity")
    return mapped


def _map_garment_row_for_client(row: Dict[str, Any]) -> Dict[str, Any]:
    price = row.get("price")
    mapped = {
        "id": str(row.get("id") or uuid4()),
        "brand": row.get("brand") or "Unknown",
        "name": row.get("name") or "Untitled Garment",
        "price": str(price) if price is not None else "",
        "image": row.get("image_url") or DEFAULT_GARMENT_IMAGE_URL,
        "label": row.get("label") or normalize_label(row.get("name", "")),
        "category": _normalize_category(row.get("category") or "tops"),
        "source": row.get("source") or "manual",
        "is_active": bool(row.get("is_active", True)),
    }
    if row.get("similarity") is not None:
        mapped["similarity"] = row.get("similarity")
    return mapped


def semantic_match_garments(
    query_text: str,
    category: Optional[str] = None,
    match_count: int = 3,
    min_similarity: float = 0.15,
) -> List[Dict[str, Any]]:
    if SUPABASE_CLIENT is None:
        return []
    embedding = get_query_embedding(query_text)
    if not embedding:
        return []
    try:
        response = SUPABASE_CLIENT.rpc(
            "match_garments",
            {
                "query_embedding": embedding,
                "match_count": max(1, min(match_count, 20)),
                "filter_category": _normalize_category(category) if category else None,
                "min_similarity": min_similarity,
            },
        ).execute()
        data = getattr(response, "data", None)
        if not isinstance(data, list):
            return []
        return [_map_garment_row_for_client(row) for row in data]
    except Exception:
        return []


def semantic_match_garments_pro(
    query_text: str,
    category: Optional[str] = None,
    match_count: int = 3,
    min_similarity: float = 0.15,
) -> List[Dict[str, Any]]:
    if SUPABASE_CLIENT is None:
        return []
    embedding = get_query_embedding(query_text)
    if not embedding:
        return []
    try:
        response = SUPABASE_CLIENT.rpc(
            "match_garments_pro",
            {
                "query_embedding": embedding,
                "match_count": max(1, min(match_count, 20)),
                "filter_category": _normalize_category(category) if category else None,
                "min_similarity": min_similarity,
            },
        ).execute()
        data = getattr(response, "data", None)
        if not isinstance(data, list):
            return []
        return [_map_garment_pro_row_for_client(row) for row in data]
    except Exception:
        return []


def resolve_garment_pro_by_id(garment_id: str) -> Optional[Dict[str, Any]]:
    """Resolve tryon_image_url (and category) from garments_pro by id."""
    if not garment_id or not SUPABASE_CLIENT:
        return None
    try:
        result = (
            SUPABASE_CLIENT.table("garments_pro")
            .select("id,tryon_image_url,category,label,name,brand,price")
            .eq("id", garment_id)
            .eq("is_active", True)
            .limit(1)
            .execute()
        )
        data = getattr(result, "data", None)
        if isinstance(data, list) and data:
            return data[0]
    except Exception:
        pass
    return None


def _upsert_garment_record(record: Dict[str, Any]) -> Dict[str, Any]:
    normalized = dict(record)
    normalized["id"] = str(normalized.get("id") or uuid4())
    normalized["category"] = _normalize_category(normalized.get("category") or "tops")
    normalized["label"] = normalized.get("label") or normalize_label(normalized.get("name", ""))
    normalized["updated_at"] = now_iso()
    normalized["is_active"] = bool(normalized.get("is_active", True))
    if not normalized.get("embedding"):
        embedding_text = build_garment_embedding_text(normalized)
        embedding = get_document_embedding(embedding_text)
        if embedding:
            normalized["embedding"] = embedding

    if SUPABASE_CLIENT is not None:
        try:
            conflict_target = "id"
            if normalized.get("external_id"):
                conflict_target = "source,external_id"
            response = SUPABASE_CLIENT.table("garments").upsert(
                normalized,
                on_conflict=conflict_target,
            ).execute()
            data = getattr(response, "data", None)
            if isinstance(data, list) and data:
                return data[0]
        except Exception:
            # Retry without embedding when schema is not migrated yet.
            if "embedding" in normalized:
                fallback = dict(normalized)
                fallback.pop("embedding", None)
                try:
                    conflict_target = "id"
                    if fallback.get("external_id"):
                        conflict_target = "source,external_id"
                    response = SUPABASE_CLIENT.table("garments").upsert(
                        fallback,
                        on_conflict=conflict_target,
                    ).execute()
                    data = getattr(response, "data", None)
                    if isinstance(data, list) and data:
                        return data[0]
                except Exception:
                    pass

    memory_key = f'{normalized.get("source", "manual")}::{normalized.get("external_id") or normalized["id"]}'
    IN_MEMORY_DB["garments"][memory_key] = normalized
    return normalized


def _upsert_garment_pro_record(record: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Upsert into garments_pro (tryon_image_url, gallery_urls, materials, fit_profile, technical_features)."""
    normalized = dict(record)
    normalized["id"] = str(normalized.get("id") or uuid4())
    normalized["category"] = _normalize_category(normalized.get("category") or "tops")
    normalized["label"] = normalized.get("label") or normalize_label(normalized.get("name", ""))
    normalized["updated_at"] = now_iso()
    normalized["is_active"] = bool(normalized.get("is_active", True))
    normalized["tryon_image_url"] = normalized.get("tryon_image_url") or normalized.get("image_url") or DEFAULT_GARMENT_IMAGE_URL
    normalized["gallery_urls"] = normalized.get("gallery_urls") if isinstance(normalized.get("gallery_urls"), list) else []
    normalized["technical_features"] = normalized.get("technical_features") if isinstance(normalized.get("technical_features"), list) else []
    normalized["materials"] = normalized.get("materials") if isinstance(normalized.get("materials"), (list, dict)) else []
    normalized["fit_profile"] = normalized.get("fit_profile") if isinstance(normalized.get("fit_profile"), dict) else {}
    if not normalized.get("embedding"):
        embedding_text = build_garment_embedding_text(normalized)
        embedding = get_document_embedding(embedding_text)
        if embedding:
            normalized["embedding"] = embedding

    if SUPABASE_CLIENT is None:
        return None
    try:
        conflict_target = "id"
        if normalized.get("external_id"):
            conflict_target = "source,external_id"
        payload = {k: v for k, v in normalized.items() if k in (
            "id", "external_id", "name", "brand", "price", "category", "label", "source", "is_active",
            "tryon_image_url", "gallery_urls", "technical_features", "materials", "fit_profile",
            "metadata", "updated_at", "created_at", "embedding"
        )}
        response = SUPABASE_CLIENT.table("garments_pro").upsert(
            payload,
            on_conflict=conflict_target,
        ).execute()
        data = getattr(response, "data", None)
        if isinstance(data, list) and data:
            return data[0]
    except Exception:
        if "embedding" in normalized:
            fallback = {k: v for k, v in normalized.items() if k in (
                "id", "external_id", "name", "brand", "price", "category", "label", "source", "is_active",
                "tryon_image_url", "gallery_urls", "technical_features", "materials", "fit_profile",
                "metadata", "updated_at", "created_at"
            )}
            try:
                conflict_target = "id"
                if fallback.get("external_id"):
                    conflict_target = "source,external_id"
                response = SUPABASE_CLIENT.table("garments_pro").upsert(
                    fallback,
                    on_conflict=conflict_target,
                ).execute()
                data = getattr(response, "data", None)
                if isinstance(data, list) and data:
                    return data[0]
            except Exception:
                pass
    return None


def resolve_garment(label: str):
    normalized = normalize_label(label)

    supabase_rows = _query_garments_from_supabase(
        is_active=True,
        query_text=normalized,
        limit=25,
    )
    if supabase_rows:
        for row in supabase_rows:
            row_label = normalize_label(str(row.get("label") or ""))
            row_name = normalize_label(str(row.get("name") or ""))
            if normalized in {row_label, row_name}:
                return {
                    "url": row.get("image_url"),
                    "category": _normalize_category(row.get("category") or "tops"),
                    "id": row.get("id"),
                    "name": row.get("name"),
                    "brand": row.get("brand"),
                    "price": row.get("price"),
                    "label": row.get("label"),
                }
        first = supabase_rows[0]
        return {
            "url": first.get("image_url"),
            "category": _normalize_category(first.get("category") or "tops"),
            "id": first.get("id"),
            "name": first.get("name"),
            "brand": first.get("brand"),
            "price": first.get("price"),
            "label": first.get("label"),
        }

    # Legacy dictionary fallback
    if normalized in GARMENT_CATALOG:
        return GARMENT_CATALOG[normalized]

    for _, meta in GARMENT_CATALOG.items():
        for alias in meta["aliases"]:
            if normalized == normalize_label(alias):
                return meta

    if "jean" in normalized or "denim" in normalized:
        return GARMENT_CATALOG["blue jeans"]
    if "chino" in normalized or "pant" in normalized:
        return GARMENT_CATALOG["beige chinos"]
    if "hoodie" in normalized or "sweatshirt" in normalized:
        return GARMENT_CATALOG["black hoodie"]
    if "dress" in normalized:
        return GARMENT_CATALOG["floral dress"]
    if "tee" in normalized or "tshirt" in normalized or "t shirt" in normalized:
        return GARMENT_CATALOG["white t-shirt"]

    return None


def validate_or_fallback_garment_url(url: str) -> str:
    """
    Ensure garment URL is externally fetchable by FASHN.
    If not, fall back to a known working public garment URL.
    """
    try:
        resp = requests.get(url, timeout=12, stream=True)
        ok = resp.status_code < 400
        resp.close()
        if ok:
            return url
    except Exception:
        pass
    return DEFAULT_GARMENT_IMAGE_URL


def get_fashn_api_key():
    """
    Read and sanitize FASHN API key from env.
    Render env values can accidentally include quotes or whitespace.
    """
    raw = os.environ.get("FASHN_API_KEY")
    if not raw:
        return None
    cleaned = raw.strip().strip('"').strip("'").strip()
    return cleaned or None


def get_fashn_headers() -> dict:
    fashn_api_key = get_fashn_api_key()
    if not fashn_api_key:
        raise RuntimeError("FASHN_API_KEY is not configured")
    return {
        "Authorization": f"Bearer {fashn_api_key}",
        "X-API-KEY": fashn_api_key,
        "Content-Type": "application/json",
    }


def parse_fashn_status_payload(status_data: dict) -> dict:
    output = status_data.get("output") or []
    first_output = output[0] if isinstance(output, list) and output else None
    result_url = (
        first_output
        or status_data.get("image_url")
        or status_data.get("result_image_url")
        or status_data.get("output_image")
    )
    return {
        "status": status_data.get("status"),
        "result_image_url": result_url,
        "raw": status_data,
    }


def verify_supabase_bearer(authorization: Optional[str]) -> dict:
    """
    Validate Supabase JWT by introspecting /auth/v1/user.
    """
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Missing bearer token")

    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise HTTPException(status_code=500, detail="Supabase auth verification is not configured")

    try:
        resp = requests.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={
                "apikey": SUPABASE_ANON_KEY,
                "Authorization": f"Bearer {token}",
            },
            timeout=15,
        )
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Auth provider unavailable: {exc}")

    if not resp.ok:
        raise HTTPException(status_code=401, detail="Invalid or expired auth token")

    user_data = resp.json()
    if not user_data.get("id"):
        raise HTTPException(status_code=401, detail="Auth token has no user identity")

    return user_data


def require_authenticated_user(authorization: Optional[str] = Header(None)) -> dict:
    if not AUTH_REQUIRED:
        return {"id": "dev-user", "email": "dev@local"}
    return verify_supabase_bearer(authorization)


def require_admin_access(
    authorization: Optional[str] = Header(None),
    x_admin_key: Optional[str] = Header(None),
) -> dict:
    """
    Admin gate for ingestion endpoints. Requires x-admin-key or Bearer matching ADMIN_API_KEY.
    """
    if not ADMIN_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="Admin API is not configured. Set ADMIN_API_KEY to use admin endpoints.",
        )
    if x_admin_key and x_admin_key.strip() == ADMIN_API_KEY:
        return {"role": "admin", "mode": "x-admin-key"}
    if authorization and authorization.startswith("Bearer "):
        bearer = authorization.split(" ", 1)[1].strip()
        if bearer == ADMIN_API_KEY:
            return {"role": "admin", "mode": "bearer-admin-key"}
    raise HTTPException(status_code=403, detail="Admin key required for this endpoint")


@app.post("/stitch")
async def stitch(
    image_upper: UploadFile = File(...),
    image_lower: UploadFile = File(...),
    current_user: dict = Depends(require_authenticated_user),
):
    """
    Stitch two images (upper + lower) into one vertical composite.
    Returns JSON with stitched_data_url (data:image/jpeg;base64,...) for use in the app.
    """
    try:
        upper_bytes = await image_upper.read()
        lower_bytes = await image_lower.read()
        upper_img = Image.open(io.BytesIO(upper_bytes)).convert("RGB")
        lower_img = Image.open(io.BytesIO(lower_bytes)).convert("RGB")

        max_width = max(upper_img.width, lower_img.width)
        overlap_ratio = 0.05
        overlap = int(min(upper_img.height, lower_img.height) * overlap_ratio)
        total_height = upper_img.height + lower_img.height - overlap

        out = Image.new("RGB", (max_width, total_height))
        upper_resized = upper_img.resize((max_width, upper_img.height)) if upper_img.width != max_width else upper_img
        lower_resized = lower_img.resize((max_width, lower_img.height)) if lower_img.width != max_width else lower_img
        out.paste(upper_resized, (0, 0))
        lower_crop = lower_resized.crop((0, overlap, max_width, lower_resized.height))
        out.paste(lower_crop, (0, upper_img.height - overlap))

        buf = io.BytesIO()
        out.save(buf, format="JPEG", quality=90)
        b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
        return {"stitched_data_url": f"data:image/jpeg;base64,{b64}"}
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Stitch failed: {str(e)}")


@app.post("/avatar/generate")
async def generate_avatar(
    current_user: dict = Depends(require_authenticated_user),
    shoulder_cm: Optional[float] = Form(None),
    hip_cm: Optional[float] = Form(None),
    height_cm: Optional[float] = Form(None),
):
    """
    Generate a 3D body mesh (GLB) from measurements.
    Uses SMPL-X when model files are available; fallback parametric body otherwise.
    Returns avatar_url (relative path to fetch the GLB, e.g. /generated/xxx_avatar.glb).
    """
    try:
        filename = generate_avatar_glb(
            shoulder_cm=shoulder_cm,
            hip_cm=hip_cm,
            height_cm=height_cm,
            user_id=current_user.get("id"),
        )
        return {
            "avatar_url": f"/generated/{filename}",
            "filename": filename,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Avatar generation failed: {str(e)}")


@app.get("/")
async def root():
    return RedirectResponse(url="/docs")


@app.get("/health/fashn-auth")
async def health_fashn_auth():
    """
    Lightweight auth diagnostic for FASHN key validity.
    It intentionally uses a fake status id:
    - 401 => key is invalid
    - 404/400 => key is likely valid (auth passed, id invalid)
    """
    fashn_api_key = get_fashn_api_key()
    if not fashn_api_key:
        return {
            "ok": False,
            "message": "FASHN_API_KEY missing after sanitization",
        }

    headers = {
        "Authorization": f"Bearer {fashn_api_key}",
        "X-API-KEY": fashn_api_key,
    }
    test_url = "https://api.fashn.ai/v1/status/healthcheck-invalid-job-id"

    try:
        resp = requests.get(test_url, headers=headers, timeout=15)
        return {
            "ok": resp.status_code != 401,
            "status_code": resp.status_code,
        }
    except Exception as e:
        return {
            "ok": False,
            "message": str(e),
        }

@app.get("/health/auth")
async def health_auth_config():
    return {
        "auth_required": AUTH_REQUIRED,
        "supabase_url_configured": bool(SUPABASE_URL),
        "supabase_anon_key_configured": bool(SUPABASE_ANON_KEY),
    }


@app.get("/me/preferences")
async def get_preferences(current_user: dict = Depends(require_authenticated_user)):
    user_id = current_user.get("id")
    prefs = get_user_preferences(user_id)
    return {"status": "success", "preferences": prefs}


@app.put("/me/preferences")
async def update_preferences(
    payload: PreferencesPayload,
    current_user: dict = Depends(require_authenticated_user),
):
    user_id = current_user.get("id")
    saved = save_user_preferences(user_id, payload.model_dump())
    add_user_activity(user_id, "Updated app preferences.", "success")
    return {"status": "success", "preferences": saved}


@app.get("/me/wardrobe")
async def get_wardrobe(current_user: dict = Depends(require_authenticated_user)):
    user_id = current_user.get("id")
    items = list_user_wardrobe(user_id)
    return {"status": "success", "looks": items}


@app.post("/me/wardrobe")
async def create_wardrobe_item(
    payload: WardrobePayload,
    current_user: dict = Depends(require_authenticated_user),
):
    user_id = current_user.get("id")
    record = add_user_wardrobe(
        user_id,
        image_url=payload.image_url,
        garment_name=payload.garment_name,
        job_id=payload.job_id,
        aesthetic=payload.aesthetic,
    )
    add_user_activity(user_id, f"Saved look: {payload.garment_name}.", "success")
    return {"status": "success", "look": record}


@app.delete("/me/wardrobe/{look_id}")
async def remove_wardrobe_item(look_id: str, current_user: dict = Depends(require_authenticated_user)):
    user_id = current_user.get("id")
    delete_user_wardrobe(user_id, look_id)
    add_user_activity(user_id, "Removed look from wardrobe.", "info")
    return {"status": "success", "deleted": look_id}


@app.get("/me/activity")
async def get_activity(limit: int = 50, current_user: dict = Depends(require_authenticated_user)):
    user_id = current_user.get("id")
    events = list_user_activity(user_id, limit=max(1, min(limit, 200)))
    return {"status": "success", "events": events}


@app.get("/me/profile")
async def get_profile(current_user: dict = Depends(require_authenticated_user)):
    """Return latest saved scan/profile for the user (images as URLs, metadata)."""
    user_id = current_user.get("id")
    profile = get_user_profile(user_id)
    if not profile:
        return {"status": "success", "profile": None}
    return {"status": "success", "profile": profile}


@app.post("/me/profile")
async def save_profile(
    current_user: dict = Depends(require_authenticated_user),
    front_image: Optional[UploadFile] = File(None),
    side_image: Optional[UploadFile] = File(None),
    face_image: Optional[UploadFile] = File(None),
    payload_json: str = Form("{}"),
):
    """
    Save user scan/profile. Uploads images to Supabase Storage, stores metadata.
    payload_json: JSON with measurements, calculated_math, survey, live_body_ratio, analysis_result, outfit_layers.
    """
    user_id = current_user.get("id")
    payload = json.loads(payload_json) if payload_json else {}
    measurements = payload.get("measurements") or {}
    calculated_math = payload.get("calculated_math")
    survey = payload.get("survey")
    live_body_ratio = payload.get("live_body_ratio")
    analysis_result = payload.get("analysis_result")
    outfit_layers = payload.get("outfit_layers") or []

    front_url = None
    side_url = None
    face_url = None
    ts = int(time.time())

    async def _upload_if_present(f: Optional[UploadFile], prefix: str) -> Optional[str]:
        if not f:
            return None
        try:
            data = await f.read()
            if not data:
                return None
            path = f"user-scans/{user_id}/{ts}-{prefix}.jpg"
            return upload_to_supabase(path, data, content_type="image/jpeg")
        except Exception:
            return None

    if front_image:
        front_url = await _upload_if_present(front_image, "front")
    if side_image:
        side_url = await _upload_if_present(side_image, "side")
    if face_image:
        face_url = await _upload_if_present(face_image, "face")

    # If no Supabase, we can't store image URLs; still save metadata
    record = save_user_profile(
        user_id=user_id,
        front_url=front_url,
        side_url=side_url,
        face_url=face_url,
        measurements=measurements,
        calculated_math=calculated_math,
        survey=survey,
        live_body_ratio=live_body_ratio,
        analysis_result=analysis_result,
        outfit_layers=outfit_layers,
    )
    return {"status": "success", "profile": record}


class ProfileUpdatePayload(BaseModel):
    outfit_layers: Optional[List[Dict[str, Any]]] = None
    analysis_result: Optional[Dict[str, Any]] = None


@app.put("/me/profile")
async def update_profile(
    payload: ProfileUpdatePayload,
    current_user: dict = Depends(require_authenticated_user),
):
    """Update outfit_layers and/or analysis_result without re-uploading images."""
    user_id = current_user.get("id")
    existing = get_user_profile(user_id)
    if not existing:
        return {"status": "success", "profile": None}
    record = save_user_profile(
        user_id=user_id,
        front_url=existing.get("front_url"),
        side_url=existing.get("side_url"),
        face_url=existing.get("face_url"),
        measurements=existing.get("measurements") or {},
        calculated_math=existing.get("calculated_math"),
        survey=existing.get("survey"),
        live_body_ratio=existing.get("live_body_ratio"),
        avatar_url=existing.get("avatar_url"),
        analysis_result=payload.analysis_result if payload.analysis_result is not None else existing.get("analysis_result"),
        outfit_layers=payload.outfit_layers if payload.outfit_layers is not None else (existing.get("outfit_layers") or []),
    )
    return {"status": "success", "profile": record}


@app.post("/me/activity")
async def create_activity(payload: ActivityPayload, current_user: dict = Depends(require_authenticated_user)):
    user_id = current_user.get("id")
    event = add_user_activity(user_id, payload.text, payload.tone, payload.meta)
    return {"status": "success", "event": event}


@app.get("/me/try-on-jobs")
async def get_tryon_jobs(limit: int = 20, current_user: dict = Depends(require_authenticated_user)):
    user_id = current_user.get("id")
    jobs = list_tryon_jobs(user_id, limit=max(1, min(limit, 100)))
    return {"status": "success", "jobs": jobs}


@app.get("/me/subscription")
async def get_subscription(current_user: dict = Depends(require_authenticated_user)):
    """
    Returns current user subscription status. Placeholder until RevenueCat/webhook is wired.
    """
    # TODO: read from DB or RevenueCat webhook; for now always free tier
    return {"active": False, "plan": None}


@app.get("/me/cart")
async def get_cart(current_user: dict = Depends(require_authenticated_user)):
    user_id = current_user.get("id")
    items = get_user_cart(user_id)
    return {"status": "success", "items": items}


@app.post("/me/cart")
async def save_cart(
    payload: CartPayload,
    current_user: dict = Depends(require_authenticated_user),
):
    user_id = current_user.get("id")
    raw = [i.model_dump() for i in payload.items]
    items = set_user_cart(user_id, raw)
    return {"status": "success", "items": items}


@app.post("/checkout/create-session")
async def create_checkout_session(
    payload: dict,
    current_user: dict = Depends(require_authenticated_user),
):
    """
    Placeholder for Stripe Checkout or Payment Sheet.
    When wired: accept cart items, create Stripe session, return { "url": "..." } or { "clientSecret": "..." }.
    """
    # TODO: Stripe checkout session or RevenueCat purchase
    return {
        "placeholder": True,
        "message": "Wire Stripe (checkout session or Payment Sheet) or RevenueCat to enable checkout.",
    }


@app.get("/catalog")
async def get_catalog(
    category: Optional[str] = None,
    q: Optional[str] = None,
    limit: int = 120,
):
    """
    Returns live catalog from garments_pro (multi-image, rich metadata) or garments table.
    Falls back to legacy in-memory seed catalog when both are unavailable.
    """
    pro_rows = _query_garments_pro_from_supabase(
        is_active=True,
        category=category,
        query_text=q,
        limit=limit,
    )
    if pro_rows is not None and len(pro_rows) > 0:
        visible = [r for r in pro_rows if _is_outwardly_visible(r)]
        return {"status": "success", "catalog": [_map_garment_pro_row_for_client(r) for r in visible]}

    rows = _query_garments_from_supabase(
        is_active=True,
        category=category,
        query_text=q,
        limit=limit,
    )
    if rows is not None:
        visible = [r for r in rows if _is_outwardly_visible(r)]
        return {"status": "success", "catalog": [_map_garment_row_for_client(r) for r in visible]}

    seeded = _catalog_fallback_items()
    filtered = [i for i in seeded if _is_outwardly_visible(i)]
    if category:
        normalized_category = _normalize_category(category)
        filtered = [i for i in filtered if i.get("category") == normalized_category]
    if q:
        needle = normalize_label(q)
        filtered = [
            i
            for i in filtered
            if needle in normalize_label(i.get("name", ""))
            or needle in normalize_label(i.get("brand", ""))
            or needle in normalize_label(i.get("label", ""))
        ]
    return {"status": "success", "catalog": filtered[: max(1, min(limit, 500))], "source": "fallback"}


@app.post("/admin/garments/upload")
async def admin_upload_garment(
    _: dict = Depends(require_admin_access),
    image: UploadFile = File(...),
    name: str = Form(...),
    brand: str = Form(...),
    price: str = Form(""),
    category: str = Form("tops"),
    label: Optional[str] = Form(None),
    source: str = Form("manual"),
    is_active: bool = Form(True),
):
    normalized_category = _normalize_category(category)
    if not _is_valid_category(normalized_category):
        raise HTTPException(status_code=422, detail=f"Invalid category '{category}'")

    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=422, detail="Image file is empty")

    filename = image.filename or f"catalog-{int(time.time())}.jpg"
    storage_path = f"catalog/{int(time.time())}-{uuid4()}-{filename}"
    try:
        image_url = upload_to_supabase(
            storage_path,
            image_bytes,
            bucket=CATALOG_BUCKET,
            content_type=image.content_type or "image/jpeg",
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Catalog image upload failed: {exc}")

    pro_created = _upsert_garment_pro_record(
        {
            "id": str(uuid4()),
            "name": name,
            "brand": brand,
            "price": price,
            "category": normalized_category,
            "tryon_image_url": image_url,
            "gallery_urls": [],
            "label": label or normalize_label(name),
            "source": source or "manual",
            "is_active": is_active,
            "metadata": {"uploaded_via": "admin_form"},
            "created_at": now_iso(),
        }
    )
    if pro_created is not None:
        return {"status": "success", "garment": _map_garment_pro_row_for_client(pro_created)}
    created = _upsert_garment_record(
        {
            "id": str(uuid4()),
            "name": name,
            "brand": brand,
            "price": price,
            "category": normalized_category,
            "image_url": image_url,
            "label": label or normalize_label(name),
            "source": source or "manual",
            "is_active": is_active,
            "metadata": {"uploaded_via": "admin_form"},
            "created_at": now_iso(),
        }
    )
    return {"status": "success", "garment": _map_garment_row_for_client(created)}


@app.post("/admin/garments/bulk-upsert")
async def admin_bulk_upsert_garments(
    payload: GarmentSyncPayload,
    _: dict = Depends(require_admin_access),
):
    inserted = 0
    skipped = 0
    skipped_reasons: List[Dict[str, str]] = []

    for item in payload.items:
        normalized_category = _normalize_category(item.category)
        if not _is_valid_category(normalized_category):
            skipped += 1
            skipped_reasons.append({"name": item.name, "reason": f"invalid category '{item.category}'"})
            continue

        urls = list(item.image_urls) if item.image_urls else []
        if item.image_url:
            urls.insert(0, item.image_url)
        tryon_url = _pick_best_flatlay_image(urls) if urls else (item.image_url or DEFAULT_GARMENT_IMAGE_URL)
        gallery_urls = [u for u in urls if u and u != tryon_url]

        pro_record = _upsert_garment_pro_record(
            {
                "id": str(uuid4()),
                "external_id": item.external_id,
                "name": item.name,
                "brand": item.brand,
                "price": item.price,
                "category": normalized_category,
                "tryon_image_url": tryon_url,
                "gallery_urls": gallery_urls,
                "label": item.label or normalize_label(item.name),
                "source": item.source or payload.source or "brand_api",
                "is_active": bool(item.is_active),
                "metadata": item.metadata or {"ingestion": "bulk"},
                "created_at": now_iso(),
            }
        )
        if pro_record is not None:
            inserted += 1
            continue
        record = _upsert_garment_record(
            {
                "id": str(uuid4()),
                "external_id": item.external_id,
                "name": item.name,
                "brand": item.brand,
                "price": item.price,
                "category": normalized_category,
                "image_url": tryon_url,
                "label": item.label or normalize_label(item.name),
                "source": item.source or payload.source or "brand_api",
                "is_active": bool(item.is_active),
                "metadata": item.metadata or {"ingestion": "bulk"},
                "created_at": now_iso(),
            }
        )
        if record:
            inserted += 1
        else:
            skipped += 1
            skipped_reasons.append({"name": item.name, "reason": "upsert failed"})

    return {
        "status": "success",
        "inserted": inserted,
        "skipped": skipped,
        "skipped_reasons": skipped_reasons[:30],
    }


@app.post("/try-on")
async def generate_try_on(
    current_user: dict = Depends(require_authenticated_user),
    user_image: UploadFile = File(...),
    garment_image_url: str = Form(""),
    garment_id: Optional[str] = Form(None),
    category: str = Form("tops"),
    clothing_item: str = Form(""),  # Backward-compatible fallback
):
    """
    High-fidelity try-on: only the flat-lay (tryon_image_url) is sent to FASHN.
    Prefer garment_id so the backend resolves tryon_image_url; otherwise use garment_image_url (must be flat-lay).
    """
    # 1) Read and upload the user image
    user_bytes = await user_image.read()
    filename = user_image.filename or f"user-{int(time.time())}.jpg"
    storage_path = f"vton-inputs/{int(time.time())}-{filename}"

    try:
        user_image_url = upload_to_supabase(storage_path, user_bytes)
    except Exception as e:
        return {"status": "error", "message": f"Failed to upload user image: {e}"}

    # 2) Resolve garment URL/category: garment_id -> tryon_image_url only (FASHN must get flat-lay)
    resolved_category = category or "tops"
    resolved_garment_url = None

    if garment_id and garment_id.strip():
        pro = resolve_garment_pro_by_id(garment_id.strip())
        if pro:
            resolved_garment_url = pro.get("tryon_image_url")
            if pro.get("category"):
                resolved_category = _normalize_category(pro["category"])
        if not resolved_garment_url and SUPABASE_CLIENT:
            try:
                row = (
                    SUPABASE_CLIENT.table("garments")
                    .select("image_url,category")
                    .eq("id", garment_id.strip())
                    .eq("is_active", True)
                    .limit(1)
                    .execute()
                )
                data = getattr(row, "data", None)
                if isinstance(data, list) and data:
                    resolved_garment_url = data[0].get("image_url")
                    if data[0].get("category"):
                        resolved_category = _normalize_category(data[0]["category"])
            except Exception:
                pass

    if not resolved_garment_url:
        resolved_garment_url = garment_image_url
    if not resolved_garment_url and clothing_item:
        garment = resolve_garment(clothing_item)
        if garment:
            resolved_garment_url = garment.get("url", "")
            resolved_category = garment.get("category", resolved_category)

    if not resolved_garment_url:
        return {"status": "error", "message": "Missing garment (garment_id or garment_image_url)."}

    resolved_garment_url = validate_or_fallback_garment_url(resolved_garment_url)

    try:
        headers = get_fashn_headers()
    except Exception as e:
        return {"status": "error", "message": str(e)}

    # 3) Payload: use segmentation so only clothing region is replaced (less aggressive masking).
    # segmentation_free=False => model uses clothing segmentation for stricter inpainting.
    # mode=quality => best fidelity; background and non-target body parts preserved better.
    primary_payload = {
        "model_image": user_image_url,
        "garment_image": resolved_garment_url,
        "category": resolved_category,
        "garment_photo_type": "flat-lay",
        "segmentation_free": False,
        "mode": "quality",
        "nsfw_filter": True,
        "cover_feet": False,
        "adjust_hands": True,
    }
    fallback_payload = {
        "model_name": "tryon-v1.6",
        "inputs": {
            "model_image": user_image_url,
            "garment_image": resolved_garment_url,
            "category": resolved_category,
            "garment_photo_type": "flat-lay",
            "segmentation_free": False,
            "mode": "quality",
            "moderation_level": "permissive",
            "output_format": "png",
        },
    }

    run_resp = None
    run_data = None
    last_error = None
    for payload in (primary_payload, fallback_payload):
        try:
            run_resp = requests.post(
                "https://api.fashn.ai/v1/run",
                json=payload,
                headers=headers,
                timeout=30,
            )
            run_resp.raise_for_status()
            run_data = run_resp.json()
            break
        except Exception as e:
            last_error = e

    if not run_data:
        error_body = (run_resp.text or "")[:300] if run_resp is not None else ""
        return {
            "status": "error",
            "message": f"FASHN run failed: {last_error}",
            "details": {
                "fashn_http_status": getattr(run_resp, "status_code", None) if run_resp is not None else None,
                "fashn_response_snippet": error_body,
            },
        }

    job_id = run_data.get("id")
    if not job_id:
        return {"status": "error", "message": "FASHN did not return a job id", "details": run_data}

    upsert_tryon_job(
        user_id=current_user.get("id"),
        job_id=job_id,
        status="queued",
        garment_image_url=resolved_garment_url,
        category=resolved_category,
        user_image_url=user_image_url,
    )
    add_user_activity(current_user.get("id"), f"Queued try-on job {job_id}.", "info")

    # Return immediately; client polls /try-on/status/{job_id}
    return {
        "status": "queued",
        "job_id": job_id,
        "user_id": current_user.get("id"),
        "message": "Try-on job queued. Poll status endpoint for completion.",
    }


@app.get("/try-on/status/{job_id}")
async def get_try_on_status(
    job_id: str,
    current_user: dict = Depends(require_authenticated_user),
):
    job_record = get_tryon_job(job_id)
    if not job_record:
        raise HTTPException(status_code=404, detail="Try-on job not found")
    if job_record.get("user_id") != current_user.get("id"):
        raise HTTPException(status_code=403, detail="Not authorized to access this try-on job")
    try:
        headers = get_fashn_headers()
        status_resp = requests.get(
            f"https://api.fashn.ai/v1/status/{job_id}",
            headers=headers,
            timeout=30,
        )
        status_resp.raise_for_status()
        parsed = parse_fashn_status_payload(status_resp.json())
    except Exception as e:
        return {
            "status": "error",
            "job_id": job_id,
            "message": f"FASHN status check failed: {e}",
            "user_id": current_user.get("id"),
        }

    if parsed["status"] == "completed":
        result_url = parsed["result_image_url"] or ""
        job_record = get_tryon_job(job_id)
        user_image_url = (job_record or {}).get("user_image_url") or ""
        category = (job_record or {}).get("category") or "tops"
        if user_image_url and result_url:
            try:
                composited_bytes = apply_strict_mask_postprocess(
                    user_image_url, result_url, category
                )
                if composited_bytes:
                    storage_path = f"vton-outputs/{job_id}-masked.jpg"
                    result_url = upload_to_supabase(
                        storage_path, composited_bytes, content_type="image/jpeg"
                    )
            except Exception:
                pass
        upsert_tryon_job(
            user_id=current_user.get("id"),
            job_id=job_id,
            status="completed",
            result_image_url=result_url,
        )
        add_user_activity(current_user.get("id"), f"Try-on job {job_id} completed.", "success")
        return {
            "status": "completed",
            "job_id": job_id,
            "result_image_url": result_url,
            "user_id": current_user.get("id"),
        }
    if parsed["status"] in ("failed", "error"):
        upsert_tryon_job(
            user_id=current_user.get("id"),
            job_id=job_id,
            status="error",
            error_message=json.dumps(parsed["raw"])[:500],
        )
        add_user_activity(current_user.get("id"), f"Try-on job {job_id} failed.", "error")
        return {
            "status": "error",
            "job_id": job_id,
            "details": parsed["raw"],
            "user_id": current_user.get("id"),
        }
    upsert_tryon_job(
        user_id=current_user.get("id"),
        job_id=job_id,
        status=str(parsed["status"] or "processing"),
    )
    return {
        "status": parsed["status"] or "processing",
        "job_id": job_id,
        "user_id": current_user.get("id"),
    }

@app.get("/list-models")
async def list_available_models():
    try:
        models = []
        for m in genai.list_models():
            if 'generateContent' in m.supported_generation_methods:
                models.append({
                    "name": m.name,
                    "display_name": m.display_name,
                    "description": m.description
                })
        return {"available_models": models}
    except Exception as e:
        return {"error": str(e)}

@app.post("/analyze")
async def analyze(
    current_user: dict = Depends(require_authenticated_user),
    front_image: Optional[UploadFile] = File(None),
    face_image: Optional[UploadFile] = File(None),
    image: Optional[UploadFile] = File(None),  # Backward-compatible fallback
    gender: str = Form("unknown"),
    height_cm: str = Form("unknown"),
    shoulder_cm: str = Form("unknown"),
    chest_cm: str = Form("unknown"),
    waist_cm: str = Form("unknown"),
    hip_cm: str = Form("unknown"),
    fit_preference: str = Form("unknown"),
    aesthetic: str = Form("unknown"),
    preferred_fit: str = Form("unknown"),
    preferred_palette: str = Form("unknown"),
    preferred_aesthetic: str = Form("unknown"),
    custom_instructions: str = Form(""),
):
    resolved_front = front_image or image
    if not resolved_front:
        return {
            "schema_version": "v3",
            "status": "error",
            "message": "Missing required image upload (front_image or image).",
        }

    resolved_fit = fit_preference if fit_preference != "unknown" else preferred_fit
    resolved_aesthetic = aesthetic if aesthetic != "unknown" else preferred_aesthetic

    parts = []
    front_bytes = await resolved_front.read()
    parts.append({
        "mime_type": resolved_front.content_type or "image/jpeg",
        "data": front_bytes,
    })

    if face_image:
        face_bytes = await face_image.read()
        parts.append({
            "mime_type": face_image.content_type or "image/jpeg",
            "data": face_bytes,
        })

    # Catalog context for fabric/drape/stretch reasoning (sample from garments_pro when available)
    catalog_context_lines: List[str] = []
    try:
        sample_tops = semantic_match_garments_pro("versatile casual top", category="tops", match_count=2)
        sample_bottoms = semantic_match_garments_pro("versatile casual bottom", category="bottoms", match_count=2)
        for g in (sample_tops or []) + (sample_bottoms or []):
            name = g.get("name") or "Garment"
            mats = g.get("materials")
            fit = g.get("fit_profile")
            tech = g.get("technical_features") or []
            line_parts = [f"- {name}:"]
            if mats:
                line_parts.append(f"  materials: {json.dumps(mats)}")
            if fit:
                line_parts.append(f"  fit_profile: {json.dumps(fit)}")
            if tech:
                line_parts.append(f"  technical_features: {json.dumps(tech)}")
            catalog_context_lines.append(" ".join(line_parts))
    except Exception:
        pass
    catalog_context_block = "\n".join(catalog_context_lines) if catalog_context_lines else "No catalog sample available."

    custom_block = ""
    if (custom_instructions or "").strip():
        custom_block = f"\nCUSTOM STYLING RULES (user instructions – prioritize these):\n{(custom_instructions or '').strip()}\n"

    prompt = f"""
    You are an elite AI stylist that combines body geometry, color theory, and style psychology.
    Analyze the provided photos (front body silhouette and optionally face/shoulders).

    CLIENT DATA:
    - Gender profile: {gender}
    - Measurements: height {height_cm}cm, shoulders {shoulder_cm}cm, chest {chest_cm}cm, waist {waist_cm}cm, hips {hip_cm}cm
    - Preferences: fit {resolved_fit}, aesthetic {resolved_aesthetic}, palette {preferred_palette}
    {custom_block}

    CATALOG CONTEXT (use to reason about fabric drape, stretch, and cut vs. client measurements):
    {catalog_context_block}

    TASK:
    - Infer a "style archetype" (style_archetype) like an MBTI equivalent: a memorable, named style personality (e.g. "The Avant-Garde Minimalist", "The Relaxed Classic", "The Dark Romantic").
    - Infer color season and silhouette geometry.
    - Produce EXACTLY 4 distinct outfit concepts (outfit_concepts array). Each concept MUST have a different MBTI-style aesthetic_archetype name and ideal_specs (material, cut, color_palette) for top and bottom. Each concept must have search_vectors so we can match 4 concrete outfits. Examples: "Dark-Broody", "Bright Majestic", "Minimalist Chic", "Relaxed Casual", "Sharp Professional", "Romantic Flow", "Street Edge".
    - Also keep idealized_outfit and style_synthesis for backward compatibility (use first concept for those).
    - Cite specific materials or fit details from the catalog when relevant.

    Return ONLY valid JSON with this exact structure:
    {{
      "style_archetype": {{
        "mbti_equivalent": "The Avant-Garde Minimalist",
        "color_season": "Deep Winter",
        "silhouette_geometry": "Inverted Triangle - Requires volume on the lower half."
      }},
      "idealized_outfit": {{
        "top": {{ "concept": "...", "search_vector": "dense query terms" }},
        "bottom": {{ "concept": "...", "search_vector": "dense query terms" }}
      }},
      "outfit_concepts": [
        {{
          "aesthetic_archetype": "Dark-Broody",
          "description": "1-2 sentence vibe for this look",
          "ideal_specs": {{
            "top": {{ "material": "e.g. cotton blend", "cut": "e.g. relaxed", "color_palette": "e.g. black, charcoal" }},
            "bottom": {{ "material": "...", "cut": "...", "color_palette": "..." }}
          }},
          "search_vectors": {{ "top": "query for semantic match", "bottom": "query for semantic match" }}
        }},
        {{
          "aesthetic_archetype": "Bright Majestic",
          "description": "...",
          "ideal_specs": {{ "top": {{ ... }}, "bottom": {{ ... }} }},
          "search_vectors": {{ "top": "...", "bottom": "..." }}
        }},
        {{
          "aesthetic_archetype": "Minimalist Chic",
          "description": "...",
          "ideal_specs": {{ "top": {{ ... }}, "bottom": {{ ... }} }},
          "search_vectors": {{ "top": "...", "bottom": "..." }}
        }},
        {{
          "aesthetic_archetype": "Relaxed Casual",
          "description": "...",
          "ideal_specs": {{ "top": {{ ... }}, "bottom": {{ ... }} }},
          "search_vectors": {{ "top": "...", "bottom": "..." }}
        }}
      ],
      "spatial_analysis": {{
        "body_shape": "short body shape summary",
        "color_season": "same as archetype when possible",
        "geometry_advice": "1-2 sentence advice"
      }},
      "style_synthesis": {{
        "overall_vibe": "3-word style summary",
        "outfit": [
          {{"category": "tops", "description": "top description", "search_term": "top search term"}},
          {{"category": "bottoms", "description": "bottom description", "search_term": "bottom search term"}}
        ],
        "stylist_rationale": "1-2 sentence rationale"
      }}
    }}
    You MUST return exactly 4 outfit_concepts, each with a distinct MBTI-style aesthetic_archetype name and search_vectors so we can show 4 matching outfits. style_archetype.mbti_equivalent MUST be a single memorable style name (e.g. "The Avant-Garde Minimalist").
    """
    parts.insert(0, prompt)

    try:
        response = model.generate_content(
            parts,
            generation_config={"response_mime_type": "application/json"}
        )
        ai_data = json.loads(response.text)
        idealized = ai_data.get("idealized_outfit") or {}
        top_query = str((idealized.get("top") or {}).get("search_vector") or "").strip()
        bottom_query = str((idealized.get("bottom") or {}).get("search_vector") or "").strip()
        top_matches = semantic_match_garments_pro(top_query, category="tops", match_count=3) if top_query else []
        bottom_matches = semantic_match_garments_pro(bottom_query, category="bottoms", match_count=3) if bottom_query else []
        if not top_matches and not bottom_matches:
            top_matches = semantic_match_garments(top_query, category="tops", match_count=3) if top_query else []
            bottom_matches = semantic_match_garments(bottom_query, category="bottoms", match_count=3) if bottom_query else []
        auto_selected = top_matches[0] if top_matches else (bottom_matches[0] if bottom_matches else None)

        # Enrich outfit_concepts with semantic_matches and mapped client payloads
        outfit_concepts_raw = ai_data.get("outfit_concepts") or []
        outfit_concepts: List[Dict[str, Any]] = []
        for oc in outfit_concepts_raw if isinstance(outfit_concepts_raw, list) else []:
            if not isinstance(oc, dict):
                continue
            vectors = oc.get("search_vectors") or {}
            tq = str((vectors.get("top") or "")).strip()
            bq = str((vectors.get("bottom") or "")).strip()
            ct = semantic_match_garments_pro(tq, category="tops", match_count=3) if tq else []
            cb = semantic_match_garments_pro(bq, category="bottoms", match_count=3) if bq else []
            if not ct and tq:
                ct = semantic_match_garments(tq, category="tops", match_count=3)
            if not cb and bq:
                cb = semantic_match_garments(bq, category="bottoms", match_count=3)
            def _map_row(r: dict) -> dict:
                return _map_garment_pro_row_for_client(r) if r.get("tryon_image_url") else _map_garment_row_for_client(r)

            outfit_concepts.append({
                "aesthetic_archetype": oc.get("aesthetic_archetype") or "Curated",
                "description": oc.get("description") or "",
                "ideal_specs": oc.get("ideal_specs") or {},
                "semantic_matches": {
                    "top": [_map_row(r) for r in (ct or []) if isinstance(r, dict)],
                    "bottom": [_map_row(r) for r in (cb or []) if isinstance(r, dict)],
                },
            })
        # Ensure we have at least one concept from idealized_outfit if Gemini didn't return outfit_concepts
        if not outfit_concepts and (top_matches or bottom_matches):
            def _map_row_fallback(r: dict) -> dict:
                return _map_garment_pro_row_for_client(r) if r.get("tryon_image_url") else _map_garment_row_for_client(r)
            outfit_concepts = [{
                "aesthetic_archetype": (ai_data.get("style_archetype") or {}).get("mbti_equivalent") or "Personalized",
                "description": (ai_data.get("style_synthesis") or {}).get("stylist_rationale") or "",
                "ideal_specs": {},
                "semantic_matches": {
                    "top": [_map_row_fallback(r) for r in top_matches if isinstance(r, dict)],
                    "bottom": [_map_row_fallback(r) for r in bottom_matches if isinstance(r, dict)],
                },
            }]
        # Pad to at least 4 concepts with distinct MBTI-style names
        variant_names = ["Personalized", "Curated", "Refined", "Tailored"]
        while len(outfit_concepts) < 4:
            base = outfit_concepts[0] if outfit_concepts else {}
            idx = len(outfit_concepts)
            name = variant_names[idx] if idx < len(variant_names) else f"Style {idx + 1}"
            outfit_concepts.append({
                "aesthetic_archetype": name,
                "description": base.get("description") or "",
                "ideal_specs": base.get("ideal_specs") or {},
                "semantic_matches": base.get("semantic_matches") or {"top": [], "bottom": []},
            })
        ai_data["outfit_concepts"] = outfit_concepts[:4]
        # Ensure style_archetype has mbti_equivalent for frontend display
        if not isinstance(ai_data.get("style_archetype"), dict):
            ai_data["style_archetype"] = {}
        if not (ai_data["style_archetype"].get("mbti_equivalent") or "").strip():
            ai_data["style_archetype"]["mbti_equivalent"] = (outfit_concepts[0].get("aesthetic_archetype") or "Personalized Style").strip() or "Personalized Style"

        # Generate 3D avatar from measurements (SMPL-X or fallback)
        avatar_url = None
        try:
            sh = float(shoulder_cm) if shoulder_cm and shoulder_cm != "unknown" else None
            hp = float(hip_cm) if hip_cm and hip_cm != "unknown" else None
            ht = float(height_cm) if height_cm and height_cm != "unknown" else None
            if (sh is not None or hp is not None or ht is not None):
                filename = generate_avatar_glb(
                    shoulder_cm=sh, hip_cm=hp, height_cm=ht,
                    user_id=current_user.get("id"),
                )
                avatar_url = f"/generated/{filename}"
        except Exception:
            pass

        return {
            "schema_version": "v3",
            "request_id": str(int(time.time())),
            "status": "success",
            "analysis": ai_data,
            "avatar_url": avatar_url,
            "semantic_matches": {
                "top": [_map_garment_pro_row_for_client(r) if isinstance(r, dict) and r.get("tryon_image_url") else _map_garment_row_for_client(r) for r in top_matches],
                "bottom": [_map_garment_pro_row_for_client(r) if isinstance(r, dict) and r.get("tryon_image_url") else _map_garment_row_for_client(r) for r in bottom_matches],
            },
            "auto_selected_garment": _map_garment_pro_row_for_client(auto_selected) if auto_selected and isinstance(auto_selected, dict) and auto_selected.get("tryon_image_url") else (_map_garment_row_for_client(auto_selected) if auto_selected else None),
            "outfit_concepts": outfit_concepts,
            "user_id": current_user.get("id"),
        }
    except Exception as e:
        return {
            "schema_version": "v3",
            "status": "error",
            "message": str(e)
        }