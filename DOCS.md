# Simple Editing & Ops Guide

Quick reference for updating the GERGIN storefront, Cloudflare Worker + D1 backend, and `/admin` CSV export without breaking anything.

## Current Version

All 11 HTML pages (`index.html`, `crisp.html`, `bold.html`, `recipes.html`, `coming-soon.html`, `about.html`, `wholesale.html`, `privacy.html`, `terms.html`, `shipping.html`, `refunds.html`) load assets with:

```html
<link rel="stylesheet" href="styles.css?v=39" />
<script src="app.js?v=37"></script>
```

Whenever you edit `styles.css` or `app.js`, bump `?v=39` / `?v=37` across all 11 `.html` files so browsers load the new copy instead of a cached one.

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
- `gergin_sid_v1` (`sessionStorage`) — anonymous random session ID sent with batched `POST /api/track` analytics (zero PII)

---

## Cloudflare Worker + D1 Backend (`₹0/mo` Free Tier)

Static assets (`/` and all 11 pages) are served directly by Cloudflare Assets (`html_handling: "auto-trailing-slash"`, `run_worker_first: ["/api/*", "/admin", "/admin/*"]`), so normal page views incur zero Worker invocations. Only `/api/*` and `/admin*` run through `worker.js` + D1 (`DB` binding).

### API Endpoints
- `GET /api/votes` & `POST /api/votes` — Drop 09 community upvotes (`flavour_id` in `nimbu | turmeric | kokum | hibiscus | kairi`, 1 vote per hashed IP).
- `POST /api/waitlist` — Refill Club (`source: 'refill_club'`) & Drop 09 pitch alerts (`source: 'drop09_pitch'`).
- `POST /api/suggest` — Drop 09 flavour suggestions (`idea`, `email`).
- `POST /api/horeca` — Wholesale / trade qualification leads (`#wholesaleForm` & `#wholesaleInlineForm`; defaults `status = 'Pending'`, `notes = ''`).
- `POST /api/order` — Logs bag checkout / PDP quick order and returns `ref_code` (`GRG-XXXX`; defaults `status = 'Pending'`, `notes = ''`).
- `POST /api/track` — Receives batched anonymous session & CTA events (`session_id`, `page`, `time_on_page_sec`, `referrer`, `device`, `events[]` for `Add to Bag`, `WhatsApp Checkout`, `Wholesale`, `Upvote`) sent by `app.js` via `navigator.sendBeacon` (with `fetch(..., { keepalive: true })` fallback) on `pagehide` / `visibilitychange`. Persists 1 summary row per batch into `events` and forwards an `analytics` payload to `SHEETS_WEBHOOK_URL`.
- `PATCH /api/admin/status` — Authenticated admin CRM endpoint (`gergin_admin` session cookie, `Authorization: Bearer <ADMIN_TOKEN>`, or `X-Admin-Token: <ADMIN_TOKEN>`). Accepts `{ table: "orders" | "horeca_leads", id, status?, notes? }` where `status` is `'Pending' | 'Worked' | 'Cancelled' | 'Fallen Through'` and `notes` is up to `2000` characters. Updates D1 and pushes a `status_update` payload to `SHEETS_WEBHOOK_URL`.

All public `POST` forms include a hidden `website` honeypot field (`.hp-field`); non-empty values return `{ ok: true, ignored: true }` without writing to D1.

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
4. Apply `schema.sql` to the remote D1 database (if upgrading an existing database created before `status`/`notes` were added, first inspect `PRAGMA table_info(orders)` / `PRAGMA table_info(horeca_leads)` and run only missing `ALTER TABLE` statements from `migrations/001_add_status_notes.sql`, then run `schema.sql` — never drop live tables):
   ```bash
   npx wrangler d1 execute gergin-db --remote --file=schema.sql
   ```
