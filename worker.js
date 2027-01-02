const MAX_BODY_BYTES = 32768; // 32 KB
const ALLOWED_FLAVOURS = ['nimbu', 'turmeric', 'kokum', 'hibiscus', 'kairi'];
const ALLOWED_STATUSES = ['Pending', 'Worked', 'Cancelled', 'Fallen Through'];
const ALLOWED_DEVICES = ['mobile', 'tablet', 'desktop', 'unknown'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SOURCE_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SESSION_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 unambiguous chars
const SHEETS_TIMEOUT_MS = 5000;
const IST_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const ADMIN_TABLES = {
  votes: {
    label: 'Votes',
    columns: ['id', 'flavour_id', 'ip_hash', 'created_at'],
    sql: 'SELECT id, flavour_id, ip_hash, created_at FROM votes ORDER BY id DESC',
  },
  waitlist: {
    label: 'Waitlist',
    columns: ['id', 'email', 'source', 'created_at'],
    sql: 'SELECT id, email, source, created_at FROM waitlist ORDER BY id DESC',
  },
  suggestions: {
    label: 'Suggestions',
    columns: ['id', 'idea', 'email', 'created_at'],
    sql: 'SELECT id, idea, email, created_at FROM suggestions ORDER BY id DESC',
  },
  horeca_leads: {
    label: 'HORECA Leads',
    columns: ['id', 'name_role', 'venue', 'maps_ig', 'venue_type', 'city', 'volume', 'action', 'status', 'notes', 'created_at'],
    sql: 'SELECT id, name_role, venue, maps_ig, venue_type, city, volume, action, status, notes, created_at FROM horeca_leads ORDER BY id DESC',
  },
  orders: {
    label: 'Orders',
    columns: ['id', 'ref_code', 'items_json', 'subtotal', 'shipping', 'total', 'status', 'notes', 'created_at'],
    sql: 'SELECT id, ref_code, items_json, subtotal, shipping, total, status, notes, created_at FROM orders ORDER BY id DESC',
  },
  events: {
    label: 'Analytics',
    columns: ['id', 'session_id', 'page', 'time_on_page_sec', 'referrer', 'device', 'cta', 'details_json', 'created_at'],
    sql: 'SELECT id, session_id, page, time_on_page_sec, referrer, device, cta, details_json, created_at FROM events ORDER BY id DESC',
    displaySql: 'SELECT id, session_id, page, time_on_page_sec, referrer, device, cta, details_json, created_at FROM events ORDER BY id DESC LIMIT 500',
  },
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) {
      return handleApi(request, url, env, ctx);
    }

    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      return handleAdmin(request, url, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};

/* ---------- Response Helpers ---------- */

function buildHeaders(baseHeaders, extraHeaders = {}) {
  const headers = new Headers(baseHeaders);
  for (const [key, value] of Object.entries(extraHeaders)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else if (value !== undefined && value !== null) {
      headers.set(key, String(value));
    }
  }
  return headers;
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildHeaders(
      {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
      extraHeaders
    ),
  });
}

function htmlResponse(html, status = 200, extraHeaders = {}) {
  return new Response(html, {
    status,
    headers: buildHeaders(
      {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
      },
      extraHeaders
    ),
  });
}

function redirectResponse(location, status = 303, extraHeaders = {}) {
  return new Response(null, {
    status,
    headers: buildHeaders(
      {
        Location: location,
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
      extraHeaders
    ),
  });
}

function formatIstTimestamp(raw) {
  if (raw === null || raw === undefined) return '';
  const str = String(raw).trim();
  if (!str) return '';
  const isoCandidate = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)
    ? `${str.replace(' ', 'T')}Z`
    : str;
  const date = new Date(isoCandidate);
  if (Number.isNaN(date.getTime())) {
    return str;
  }
  const parts = {};
  for (const part of IST_FORMATTER.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }
  const hour = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} ${hour}:${parts.minute}:${parts.second} IST`;
}

/* ---------- Request Body & Validation Helpers ---------- */

class PayloadTooLargeError extends Error {}

async function readBoundedText(request, maxBytes = MAX_BODY_BYTES) {
  const contentLength = request.headers.get('Content-Length');
  if (contentLength !== null) {
    const parsedLen = Number(contentLength);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new PayloadTooLargeError('Payload exceeds 32 KB limit');
    }
  }

  if (!request.body) {
    return '';
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore stream cancellation error
        }
        throw new PayloadTooLargeError('Payload exceeds 32 KB limit');
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

async function readJsonBody(request) {
  let raw;
  try {
    raw = await readBoundedText(request, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return { errorResponse: jsonResponse({ ok: false, error: 'Payload too large' }, 413) };
    }
    return { errorResponse: jsonResponse({ ok: false, error: 'Invalid request body' }, 400) };
  }

  if (raw.length > MAX_BODY_BYTES) {
    return { errorResponse: jsonResponse({ ok: false, error: 'Payload too large' }, 413) };
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { errorResponse: jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400) };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { errorResponse: jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400) };
  }

  return { data };
}

function isHoneypotTriggered(body) {
  return typeof body.website === 'string' && body.website.trim().length > 0;
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidLength(str, min, max) {
  return typeof str === 'string' && str.length >= min && str.length <= max;
}

function validateEmail(value) {
  const email = cleanString(value).toLowerCase();
  if (!isValidLength(email, 5, 254) || !EMAIL_RE.test(email)) {
    return null;
  }
  return email;
}

function extractMapsOrIgFromVenue(venue) {
  if (!venue) return '';
  const urlMatch = venue.match(/https?:\/\/\S+|(?:maps\.app\.goo\.gl|goo\.gl\/maps|instagram\.com)\/\S+/i);
  if (urlMatch) {
    return urlMatch[0].slice(0, 300);
  }
  const handleMatch = venue.match(/(?:^|\s)(@[a-zA-Z0-9._]{2,60})/);
  if (handleMatch) {
    return handleMatch[1].slice(0, 300);
  }
  return '';
}

/* ---------- Crypto & Webhook Helpers ---------- */

async function hashClientIp(request, env) {
  const rawIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    '127.0.0.1';
  const salt = env.IP_HASH_SALT || env.ADMIN_TOKEN || 'gergin-local-salt';
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${salt}:${rawIp}`)
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateOrderRefCode() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += REF_ALPHABET[bytes[i] & 31];
  }
  return `GRG-${suffix}`;
}

async function timingSafeTokenEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || b.length === 0) {
    return false;
  }
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(new Uint8Array(ha), new Uint8Array(hb));
}

async function forwardToSheets(webhookUrl, type, data) {
  if (!webhookUrl || typeof webhookUrl !== 'string') return;
  try {
    const payload = {
      type,
      timestamp: new Date().toISOString(),
      data,
    };
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(SHEETS_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(JSON.stringify({ event: 'sheets_webhook_non_ok', type, status: res.status }));
    }
  } catch (err) {
    console.warn(JSON.stringify({ event: 'sheets_webhook_error', type, message: String(err?.message || err) }));
  }
}

