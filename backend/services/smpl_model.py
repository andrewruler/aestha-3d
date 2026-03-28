"""
SMPL-X model loader and mesh generator.
Loads model once, reuses for requests.
Generates body mesh from parameters → exports GLB.
"""
from __future__ import annotations

import os
import io
import uuid
from typing import Optional, Tuple, Dict, Any

import numpy as np

# Path to models: backend/models (parent of smplx folder)
_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_MODEL_PATH = os.path.join(_BACKEND_DIR, "models")
GENERATED_DIR = os.path.join(_BACKEND_DIR, "generated")

# Singleton model instance
_smplx_model = None
_model_loaded = False


def _ensure_generated_dir() -> None:
    os.makedirs(GENERATED_DIR, exist_ok=True)


def _betas_from_measurements(
    shoulder_cm: Optional[float] = None,
    hip_cm: Optional[float] = None,
    height_cm: Optional[float] = None,
) -> np.ndarray:
    """
    Map real-world measurements to SMPL shape parameters (betas).
    SMPL-X betas are 10-dimensional; first few control body shape.
    beta[0]: overall body mass / thickness
    beta[1]: height-related
    We use simple heuristics: shoulder/hip ratio influences shape.
    """
    betas = np.zeros(10, dtype=np.float32)
    if shoulder_cm is not None and hip_cm is not None and hip_cm > 0:
        ratio = shoulder_cm / hip_cm
        # Typical ratio ~0.9-1.2; map to beta[0] in [-2, 2]
        betas[0] = np.clip((ratio - 1.0) * 3.0, -2.0, 2.0)
    if height_cm is not None and 140 < height_cm < 220:
        # Normalize height to beta[1]
        betas[1] = np.clip((height_cm - 170) / 30.0, -1.5, 1.5)
    return betas


def load_smplx_model(model_path: Optional[str] = None, gender: str = "neutral") -> bool:
    """
    Load SMPL-X model once. Reuses cached instance.
    Returns True if loaded, False if fallback will be used.
    """
    global _smplx_model, _model_loaded
    if _model_loaded:
        return _smplx_model is not None

    path = model_path or DEFAULT_MODEL_PATH
    smplx_dir = os.path.join(path, "smplx")
    if not os.path.isdir(smplx_dir):
        _model_loaded = True
        return False

    npz_name = f"SMPLX_{gender.upper()}.npz"
    npz_path = os.path.join(smplx_dir, npz_name)
    if not os.path.isfile(npz_path):
        npz_name = "SMPLX_NEUTRAL.npz"
        npz_path = os.path.join(smplx_dir, npz_name)
    if not os.path.isfile(npz_path):
        _model_loaded = True
        return False

    try:
        import smplx
        import torch

        _smplx_model = smplx.create(
            path,
            model_type="smplx",
            gender=gender if gender in ("male", "female") else "neutral",
            use_pca=False,
            num_pca_comps=12,
            flat_hand_mean=True,
        )
        _model_loaded = True
        return True
    except Exception:
        _model_loaded = True
        return False


def generate_smplx_mesh(
    betas: Optional[np.ndarray] = None,
    body_pose: Optional[np.ndarray] = None,
    global_orient: Optional[np.ndarray] = None,
    expression: Optional[np.ndarray] = None,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Generate vertices and faces from SMPL-X.
    Returns (vertices [N, 3], faces [F, 3]).
    """
    if not load_smplx_model():
        return _generate_fallback_mesh(betas)

    import torch
    global _smplx_model
    batch_size = 1
    device = "cpu"

    if betas is None:
        betas = np.zeros(10, dtype=np.float32)
    if body_pose is None:
        body_pose = np.zeros((21, 3), dtype=np.float32)  # 21 body joints
    if global_orient is None:
        global_orient = np.zeros(3, dtype=np.float32)
    if expression is None:
        expression = np.zeros(10, dtype=np.float32)

    betas_t = torch.from_numpy(betas).float().unsqueeze(0).to(device)
    body_pose_t = torch.from_numpy(body_pose).float().unsqueeze(0).to(device)
    global_orient_t = torch.from_numpy(global_orient).float().unsqueeze(0).to(device)
    expression_t = torch.from_numpy(expression).float().unsqueeze(0).to(device)

    output = _smplx_model(
        betas=betas_t,
        body_pose=body_pose_t,
        global_orient=global_orient_t,
        expression=expression_t,
    )
    vertices = output.vertices.detach().cpu().numpy()[0]
    faces = _smplx_model.faces
    if hasattr(faces, "numpy"):
        faces = faces.numpy()
    faces = np.asarray(faces, dtype=np.int32)
    return vertices, faces


def _generate_fallback_mesh(betas: Optional[np.ndarray] = None) -> Tuple[np.ndarray, np.ndarray]:
    """
    Fallback: parametric body from trimesh primitives when SMPL-X not available.
    Creates a simple humanoid (head, torso, arms, legs) with adjustable proportions.
    """
    import trimesh
    import trimesh.creation as creation

    scale = 1.0
    if betas is not None and len(betas) > 0:
        scale = 1.0 + float(betas[0]) * 0.1

    meshes = []
    # Head
    head = creation.icosphere(subdivisions=2, radius=0.12 * scale)
    head.apply_translation([0, 0, 1.65])
    meshes.append(head)
    # Torso
    torso = creation.box(extents=[0.35 * scale, 0.2 * scale, 0.5 * scale])
    torso.apply_translation([0, 0, 1.35])
    meshes.append(torso)
    # Pelvis
    pelvis = creation.box(extents=[0.4 * scale, 0.25 * scale, 0.2 * scale])
    pelvis.apply_translation([0, 0, 1.0])
    meshes.append(pelvis)
    # Legs (simplified)
    for x in (-0.12, 0.12):
        leg = creation.cylinder(radius=0.06 * scale, height=0.9)
        leg.apply_translation([x, 0, 0.45])
        meshes.append(leg)
    # Arms
    for x in (-0.25, 0.25):
        arm = creation.cylinder(radius=0.04 * scale, height=0.6)
        arm.apply_translation([x, 0, 1.4])
        meshes.append(arm)

    combined = trimesh.util.concatenate(meshes)
    vertices = np.array(combined.vertices, dtype=np.float32)
    faces = np.array(combined.faces, dtype=np.int32)
    return vertices, faces


def vertices_to_glb(vertices: np.ndarray, faces: np.ndarray) -> bytes:
    """Convert vertices and faces to GLB bytes."""
    import trimesh

    mesh = trimesh.Trimesh(vertices=vertices, faces=faces)
    buf = io.BytesIO()
    mesh.export(buf, file_type="glb")
    return buf.getvalue()


def generate_avatar_glb(
    shoulder_cm: Optional[float] = None,
    hip_cm: Optional[float] = None,
    height_cm: Optional[float] = None,
    betas: Optional[np.ndarray] = None,
    user_id: Optional[str] = None,
) -> str:
    """
    Generate avatar GLB from measurements, save to generated/, return filename.
    Filename format: {user_id or uuid}_avatar.glb
    """
    _ensure_generated_dir()
    if betas is None:
        betas = _betas_from_measurements(shoulder_cm, hip_cm, height_cm)
    vertices, faces = generate_smplx_mesh(betas=betas)
    glb_bytes = vertices_to_glb(vertices, faces)
    prefix = (user_id or "").replace("/", "_").replace("..", "")[:64] or str(uuid.uuid4())[:8]
    filename = f"{prefix}_avatar.glb"
    filepath = os.path.join(GENERATED_DIR, filename)
    with open(filepath, "wb") as f:
        f.write(glb_bytes)
    return filename