5. Set production secrets (never stored in `wrangler.jsonc` or `worker.js`):
   ```bash
   npx wrangler secret put ADMIN_TOKEN
   npx wrangler secret put SHEETS_WEBHOOK_URL
   ```
6. Deploy both Workers (`gergin-website` and `shop` at `shop.drinkgergin.workers.dev`):
   ```bash
   npx wrangler deploy
   npx wrangler deploy --name shop
   ```

### Optional: Google Sheets Webhook (`SHEETS_WEBHOOK_URL`)

When `SHEETS_WEBHOOK_URL` is configured, `worker.js` forwards submissions, `/admin` CRM status updates, and `/api/track` analytics batches non-blockingly via `ctx.waitUntil(fetch(...))` with this JSON payload:

```json
{
  "type": "vote | waitlist | suggestion | horeca_lead | order | status_update | analytics",
  "timestamp": "2027-01-01T20:00:00.000Z",
  "data": { ... }
}
```

Deploy a Google Apps Script Web App (`Execute as: Me`, `Who has access: Anyone`) attached to your target Google Sheet using the ready-to-paste snippet below, then save its `/exec` URL as `SHEETS_WEBHOOK_URL`. It automatically creates and routes across 6 tabs (`Orders`, `HORECA`, `Waitlist`, `Suggestions`, `Votes`, `Analytics`), formats all timestamps in IST (`Asia/Kolkata`), applies a `Pending / Worked / Cancelled / Fallen Through` dropdown on the `status` column of `Orders` and `HORECA`, updates `status` & `notes` in place on `status_update` (upserting gracefully if the row is missing), and uses `LockService.getScriptLock()` to prevent concurrent write races:

