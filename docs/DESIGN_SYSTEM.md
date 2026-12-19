# Design System — CampusBites

## 1. Visual Direction & Principles

CampusBites feels like a thoughtfully printed campus food guide brought to mobile: warm, grounded, legible in daylight between classes, and focused on real food photography and clear price comparison.

### Core Principles
- **Clarity over ornament:** Prices (`₹`), availability, dietary type, canteen name, and star ratings scan effortlessly on a 390px phone screen.
- **Photography first:** Real food photos in consistent aspect ratios (`4:3` or `16:10`) with neutral warm fallbacks when a dish photo is missing.
- **Restrained surfaces:** Flat warm-cream background, crisp white cards with thin neutral borders, minimal elevation only on sticky headers/modals.
- **Purposeful motion:** Subtle opacity/transform feedback for active tabs, favourite toggles, and loading skeletons (`prefers-reduced-motion` respected).

### Anti-Patterns (Strictly Avoided)
- Heavy or rainbow gradients
- Glassmorphism / frosted translucent panels over busy photos
- Deep drop shadows everywhere
- Pill clutter / excessive badges and decorative icons
- Fake testimonials or promotional hero fluff
- Oversized rounded corners (stick to `8px`–`12px` card radii)
- Emojis anywhere in the main UI
- "Coming Soon", "Under Development", or "Planned Scope" placeholders
- Implementation phase labels, development progress indicators, roadmaps, or technical architecture explanations in the interface
- Environment variable names, developer telemetry panels, placeholder analytics, fabricated data, or inactive/unfinished buttons and navigation links

### Unfinished Features Rule (Permanent)
Only expose features, routes, and navigation controls that are currently implemented and verified. Keep unfinished work completely hidden from the user-facing UI so the product always looks polished and intentional. Legitimate loading skeletons, error messages with retry actions, and genuine empty states remain encouraged.

## 2. Color Palette (Tailwind v4 Tokens)

| Token | Role | Hex | Usage |
| --- | --- | --- | --- |
| `--color-canvas` | Page background | `#FAF7F2` | Warm off-white / cream global background |
| `--color-surface` | Card / panel surface | `#FFFFFF` | Dish cards, canteen cards, inputs, modals |
| `--color-surface-subtle` | Secondary surface | `#F2EDE4` | Skeletons, table headers, subtle hover states |
| `--color-border` | Hairline border | `#E4DDD0` | Restrained borders on cards and dividers |
| `--color-border-strong` | Active/input border | `#C9BFAE` | Focused/hovered input borders |
| `--color-primary` | Brand deep green | `#1B4332` | Primary CTAs, active nav, headings accent, price emphasis |
| `--color-primary-hover` | Deep green hover | `#143326` | Button hover state |
| `--color-primary-tint` | Soft green tint | `#E8F0EB` | Subtle active filter/selection fill |
| `--color-accent` | Muted orange accent | `#C86D3B` | Star ratings, favourite active state, key highlights |
| `--color-accent-tint` | Soft orange tint | `#F8ECE4` | Highlighted alert/callout wash |
| `--color-ink` | Primary text | `#1F2421` | Body copy and dish titles (high contrast) |
| `--color-ink-muted` | Secondary text | `#5A625C` | Canteen subtitle, review counts, metadata |
| `--color-ink-subtle` | Tertiary text | `#78807A` | Placeholders, captions (verify AA contrast on buttons) |
| `--color-veg` | FSSAI Veg mark | `#2D6A4F` | Square border + circle dot indicator |
| `--color-nonveg` | FSSAI Non-Veg mark | `#A63A3A` | Square border + circle dot indicator |
| `--color-sold-out` | Unavailable status | `#8C3B32` | Out-of-stock text/indicator |
| `--color-warning` | Notice / preview banner | `#9A6324` | Unconfigured dev preview notice |

## 3. Typography

