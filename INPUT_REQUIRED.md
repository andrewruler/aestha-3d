# Aestha – Input You Need to Provide

This file lists **all environment variables, credentials, and setup steps** you need to complete for the app and backend to run at full capacity. Use it as a checklist.

---

## 1. Backend (FastAPI on Render or local)

| Variable | Where to set | What to provide |
|----------|----------------|-----------------|
| `BACKEND_URL` | Render env (or `.env`) | Your backend URL, e.g. `https://aestha.onrender.com` |
| `EXPO_PUBLIC_BACKEND_URL` | Mobile `.env` or EAS/Render | Same as above so the app can call the API (mobile defaults to `http://localhost:8000` in dev) |
| `SUPABASE_URL` | Backend env | **Required** for Supabase. From Supabase: Project Settings → API → Project URL (no default) |
| `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_API_KEY` | Backend env (never in frontend) | From Supabase: Project Settings → API → service_role key (for DB + Storage) |
| `SUPABASE_BUCKET` | Backend env (optional) | Storage bucket name for uploads, e.g. `user-uploads` |
| `ALLOWED_ORIGINS` | Backend env (production) | Comma-separated origins for CORS, e.g. `https://yourapp.com,https://admin.yourapp.com`. If unset, backend allows `*` with credentials disabled. |
| `GEMINI_API_KEY` | Backend env | From Google AI Studio for analysis + embeddings |
| `FASHN_API_KEY` | Backend env | From FASHN for virtual try-on |
| `ADMIN_API_KEY` | Backend env (required for admin routes) | Secret for admin endpoints (e.g. garment upload). If unset, admin endpoints return 503. |
| `PRINTFUL_API_KEY` | Backend env (optional) | For `sync_printful.py` catalog ingestion |

**Where to find values**

- **Supabase:** Dashboard → Project Settings → API.
- **Gemini:** https://aistudio.google.com/apikey
- **FASHN:** Your FASHN.ai account / API keys.
- **Printful:** Printful dashboard → Developers → API.

---

## 2. Frontend (Expo / React Native)

| Variable | Where to set | What to provide |
|----------|----------------|-----------------|
| `EXPO_PUBLIC_BACKEND_URL` | `.env` or EAS env | Same backend URL as above |
| `EXPO_PUBLIC_SUPABASE_URL` | Frontend env | Supabase Project URL (same as backend) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Frontend env | Supabase anon/public key (Project Settings → API) |
| `EXPO_PUBLIC_AUTH_REDIRECT_URL` or `EXPO_PUBLIC_SITE_URL` | Frontend env | Your app’s URL for auth redirects (e.g. `https://yourapp.com` or expo deep link) |
| `EXPO_PUBLIC_REVENUECAT_API_KEY` | Frontend env (optional) | RevenueCat project **public** API key (iOS and/or Android) |
| `EXPO_PUBLIC_AVATAR_MODEL_URL` | Frontend env (optional) | URL to a GLB 3D avatar model for morph targets |

**Where to find values**

- **Supabase:** Same as backend (anon key is safe in frontend).
- **RevenueCat:** RevenueCat dashboard → Project → API Keys. Use the **public** key; never put the secret key in the app.

---

## 2a. Avatar 3D model URL (optional – human-like body after scan)

To show the **upgraded 3D avatar** (GLB with morph targets) instead of the basic geometric shapes after scanning, set the avatar model URL as follows.

### Step 1: Get a public URL for your GLB file

Your 3D model must be a **GLB** file and reachable via **HTTPS**. Options:

- **Supabase Storage:**  
  1. In Supabase → Storage, create or use a bucket (e.g. `public-assets`).  
  2. Set the bucket to **Public** (or add a policy that allows public read for the avatar file).  
  3. Upload your `.glb` file.  
  4. Open the file → copy its **Public URL** (e.g. `https://<project>.supabase.co/storage/v1/object/public/public-assets/avatar.glb`).

- **Any other host:** Upload the GLB to a CDN, your own server, or a file host that gives you a direct HTTPS link (e.g. `https://yoursite.com/models/avatar.glb`). Use that full URL.

### Step 2: Create or edit the frontend `.env` file