```javascript
var STATUS_OPTIONS = ['Pending', 'Worked', 'Cancelled', 'Fallen Through'];

var TAB_HEADERS = {
  Orders: ['timestamp_ist', 'id', 'ref_code', 'items_json', 'subtotal', 'shipping', 'total', 'status', 'notes'],
  HORECA: ['timestamp_ist', 'id', 'name_role', 'venue', 'maps_ig', 'venue_type', 'city', 'volume', 'action', 'status', 'notes'],
  Waitlist: ['timestamp_ist', 'id', 'email', 'source'],
  Suggestions: ['timestamp_ist', 'id', 'idea', 'email'],
  Votes: ['timestamp_ist', 'flavour_id', 'ip_hash_prefix'],
  Analytics: ['timestamp_ist', 'id', 'session_id', 'page', 'time_on_page_sec', 'referrer', 'device', 'cta', 'events_json']
};

var TYPE_TO_TAB = {
  order: 'Orders',
  horeca_lead: 'HORECA',
  waitlist: 'Waitlist',
  suggestion: 'Suggestions',
  vote: 'Votes',
  analytics: 'Analytics'
};

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var type = String(body.type || '').trim();
    var data = body.data || {};
    var istTs = formatIstTimestamp_(data.updated_at || data.created_at || body.timestamp);
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (type === 'status_update') {
      var updateResult = handleStatusUpdate_(ss, data, istTs);
      SpreadsheetApp.flush();
      return jsonOut_(updateResult);
    }

    var tabName = TYPE_TO_TAB[type];
    if (!tabName) {
      return jsonOut_({ ok: false, error: 'Unknown payload type: ' + type });
    }

    var info = ensureSheetAndHeaders_(ss, tabName);
    var row = buildRowForTab_(tabName, info.headers, data, istTs);
    info.sheet.appendRow(row);
    SpreadsheetApp.flush();

    return jsonOut_({ ok: true, action: 'appended', tab: tabName });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function handleStatusUpdate_(ss, data, istTs) {
  var table = String(data.table || '').trim().toLowerCase();
  var tabName = table === 'orders'
    ? 'Orders'
    : (table === 'horeca_leads' || table === 'horeca' ? 'HORECA' : '');

  if (!tabName) {
    return { ok: false, error: 'Unsupported table for status_update: ' + table };
  }

  var info = ensureSheetAndHeaders_(ss, tabName);
  var sheet = info.sheet;
  var headers = info.headers;
  var idIdx = findHeaderIndex_(headers, 'id');
  var refIdx = tabName === 'Orders' ? findHeaderIndex_(headers, 'ref_code') : -1;
  var statusIdx = findHeaderIndex_(headers, 'status');
  var notesIdx = findHeaderIndex_(headers, 'notes');

  var lastRow = sheet.getLastRow();
  var matchedRow = -1;

  if (lastRow >= 2) {
    var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    var targetId = data.id !== undefined && data.id !== null ? String(data.id).trim() : '';
    var targetRef = data.ref_code ? String(data.ref_code).trim() : '';

    for (var r = 0; r < values.length; r++) {
      var row = values[r];
      if (idIdx >= 0 && targetId !== '' && String(row[idIdx]).trim() === targetId) {
        matchedRow = r + 2;
        break;
      }
      if (refIdx >= 0 && targetRef !== '' && String(row[refIdx]).trim() === targetRef) {
        matchedRow = r + 2;
        break;
      }
    }
  }

  if (matchedRow >= 2) {
    if (statusIdx >= 0 && data.status !== undefined) {
      sheet.getRange(matchedRow, statusIdx + 1).setValue(data.status);
    }
    if (notesIdx >= 0 && data.notes !== undefined) {
      sheet.getRange(matchedRow, notesIdx + 1).setValue(data.notes);
    }
    return { ok: true, action: 'updated', tab: tabName, row: matchedRow };
  }

  var newRow = buildRowForTab_(tabName, headers, data, istTs);
  sheet.appendRow(newRow);
  return { ok: true, action: 'upserted', tab: tabName, row: sheet.getLastRow() };
}

function ensureSheetAndHeaders_(ss, tabName) {
  var sheet = ss.getSheetByName(tabName) || ss.insertSheet(tabName);
  var expected = TAB_HEADERS[tabName] || [];

  if (sheet.getLastRow() === 0 && expected.length > 0) {
    sheet.appendRow(expected);
    sheet.setFrozenRows(1);
  }

  var colCount = Math.max(sheet.getLastColumn(), expected.length, 1);
  var rawHeaders = sheet.getRange(1, 1, 1, colCount).getValues()[0];
  var headers = [];
  for (var i = 0; i < rawHeaders.length; i++) {
    var h = String(rawHeaders[i] || '').trim();
    if (h !== '') {
      headers.push(h);
    }
  }

  if (tabName === 'Orders' || tabName === 'HORECA') {
    var requiredCols = ['status', 'notes'];
    for (var k = 0; k < requiredCols.length; k++) {
      var colName = requiredCols[k];
      if (findHeaderIndex_(headers, colName) < 0) {
        headers.push(colName);
        sheet.getRange(1, headers.length).setValue(colName);
      }
    }
    applyStatusDropdown_(sheet, headers);
  }

  return { sheet: sheet, headers: headers };
}

function applyStatusDropdown_(sheet, headers) {
  var statusIdx = findHeaderIndex_(headers, 'status');
  if (statusIdx < 0) return;

  var col = statusIdx + 1;
  var maxRows = Math.max(sheet.getMaxRows() - 1, 1);
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(STATUS_OPTIONS, true)
    .setAllowInvalid(false)
    .build();
  sheet.getRange(2, col, maxRows, 1).setDataValidation(rule);
}

function findHeaderIndex_(headers, target) {
  var needle = String(target || '').trim().toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || '').trim().toLowerCase() === needle) {
      return i;
    }
  }
  return -1;
}

function buildRowForTab_(tabName, headers, data, istTs) {
  return headers.map(function (rawHeader) {
    var key = String(rawHeader || '').trim().toLowerCase();
    if (key === 'timestamp_ist' || key === 'timestamp') return istTs;
    if (key === 'id') return data.id !== undefined && data.id !== null ? data.id : '';
    if (key === 'ref_code') return data.ref_code || '';
    if (key === 'items_json') {
      if (data.items !== undefined) return JSON.stringify(data.items);
      return data.items_json || '';
    }
    if (key === 'subtotal') return data.subtotal !== undefined && data.subtotal !== null ? data.subtotal : '';
    if (key === 'shipping') return data.shipping !== undefined && data.shipping !== null ? data.shipping : '';
    if (key === 'total') return data.total !== undefined && data.total !== null ? data.total : '';
    if (key === 'name_role') return data.name_role || '';
    if (key === 'venue') return data.venue || '';
    if (key === 'maps_ig') return data.maps_ig || '';
    if (key === 'venue_type') return data.venue_type || '';
    if (key === 'city') return data.city || '';
    if (key === 'volume') return data.volume || '';
    if (key === 'action') return data.action || '';
    if (key === 'email') return data.email || '';
    if (key === 'source') return data.source || '';
    if (key === 'idea') return data.idea || '';
    if (key === 'flavour_id') return data.flavour_id || '';
    if (key === 'ip_hash_prefix') return data.ip_hash_prefix || '';
    if (key === 'session_id') return data.session_id || '';
    if (key === 'page') return data.page || '';
    if (key === 'time_on_page_sec') {
      return data.time_on_page_sec !== undefined && data.time_on_page_sec !== null ? data.time_on_page_sec : 0;
    }
    if (key === 'referrer') return data.referrer || '';
    if (key === 'device') return data.device || '';
    if (key === 'cta') return data.cta || '';
    if (key === 'events_json') {
      if (data.events !== undefined) return JSON.stringify(data.events);
      return data.details_json || '[]';
    }
    if (key === 'status') return data.status || 'Pending';
    if (key === 'notes') return data.notes !== undefined && data.notes !== null ? data.notes : '';

    var v = data[rawHeader];
    return typeof v === 'object' && v !== null ? JSON.stringify(v) : (v !== undefined && v !== null ? v : '');
  });
}

function formatIstTimestamp_(rawTs) {
  var value = rawTs ? String(rawTs).trim() : '';
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    value = value.replace(' ', 'T') + 'Z';
  }
  var d = value ? new Date(value) : new Date();
  if (isNaN(d.getTime())) {
    d = new Date();
  }
  return Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss') + ' IST';
}

function jsonOut_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
```