/* ---------- API Router & Handlers ---------- */

async function handleApi(request, url, env, ctx) {
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/api/votes') {
    if (method === 'GET') return handleGetVotes(request, env);
    if (method === 'POST') return handlePostVotes(request, env, ctx);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'GET, POST' });
  }

  if (path === '/api/waitlist') {
    if (method === 'POST') return handlePostWaitlist(request, env, ctx);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  if (path === '/api/suggest') {
    if (method === 'POST') return handlePostSuggest(request, env, ctx);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  if (path === '/api/horeca') {
    if (method === 'POST') return handlePostHoreca(request, env, ctx);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  if (path === '/api/order') {
    if (method === 'POST') return handlePostOrder(request, env, ctx);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  if (path === '/api/track') {
    if (method === 'POST') return handlePostTrack(request, env, ctx);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  if (path === '/api/admin/status') {
    if (method === 'PATCH') return handlePatchAdminStatus(request, env, ctx);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, {
      Allow: 'PATCH',
      'X-Robots-Tag': 'noindex, nofollow',
    });
  }

  if (path === '/api/admin/votes') {
    if (method === 'DELETE') return handleDeleteAdminVotes(request, url, env);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, {
      Allow: 'DELETE',
      'X-Robots-Tag': 'noindex, nofollow',
    });
  }

  if (path === '/api/admin/sync-votes') {
    if (method === 'POST') return handleSyncAdminVotes(request, env);
    return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, {
      Allow: 'POST',
      'X-Robots-Tag': 'noindex, nofollow',
    });
  }

  return jsonResponse({ ok: false, error: 'Not found' }, 404);
}

async function fetchVoteSnapshot(db, ipHash) {
  const counts = { nimbu: 0, turmeric: 0, kokum: 0, hibiscus: 0, kairi: 0 };
  const [countsResult, votedResult] = await Promise.all([
    db.prepare('SELECT flavour_id, COUNT(*) AS cnt FROM votes GROUP BY flavour_id').all(),
    db.prepare('SELECT flavour_id FROM votes WHERE ip_hash = ?').bind(ipHash).all(),
  ]);

  for (const row of countsResult.results || []) {
    if (Object.prototype.hasOwnProperty.call(counts, row.flavour_id)) {
      counts[row.flavour_id] = Number(row.cnt) || 0;
    }
  }

  const voted = [];
  for (const row of votedResult.results || []) {
    if (ALLOWED_FLAVOURS.includes(row.flavour_id)) {
      voted.push(row.flavour_id);
    }
  }

  return { counts, voted };
}

async function handleGetVotes(request, env) {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503);
  }
  const ipHash = await hashClientIp(request, env);
  const { counts, voted } = await fetchVoteSnapshot(env.DB, ipHash);
  return jsonResponse({ ok: true, counts, voted }, 200);
}

async function handlePostVotes(request, env, ctx) {
  const parsed = await readJsonBody(request);
  if (parsed.errorResponse) return parsed.errorResponse;
  const body = parsed.data;

  if (isHoneypotTriggered(body)) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  const flavourId = cleanString(body.flavour_id);
  if (!ALLOWED_FLAVOURS.includes(flavourId)) {
    return jsonResponse({ ok: false, error: 'Invalid flavour_id' }, 400);
  }

  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503);
  }

  const ipHash = await hashClientIp(request, env);
  const delRes = await env.DB
    .prepare('DELETE FROM votes WHERE flavour_id = ? AND ip_hash = ?')
    .bind(flavourId, ipHash)
    .run();

  const removed = (delRes?.meta?.changes || 0) > 0;
  if (!removed) {
    await env.DB
      .prepare('INSERT OR IGNORE INTO votes (flavour_id, ip_hash) VALUES (?, ?)')
      .bind(flavourId, ipHash)
      .run();

    if (env.SHEETS_WEBHOOK_URL) {
      ctx.waitUntil(
        forwardToSheets(env.SHEETS_WEBHOOK_URL, 'vote', {
          flavour_id: flavourId,
          ip_hash_prefix: ipHash.slice(0, 12),
        })
      );
    }
  }

  const { counts, voted } = await fetchVoteSnapshot(env.DB, ipHash);
  return jsonResponse(
    {
      ok: true,
      flavour_id: flavourId,
      action: removed ? 'removed' : 'added',
      removed,
      counts,
      voted,
    },
    200
  );
}

async function handlePostWaitlist(request, env, ctx) {
  const parsed = await readJsonBody(request);
  if (parsed.errorResponse) return parsed.errorResponse;
  const body = parsed.data;

  if (isHoneypotTriggered(body)) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  const email = validateEmail(body.email);
  if (!email) {
    return jsonResponse({ ok: false, error: 'Valid email is required' }, 400);
  }

  const rawSource = body.source === undefined || body.source === null ? 'refill_club' : cleanString(body.source);
  const source = rawSource === '' ? 'refill_club' : rawSource;
  if (!SOURCE_RE.test(source)) {
    return jsonResponse({ ok: false, error: 'Invalid source' }, 400);
  }

  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503);
  }

  const insertRes = await env.DB
    .prepare('INSERT INTO waitlist (email, source) VALUES (?, ?)')
    .bind(email, source)
    .run();

  const id = insertRes?.meta?.last_row_id ?? null;
  const createdAt = new Date().toISOString();

  if (env.SHEETS_WEBHOOK_URL) {
    ctx.waitUntil(
      forwardToSheets(env.SHEETS_WEBHOOK_URL, 'waitlist', {
        id,
        email,
        source,
        created_at: createdAt,
      })
    );
  }

  return jsonResponse({ ok: true, id }, 201);
}

async function handlePostSuggest(request, env, ctx) {
  const parsed = await readJsonBody(request);
  if (parsed.errorResponse) return parsed.errorResponse;
  const body = parsed.data;

  if (isHoneypotTriggered(body)) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  const idea = cleanString(body.idea);
  if (!isValidLength(idea, 2, 500)) {
    return jsonResponse({ ok: false, error: 'idea must be between 2 and 500 characters' }, 400);
  }

  const email = validateEmail(body.email);
  if (!email) {
    return jsonResponse({ ok: false, error: 'Valid email is required' }, 400);
  }

  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503);
  }

  const insertRes = await env.DB
    .prepare('INSERT INTO suggestions (idea, email) VALUES (?, ?)')
    .bind(idea, email)
    .run();

  const id = insertRes?.meta?.last_row_id ?? null;
  const createdAt = new Date().toISOString();

  if (env.SHEETS_WEBHOOK_URL) {
    ctx.waitUntil(
      forwardToSheets(env.SHEETS_WEBHOOK_URL, 'suggestion', {
        id,
        idea,
        email,
        created_at: createdAt,
      })
    );
  }

  return jsonResponse({ ok: true, id }, 201);
}

