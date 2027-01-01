# Simple Editing & Ops Guide

Quick reference for updating the GERGIN storefront, Cloudflare Worker + D1 backend, and `/admin` CSV export without breaking anything.

## Current Version

All 11 HTML pages (`index.html`, `crisp.html`, `bold.html`, `recipes.html`, `coming-soon.html`, `about.html`, `wholesale.html`, `privacy.html`, `terms.html`, `shipping.html`, `refunds.html`) load assets with:

```html
<link rel="stylesheet" href="styles.css?v=38" />
<script src="app.js?v=35"></script>
```

Whenever you edit `styles.css` or `app.js`, bump `?v=38` / `?v=35` across all 11 `.html` files so browsers load the new copy instead of a cached one.

- **Navigation:** Top-level nav uses the **`Wholesale`** label (`a.nav-wholesale` -> `wholesale.html`) with a subtle sage/oxblood pill highlight.
- **Brochure PDF:** `assets/gergin-horeca-sell-sheet.pdf` (6-page trade & venue sell sheet; trade pricing is on request via WhatsApp).

## Common Edits

### 1. Change prices
Update the matching `data-price` numbers and visible text in:
- `index.html` (Crisp card, Bold card, Mixed 4-Pack banner)
- `crisp.html` and `bold.html` (pack buttons, price bar, JSON-LD `"price"`)
- `app.js` (Quiz recommendation prices, `FREE_SHIP_THRESHOLD`, `SHIPPING_FEE`)
- `worker.js` (server-side `shipping = subtotal >= 999 ? 0 : 99` in `handlePostOrder`)

### 2. Swap product or pack photos
All `1 / 4 / 12` pack images live in one place: `PRODUCT_PACK_MEDIA` near the top of `app.js`.

- Put new images in `assets/` (prefer `4:3` WebP for product cards/galleries, `16:9` WebP for the homepage hero).
- Update the matching `src` / `thumb` path in `PRODUCT_PACK_MEDIA` (and the gallery `<button class="pdp-thumb">` items in `crisp.html` / `bold.html`).
- Keep `Crisp` and `Bold` galleries separate (no Bold bottles in `crisp.html`, no Crisp bottles in `bold.html`).
- Move replaced files to `legacy-assets/` if you want to keep backups without cluttering `assets/` (`legacy-assets/` is excluded from Workers Assets via `.assetsignore`).

### 3. Edit copy, recipes, or rituals
- **Recipes & ratio math:** `recipes.html`
- **Homepage rituals:** `RITUALS` inside `app.js`
- **Uttarakhand sourcing map:** `index.html` (`#ukMapSvg`) and region data in `app.js`
- **WhatsApp number:** search for `919412047564` across all files if it ever changes

### 4. Browser storage keys
- `gergin_bag_v1` — shopping bag items (includes `pack` so `1 / 4 / 12` thumbnails stay in sync)
- `gergin_votes_v1` — local Drop 09 flavour poll fallback on `coming-soon.html`
- `gergin_waitlist_v1` / `gergin_suggestions_v1` — offline fallback records for Refill Club and Drop 09 flavour pitches

---

## Cloudflare Worker + D1 Backend (`₹0/mo` Free Tier)

Static assets (`/` and all 11 pages) are served directly by Cloudflare Assets (`html_handling: "auto-trailing-slash"`, `run_worker_first: ["/api/*", "/admin", "/admin/*"]`), so normal page views incur zero Worker invocations. Only `/api/*` and `/admin*` run through `worker.js` + D1 (`DB` binding).

### API Endpoints
- `GET /api/votes` & `POST /api/votes` — Drop 09 community upvotes (`flavour_id` in `nimbu | turmeric | kokum | hibiscus | kairi`, 1 vote per hashed IP).
- `POST /api/waitlist` — Refill Club (`source: 'refill_club'`) & Drop 09 pitch alerts (`source: 'drop09_pitch'`).
- `POST /api/suggest` — Drop 09 flavour suggestions (`idea`, `email`).
- `POST /api/horeca` — Wholesale / trade qualification leads (`#wholesaleForm` & `#wholesaleInlineForm`).
- `POST /api/order` — Logs bag checkout / PDP quick order and returns `ref_code` (`GRG-XXXX`).

All `POST` forms include a hidden `website` honeypot field (`.hp-field`); non-empty values return `{ ok: true, ignored: true }` without writing to D1.

### Local Development (`wrangler dev` + Local D1)

1. Create a local `.dev.vars` file (gitignored and `.assetsignore`d — never commit it):
   ```dotenv
   ADMIN_TOKEN=choose-a-local-pin
   # Optional: Google Apps Script Web App URL for live row forwarding
   SHEETS_WEBHOOK_URL=
   ```