### PIN-Protected `/admin`, Inline CRM & Excel CSV Export

- Visit `/admin` and sign in with `ADMIN_TOKEN` (sets an `HttpOnly; SameSite=Strict; Path=/` cookie for 24 hours so `/admin` and `PATCH /api/admin/status` share the session; programmatic requests may also pass `Authorization: Bearer <ADMIN_TOKEN>` or `X-Admin-Token: <ADMIN_TOKEN>`).
- Switch between **Votes**, **Waitlist**, **Suggestions**, **HORECA Leads**, **Orders**, and **Analytics** (`events` — the UI shows the latest 500 batched sessions while **Download .csv** exports every row).
- On **Orders** and **HORECA Leads**, update the inline **Status** dropdown (`Pending`, `Worked`, `Cancelled`, `Fallen Through` — auto-saves on change) or edit **Notes** and click **Save** (or press `Enter`) to persist via `PATCH /api/admin/status` and sync to Google Sheets.
- All `created_at` timestamps in `/admin` tables and `/admin/export?table=<table_key>` `.csv` downloads are formatted in IST (`YYYY-MM-DD HH:MM:SS IST`).
- All `.csv` downloads include `status` and `notes` columns (on `orders` and `horeca_leads`), a UTF-8 BOM (`0xEF 0xBB 0xBF`), and RFC 4180 + formula-injection escaping so Microsoft Excel renders `₹` and multi-line fields cleanly.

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