1. Open the **mobile** app folder: `c:\aestha\mobile` (or your repo path).
2. In that folder, create a file named **`.env`** if it doesn’t exist (same folder as `app.json` and `package.json`).
3. Add this line (replace the URL with your actual GLB URL):

   ```bash
   EXPO_PUBLIC_AVATAR_MODEL_URL=https://your-project.supabase.co/storage/v1/object/public/your-bucket/avatar.glb
   ```

   - Use **no quotes** around the URL (or double quotes if your shell requires it).
   - No spaces around the `=`.
   - The value is read by `mobile/src/config.js` as `AVATAR_MODEL_URL`.

### Step 3: Restart the Expo dev server

Env vars are loaded at start. After changing `.env`:

1. Stop the current dev server (Ctrl+C in the terminal where `npx expo start` is running).
2. From the `mobile` folder run:

   ```bash
   npx expo start
   ```

   (Or `npx expo start --clear` if you want to clear the cache.)

### Step 4: Verify

1. Run the app (web or device).
2. Complete a scan so the Studio shows the “Spatial profile” and the 3D view.
3. If the URL is set correctly, you should see the **GLB avatar** (human-like mesh) instead of the **sphere + boxes** placeholder.
4. If you still see the geometric shapes, check:
   - `.env` is in the **mobile** folder (not the repo root).
   - The variable name is exactly `EXPO_PUBLIC_AVATAR_MODEL_URL`.
   - The URL opens in a browser and downloads a file (or returns binary GLB).
   - You restarted the Expo dev server after editing `.env`.

### Model requirements (for morphs to work)

The GLB should contain at least one **mesh with morph targets**. The code looks for morph target names containing:

- **Shoulder:** a name containing `"shoulder"`.
- **Torso:** a name containing `"torso"`, `"chest"`, or `"upper"`.

If your model uses different names, you’ll need to adjust the name-matching in `mobile/components/Avatar3D.tsx` (inside `MorphTargetAvatar`, where it reads `morphTargetDictionary`).

### EAS Build / production

For **EAS Build** or production, set the same variable in your build environment:

- **EAS:** In the Expo dashboard → your project → **Secrets**, add `EXPO_PUBLIC_AVATAR_MODEL_URL` with the same URL.
- **Render / other host:** Add `EXPO_PUBLIC_AVATAR_MODEL_URL` to the environment variables for the build step that runs the frontend.

### Backend-generated avatars (SMPL-X)

After a scan and AI analysis, the backend can generate a 3D body mesh (GLB) from measurements and return `avatar_url`. The frontend uses this when available instead of `EXPO_PUBLIC_AVATAR_MODEL_URL`.

- **With SMPL-X model files:** Place SMPL-X `.npz` files in `backend/models/smplx/` (e.g. `SMPLX_NEUTRAL.npz`). Requires a license from https://smpl-x.is.tue.mpg.de.
- **Without model files:** The backend uses a parametric fallback body (trimesh primitives). No SMPL-X license needed.
- **Dependencies:** `smplx`, `torch`, `trimesh` (see `backend/requirements.txt`).

---

## 3. Supabase setup (SQL)

Run the SQL in **Supabase → SQL Editor** (in order):

1. **Sprint 1 + Phase 3 + Phase 4:**  
   Run the full `backend/db_schema_sprint1.sql` (tables, indexes, RLS, `user_cart`, `wardrobe_looks.metadata`, `match_garments` RPC, etc.).

After this you will have:

- `user_preferences`, `wardrobe_looks`, `activity_events`, `tryon_jobs`, `garments` (with optional `embedding`), `user_cart`, `user_cart` (Phase 3), and `wardrobe_looks.metadata` (Phase 4 Lookbook).

### Row Level Security (RLS) – avoid "empty data" illusion

If RLS is enabled but policies are wrong, Supabase returns **empty arrays** instead of errors. Double-check:

- **garments:** Must allow **public read** for `is_active = true` so logged-out users see the catalog. The schema includes: `create policy "Allow public read access" on public.garments for select using (is_active = true);`
- **user_cart:** If you use Supabase client from the app for cart, add a policy so users only see their own cart: `using (auth.uid()::text = user_id)` and `with check (auth.uid()::text = user_id)` for insert/update. The backend uses the service role and may bypass RLS; the app uses anon/authenticated.

---

## 4. Auth (Supabase Auth)