async function handlePostHoreca(request, env, ctx) {
  const parsed = await readJsonBody(request);
  if (parsed.errorResponse) return parsed.errorResponse;
  const body = parsed.data;

  if (isHoneypotTriggered(body)) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  const nameRole = cleanString(body.name_role !== undefined ? body.name_role : body.name);
  const venue = cleanString(body.venue);
  const venueType = cleanString(body.venue_type !== undefined ? body.venue_type : body.venueType);
  const city = cleanString(body.city);
  const volume = cleanString(body.volume);
  const action = cleanString(body.action);

  let mapsIg = cleanString(body.maps_ig);
  if (!mapsIg) {
    mapsIg = extractMapsOrIgFromVenue(venue);
  }

  if (!isValidLength(nameRole, 2, 160)) {
    return jsonResponse({ ok: false, error: 'name_role is required' }, 400);
  }
  if (!isValidLength(venue, 2, 300)) {
    return jsonResponse({ ok: false, error: 'venue is required' }, 400);
  }
  if (!isValidLength(mapsIg, 0, 300)) {
    return jsonResponse({ ok: false, error: 'maps_ig exceeds 300 characters' }, 400);
  }
  if (!isValidLength(venueType, 2, 100)) {
    return jsonResponse({ ok: false, error: 'venue_type is required' }, 400);
  }
  if (!isValidLength(city, 2, 100)) {
    return jsonResponse({ ok: false, error: 'city is required' }, 400);
  }
  if (!isValidLength(volume, 2, 120)) {
    return jsonResponse({ ok: false, error: 'volume is required' }, 400);
  }
  if (!isValidLength(action, 2, 160)) {
    return jsonResponse({ ok: false, error: 'action is required' }, 400);
  }

  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503);
  }

  const insertRes = await env.DB
    .prepare(
      'INSERT INTO horeca_leads (name_role, venue, maps_ig, venue_type, city, volume, action) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(nameRole, venue, mapsIg, venueType, city, volume, action)
    .run();

  const id = insertRes?.meta?.last_row_id ?? null;
  const createdAt = new Date().toISOString();

  if (env.SHEETS_WEBHOOK_URL) {
    ctx.waitUntil(
      forwardToSheets(env.SHEETS_WEBHOOK_URL, 'horeca_lead', {
        id,
        name_role: nameRole,
        venue,
        maps_ig: mapsIg,
        venue_type: venueType,
        city,
        volume,
        action,
        status: 'Pending',
        notes: '',
        created_at: createdAt,
      })
    );
  }

  return jsonResponse({ ok: true, id }, 201);
}

async function handlePostOrder(request, env, ctx) {
  const parsed = await readJsonBody(request);
  if (parsed.errorResponse) return parsed.errorResponse;
  const body = parsed.data;

  if (isHoneypotTriggered(body)) {
    return jsonResponse({ ok: true, ignored: true }, 200);
  }

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 50) {
    return jsonResponse({ ok: false, error: 'items must contain between 1 and 50 entries' }, 400);
  }

  const normalizedItems = [];
  for (const rawItem of body.items) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return jsonResponse({ ok: false, error: 'Invalid order item' }, 400);
    }
    const id = cleanString(rawItem.id);
    const name = cleanString(rawItem.name);
    const qty = rawItem.qty;
    const price = rawItem.price;

    if (!isValidLength(id, 1, 40) || !isValidLength(name, 1, 120)) {
      return jsonResponse({ ok: false, error: 'Each item requires id and name' }, 400);
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      return jsonResponse({ ok: false, error: 'Item qty must be an integer between 1 and 100' }, 400);
    }
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || price > 500000) {
      return jsonResponse({ ok: false, error: 'Item price must be a positive number' }, 400);
    }

    const entry = {
      id,
      name,
      qty,
      price: Math.round(price),
    };
    const pack = cleanString(rawItem.pack);
    const label = cleanString(rawItem.label);
    if (pack && pack.length <= 40) entry.pack = pack;
    if (label && label.length <= 60) entry.label = label;
    normalizedItems.push(entry);
  }

  const subtotal = normalizedItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const shipping = subtotal >= 999 ? 0 : 99;
  const total = subtotal + shipping;
  const itemsJson = JSON.stringify(normalizedItems);

  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503);
  }

  let refCode = '';
  let insertedId = null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateOrderRefCode();
    try {
      const insertRes = await env.DB
        .prepare('INSERT INTO orders (ref_code, items_json, subtotal, shipping, total) VALUES (?, ?, ?, ?, ?)')
        .bind(candidate, itemsJson, subtotal, shipping, total)
        .run();
      refCode = candidate;
      insertedId = insertRes?.meta?.last_row_id ?? null;
      break;
    } catch (err) {
      const msg = String(err?.message || err);
      if (msg.includes('UNIQUE') && attempt < 4) {
        continue;
      }
      throw err;
    }
  }

  if (!refCode) {
    return jsonResponse({ ok: false, error: 'Could not allocate order reference code' }, 500);
  }

  const createdAt = new Date().toISOString();
  if (env.SHEETS_WEBHOOK_URL) {
    ctx.waitUntil(
      forwardToSheets(env.SHEETS_WEBHOOK_URL, 'order', {
        id: insertedId,
        ref_code: refCode,
        items: normalizedItems,
        subtotal,
        shipping,
        total,
        status: 'Pending',
        notes: '',
        created_at: createdAt,
      })
    );
  }

  return jsonResponse(
    {
      ok: true,
      id: insertedId,
      ref_code: refCode,
      subtotal,
      shipping,
      total,
    },
    201
  );
}

