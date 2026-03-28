"""
Strict region masking for virtual try-on synthesis.
Uses MediaPipe pose to build a category-based mask (tops / bottoms / one-pieces)
so we only composite the FASHN result in the clothing region and leave
background and unrelated body parts untouched.
"""
from __future__ import annotations

import io
from typing import List, Optional, Tuple, Any

from PIL import Image
import requests

# MediaPipe pose landmark indices (33 landmarks, 0-indexed)
# https://developers.google.com/mediapipe/solutions/vision/pose_landmarker
LEFT_SHOULDER = 11
RIGHT_SHOULDER = 12
LEFT_ELBOW = 13
RIGHT_ELBOW = 14
LEFT_HIP = 23
RIGHT_HIP = 24
LEFT_KNEE = 25
RIGHT_KNEE = 26
LEFT_ANKLE = 27
RIGHT_ANKLE = 28


def _get_pose_landmarks_mediapipe(image_bytes: bytes) -> Optional[List[Tuple[float, float]]]:
    """Run MediaPipe pose on image; return list of (x, y) normalized 0..1 or None if no pose."""
    try:
        import mediapipe as mp
    except ImportError:
        return None

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    w, h = img.size
    if w < 64 or h < 64:
        return None

    mp_pose = mp.solutions.pose
    pose = mp_pose.Pose(static_image_mode=True, model_complexity=1, min_detection_confidence=0.5)
    import numpy as np
    npy = np.array(img)
    results = pose.process(npy)
    pose.close()
    if not results.pose_landmarks:
        return None

    out = []
    for lm in results.pose_landmarks.landmark:
        out.append((lm.x, lm.y))
    return out


def _landmark_px(landmarks: List[Tuple[float, float]], index: int, width: int, height: int) -> Tuple[int, int]:
    """Return pixel (x, y) for landmark index; clamp to image bounds."""
    if not landmarks or index >= len(landmarks):
        return (width // 2, height // 2)
    x, y = landmarks[index]
    x = max(0, min(1, x)) * width
    y = max(0, min(1, y)) * height
    return (int(x), int(y))


def build_region_mask(
    width: int,
    height: int,
    landmarks: List[Tuple[float, float]],
    category: str,
) -> Image.Image:
    """
    Build a binary mask (PIL L mode, 0 or 255) for the clothing region.
    - tops: torso + upper arms (shoulders to hips, plus arm polygons)
    - bottoms: from hips down (hips, knees, ankles)
    - one-pieces: full body (entire pose bounding box with padding)
    """
    from PIL import ImageDraw

    mask = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(mask)

    def pt(i: int) -> Tuple[int, int]:
        return _landmark_px(landmarks, i, width, height)

    cat = (category or "tops").strip().lower()
    if cat == "bottoms":
        # Polygon: left_hip -> right_hip -> right_ankle -> left_ankle (with knees)
        polygon = [
            pt(LEFT_HIP),
            pt(RIGHT_HIP),
            pt(RIGHT_KNEE),
            pt(RIGHT_ANKLE),
            pt(LEFT_ANKLE),
            pt(LEFT_KNEE),
        ]
        draw.polygon(polygon, fill=255)
    elif cat == "one-pieces":
        # Full body: shoulders down to ankles
        polygon = [
            pt(LEFT_SHOULDER),
            pt(RIGHT_SHOULDER),
            pt(RIGHT_HIP),
            pt(RIGHT_ANKLE),
            pt(LEFT_ANKLE),
            pt(LEFT_HIP),
        ]
        draw.polygon(polygon, fill=255)
    else:
        # tops: torso + upper arms
        # Torso: left_shoulder, right_shoulder, right_hip, left_hip
        torso = [
            pt(LEFT_SHOULDER),
            pt(RIGHT_SHOULDER),
            pt(RIGHT_HIP),
            pt(LEFT_HIP),
        ]
        draw.polygon(torso, fill=255)
        # Left upper arm: shoulder -> elbow (thick line as polygon)
        ls = pt(LEFT_SHOULDER)
        le = pt(LEFT_ELBOW)
        _draw_thick_line(draw, ls, le, 255, thickness=max(3, width // 80))
        # Right upper arm
        rs = pt(RIGHT_SHOULDER)
        re = pt(RIGHT_ELBOW)
        _draw_thick_line(draw, rs, re, 255, thickness=max(3, width // 80))

    return mask


def _draw_thick_line(
    draw: Any,
    p1: Tuple[int, int],
    p2: Tuple[int, int],
    fill: int,
    thickness: int,
) -> None:
    """Draw a thick line by drawing a polygon (axis-aligned rectangle along the segment)."""
    from math import atan2, cos, sin
    x1, y1 = p1
    x2, y2 = p2
    angle = atan2(y2 - y1, x2 - x1)
    dx = thickness * 0.5 * (-sin(angle))
    dy = thickness * 0.5 * cos(angle)
    polygon = [
        (x1 + dx, y1 + dy),
        (x1 - dx, y1 - dy),
        (x2 - dx, y2 - dy),
        (x2 + dx, y2 + dy),
    ]
    draw.polygon(polygon, fill=fill)


def composite_with_mask(
    original_bytes: bytes,
    result_bytes: bytes,
    mask: Image.Image,
) -> bytes:
    """
    Composite result over original using mask: output = original * (1 - mask) + result * mask.
    Mask is L mode 0–255; regions where mask is 255 use result, where 0 use original.
    Returns JPEG bytes.
    """
    import numpy as np

    orig = Image.open(io.BytesIO(original_bytes)).convert("RGB")
    res = Image.open(io.BytesIO(result_bytes)).convert("RGB")
    w, h = orig.size
    res = res.resize((w, h), Image.Resampling.LANCZOS)
    mask = mask.resize((w, h), Image.Resampling.LANCZOS)

    o = np.array(orig, dtype=np.float32)
    r = np.array(res, dtype=np.float32)
    m = np.array(mask, dtype=np.float32) / 255.0
    m = m[:, :, np.newaxis]
    out = (o * (1 - m) + r * m).clip(0, 255).astype(np.uint8)
    out_img = Image.fromarray(out)
    buf = io.BytesIO()
    out_img.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def fetch_image_bytes(url: str, timeout: int = 15) -> Optional[bytes]:
    """Download image from URL; return bytes or None."""
    try:
        resp = requests.get(url, timeout=timeout)
        resp.raise_for_status()
        return resp.content
    except Exception:
        return None


def apply_strict_mask_postprocess(
    original_image_url: str,
    result_image_url: str,
    category: str,
) -> Optional[bytes]:
    """
    Fetch original and result images, build category-based mask from original pose,
    composite result onto original only in the masked region. Return composited JPEG bytes,
    or None if pose detection or compositing fails (caller can fall back to raw result).
    """
    orig_bytes = fetch_image_bytes(original_image_url)
    result_bytes = fetch_image_bytes(result_image_url)
    if not orig_bytes or not result_bytes:
        return None

    landmarks = _get_pose_landmarks_mediapipe(orig_bytes)
    if not landmarks:
        return None

    img = Image.open(io.BytesIO(orig_bytes))
    w, h = img.size
    mask = build_region_mask(w, h, landmarks, category)
    return composite_with_mask(orig_bytes, result_bytes, mask)
