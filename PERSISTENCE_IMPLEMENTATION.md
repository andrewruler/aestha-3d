# State Persistence Implementation

This document describes the persistence layer implemented to fix scan state, auth, and lookbook persistence across page refresh and server restarts.

## Summary of Changes

### 1. Local Persistence (AsyncStorage)

- **File**: `mobile/utils/scanPersistence.ts`
- **Behavior**: Saves `hasScanned`, `capturedPayload`, `outfitLayers`, `analysisResult` to AsyncStorage
- **Hydration**: On app mount, state is restored from AsyncStorage before render
- **Fallback**: If payload exceeds ~5MB (e.g. many base64 images), saves metadata only (measurements, survey) without images; user can re-capture for try-on

### 2. Backend Profile Storage

- **Schema**: `backend/db_user_profiles.sql` – run in Supabase SQL editor
- **Table**: `user_profiles` stores front_url, side_url, face_url (Supabase Storage), measurements, survey, analysis_result, outfit_layers
- **Endpoints**:
  - `GET /me/profile` – returns latest saved profile
  - `POST /me/profile` – saves full profile with images (multipart)
  - `PUT /me/profile` – updates outfit_layers and analysis_result only (JSON)

### 3. Frontend Integration (`mobile/app/index.tsx`)

- **Hydration**: Load from AsyncStorage on mount
- **Backend load**: When user is logged in, `loadPersistedData` fetches `/me/profile` and merges into state (backend wins if it has data)
- **Save on scan complete**: After analysis, POST to `/me/profile` with images + metadata
- **Debounced sync**: When outfit layers or analysis change, PUT to `/me/profile` after 1s (skips initial load to avoid overwriting)
- **Reset**: `resetSession` clears AsyncStorage

### 4. Auth Redirect

- **Config**: `EXPO_PUBLIC_SITE_URL` in `.env.local` (e.g. `http://localhost:8081`)
- **Fallback**: `AUTH_REDIRECT_URL` uses `window.location.origin` when available
- **Note**: OAuth redirect URL in Supabase Auth must match exactly

## Setup

1. **Run DB migration** (if using Supabase):
   ```sql
   -- In Supabase SQL editor, run db_user_profiles.sql
   ```

2. **Create Supabase Storage bucket** (optional, for image persistence):
   - Bucket: `uploads` or `user-scans`
   - Ensure RLS allows backend service role to write

3. **Auth redirect** (for OAuth):
   - In Supabase Dashboard → Authentication → URL Configuration, add your app URL (e.g. `http://localhost:8081/`)
   - Set `EXPO_PUBLIC_SITE_URL` in `.env.local` to match

## Data Flow

| Event | Local (AsyncStorage) | Backend |
|-------|---------------------|---------|
| Page refresh | Hydrate from storage | Fetch `/me/profile` if logged in |
| Scan complete | Save (debounced) | POST `/me/profile` with images |
| Outfit/analysis change | Save (debounced) | PUT `/me/profile` (debounced) |
| Start new scan | Clear storage | — |
| Logout | — | — (profile remains server-side) |

## Limitations

- **Guest users**: Only AsyncStorage; no cross-device sync
- **Image size**: AsyncStorage has platform limits (~5–6MB); large payloads save metadata only
- **Backend restart**: If Supabase is not configured, `IN_MEMORY_DB` is used and data is lost on restart