async function handlePostTrack(request, env, ctx) {
  const parsed = await readJsonBody(request);
  if (parsed.errorResponse) return parsed.errorResponse;
  const body = parsed.data;

  const sessionId = typeof body.session_id === 'string' ? body.session_id.trim() : '';
  if (!SESSION_ID_RE.test(sessionId)) {
    return jsonResponse({ ok: false, error: 'Valid session_id is required' }, 400);
  }

  const page = cleanString(body.page);
  if (!isValidLength(page, 1, 200)) {
    return jsonResponse({ ok: false, error: 'page must be between 1 and 200 characters' }, 400);
  }

  const rawTime =
    body.time_on_page_sec === undefined || body.time_on_page_sec === null
      ? 0
      : Number(body.time_on_page_sec);
  const timeOnPageSec = Number.isFinite(rawTime)
    ? Math.min(86400, Math.max(0, Math.round(rawTime)))
    : 0;

  const referrer = cleanString(body.referrer).slice(0, 300);
  const rawDevice = cleanString(body.device).toLowerCase();
  const device = ALLOWED_DEVICES.includes(rawDevice) ? rawDevice : 'unknown';

  const rawEvents = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
  const normalizedEvents = [];
  const uniqueCtas = [];
  const seenCtas = new Set();

  for (const ev of rawEvents) {
    if (!ev || typeof ev !== 'object' || Array.isArray(ev)) {
      continue;
    }
    const cta = cleanString(ev.cta).slice(0, 80);
    if (!cta) {
      continue;
    }
    const label = cleanString(ev.label).slice(0, 160);
    const tsNum = ev.ts === undefined || ev.ts === null ? NaN : Number(ev.ts);
    const ts = Number.isFinite(tsNum) ? Math.round(tsNum) : null;

    normalizedEvents.push({ cta, label, ts });
    if (!seenCtas.has(cta)) {
      seenCtas.add(cta);
      uniqueCtas.push(cta);
    }
  }

  const ctaSummary = uniqueCtas.join(', ').slice(0, 300);
  const detailsJson = JSON.stringify({
    event_count: normalizedEvents.length,
    events: normalizedEvents,
  });

  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503);
  }

  const insertRes = await env.DB
    .prepare(
      'INSERT INTO events (session_id, event_type, page, time_on_page_sec, referrer, device, cta, details_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(sessionId, 'session_batch', page, timeOnPageSec, referrer, device, ctaSummary, detailsJson)
    .run();

  const id = insertRes?.meta?.last_row_id ?? null;
  const createdAt = new Date().toISOString();

  if (env.SHEETS_WEBHOOK_URL) {
    ctx.waitUntil(
      forwardToSheets(env.SHEETS_WEBHOOK_URL, 'analytics', {
        id,
        session_id: sessionId,
        event_type: 'session_batch',
        page,
        time_on_page_sec: timeOnPageSec,
        referrer,
        device,
        cta: ctaSummary,
        events: normalizedEvents,
        created_at: createdAt,
      })
    );
  }

  return jsonResponse({ ok: true, id }, 201);
}

async function handlePatchAdminStatus(request, env, ctx) {
  const adminHeaders = { 'X-Robots-Tag': 'noindex, nofollow' };
  if (!env.ADMIN_TOKEN) {
    return jsonResponse({ ok: false, error: 'ADMIN_TOKEN is not configured' }, 503, adminHeaders);
  }
  const authed = await isAdminAuthorized(request, env);
  if (!authed) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, adminHeaders);
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503, adminHeaders);
  }

  const parsed = await readJsonBody(request);
  if (parsed.errorResponse) {
    return new Response(parsed.errorResponse.body, {
      status: parsed.errorResponse.status,
      headers: buildHeaders(parsed.errorResponse.headers, adminHeaders),
    });
  }
  const body = parsed.data;

  const table = body.table;
  if (table !== 'orders' && table !== 'horeca_leads') {
    return jsonResponse({ ok: false, error: 'table must be orders or horeca_leads' }, 400, adminHeaders);
  }

  const id = body.id;
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, error: 'id must be a positive integer' }, 400, adminHeaders);
  }

  const hasStatus = body.status !== undefined;
  const hasNotes = body.notes !== undefined;
  if (!hasStatus && !hasNotes) {
    return jsonResponse({ ok: false, error: 'status or notes is required' }, 400, adminHeaders);
  }

  let statusInput;
  if (hasStatus) {
    if (typeof body.status !== 'string') {
      return jsonResponse({ ok: false, error: 'status must be a string' }, 400, adminHeaders);
    }
    statusInput = cleanString(body.status);
    if (!ALLOWED_STATUSES.includes(statusInput)) {
      return jsonResponse({ ok: false, error: 'Invalid status value' }, 400, adminHeaders);
    }
  }

  let notesInput;
  if (hasNotes) {
    if (typeof body.notes !== 'string') {
      return jsonResponse({ ok: false, error: 'notes must be a string' }, 400, adminHeaders);
    }
    notesInput = cleanString(body.notes);
    if (notesInput.length > 2000) {
      return jsonResponse({ ok: false, error: 'notes must be 2000 characters or fewer' }, 400, adminHeaders);
    }
  }

  const selectSql =
    table === 'orders'
      ? 'SELECT id, ref_code, status, notes FROM orders WHERE id = ?'
      : 'SELECT id, venue, name_role, status, notes FROM horeca_leads WHERE id = ?';

  const existing = await env.DB.prepare(selectSql).bind(id).first();
  if (!existing) {
    return jsonResponse({ ok: false, error: 'Record not found' }, 404, adminHeaders);
  }

  const nextStatus = hasStatus ? statusInput : existing.status;
  const nextNotes = hasNotes ? notesInput : existing.notes;

  const updateSql =
    table === 'orders'
      ? 'UPDATE orders SET status = ?, notes = ? WHERE id = ?'
      : 'UPDATE horeca_leads SET status = ?, notes = ? WHERE id = ?';

  await env.DB.prepare(updateSql).bind(nextStatus, nextNotes, id).run();

  if (env.SHEETS_WEBHOOK_URL) {
    const webhookData = {
      table,
      id,
      status: nextStatus,
      notes: nextNotes,
      updated_at: new Date().toISOString(),
    };
    if (table === 'orders') {
      webhookData.ref_code = existing.ref_code;
    } else {
      webhookData.venue = existing.venue;
      webhookData.name_role = existing.name_role;
    }
    ctx.waitUntil(forwardToSheets(env.SHEETS_WEBHOOK_URL, 'status_update', webhookData));
  }

  return jsonResponse(
    {
      ok: true,
      table,
      id,
      status: nextStatus,
      notes: nextNotes,
    },
    200,
    adminHeaders
  );
}

async function handleDeleteAdminVotes(request, url, env) {
  const adminHeaders = { 'X-Robots-Tag': 'noindex, nofollow' };
  if (!env.ADMIN_TOKEN) {
    return jsonResponse({ ok: false, error: 'ADMIN_TOKEN is not configured' }, 503, adminHeaders);
  }
  if (!(await isAdminAuthorized(request, env))) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, adminHeaders);
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503, adminHeaders);
  }

  const all = url.searchParams.get('all') === '1';
  const idParam = cleanString(url.searchParams.get('id'));
  const flavour = cleanString(url.searchParams.get('flavour'));

  let res;
  if (all) {
    res = await env.DB.prepare('DELETE FROM votes').run();
  } else if (idParam) {
    const id = Number(idParam);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonResponse({ ok: false, error: 'id must be a positive integer' }, 400, adminHeaders);
    }
    res = await env.DB.prepare('DELETE FROM votes WHERE id = ?').bind(id).run();
  } else if (flavour) {
    if (!ALLOWED_FLAVOURS.includes(flavour)) {
      return jsonResponse({ ok: false, error: 'Invalid flavour' }, 400, adminHeaders);
    }
    res = await env.DB.prepare('DELETE FROM votes WHERE flavour_id = ?').bind(flavour).run();
  } else {
    return jsonResponse({ ok: false, error: 'Specify id, flavour, or all=1' }, 400, adminHeaders);
  }

  return jsonResponse({ ok: true, deleted: Number(res?.meta?.changes || 0) }, 200, adminHeaders);
}