- **Display / Headings:** `Fraunces` or `Plus Jakarta Sans` (refined editorial or geometric warmth — let's use **Plus Jakarta Sans** for crisp mobile UI readability and **Fraunces** sparingly only if desired for the wordmark/major page titles).
- **Body / UI:** `Plus Jakarta Sans` / `Inter` system fallback stack: `'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif`.
- **Tabular Numerals:** Apply `tabular-nums` to all prices (`₹80`), star ratings (`4.3`), and review counts (`(124)`) so price comparison columns align cleanly.

### Scale
| Role | Size | Weight | Line Height |
| --- | --- | --- | --- |
| Page Title | `24px` mobile / `30px` desktop | 700 | 1.2 |
| Section Heading | `18px` / `20px` | 600 | 1.3 |
| Card Title (Dish/Canteen) | `15px` / `16px` | 600 | 1.35 |
| Price (`₹`) | `16px` | 700 | 1.2 (`tabular-nums`) |
| Body Copy | `14px` / `15px` | 400 | 1.55 |
| Meta / Caption | `12px` / `13px` | 500 | 1.4 |

## 4. Radii, Borders & Elevation

- Buttons & Inputs: `rounded-md` (`6px`)
- Cards (Dish / Canteen): `rounded-lg` (`10px`) + `1px solid var(--color-border)`
- Food photo container: flush top of card with `aspect-[4/3]` and `object-cover`
- Modals / Drawers: `rounded-xl` (`12px`) + subtle shadow `0 12px 32px rgba(27, 67, 50, 0.12)`
- Sticky Top Bar / Mobile Bottom Nav: flat `bg-[#FAF7F2]` or `#FFFFFF` with `1px` border divider (no frosted blur)

## 5. Standard Component Specs

### 5.1 Dish Card (Required Fields)
Every dish card displays cleanly without clutter:
1. **Food photograph** (`aspect-[4/3]`, lazy loaded, descriptive `alt`, neutral warm placeholder if missing)
2. **Dish name** (single line or 2-line clamp)
3. **Vegetarian / Non-Vegetarian indicator** (standard Indian square-and-dot mark in `#2D6A4F` or `#A63A3A` with accessible text label)
4. **Canteen name** (concise link or muted subtitle)
5. **Price in Indian rupees** (`₹`, `tabular-nums`, e.g., `₹65`)
6. **Average star rating & number of ratings** (e.g., star icon + `4.4 (82)`)
7. **Availability** (quiet text indicator: `Available`, `Sold out`, or `Seasonal`; sold-out cards slightly mute photo opacity)
8. **Favourite action** (accessible `<button aria-label="Save Masala Dosa to favourites" aria-pressed="false">` with heart icon)

### 5.2 Navigation Architecture
- **Mobile (`< 768px`):**
  - Compact top header: CampusBites wordmark + quick search trigger.
  - Sticky bottom navigation bar (4–5 clear items): `Discover`, `Explore`, `Canteens`, `Saved`, `Profile` (tappable `>= 44px` hit areas, icon + short label).
- **Desktop (`>= 768px`):**
  - Single horizontal top bar: Wordmark, primary nav links (`Discover`, `Explore`, `Canteens`, `Compare`), inline search, `Saved`, and `Account / Console` menu (shows Manager or Admin link only when authorized).

### 5.3 States (Mandatory on Every View)
- **Loading:** Structural skeletons matching exact card dimensions (`bg-[#F2EDE4] animate-pulse`).
- **Empty:** Calm centered message explaining why nothing matched + one clear recovery action (e.g., "Clear filters").
- **Error:** Clear human-readable message + retry button (never raw error stacks or silent blanks).
- **Dev Preview Notice:** If running in development without MongoDB Atlas credentials, a restrained single-line notice banner clearly states that sample preview data is displayed and changes are not persisted.

## 6. Accessibility Checklist
- Native HTML controls (`<button>`, `<a href>`, `<input>`, `<select>`, `<label>`).
- Unique, descriptive `aria-label` on icon-only buttons (favourite, close modal, delete review).
- Keyboard-navigable modals/drawers with visible `:focus-visible` outlines in deep green (`#1B4332`).
- Minimum `44x44px` tap targets on mobile navigation and filter triggers.
- Text contrast `>= 4.5:1` for body text and `>= 3:1` for large text/UI boundaries.

## 7. Implemented Component Inventory (Phase 4)

| Category | Module | Responsibility |
| --- | --- | --- |
| Shell & Navigation | `src/components/layout/AppShell.jsx` | 3-zone desktop header, skip link, mobile compact header + 5-item bottom tab bar (`56px + 64px` < 15% cap on `844px`), desktop footer |
| Primitives | `src/components/ui/Button.jsx` | `primary`, `secondary`, `ghost`, `danger` variants, `sm/md/lg` sizes, loading spinner |
| Forms & Dietary | `src/components/ui/FormField.jsx` | `Input`, `Select`, `Textarea`, `FieldLabel`, `FieldHint`, `FieldError`, FSSAI `DietaryMark` |
| Ratings | `src/components/ui/StarRating.jsx` | `StarRatingDisplay` (`tabular-nums`) and keyboard-accessible `StarRatingInput` (`radiogroup`) |
| Search & Filters | `src/components/ui/SearchBar.jsx`, `FilterControls.jsx` | Accessible search with clear/Escape, dietary toggle, availability checkbox, category/canteen/sort selects, reset |
| Loading & States | `src/components/ui/Skeleton.jsx`, `StateDisplay.jsx` | `DishCardSkeleton`, `CanteenCardSkeleton`, `GridSkeleton`, `EmptyState`, `ErrorState`, `SampleDataNotice` |
| Pagination | `src/components/ui/Pagination.jsx` | Bounded page controls with `aria-current="page"` and `tabular-nums` |
| Overlays | `src/components/ui/Dialog.jsx`, `Toast.jsx` | Accessible modal dialog (Escape close + focus restore) and `aria-live="polite"` toast queue |
| Cards & Dialog | `src/components/cards/DishCard.jsx`, `CanteenCard.jsx`, `DishDetailDialog.jsx` | Zero-broken-image CSS fallbacks, FSSAI mark, price comparison list, interactive star rating preview |
| Public Pages | `DiscoverPage`, `ExplorePage`, `CanteensPage`, `CanteenDetailPage`, `SavedPage` | URL-synced discovery, filters, pagination, and labelled sample preview catalog while DB is unconfigured |

