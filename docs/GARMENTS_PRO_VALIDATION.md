# Garments Pro – Validation & QA

## Try-on fidelity (Phase 4)

- **Requirement:** When a user views an on-model photo in the Archive gallery and taps "Try On", the backend must send **only** the flat-lay image (`tryon_image_url`) to FASHN.
- **How it’s enforced:**
  - Mobile sends `garment_id` and/or `garment_image_url`. Backend prefers `garment_id`: it resolves `tryon_image_url` from `garments_pro` (or `garments`) and uses that URL in the FASHN payload. If only `garment_image_url` is sent, the client must send the flat-lay URL (we set `formData.append("garment_image_url", selectedGarment.tryon_image_url ?? selectedGarment.image)` and catalog exposes `tryon_image_url`).
  - FASHN payload always uses the resolved URL (flat-lay only).
- **Manual check:** Pick a garment with multiple gallery images, swipe to an on-model shot, tap Try On, and confirm the result does not show a second model’s body (i.e. only the user is in the result).

## Stylist (Gemini) use of catalog context

- **Requirement:** The AI should cite materials/fit/technical details when relevant (e.g. “Nylon/Spandex blend will stretch to your waist”).
- **How it’s enforced:**
  - `/analyze` injects a “CATALOG CONTEXT” block into the Gemini prompt with sample garments’ `materials`, `fit_profile`, and `technical_features` from `garments_pro`. The prompt instructs the model to cite these when relevant.
  - Semantic matches after analysis come from `match_garments_pro`, so returned matches include the same rich fields.
- **Manual check:** Run analysis for a user with measurements; confirm at least one response line references fabric, fit, or a technical feature when the catalog has that data.

## Running the migration

1. In Supabase SQL Editor, run `backend/db_schema_sprint1.sql` if not already applied.
2. Run `backend/db_garments_pro.sql` to create `garments_pro`, RLS, and `match_garments_pro`.
3. Run Printful sync: `python backend/scripts/sync_printful.py` (writes to `garments_pro`).
4. Optionally backfill embeddings for existing `garments_pro` rows (sync script adds them for new rows).
