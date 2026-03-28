# Aestha AI — UI Overhaul & Code Quality Plan

## Executive Summary

This document analyzes the current frontend design, identifies standing issues, and provides a phased plan to transform Aestha into a modern, professional full-fledged website. It also catalogs code-level issues and remediation steps.

---

## Part 1: Current Design Analysis

### 1.1 Layout & Information Architecture

| Area | Current State | Issues |
|------|---------------|--------|
| **Studio Tab** | Two-column layout (profile left, carousels right) on desktop; stacked on mobile | Carousels and synthesis button appeared before scan completion; right column overlapped camera during wizard |
| **Scan Flow** | Fixed sequence: front → side → face → measurements → survey | No user choice; face-only vs full-body not offered |
| **Header** | Logo, menu, bag, profile | Dense; auth strip below adds visual noise |
| **Navigation** | Studio / Insights / Wardrobe pills | Wardrobe hidden until scan; tab labels could be clearer |
| **KPI Row** | Workflow, Completion, Saved Looks | Useful but visually heavy; competes with main content |

### 1.2 Visual Design

| Element | Current State | Issues |
|--------|---------------|--------|
| **Color Palette** | Dark theme, purple (#A990FF) accent | Partially migrated to AppTheme; many hardcoded hex values remain |
| **Typography** | Mixed font sizes, weights | No clear type scale; inconsistent hierarchy |
| **Spacing** | Inconsistent padding/margins | Some components use magic numbers (e.g. 12, 14, 16, 20) |
| **Borders & Radii** | Mixed border colors, radii | Not fully tokenized |
| **Cards** | Dark surfaces, subtle borders | Good base; needs elevation system |

### 1.3 User Flow Issues

1. **Premature Synthesis UI**: Closet Picks and Generate Synthesis were visible before scan completion → **Fixed** (gated on `hasScanned`)
2. **Camera Overlap**: Right column overlapped camera during wizard → **Fixed** (right column hidden when `wizardActive`)
3. **Scan Choice**: No option for face-only vs full-body → **Fixed** (scan mode selection in StudioHeroCard)
4. **Empty States**: Scan prompt card when !hasScanned → **Implemented**

---

## Part 2: Standing Issues (Post-Immediate Fixes)

### 2.1 Layout & Responsiveness

| Issue | Severity | Description |
|-------|----------|-------------|
| **Desktop breakpoint** | Medium | Single breakpoint at 980px; no tablet-specific layout |
| **Scroll behavior** | Low | Long scroll on mobile; no sticky header |
| **Safe areas** | Low | Web may not respect safe-area insets |
| **Max width** | Low | Content can stretch too wide on ultrawide |

### 2.2 Component-Level Issues

| Component | Issue |
|-----------|-------|
| **StudioHeroCard** | Scan mode chips could wrap awkwardly on narrow screens |
| **CategoryCarousels** | Horizontal scroll without clear affordance; no skeleton loading |
| **CaptureWizard** | Step count "Step X of Y" doesn't reflect optional skips |
| **SpatialCamera** | Web vs native split; keypoint overlay could obscure face |
| **Profile card** | "Mesh Locked: Active" label is jargon |
| **KPI cards** | Completion "X/4" is opaque to new users |

### 2.3 Accessibility

| Issue | Fix |
|-------|-----|
| Color contrast | Audit text on dark backgrounds; ensure WCAG AA |
| Focus states | Add visible focus rings for keyboard users |
| Screen readers | Add `accessibilityLabel` to interactive elements |
| Motion | Respect `prefers-reduced-motion` |

### 2.4 Performance

| Issue | Fix |
|-------|-----|
| Catalog loading | Show skeleton for carousels; avoid layout shift |
| Image loading | Use `resizeMode` and placeholders |
| Validation engine | Lazy-load TensorFlow/pose model |

---

## Part 3: UI Overhaul Plan (Phased)

### Phase 1: Foundation (Weeks 1–2)

**Goal**: Solid design system and layout primitives.

1. **Design Tokens**
   - Extend `AppTheme` with elevation, shadows, animation durations
   - Replace all remaining hardcoded colors with tokens
   - Add light mode support (optional toggle)

2. **Layout Primitives**
   - Create `PageLayout`, `Section`, `Card` components
   - Define responsive breakpoints: mobile (<640), tablet (640–980), desktop (>980)
   - Implement sticky header with blur

3. **Typography Scale**
   - Define `h1`–`h4`, `body`, `caption`, `label` in theme
   - Apply consistently across screens

### Phase 2: Studio Experience (Weeks 3–4)

**Goal**: Professional scan and synthesis flow.

1. **Scan Mode Selection**
   - Refine chip design; add icons per mode
   - Clear "Recommended" badge

2. **Wizard UX**
   - Progress indicator (stepper or progress bar)
   - Clear step labels; optional steps marked
   - Full-screen camera on mobile during scan

3. **Post-Scan**
   - Profile card with clear metrics
   - Closet Picks with category tabs or accordion
   - Synthesis CTA prominent but not overwhelming

### Phase 3: Insights & Wardrobe (Weeks 5–6)

**Goal**: Polished secondary tabs.

1. **Insights**
   - Style archetype card with visual treatment
   - Semantic matches in grid or list
   - "Pick from Insights" flow

2. **Wardrobe**
   - Saved looks grid with hover states
   - Activity feed with timestamps
   - Lookbook link styling

### Phase 4: Polish & Responsiveness (Weeks 7–8)

**Goal**: Production-ready feel.

1. **Micro-interactions**
   - Button press feedback
   - Card hover states (web)
   - Skeleton loaders

2. **Empty States**
   - Illustrations or icons for "No saved looks", "Complete scan first"
   - Clear CTAs

3. **Error Handling**
   - Inline error cards with retry
   - Toast or banner for transient errors

---

## Part 4: Code Issues & Fix Plan

### 4.1 Architecture

| Issue | Location | Fix |
|-------|----------|-----|
| **Monolithic index.tsx** | `mobile/app/index.tsx` | Extract hooks: `useStudioState`, `useTryOn`, `useAnalysis` |
| **Duplicate types** | `CatalogItem` vs `GarmentItem` vs API guards | Centralize in `types/catalog.ts` |
| **Inline styles** | Various | Move to StyleSheet; use theme tokens |

### 4.2 State Management

| Issue | Fix |
|-------|-----|
| Many `useState` in HomeScreen | Consider `useReducer` or Zustand for studio flow |
| `parseJsonSafe` scattered | Create `apiClient` with typed responses |
| Activity/wardrobe fetch in `useEffect` | Extract to `useWardrobe`, `useActivity` hooks |

### 4.3 API & Data

| Issue | Fix |
|-------|-----|
| Raw `fetch` calls | Create `api.ts` with `get`, `post` helpers |
| No request cancellation | Use AbortController for in-flight requests |
| `parseJsonSafe` on every response | Centralize in API layer |

### 4.4 Component Quality

| Component | Issue | Fix |
|-----------|-------|-----|
| CaptureWizard | Long file; mixed concerns | Split: `ScanStep`, `MeasurementsStep`, `SurveyStep` |
| CategoryCarousels | No loading/empty state | Add `CategoryRow` skeleton; empty message |
| StudioHeroCard | Scan mode layout | Test on 320px width; adjust flexWrap |
| SpatialCamera | Web/native divergence | Document platform differences; consider shared types |

### 4.5 Styling

| Issue | Fix |
|-------|-----|
| `#A990FF` etc. in components | Replace with `AppTheme.dark.primary` |
| `styles.xxx` with hardcoded values | Audit and tokenize |
| `Platform.OS === "web"` checks | Consider `usePlatform()` hook |

### 4.6 Type Safety

| Issue | Fix |
|-------|-----|
| `as any` on router.push | Add route types or use typed router |
| `item as CatalogItem` cast | Align GarmentItem and CatalogItem types |
| Optional chaining overuse | Add stricter null checks where needed |

---

## Part 5: Implementation Checklist (Immediate Fixes — Done)

- [x] Gate Closet Picks and Generate Synthesis on `hasScanned`
- [x] Hide right column when `wizardActive` to prevent camera overlap
- [x] Add scan mode selection (face-only, full-body, all profiles)
- [x] Show "Complete Your Scan First" prompt when !hasScanned in Studio
- [x] CaptureWizard adapts steps based on `scanMode`
- [x] Face-only flow: face → measurements → survey (height optional)

---

## Part 6: Recommended Next Steps

1. **Run full design token audit** — grep for hex codes, replace with theme
2. **Extract `useStudioState`** — reduce index.tsx complexity
3. **Add skeleton loaders** — CategoryCarousels, profile card
4. **Create `PageLayout`** — consistent padding, max-width, header
5. **Accessibility pass** — labels, contrast, focus

---

## Appendix: File Reference

| File | Purpose |
|------|---------|
| `mobile/app/index.tsx` | Main home screen; studio/insights/wardrobe |
| `mobile/components/StudioHeroCard.tsx` | Initialize studio; scan mode selection |
| `mobile/components/CaptureWizard.tsx` | Multi-step capture flow |
| `mobile/components/CategoryCarousels.tsx` | Closet picks by category |
| `mobile/components/SpatialCamera.tsx` | Live body scan (web/native) |
| `mobile/constants/theme.ts` | AppTheme, Colors, Fonts |
| `mobile/utils/apiGuards.ts` | API payload validation |