async function handleSyncAdminVotes(request, env) {
  const adminHeaders = { 'X-Robots-Tag': 'noindex, nofollow' };
  if (!env.ADMIN_TOKEN) {
    return jsonResponse({ ok: false, error: 'ADMIN_TOKEN is not configured' }, 503, adminHeaders);
  }
  if (!(await isAdminAuthorized(request, env))) {
    return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, adminHeaders);
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503, adminHeaders);
  }
  if (!env.SHEETS_WEBHOOK_URL) {
    return jsonResponse({ ok: false, error: 'SHEETS_WEBHOOK_URL is not configured' }, 503, adminHeaders);
  }

  const rowsRes = await env.DB.prepare('SELECT id, flavour_id, ip_hash, created_at FROM votes ORDER BY id ASC').all();
  const rows = rowsRes.results || [];
  let synced = 0;
  for (const row of rows) {
    await forwardToSheets(env.SHEETS_WEBHOOK_URL, 'vote', {
      flavour_id: row.flavour_id,
      ip_hash_prefix: String(row.ip_hash || '').slice(0, 12),
      created_at: row.created_at,
    });
    synced += 1;
  }

  return jsonResponse({ ok: true, synced }, 200, adminHeaders);
}

/* ---------- Admin Auth, Dashboard & CSV Export ---------- */

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function extractAdminToken(request) {
  const auth = request.headers.get('Authorization') || '';
  if (/^Bearer\s+/i.test(auth)) {
    return auth.replace(/^Bearer\s+/i, '').trim();
  }
  const headerToken = request.headers.get('X-Admin-Token');
  if (headerToken) {
    return headerToken.trim();
  }
  const cookies = parseCookies(request.headers.get('Cookie'));
  return cookies.gergin_admin || '';
}

async function isAdminAuthorized(request, env) {
  const provided = extractAdminToken(request);
  return timingSafeTokenEqual(provided, env.ADMIN_TOKEN || '');
}