- **Site URL:** In Supabase → Authentication → URL Configuration, set **Site URL** to your app’s base URL (e.g. `https://yourapp.com` or your Expo deep link).
- **Redirect URLs:** Add the same URL (and any dev URLs) to **Redirect URLs** so magic links and OAuth work.
- **Providers (optional):** To use “Continue with Apple” / “Continue with Google”, enable and configure Apple and Google in Supabase → Authentication → Providers. You will need:
  - **Apple:** Apple Developer account, Service ID, and Supabase’s instructions for Sign in with Apple.
  - **Google:** Google Cloud OAuth client IDs (iOS/Android/Web) and the same redirect URL in the OAuth consent screen.

---

## 5. RevenueCat (Phase 4 – Pro subscription)

1. **Account:** Create a project at https://www.revenuecat.com.
2. **Apps:** Add your iOS and Android apps (bundle ID / package name).
3. **API key:** In the project, copy the **public** API key and set `EXPO_PUBLIC_REVENUECAT_API_KEY` in the frontend.
4. **Store connect:** Link App Store Connect and Google Play Console (so RevenueCat can read products and subscriptions).
5. **Products:** Create the subscription product(s) in App Store Connect / Play Console (e.g. “Aestha Pro Monthly”).
6. **Entitlements:** In RevenueCat, create an entitlement (e.g. `pro` or use `default`) and attach your products to it.
7. **Offerings:** Create an offering (e.g. “default”) and add the subscription package(s). The app uses “current” offering and the first package for “Subscribe now”.
8. **Development build:** In-app purchases do not work in Expo Go. Use a dev client: `npx expo run:ios` or `npx expo run:android` (or EAS Build). Web has no IAP; the app shows a message and uses the backend placeholder.

**Optional – backend /me/subscription:**  
To drive “Pro” from your backend (e.g. for web or server-side checks), you can:

- Use RevenueCat webhooks to push subscription events to your backend and store status in DB, then have `GET /me/subscription` return `{ "active": true }` when the user has an active entitlement, or  
- Keep the current placeholder and rely on the app’s RevenueCat SDK for native Pro status.

---

## 6. Stripe (Phase 3 – Cart checkout, optional)

To enable “Pay with Apple Pay / G Pay” for the cart:

1. **Stripe account:** Create one at https://stripe.com.
2. **Products/prices:** Create products and prices for your items (or use a single “cart total”).
3. **Backend:** Implement `POST /checkout/create-session` to create a Stripe Checkout Session (or Payment Sheet) and return `{ "url": "https://checkout.stripe.com/..." }` or `{ "clientSecret": "..." }`.
4. **Frontend:** Already calls this endpoint; if the response contains `url`, the app opens it (web). For native, you can add Stripe’s React Native SDK and use `clientSecret` for Payment Sheet.
5. **Webhook (recommended):** Handle `checkout.session.completed` (and refunds/cancellations if needed) to update orders and clear cart.

Until this is wired, the endpoint returns a placeholder message and the app shows an alert.

---

## 7. Printful (catalog sync, optional)

- **API key:** From Printful dashboard → Developers.
- **Backend:** Set `PRINTFUL_API_KEY` and run `python backend/scripts/sync_printful.py` (with optional `--debug`) to populate `garments`. Ensure Supabase and `garments` table (and optional `embedding` column) are set up first.

---

## 8. Quick checklist

- [ ] Backend env: `SUPABASE_*`, `GEMINI_API_KEY`, `FASHN_API_KEY`, `BACKEND_URL`
- [ ] Frontend env: `EXPO_PUBLIC_BACKEND_URL`, `EXPO_PUBLIC_SUPABASE_*`, `EXPO_PUBLIC_AUTH_REDIRECT_URL`
- [ ] Supabase: SQL schema run (including `user_cart`, `wardrobe_looks.metadata`)
- [ ] Supabase Auth: Site URL and Redirect URLs set; optional Apple/Google providers
- [ ] RevenueCat (optional): Project, apps, products, entitlement, offering, `EXPO_PUBLIC_REVENUECAT_API_KEY`; use dev build for IAP
- [ ] Stripe (optional): Checkout or Payment Sheet in backend; webhook for fulfillment
- [ ] Printful (optional): `PRINTFUL_API_KEY` and run `sync_printful.py`

Once these are set, the app and backend can use auth, catalog, try-on, cart, Pro paywall, and Lookbook with share as implemented.
