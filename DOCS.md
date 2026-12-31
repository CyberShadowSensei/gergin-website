# Simple Editing Guide

Quick reference for updating the GERGIN site without breaking anything.

## Current Version

All 10 HTML pages load assets with `?v=29`:

```html
<link rel="stylesheet" href="styles.css?v=29" />
<script src="app.js?v=29"></script>
```

Whenever you edit `styles.css` or `app.js`, bump `?v=29` → `?v=29` across all 10 `.html` files so browsers load the new copy instead of a cached one.

## Common Edits

### 1. Change prices
Update the matching `data-price` numbers and visible text in:
- `index.html` (Crisp card, Bold card, Mixed 4-Pack banner)
- `crisp.html` and `bold.html` (pack buttons, price bar, JSON-LD `"price"`)
- `app.js` (Quiz recommendation prices, `FREE_SHIP_THRESHOLD`, `SHIPPING_FEE`)

### 2. Swap product or pack photos
All `1 / 4 / 12` pack images live in one place: `PRODUCT_PACK_MEDIA` near the top of `app.js`.

- Put new images in `assets/` (prefer `4:3` WebP for product cards/galleries, `16:9` WebP for the homepage hero).
- Update the matching `src` / `thumb` path in `PRODUCT_PACK_MEDIA` (and the gallery `<button class="pdp-thumb">` items in `crisp.html` / `bold.html`).
- Keep `Crisp` and `Bold` galleries separate (no Bold bottles in `crisp.html`, no Crisp bottles in `bold.html`).
- Move replaced files to `legacy-assets/` if you want to keep backups without cluttering `assets/`.

### 3. Edit copy, recipes, or rituals
- **Recipes & ratio math:** `recipes.html`
- **Homepage rituals:** `RITUALS` inside `app.js`
- **Uttarakhand sourcing map:** `index.html` (`#ukMapSvg`) and region data in `app.js`
- **WhatsApp number:** search for `919412047564` across all files if it ever changes

### 4. Browser storage keys
- `gergin_bag_v1` — shopping bag items (includes `pack` so `1 / 4 / 12` thumbnails stay in sync)
- `gergin_votes_v1` — local flavour poll upvotes on `coming-soon.html`

## Quick Sanity Check Before Pushing

Run this from the repo folder after editing `app.js`:

```bash
node --check app.js
```

Open `http://127.0.0.1:4173/` and hard-refresh (`Ctrl+Shift+R`) to confirm `1 Bottle` → `4-Pack` → `Case 12` switches images and prices cleanly.

## Open To-Dos

- **Coming Soon mockups:** Drop 03 (`mockup-future-strong-sugar.jpg`) and Drop 04 (`mockup-future-mild-date.jpg`) still use older gingham-cap/old-label artwork; replace with gold-cap WebPs when ready.
- **Back-label compliance photos:** Add real photos of the Crisp and Bold back labels (FSSAI, nutrition, batch details) once photographed — do not AI-generate compliance text.
- **Font license:** Verify commercial licensing for `fonts/TypoGraphica_demo.otf` before final public launch.
- **Business details:** Confirm exact unopened shelf life, separate Crisp/Bold lab reports, GSTIN, street address, and real customer testimonials before publishing them.