function buildAdminCookie(token, requestUrl, maxAgeSeconds, path = '/') {
  const isHttps = new URL(requestUrl).protocol === 'https:';
  const parts = [
    `gergin_admin=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    `Path=${path}`,
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

async function handleAdmin(request, url, env) {
  if (!env.ADMIN_TOKEN) {
    return htmlResponse(
      renderAdminStatusPage('Admin Unavailable', 'ADMIN_TOKEN secret is not configured for this environment.'),
      503
    );
  }

  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/admin' || path === '/admin/') {
    if (method !== 'GET') {
      return htmlResponse(renderAdminStatusPage('Method Not Allowed', 'Use GET for /admin.'), 405, {
        Allow: 'GET',
      });
    }
    const authed = await isAdminAuthorized(request, env);
    if (!authed) {
      return htmlResponse(renderLoginPage(''), 401);
    }
    if (!env.DB) {
      return htmlResponse(renderAdminStatusPage('Database Unavailable', 'D1 database binding DB is unavailable.'), 503);
    }
    const cookies = parseCookies(request.headers.get('Cookie'));
    const authViaCookie =
      !request.headers.get('Authorization') &&
      !request.headers.get('X-Admin-Token') &&
      Boolean(cookies.gergin_admin);
    const extraHeaders = authViaCookie
      ? { 'Set-Cookie': buildAdminCookie(env.ADMIN_TOKEN, request.url, 86400, '/') }
      : {};
    return renderAdminDashboard(env.DB, url, extraHeaders);
  }

  if (path === '/admin/login') {
    if (method === 'GET') {
      return redirectResponse('/admin', 303);
    }
    if (method === 'POST') {
      return handleAdminLogin(request, env);
    }
    return htmlResponse(renderAdminStatusPage('Method Not Allowed', 'Use POST for /admin/login.'), 405, {
      Allow: 'GET, POST',
    });
  }

  if (path === '/admin/logout') {
    if (method === 'POST') {
      return redirectResponse('/admin', 303, {
        'Set-Cookie': [
          buildAdminCookie('', request.url, 0, '/'),
          buildAdminCookie('', request.url, 0, '/admin'),
        ],
      });
    }
    return htmlResponse(renderAdminStatusPage('Method Not Allowed', 'Use POST for /admin/logout.'), 405, {
      Allow: 'POST',
    });
  }

  if (path === '/admin/export') {
    if (method !== 'GET') {
      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, {
        Allow: 'GET',
        'X-Robots-Tag': 'noindex, nofollow',
      });
    }
    const authed = await isAdminAuthorized(request, env);
    if (!authed) {
      return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, {
        'X-Robots-Tag': 'noindex, nofollow',
      });
    }
    return handleAdminExport(url, env);
  }

  return htmlResponse(renderAdminStatusPage('Not Found', 'Admin route not found.'), 404);
}

async function handleAdminLogin(request, env) {
  const contentType = (request.headers.get('Content-Type') || '').toLowerCase();
  const wantsJson =
    contentType.includes('application/json') ||
    (request.headers.get('Accept') || '').toLowerCase().includes('application/json');

  let rawBody;
  try {
    rawBody = await readBoundedText(request, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      return wantsJson
        ? jsonResponse({ ok: false, error: 'Payload too large' }, 413, { 'X-Robots-Tag': 'noindex, nofollow' })
        : htmlResponse(renderLoginPage('Request too large.'), 413);
    }
    return wantsJson
      ? jsonResponse({ ok: false, error: 'Invalid request' }, 400, { 'X-Robots-Tag': 'noindex, nofollow' })
      : htmlResponse(renderLoginPage('Invalid login request.'), 400);
  }

  let pin = '';
  if (contentType.includes('application/json')) {
    try {
      const obj = JSON.parse(rawBody);
      pin = obj && typeof obj === 'object' && !Array.isArray(obj) ? cleanString(obj.pin) : '';
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, { 'X-Robots-Tag': 'noindex, nofollow' });
    }
  } else {
    const params = new URLSearchParams(rawBody);
    pin = cleanString(params.get('pin'));
  }

  const valid = await timingSafeTokenEqual(pin, env.ADMIN_TOKEN);
  if (!valid) {
    if (wantsJson) {
      return jsonResponse({ ok: false, error: 'Invalid PIN' }, 401, { 'X-Robots-Tag': 'noindex, nofollow' });
    }
    return htmlResponse(renderLoginPage('Invalid PIN. Please try again.'), 401);
  }

  const cookie = buildAdminCookie(env.ADMIN_TOKEN, request.url, 86400);
  if (wantsJson) {
    return jsonResponse({ ok: true }, 200, {
      'Set-Cookie': cookie,
      'X-Robots-Tag': 'noindex, nofollow',
    });
  }
  return redirectResponse('/admin', 303, { 'Set-Cookie': cookie });
}

/* ---------- CSV Export (UTF-8 BOM + RFC 4180 + Formula Escaping) ---------- */

function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }
  let str = String(value);
  // Prevent CSV/Excel formula injection (allow pure negative numbers like -42 or -3.5)
  if (/^[=+@\t\r]/.test(str) || (str.startsWith('-') && !/^-\d+(?:\.\d+)?$/.test(str))) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvBytes(columns, rows) {
  const lines = [columns.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(columns.map((col) => escapeCsvCell(row[col])).join(','));
  }
  const csvText = `\uFEFF${lines.join('\r\n')}\r\n`;
  return new TextEncoder().encode(csvText);
}

async function handleAdminExport(url, env) {
  const tableKey = cleanString(url.searchParams.get('table'));
  const tableMeta = Object.prototype.hasOwnProperty.call(ADMIN_TABLES, tableKey)
    ? ADMIN_TABLES[tableKey]
    : null;

  if (!tableMeta) {
    return jsonResponse({ ok: false, error: 'Invalid table' }, 400, {
      'X-Robots-Tag': 'noindex, nofollow',
    });
  }

  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Database binding unavailable' }, 503, {
      'X-Robots-Tag': 'noindex, nofollow',
    });
  }

  const queryRes = await env.DB.prepare(tableMeta.sql).all();
  const rows = (queryRes.results || []).map((row) => ({
    ...row,
    created_at: formatIstTimestamp(row.created_at),
  }));
  const bytes = buildCsvBytes(tableMeta.columns, rows);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `gergin-${tableKey}-${dateStamp}.csv`;

  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

/* ---------- Admin HTML Rendering ---------- */

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderAdminStatusPage(title, message) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(title)} — GERGIN Admin</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #F8F2E7; color: #1D1815; display: grid; place-items: center; min-height: 100vh; padding: 20px; }
    .card { max-width: 440px; width: 100%; background: #FFFDF8; border: 1px solid rgba(77,7,0,0.16); border-radius: 14px; padding: 28px; box-shadow: 0 10px 30px rgba(29,24,21,0.08); }
    h1 { margin: 0 0 10px; font-size: 1.25rem; color: #4D0700; }
    p { margin: 0; line-height: 1.5; color: #4A4039; }
  </style>
</head>
<body>
  <main class="card">
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
  </main>
</body>
</html>`;
}

function renderLoginPage(errorMessage) {
  const errHtml = errorMessage
    ? `<p class="err" role="alert">${escapeHtml(errorMessage)}</p>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Admin Login — GERGIN</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #F8F2E7; color: #1D1815; display: grid; place-items: center; min-height: 100vh; padding: 20px; }
    .card { max-width: 380px; width: 100%; background: #FFFDF8; border: 1px solid rgba(77,7,0,0.18); border-radius: 16px; padding: 28px; box-shadow: 0 14px 36px rgba(29,24,21,0.08); }
    .kicker { font-size: 0.72rem; letter-spacing: 0.12em; text-transform: uppercase; color: #5C6B4C; font-weight: 700; margin: 0 0 8px; }
    h1 { margin: 0 0 6px; font-size: 1.4rem; color: #4D0700; }
    .sub { margin: 0 0 18px; font-size: 0.9rem; color: #5A5048; line-height: 1.45; }
    label { display: block; font-size: 0.82rem; font-weight: 600; margin-bottom: 6px; color: #360500; }
    input[type="password"] { width: 100%; padding: 11px 13px; border: 1px solid rgba(77,7,0,0.25); border-radius: 10px; font-size: 1rem; background: #fff; color: #1D1815; margin-bottom: 14px; }
    input[type="password"]:focus { outline: 2px solid #5C6B4C; border-color: #5C6B4C; }
    button { width: 100%; padding: 11px 16px; border: 0; border-radius: 999px; background: #4D0700; color: #F8F2E7; font-size: 0.95rem; font-weight: 600; cursor: pointer; }
    button:hover { background: #360500; }
    .err { margin: 0 0 14px; padding: 9px 12px; border-radius: 8px; background: rgba(176, 25, 25, 0.1); color: #8A1111; font-size: 0.86rem; font-weight: 500; }
  </style>
</head>
<body>
  <main class="card">
    <p class="kicker">GERGIN · D1 Console</p>
    <h1>Admin Sign In</h1>
    <p class="sub">Enter your admin PIN to view submissions and download UTF-8 CSV exports.</p>
    ${errHtml}
    <form method="POST" action="/admin/login">
      <label for="pin">Admin PIN</label>
      <input id="pin" type="password" name="pin" required autofocus autocomplete="current-password" placeholder="Enter PIN">
      <button type="submit">Unlock Admin</button>
    </form>
  </main>
</body>
</html>`;
}

async function renderAdminDashboard(db, url, extraHeaders = {}) {
  const tableKeys = Object.keys(ADMIN_TABLES);
  const requestedTab = cleanString(url.searchParams.get('tab'));
  const activeTab = tableKeys.includes(requestedTab) ? requestedTab : 'votes';

  const [voteSummaryRes, ...tableResults] = await Promise.all([
    db.prepare('SELECT flavour_id, COUNT(*) AS cnt FROM votes GROUP BY flavour_id ORDER BY cnt DESC').all(),
    ...tableKeys.map((key) => db.prepare(ADMIN_TABLES[key].displaySql || ADMIN_TABLES[key].sql).all()),
  ]);

  const dataByTable = {};
  tableKeys.forEach((key, idx) => {
    dataByTable[key] = tableResults[idx].results || [];
  });

  const voteCounts = { nimbu: 0, turmeric: 0, kokum: 0, hibiscus: 0, kairi: 0 };
  for (const row of voteSummaryRes.results || []) {
    if (Object.prototype.hasOwnProperty.call(voteCounts, row.flavour_id)) {
      voteCounts[row.flavour_id] = Number(row.cnt) || 0;
    }
  }

  const tabsHtml = tableKeys
    .map((key) => {
      const meta = ADMIN_TABLES[key];
      const count = dataByTable[key].length;
      const isActive = key === activeTab;
      return `<button type="button" class="tab-btn${isActive ? ' active' : ''}" data-tab="${escapeHtml(key)}" role="tab" aria-selected="${isActive ? 'true' : 'false'}">${escapeHtml(meta.label)} <span class="badge">${count}</span></button>`;
    })
    .join('');

  const voteSummaryHtml = `<div class="summary-strip" aria-label="Drop 09 Vote Totals">
    ${ALLOWED_FLAVOURS.map(
      (flav) => `<div class="summary-pill"><span>${escapeHtml(flav)}</span><strong>${voteCounts[flav]}</strong></div>`
    ).join('')}
  </div>`;

  const panelsHtml = tableKeys
    .map((key) => {
      const meta = ADMIN_TABLES[key];
      const rows = dataByTable[key];
      const isActive = key === activeTab;
      const isCrmTable = key === 'orders' || key === 'horeca_leads';

      const isVotesTable = key === 'votes';
      const cols = isVotesTable ? [...meta.columns, 'actions'] : meta.columns;

      const headHtml = cols.map((col) => `<th>${escapeHtml(col)}</th>`).join('');
      const bodyHtml =
        rows.length === 0
          ? `<tr><td colspan="${cols.length}" class="empty">No records yet.</td></tr>`
          : rows
              .map((row) => {
                const cells = cols
                  .map((col) => {
                    if (isVotesTable && col === 'actions') {
                      return `<td><button type="button" class="danger-btn vote-del-btn" data-id="${escapeHtml(row.id)}">Remove</button></td>`;
                    }
                    if (col === 'created_at') {
                      return `<td class="ts-cell">${escapeHtml(formatIstTimestamp(row.created_at))}</td>`;
                    }
                    if (isCrmTable && col === 'status') {
                      const currentStatus = ALLOWED_STATUSES.includes(row.status) ? row.status : 'Pending';
                      const optionsHtml = ALLOWED_STATUSES.map(
                        (st) =>
                          `<option value="${escapeHtml(st)}"${st === currentStatus ? ' selected' : ''}>${escapeHtml(st)}</option>`
                      ).join('');
                      return `<td><select class="crm-status" data-table="${escapeHtml(key)}" data-id="${escapeHtml(row.id)}" aria-label="Status for ${escapeHtml(key)} #${escapeHtml(row.id)}">${optionsHtml}</select></td>`;
                    }
                    if (isCrmTable && col === 'notes') {
                      return `<td><div class="crm-notes-wrap"><input type="text" class="crm-notes" data-table="${escapeHtml(key)}" data-id="${escapeHtml(row.id)}" maxlength="2000" value="${escapeHtml(row.notes || '')}" placeholder="Add note..." aria-label="Notes for ${escapeHtml(key)} #${escapeHtml(row.id)}"><button type="button" class="crm-save-btn" data-table="${escapeHtml(key)}" data-id="${escapeHtml(row.id)}">Save</button><span class="crm-feedback" aria-live="polite"></span></div></td>`;
                    }
                    return `<td>${escapeHtml(row[col])}</td>`;
                  })
                  .join('');
                return `<tr>${cells}</tr>`;
              })
              .join('');

      const countLabel =
        key === 'events' && rows.length === 500
          ? '500 latest records shown (full CSV available)'
          : `${rows.length} record${rows.length === 1 ? '' : 's'}`;

      const votesToolbarHtml = isVotesTable
        ? `<button type="button" class="sync-btn" id="syncVotesBtn">Sync Votes to Sheets</button><button type="button" class="danger-btn" id="clearVotesBtn"${rows.length === 0 ? ' disabled' : ''}>Clear All Votes</button>`
        : '';

      return `<section class="panel${isActive ? ' active' : ''}" data-panel="${escapeHtml(key)}" role="tabpanel"${isActive ? '' : ' hidden'}>
        <div class="panel-head">
          <div>
            <h2>${escapeHtml(meta.label)}</h2>
            <p class="count-note">${countLabel}</p>
          </div>
          <div class="panel-actions">
            ${votesToolbarHtml}
            <a class="csv-btn" href="/admin/export?table=${encodeURIComponent(key)}">Download ${escapeHtml(meta.label)} .csv</a>
          </div>
        </div>
        ${key === 'votes' ? voteSummaryHtml : ''}
        <div class="table-wrap">
          <table>
            <thead><tr>${headHtml}</tr></thead>
            <tbody>${bodyHtml}</tbody>
          </table>
        </div>
      </section>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>GERGIN Admin — D1 &amp; CSV Export</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #F8F2E7; color: #1D1815; }
    header { background: #FFFDF8; border-bottom: 1px solid rgba(77,7,0,0.14); padding: 16px 24px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { display: flex; align-items: baseline; gap: 10px; }
    .brand h1 { margin: 0; font-size: 1.2rem; color: #4D0700; letter-spacing: 0.04em; }
    .brand span { font-size: 0.82rem; color: #5C6B4C; font-weight: 600; }
    .logout-btn { padding: 8px 16px; border-radius: 999px; border: 1px solid rgba(77,7,0,0.3); background: transparent; color: #4D0700; font-size: 0.85rem; font-weight: 600; cursor: pointer; }
    .logout-btn:hover { background: rgba(77,7,0,0.08); }
    main { max-width: 1280px; margin: 0 auto; padding: 20px 24px 48px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 18px; }
    .tab-btn { display: inline-flex; align-items: center; gap: 8px; padding: 9px 15px; border-radius: 999px; border: 1px solid rgba(77,7,0,0.2); background: #FFFDF8; color: #360500; font-size: 0.88rem; font-weight: 600; cursor: pointer; }
    .tab-btn.active { background: #4D0700; border-color: #4D0700; color: #F8F2E7; }
    .tab-btn .badge { font-size: 0.75rem; padding: 2px 7px; border-radius: 999px; background: rgba(92,107,76,0.16); color: #360500; }
    .tab-btn.active .badge { background: rgba(248,242,231,0.2); color: #F8F2E7; }
    .panel { background: #FFFDF8; border: 1px solid rgba(77,7,0,0.15); border-radius: 14px; padding: 20px; box-shadow: 0 8px 24px rgba(29,24,21,0.05); }
    .panel-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
    .panel-head h2 { margin: 0; font-size: 1.1rem; color: #4D0700; }
    .count-note { margin: 3px 0 0; font-size: 0.82rem; color: #5A5048; }
    .panel-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .sync-btn { padding: 9px 15px; border-radius: 999px; border: 1px solid rgba(77,7,0,0.3); background: #FFFDF8; color: #4D0700; font-size: 0.84rem; font-weight: 600; cursor: pointer; }
    .sync-btn:hover:not(:disabled) { background: rgba(77,7,0,0.08); }
    .danger-btn { padding: 6px 12px; border-radius: 999px; border: 1px solid rgba(138,17,17,0.35); background: rgba(138,17,17,0.07); color: #8A1111; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
    .danger-btn:hover:not(:disabled) { background: #8A1111; color: #fff; }
    .sync-btn:disabled, .danger-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .csv-btn { display: inline-block; text-decoration: none; padding: 9px 16px; border-radius: 999px; background: #5C6B4C; color: #fff; font-size: 0.85rem; font-weight: 600; }
    .csv-btn:hover { background: #48563B; }
    .summary-strip { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
    .summary-pill { display: inline-flex; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 10px; background: #F8F2E7; border: 1px solid rgba(92,107,76,0.28); font-size: 0.84rem; text-transform: capitalize; }
    .summary-pill strong { color: #4D0700; }
    .table-wrap { overflow-x: auto; border: 1px solid rgba(77,7,0,0.12); border-radius: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.84rem; text-align: left; }
    th, td { padding: 10px 12px; border-bottom: 1px solid rgba(77,7,0,0.08); vertical-align: top; }
    th { background: #F3EAD9; color: #360500; font-weight: 700; white-space: nowrap; }
    td { max-width: 360px; word-break: break-word; }
    td.ts-cell { white-space: nowrap; font-variant-numeric: tabular-nums; }
    tr:last-child td { border-bottom: 0; }
    .empty { text-align: center; color: #6B6159; padding: 24px; }
    .crm-status { padding: 5px 8px; border-radius: 8px; border: 1px solid rgba(77,7,0,0.25); background: #fff; color: #1D1815; font-size: 0.82rem; font-weight: 600; cursor: pointer; }
    .crm-status:focus, .crm-notes:focus { outline: 2px solid #5C6B4C; border-color: #5C6B4C; }
    .crm-notes-wrap { display: flex; align-items: center; gap: 6px; min-width: 240px; }
    .crm-notes { flex: 1 1 auto; min-width: 140px; padding: 5px 8px; border-radius: 8px; border: 1px solid rgba(77,7,0,0.22); background: #fff; color: #1D1815; font-size: 0.82rem; }
    .crm-save-btn { padding: 5px 10px; border-radius: 999px; border: 0; background: #4D0700; color: #F8F2E7; font-size: 0.78rem; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .crm-save-btn:hover { background: #360500; }
    .crm-save-btn:disabled { opacity: 0.55; cursor: wait; }
    .crm-feedback { font-size: 0.76rem; color: #5C6B4C; font-weight: 600; white-space: nowrap; }
    .crm-feedback.is-error { color: #8A1111; }
    @media (max-width: 640px) {
      header, main { padding-left: 14px; padding-right: 14px; }
      .panel { padding: 14px; }
    }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <h1>GERGIN Admin</h1>
      <span>D1 Submissions &amp; UTF-8 CSV Export</span>
    </div>
    <form method="POST" action="/admin/logout">
      <button type="submit" class="logout-btn">Sign Out</button>
    </form>
  </header>
  <main>
    <div class="tabs" role="tablist" aria-label="Database Tables">
      ${tabsHtml}
    </div>
    ${panelsHtml}
  </main>
  <script>
    (function () {
      var btns = document.querySelectorAll('.tab-btn');
      var panels = document.querySelectorAll('.panel');
      btns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = btn.getAttribute('data-tab');
          btns.forEach(function (b) {
            var match = b.getAttribute('data-tab') === target;
            b.classList.toggle('active', match);
            b.setAttribute('aria-selected', match ? 'true' : 'false');
          });
          panels.forEach(function (p) {
            var match = p.getAttribute('data-panel') === target;
            p.classList.toggle('active', match);
            if (match) p.removeAttribute('hidden');
            else p.setAttribute('hidden', '');
          });
          if (window.history && window.history.replaceState) {
            var u = new URL(window.location.href);
            u.searchParams.set('tab', target);
            window.history.replaceState(null, '', u.toString());
          }
        });
      });

      function saveCrmRow(triggerEl) {
        var rowEl = triggerEl.closest('tr');
        if (!rowEl) return;
        var table = triggerEl.getAttribute('data-table');
        var id = Number(triggerEl.getAttribute('data-id'));
        var statusEl = rowEl.querySelector('.crm-status');
        var notesEl = rowEl.querySelector('.crm-notes');
        var saveBtn = rowEl.querySelector('.crm-save-btn');
        var feedbackEl = rowEl.querySelector('.crm-feedback');
        if (!statusEl || !notesEl || !table || !id) return;

        if (saveBtn) saveBtn.disabled = true;
        if (feedbackEl) {
          feedbackEl.classList.remove('is-error');
          feedbackEl.textContent = 'Saving...';
        }

        fetch('/api/admin/status', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            table: table,
            id: id,
            status: statusEl.value,
            notes: notesEl.value,
          }),
        })
          .then(function (res) {
            if (res.status === 401) {
              if (feedbackEl) {
                feedbackEl.classList.add('is-error');
                feedbackEl.textContent = 'Session expired';
              }
              if (window.confirm('Your admin session has expired. Reload to sign in again?')) {
                window.location.reload();
              }
              return null;
            }
            return res.json().then(function (data) {
              return { ok: res.ok, data: data };
            });
          })
          .then(function (result) {
            if (!result) return;
            if (!result.ok || !result.data || !result.data.ok) {
              if (feedbackEl) {
                feedbackEl.classList.add('is-error');
                feedbackEl.textContent = (result.data && result.data.error) ? result.data.error : 'Save failed';
              }
              return;
            }
            if (typeof result.data.status === 'string') statusEl.value = result.data.status;
            if (typeof result.data.notes === 'string') notesEl.value = result.data.notes;
            if (feedbackEl) {
              feedbackEl.classList.remove('is-error');
              feedbackEl.textContent = 'Saved \\u2713';
              window.setTimeout(function () {
                if (feedbackEl.textContent === 'Saved \\u2713') {
                  feedbackEl.textContent = '';
                }
              }, 2500);
            }
          })
          .catch(function () {
            if (feedbackEl) {
              feedbackEl.classList.add('is-error');
              feedbackEl.textContent = 'Network error';
            }
          })
          .finally(function () {
            if (saveBtn) saveBtn.disabled = false;
          });
      }

      document.addEventListener('change', function (e) {
        if (e.target && e.target.classList && e.target.classList.contains('crm-status')) {
          saveCrmRow(e.target);
        }
      });

      document.addEventListener('click', function (e) {
        if (e.target && e.target.classList && e.target.classList.contains('crm-save-btn')) {
          saveCrmRow(e.target);
          return;
        }
        if (e.target && e.target.classList && e.target.classList.contains('vote-del-btn')) {
          var delBtn = e.target;
          var voteId = delBtn.getAttribute('data-id');
          if (!voteId) return;
          delBtn.disabled = true;
          fetch('/api/admin/votes?id=' + encodeURIComponent(voteId), {
            method: 'DELETE',
            credentials: 'same-origin',
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) window.location.reload();
              else delBtn.disabled = false;
            })
            .catch(function () { delBtn.disabled = false; });
          return;
        }
        if (e.target && e.target.id === 'clearVotesBtn') {
          if (!window.confirm('Clear ALL Drop 09 votes from D1? This cannot be undone.')) return;
          e.target.disabled = true;
          fetch('/api/admin/votes?all=1', {
            method: 'DELETE',
            credentials: 'same-origin',
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.ok) window.location.reload();
              else e.target.disabled = false;
            })
            .catch(function () { e.target.disabled = false; });
          return;
        }
        if (e.target && e.target.id === 'syncVotesBtn') {
          var sBtn = e.target;
          sBtn.disabled = true;
          sBtn.textContent = 'Syncing...';
          fetch('/api/admin/sync-votes', {
            method: 'POST',
            credentials: 'same-origin',
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              sBtn.textContent = (d && d.ok) ? ('Synced ' + d.synced + ' \u2713') : 'Sync failed';
              window.setTimeout(function () {
                sBtn.textContent = 'Sync Votes to Sheets';
                sBtn.disabled = false;
              }, 2500);
            })
            .catch(function () {
              sBtn.textContent = 'Sync error';
              sBtn.disabled = false;
            });
        }
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('crm-notes')) {
          e.preventDefault();
          saveCrmRow(e.target);
        }
      });
    })();
  </script>
</body>
</html>`;

  return htmlResponse(html, 200, extraHeaders);
}
