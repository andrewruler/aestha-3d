# SMPL-X Avatar Pipeline – Implementation Plan

## Overview

Enable the frontend to display a **customizable 3D body model** generated from user scan data. The backend loads SMPL-X once, generates meshes from parameters, exports GLB, and serves them to the frontend.

## Architecture

```
User photo (scan)
       ↓
[Future: Pose estimation – PIXIE / HybrIK / PARE]
       ↓
SMPL parameters (betas, body_pose, global_orient)
       ↓
SMPL-X body mesh (vertices [10475, 3])
       ↓
trimesh → .glb export
       ↓
Save to backend/generated/
       ↓
Return avatar_url → Frontend Avatar3D
```

## Implementation Phases

### Phase 1: SMPL-X Loader (DONE)
- **`backend/services/smpl_model.py`**
  - Load SMPL-X model once from `models/smplx/`
  - `generate_mesh(betas, body_pose, global_orient, expression)` → vertices, faces
  - Convert to GLB via trimesh
  - Fallback: parametric body if model files missing

### Phase 2: Avatar API & Static Serving (DONE)
- **`POST /avatar/generate`** – accepts body params (shoulder_cm, hip_cm, betas), returns `avatar_url`
- **`GET /generated/{filename}`** – serve static GLB files
- **`backend/generated/`** – output directory (gitignored)

### Phase 3: Analyze Integration (DONE)
- Extend `/analyze` response with `avatar_url` when measurements available
- Or call avatar generation after analyze when we have shoulder/hip
- Frontend: Avatar3D uses `avatar_url` when present, else `AVATAR_MODEL_URL` or Mannequin

### Phase 4: Pose Estimation (FUTURE – GPU worker)
- SMPL-X alone cannot infer body from image; needs pose/shape estimation first
- Options: PIXIE (full body + face), HybrIK (body pose), PARE (body shape)
- **Do not run on Render** – use GPU worker (Modal, Replicate, RunPod)
- Pipeline: Image → Pose model → SMPL params → SMPL-X mesh

## Key Concepts

- **SMPL-X does not estimate body from image** – it only generates mesh from parameters
- **Must supply**: pose (body_pose, global_orient), shape (betas), expression (optional)
- **Default body**: Use zero pose + shape from shoulder/hip → reasonable T-pose avatar
- **Vertices shape**: [10475, 3] for SMPL-X