2. Initialize the local D1 SQLite schema:
   ```bash
   npx wrangler d1 execute gergin-db --local --file=schema.sql
   ```
3. Start the local Worker + static assets server:
   ```bash
   npx wrangler dev --port 8787
   ```
   - Storefront: `http://127.0.0.1:8787/`
   - Admin console: `http://127.0.0.1:8787/admin`
   - Static-only fallback check (no Worker): `python -m http.server 4173 --bind 127.0.0.1`

### Remote D1 Provisioning, Secrets & Deploy

1. Authenticate Wrangler with your Cloudflare account (`a1435d83f8c4e9d5663c0a1886d1e703`):
   ```bash
   npx wrangler login
   ```
2. Create the remote D1 database (skip if already provisioned):
   ```bash
   npx wrangler d1 create gergin-db
   ```
3. Copy the returned `database_id` UUID into `wrangler.jsonc` under `d1_databases[0].database_id`.
4. Apply `schema.sql` to the remote D1 database:
   ```bash
   npx wrangler d1 execute gergin-db --remote --file=schema.sql
   ```
5. Set production secrets (never stored in `wrangler.jsonc` or `worker.js`):
   ```bash
   npx wrangler secret put ADMIN_TOKEN
   npx wrangler secret put SHEETS_WEBHOOK_URL
   ```
6. Deploy to `shop.drinkgergin.workers.dev`:
   ```bash
   npx wrangler deploy
   ```

### Optional: Google Sheets Webhook (`SHEETS_WEBHOOK_URL`)

When `SHEETS_WEBHOOK_URL` is configured, `worker.js` forwards every new submission non-blockingly via `ctx.waitUntil(fetch(...))` with this JSON payload:

```json
{
  "type": "vote | waitlist | suggestion | horeca_lead | order",
  "timestamp": "2027-01-01T20:00:00.000Z",
  "data": { ... }
}
```

Deploy a Google Apps Script Web App (`Execute as: Me`, `Who has access: Anyone`) using the snippet below, then save its `/exec` URL as `SHEETS_WEBHOOK_URL`:

```javascript
function doPost(e) {
  var body = JSON.parse(e.postData.contents || '{}');
  var type = body.type || 'unknown';
  var ts = body.timestamp || new Date().toISOString();
  var data = body.data || {};
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(type) || ss.insertSheet(type);

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['timestamp', 'payload_json', ...Object.keys(data)]);
  }
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var row = headers.map(function (h) {
    if (h === 'timestamp') return ts;
    if (h === 'payload_json') return JSON.stringify(data);
    var v = data[h];
    return typeof v === 'object' && v !== null ? JSON.stringify(v) : (v ?? '');
  });
  sheet.appendRow(row);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

### PIN-Protected `/admin` & Excel CSV Export

- Visit `/admin` and sign in with `ADMIN_TOKEN` (sets an `HttpOnly; SameSite=Strict; Path=/admin` cookie for 24 hours; programmatic requests may also pass `Authorization: Bearer <ADMIN_TOKEN>` or `X-Admin-Token: <ADMIN_TOKEN>`).
- Switch between **Votes**, **Waitlist**, **Suggestions**, **HORECA Leads**, and **Orders**, and click **Download .csv** (`/admin/export?table=<table_key>`).
- All `.csv` downloads include a UTF-8 BOM (`0xEF 0xBB 0xBF`) and RFC 4180 + formula-injection escaping so Microsoft Excel renders `₹` and multi-line fields cleanly.

## Quick Sanity Check Before Pushing

Run from the repo folder after editing `app.js` or `worker.js`:

```bash
node --check app.js
node --check worker.js
```

Open `http://127.0.0.1:8787/` (or `http://127.0.0.1:4173/` for static-only fallback) and hard-refresh (`Ctrl+Shift+R`) to confirm `1 Bottle` → `4-Pack` → `Case 12` switches images and prices cleanly, Refill/Suggest forms show `"Saved ✓"` without opening WhatsApp, and bag checkout includes `GRG-XXXX` when online.

## Open To-Dos

- **Coming Soon mockups:** Drop 03 (`mockup-future-strong-sugar.jpg`) and Drop 04 (`mockup-future-mild-date.jpg`) still use older gingham-cap/old-label artwork; replace with gold-cap WebPs when ready.
- **Back-label compliance photos:** Add real photos of the Crisp and Bold back labels (FSSAI, nutrition, batch details) once photographed — do not AI-generate compliance text.
- **Font license:** Verify commercial licensing for `fonts/TypoGraphica_demo.otf` before final public launch.
- **Business details:** Confirm exact unopened shelf life, separate Crisp/Bold lab reports, GSTIN, street address, and real customer testimonials before publishing them.
