/* ==========================================================================
   GERGIN — Shared Multi-Page Interactive Script
   Works across: index.html (Home), crisp.html (Crisp PDP), bold.html (Bold PDP)
   ========================================================================== */

(() => {
  const FREE_SHIP_THRESHOLD = 999;
  const SHIPPING_FEE = 99;
  const STORAGE_KEY = 'gergin_bag_v1';

  const PRODUCT_META = {
    crisp: { name: 'GERGIN Crisp', thumb: 'assets/gergin-crisp-solo.webp', isBold: false },
    bold: { name: 'GERGIN Bold', thumb: 'assets/gergin-bold-solo.webp', isBold: true },
    duo: { name: 'Mixed 4-Pack (2 Crisp + 2 Bold)', thumb: 'assets/gergin-starter-4pack.webp', isBold: false },
  };

  const PRODUCT_PACK_MEDIA = {
    crisp: {
      single: {
        src: 'assets/gergin-crisp-solo.webp',
        thumb: 'assets/gergin-crisp-solo.webp',
        alt: 'GERGIN Crisp 500 ml gold-cap bottle beside chilled lemon ginger glass and rosemary',
        stageBadge: '500 ML · IN STOCK',
        cardTag: '500 ML · DAYTIME',
        pill: '',
        pos: 'center 22%',
        cardPos: 'center 42%',
        announce: 'Showing GERGIN Crisp single 500 ml bottle.',
      },
      four: {
        src: 'assets/gergin-crisp-4pack.webp',
        thumb: 'assets/gergin-crisp-4pack.webp',
        alt: 'GERGIN Crisp 4-Pack: four 500 ml gold-cap bottles with kraft four-bottle carrier, ginger and rosemary',
        stageBadge: '4-PACK · SAVE 12%',
        cardTag: '4-PACK · SAVE 12%',
        pill: '4×',
        pos: 'center 50%',
        cardPos: 'center 50%',
        announce: 'Showing GERGIN Crisp 4-Pack, four 500 ml bottles.',
      },
      case: {
        src: 'assets/gergin-crisp-case12.webp',
        thumb: 'assets/gergin-crisp-case12.webp',
        alt: 'GERGIN Crisp Case of 12: eleven gold-cap bottles inside an open kraft divider carton with one hero bottle in front',
        stageBadge: 'CASE 12 · SAVE 20%',
        cardTag: 'CASE 12 · SAVE 20%',
        pill: '12×',
        pos: 'center 50%',
        cardPos: 'center 50%',
        announce: 'Showing GERGIN Crisp Case of 12, twelve 500 ml bottles.',
      },
    },
    bold: {
      single: {
        src: 'assets/gergin-bold-solo.webp',
        thumb: 'assets/gergin-bold-solo.webp',
        alt: 'GERGIN Bold 500 ml gold-cap bottle beside crystal ice, orange peel, ginger and rosemary',
        stageBadge: '500 ML · IN STOCK',
        cardTag: '500 ML · EVENING',
        pill: '',
        pos: 'center 22%',
        cardPos: 'center 42%',
        announce: 'Showing GERGIN Bold single 500 ml bottle.',
      },
      four: {
        src: 'assets/gergin-bold-4pack.webp',
        thumb: 'assets/gergin-bold-4pack.webp',
        alt: 'GERGIN Bold 4-Pack: four 500 ml gold-cap bottles with kraft four-bottle carrier, orange peel and ginger',
        stageBadge: '4-PACK · SAVE 12%',
        cardTag: '4-PACK · SAVE 12%',
        pill: '4×',
        pos: 'center 50%',
        cardPos: 'center 50%',
        announce: 'Showing GERGIN Bold 4-Pack, four 500 ml bottles.',
      },
      case: {
        src: 'assets/gergin-bold-case12.webp',
        thumb: 'assets/gergin-bold-case12.webp',
        alt: 'GERGIN Bold Case of 12: eleven gold-cap bottles inside an open kraft divider carton with one hero bottle in front',
        stageBadge: 'CASE 12 · SAVE 20%',
        cardTag: 'CASE 12 · SAVE 20%',
        pill: '12×',
        pos: 'center 50%',
        cardPos: 'center 50%',
        announce: 'Showing GERGIN Bold Case of 12, twelve 500 ml bottles.',
      },
    },
    duo: {
      starter: {
        src: 'assets/gergin-starter-4pack.webp',
        thumb: 'assets/gergin-starter-4pack.webp',
        alt: 'Mixed 4-Pack: two Crisp and two Bold 500 ml gold-cap bottles beside a kraft carrier',
        stageBadge: 'MIXED 4-PACK · 15% OFF',
        cardTag: 'MIXED 4-PACK · 15% OFF',
        pill: '4×',
        pos: 'center 50%',
        cardPos: 'center 50%',
        announce: 'Showing Mixed 4-Pack.',
      },
    },
  };

  function resolveBagThumb(item) {
    const id = PRODUCT_PACK_MEDIA[item.id] ? item.id : 'crisp';
    const mediaMap = PRODUCT_PACK_MEDIA[id];
    if (id === 'duo') return mediaMap.starter.thumb;
    let pack = item.pack;
    if (!pack && typeof item.key === 'string') {
      if (item.key.includes('-four')) pack = 'four';
      else if (item.key.includes('-case')) pack = 'case';
      else pack = 'single';
    }
    return (mediaMap[pack] || mediaMap.single).thumb;
  }

  const PACK_COUNT = { single: 1, four: 4, case: 12 };
  const isHome = Boolean(document.querySelector('.hero'));
  let currentFreq = 'once';

  let bag = loadBag();

  function loadBag() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  }

  function saveBag() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bag));
    } catch {
      // ignore storage errors
    }
  }

  /* ---------- API & WhatsApp Helpers ---------- */
  async function postApi(url, payload, timeoutMs = 2500) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function getApi(url, timeoutMs = 2500) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller ? controller.signal : undefined,
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function openWhatsAppUrl(waUrl) {
    const win = window.open(waUrl, '_blank', 'noopener');
    if (!win) window.location.href = waUrl;
  }

  function extractMapsOrIgFromVenue(venue) {
    if (!venue) return '';
    const urlMatch = venue.match(/https?:\/\/\S+|(?:maps\.app\.goo\.gl|goo\.gl\/maps|instagram\.com)\/\S+/i);
    if (urlMatch) return urlMatch[0].slice(0, 300);
    const handleMatch = venue.match(/(?:^|\s)(@[a-zA-Z0-9._]{2,60})/);
    if (handleMatch) return handleMatch[1].slice(0, 300);
    return '';
  }

  function saveLocalEntry(storageKey, entry, maxItems = 25) {
    try {
      const prev = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const list = Array.isArray(prev) ? prev : [];
      list.unshift({ ...entry, savedAt: new Date().toISOString() });
      localStorage.setItem(storageKey, JSON.stringify(list.slice(0, maxItems)));
    } catch {
      // ignore storage errors
    }
  }

  /* ---------- Toast ---------- */
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  /* ---------- Sticky Header ---------- */
  const header = document.getElementById('siteHeader');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------- Mobile Menu ---------- */
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileNav = document.getElementById('mobileNav');
  if (mobileNav && !mobileNav.classList.contains('open')) mobileNav.inert = true;
  function toggleMobileMenu(force) {
    if (!mobileNav || !mobileMenuBtn) return;
    const open = typeof force === 'boolean' ? force : !mobileNav.classList.contains('open');
    mobileNav.classList.toggle('open', open);
    mobileNav.setAttribute('aria-hidden', String(!open));
    mobileNav.inert = !open;
    mobileMenuBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('mobile-menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }
  mobileMenuBtn?.addEventListener('click', () => toggleMobileMenu());
  mobileNav?.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => toggleMobileMenu(false))
  );

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const packLiveStatus = document.getElementById('packLiveStatus');
  const prefetchedSrcs = new Set();

  function prefetchUrls(urls) {
    urls.forEach((url) => {
      if (!url || prefetchedSrcs.has(url)) return;
      prefetchedSrcs.add(url);
      const im = new Image();
      im.decoding = 'async';
      im.src = url;
    });
  }

  function initImageSkeletons() {
    const frames = document.querySelectorAll([
      '.hero-media',
      '.product-stage',
      '.pdp-main-stage',
      '.pdp-thumb',
      '.rp-hero-photo',
      '.rp-vis-card',
      '.film-frame',
      '.cs-hero-lineup',
      '.cs-home-lineup',
      '.future-teaser-media',
      '.cs-spotlight-stage',
      '.cs-mockup-stage',
      '.journey-photo',
      '.about-hero-photo',
      '.map-visual-wrap',
      '.recipe-hero-media',
      '.cross-bottle-media',
    ].join(', '));

    frames.forEach((frame) => {
      const img = frame.querySelector('.swap-base, #pdpMainImg, img');
      if (!img) return;
      frame.classList.add('img-skeleton');
      if (img.complete && img.naturalWidth > 0) return;

      frame.classList.add('is-loading', 'animate-pulse');
      const done = () => {
        frame.classList.remove('is-loading', 'animate-pulse');
      };
      if (typeof img.decode === 'function') {
        img.decode().then(done).catch(() => {
          if (img.complete) done();
        });
      }
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
      setTimeout(done, 5000);
    });
  }
  initImageSkeletons();

  function swapStageImage(container, media, opts = {}) {
    if (!container || !media?.src) return;
    const baseImg =
      container.querySelector('.swap-base') ||
      container.querySelector('#pdpMainImg') ||
      container.querySelector('img');
    if (!baseImg) return;

    const targetPos = opts.pos || media.pos || 'center 50%';
    const token = (container.__swapToken || 0) + 1;
    container.__swapToken = token;

    // Remove any superseded incoming layers
    container.querySelectorAll('.swap-incoming').forEach((n) => n.remove());

    const sameSrc = baseImg.getAttribute('src') === media.src;
    if (sameSrc) {
      baseImg.style.objectPosition = targetPos;
      if (media.alt) baseImg.alt = media.alt;
      return;
    }

    if (prefersReduced || opts.instant) {
      baseImg.style.objectPosition = targetPos;
      baseImg.src = media.src;
      if (media.alt) baseImg.alt = media.alt;
      return;
    }

    const incoming = document.createElement('img');
    incoming.src = media.src;
    incoming.alt = media.alt || baseImg.alt || '';
    incoming.className = `${baseImg.className.replace(/\bswap-base\b/g, '').trim()} swap-layer swap-incoming`.trim();
    incoming.style.objectPosition = targetPos;
    incoming.setAttribute('aria-hidden', 'true');

    const commitToBase = () => {
      if (container.__swapToken !== token) return;
      baseImg.style.objectPosition = targetPos;
      baseImg.src = media.src;
      if (media.alt) baseImg.alt = media.alt;
      requestAnimationFrame(() => {
        if (container.__swapToken !== token) return;
        incoming.remove();
      });
    };

    const failFallback = () => {
      if (container.__swapToken !== token) return;
      container.classList.remove('is-loading', 'animate-pulse');
      incoming.remove();
      if (opts.fallback && opts.fallback.src && opts.fallback.src !== media.src) {
        baseImg.style.objectPosition = opts.fallback.pos || 'center 22%';
        baseImg.src = opts.fallback.src;
        if (opts.fallback.alt) baseImg.alt = opts.fallback.alt;
      }
    };

    incoming.addEventListener('error', failFallback, { once: true });
    if (!incoming.complete || incoming.naturalWidth === 0) {
      container.classList.add('img-skeleton', 'is-loading', 'animate-pulse');
    }
    const startReveal = () => {
      if (container.__swapToken !== token) return;
      container.classList.remove('is-loading', 'animate-pulse');
      container.appendChild(incoming);
      requestAnimationFrame(() => {
        if (container.__swapToken !== token) return;
        incoming.classList.add('is-ready');
        setTimeout(commitToBase, 300);
      });
    };

    if (typeof incoming.decode === 'function') {
      incoming.decode().then(startReveal).catch(() => {
        if (incoming.complete && incoming.naturalWidth > 0) startReveal();
        else {
          incoming.addEventListener('load', startReveal, { once: true });
        }
      });
    } else {
      incoming.addEventListener('load', startReveal, { once: true });
    }
  }

  /* ---------- Pack Size Selector (Unified Sync: Home Cards + PDP Proxy) ---------- */
  const formatPourCost = (productId, price, bottles) => {
    const isCrisp = productId === 'crisp';
    // Concentrate yields per 500ml bottle:
    // Crisp easy 1:2 -> ~1.5 L (7.5 × 200ml glasses)
    // Bold easy 1:1  -> ~1.0 L (5.0 × 200ml glasses)
    const glasses = bottles * (isCrisp ? 7.5 : 5);
    const perGlass = Math.round(price / glasses);
    const ratio = isCrisp ? '1:2' : '1:1';
    const yieldL = isCrisp ? (bottles * 1.5).toFixed(1).replace(/\.0$/, '') : String(bottles);
    return `≈ ₹${perGlass} / glass (${ratio} · makes ${yieldL} L)`;
  };

  const pdpMainStage = document.getElementById('pdpMainStage');
  const pdpMainImg = document.getElementById('pdpMainImg');
  const pdpStageBadge = document.querySelector('.pdp-stage-badge');
  const pdpProxy = document.querySelector('.product-card-proxy');
  const pdpPackSlotThumb = document.querySelector('.pdp-thumb[data-pack-slot="true"]') || document.querySelector('.pdp-thumb');
  const pdpAddBtn = document.getElementById('pdpAddBtn');

  function updatePdpPriceDisplay(cardEl) {
    const proxy = cardEl || pdpProxy;
    if (!proxy) return;
    const activePack = proxy.querySelector('.pack-opt.active');
    if (!activePack) return;
    const base = Number(activePack.dataset.price);
    const pack = activePack.dataset.pack;
    const bottles = PACK_COUNT[pack] || 1;
    const productId = proxy.dataset.product || 'crisp';
    const finalPrice = currentFreq === 'monthly' ? Math.round(base * 0.85) : base;
    const per = Math.round(finalPrice / bottles);
    const priceOut = proxy.querySelector('[data-price-out]');
    const noteOut = proxy.querySelector('[data-note-out]');
    const pourOut = proxy.querySelector('[data-pour-out]');
    const stickyPrice = document.getElementById('stickyAtcPrice');
    if (priceOut) priceOut.textContent = `₹${finalPrice.toLocaleString('en-IN')}`;
    if (noteOut) {
      noteOut.textContent =
        currentFreq === 'monthly'
          ? `₹${per} / bottle · Monthly Repeat (-15%)`
          : `₹${per} / bottle · Incl. all taxes`;
    }
    if (pourOut) pourOut.textContent = formatPourCost(productId, finalPrice, bottles);
    if (stickyPrice) stickyPrice.textContent = `₹${finalPrice.toLocaleString('en-IN')}`;
    // Also ensure initial PDP pack matches URL query param without flicker
    if (typeof pdpAddBtn !== 'undefined' && pdpAddBtn) {
      pdpAddBtn.dataset.finalPrice = String(finalPrice);
    }
  }

  function selectPack(card, packKey, { announce = true, instant = false } = {}) {
    if (!card) return;
    const productId = card.dataset.product || 'crisp';
    const opts = card.querySelectorAll('.pack-opt');
    const targetBtn = Array.from(opts).find((b) => b.dataset.pack === packKey) || opts[0];
    if (!targetBtn) return;

    opts.forEach((o) => {
      const isActive = o === targetBtn;
      o.classList.toggle('active', isActive);
      o.setAttribute('aria-pressed', String(isActive));
    });

    const isPdpCard = card.classList.contains('product-card-proxy');
    const pack = targetBtn.dataset.pack || 'single';
    const price = Number(targetBtn.dataset.price);
    const bottles = PACK_COUNT[pack] || 1;
    const mediaMap = PRODUCT_PACK_MEDIA[productId] || PRODUCT_PACK_MEDIA.crisp;
    const media = mediaMap[pack] || mediaMap.single;

    if (isPdpCard) {
      updatePdpPriceDisplay(card);
      // B1: Pin Slot #1 to the active pack photo & switch main stage
      if (pdpPackSlotThumb) {
        pdpPackSlotThumb.dataset.src = media.src;
        pdpPackSlotThumb.dataset.alt = media.alt;
        pdpPackSlotThumb.dataset.badge = media.stageBadge;
        pdpPackSlotThumb.dataset.pos = media.pos;
        if (media.pill) {
          pdpPackSlotThumb.setAttribute('data-pack-pill', media.pill);
        } else {
          pdpPackSlotThumb.removeAttribute('data-pack-pill');
        }
        const slotImg = pdpPackSlotThumb.querySelector('img');
        if (slotImg) {
          slotImg.src = media.thumb;
          slotImg.alt = media.alt;
          slotImg.style.objectPosition = media.pos;
        }
        document.querySelectorAll('.pdp-thumb').forEach((t) => t.classList.toggle('active', t === pdpPackSlotThumb));
      }
      if (pdpMainStage) {
        swapStageImage(pdpMainStage, media, { pos: media.pos, instant, fallback: mediaMap.single });
      }
      if (pdpStageBadge) pdpStageBadge.textContent = media.stageBadge;
    } else {
      const per = Math.round(price / bottles);
      const priceOut = card.querySelector('[data-price-out]');
      const noteOut = card.querySelector('[data-note-out]');
      const pourOut = card.querySelector('[data-pour-out]');
      if (priceOut) priceOut.textContent = `₹${price.toLocaleString('en-IN')}`;
      if (noteOut) noteOut.textContent = `₹${per} / bottle · Incl. taxes`;
      if (pourOut) pourOut.textContent = formatPourCost(productId, price, bottles);

      const mediaWrap = card.querySelector('.media-parallax-wrap') || card.querySelector('.clean-card-media');
      if (mediaWrap) {
        swapStageImage(mediaWrap, media, { pos: media.cardPos, instant, fallback: mediaMap.single });
      }
      const tagEl = card.querySelector('.clean-card-tag');
      if (tagEl && media.cardTag) tagEl.textContent = media.cardTag;

      // Carry selected pack to PDP URL so shoppers stay in sync
      const baseHref = productId === 'bold' ? 'bold.html' : 'crisp.html';
      const carriedHref = pack === 'single' ? baseHref : `${baseHref}?pack=${encodeURIComponent(pack)}`;
      card.querySelectorAll('.clean-card-media, .card-title-link, .card-details-link').forEach((a) => {
        a.setAttribute('href', carriedHref);
      });
    }

    if (announce && packLiveStatus && media.announce) {
      packLiveStatus.textContent = '';
      setTimeout(() => { packLiveStatus.textContent = media.announce; }, 30);
    }
  }

  const packCards = document.querySelectorAll('.product-card, .product-card-proxy');
  const prefetchPackMediaFor = (productId) => {
    const map = PRODUCT_PACK_MEDIA[productId];
    if (!map) return;
    prefetchUrls([map.four?.src, map.case?.src].filter(Boolean));
  };

  packCards.forEach((card) => {
    const productId = card.dataset.product || 'crisp';
    const selector = card.querySelector('.pack-selector');
    const opts = card.querySelectorAll('.pack-opt');
    opts.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
      btn.addEventListener('click', () => selectPack(card, btn.dataset.pack));
    });
    if (selector) {
      ['pointerenter', 'focusin', 'touchstart'].forEach((ev) =>
        selector.addEventListener(ev, () => prefetchPackMediaFor(productId), { once: true, passive: true })
      );
    }
  });

  // Idle background prefetch for pack photos (zero <head> preload bloat)
  const scheduleIdlePrefetch = () => {
    const ids = new Set(Array.from(packCards).map((c) => c.dataset.product).filter(Boolean));
    ids.forEach((id) => prefetchPackMediaFor(id));
  };
  if (packCards.length) {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(scheduleIdlePrefetch, { timeout: 2200 });
    } else {
      setTimeout(scheduleIdlePrefetch, 1500);
    }
  }

  // Carry over ?pack=four / ?pack=case when opening PDP from homepage cards
  if (pdpProxy) {
    const urlPack = new URLSearchParams(window.location.search).get('pack');
    if (urlPack && ['single', 'four', 'case'].includes(urlPack)) {
      selectPack(pdpProxy, urlPack, { announce: false, instant: true });
    }
  }

  /* ---------- Add to Bag ---------- */
  function addToBag(item, qtyToAdd = 1) {
    const existing = bag.find((x) => x.key === item.key);
    if (existing) {
      existing.qty += qtyToAdd;
    } else {
      bag.push({ ...item, qty: qtyToAdd });
    }
    saveBag();
    renderBag();
    showToast(`Added ${qtyToAdd}× ${item.name} (${item.label}) to bag`);
    openBag();
  }

  document.querySelectorAll('.add-to-bag-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const card = btn.closest('.product-card');
      const activePack = card?.querySelector('.pack-opt.active');
      if (!activePack) return;
      const pack = activePack.dataset.pack || 'single';
      addToBag({
        key: `${id}-${pack}`,
        id,
        pack,
        name: PRODUCT_META[id].name,
        label: activePack.dataset.label,
        price: Number(activePack.dataset.price),
      });
    });
  });

  document.querySelectorAll('.add-bundle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      addToBag({
        key: 'duo-starter',
        id: 'duo',
        pack: 'starter',
        name: 'Mixed 4-Pack',
        label: '2 Crisp + 2 Bold (500 ml)',
        price: Number(btn.dataset.price),
      });
    });
  });

  /* ---------- PDP Gallery, Qty Stepper & Direct Add ---------- */
  document.querySelectorAll('.pdp-thumb').forEach((thumb) => {
    thumb.addEventListener('click', () => {
      document.querySelectorAll('.pdp-thumb').forEach((t) => t.classList.remove('active'));
      thumb.classList.add('active');
      if (pdpMainStage && thumb.dataset.src) {
        swapStageImage(
          pdpMainStage,
          { src: thumb.dataset.src, alt: thumb.dataset.alt || '', pos: thumb.dataset.pos || 'center 42%' },
          { pos: thumb.dataset.pos || 'center 42%' }
        );
        if (pdpStageBadge && thumb.dataset.badge) pdpStageBadge.textContent = thumb.dataset.badge;
      }
    });
  });

  let pdpQty = 1;
  const pdpQtyVal = document.getElementById('pdpQtyVal');
  document.getElementById('pdpQtyDec')?.addEventListener('click', () => {
    pdpQty = Math.max(1, pdpQty - 1);
    if (pdpQtyVal) pdpQtyVal.textContent = String(pdpQty);
  });
  document.getElementById('pdpQtyInc')?.addEventListener('click', () => {
    pdpQty = Math.min(20, pdpQty + 1);
    if (pdpQtyVal) pdpQtyVal.textContent = String(pdpQty);
  });

  pdpAddBtn?.addEventListener('click', () => {
    const id = pdpAddBtn.dataset.id;
    const proxy = pdpAddBtn.closest('.product-card-proxy');
    const activePack = proxy?.querySelector('.pack-opt.active');
    if (!activePack) return;
    const base = Number(activePack.dataset.price);
    const isMonthly = currentFreq === 'monthly';
    const finalPrice = isMonthly ? Math.round(base * 0.85) : base;
    const pack = activePack.dataset.pack || 'single';
    addToBag(
      {
        key: isMonthly ? `${id}-${pack}-monthly` : `${id}-${pack}`,
        id,
        pack,
        name: PRODUCT_META[id].name,
        label: isMonthly ? `${activePack.dataset.label} · Monthly (-15%)` : activePack.dataset.label,
        price: finalPrice,
      },
      pdpQty
    );
  });

  const pdpWaBtn = document.getElementById('pdpWaBtn');
  pdpWaBtn?.addEventListener('click', async () => {
    if (pdpWaBtn.dataset.submitting === '1') return;
    pdpWaBtn.dataset.submitting = '1';
    pdpWaBtn.disabled = true;
    try {
      const proxy = pdpWaBtn.closest('.product-card-proxy');
      const activePack = proxy?.querySelector('.pack-opt.active');
      const name = pdpWaBtn.dataset.name || 'GERGIN';
      const productId = proxy?.dataset.product || (name.toLowerCase().includes('bold') ? 'bold' : 'crisp');
      const pack = activePack?.dataset.pack || 'single';
      const isMonthly = currentFreq === 'monthly';
      const label = isMonthly
        ? `${activePack?.dataset.label || 'Single (500 ml)'} · Monthly Repeat (-15%)`
        : activePack?.dataset.label || 'Single (500 ml)';
      const base = Number(activePack?.dataset.price || 300);
      const unitPrice = isMonthly ? Math.round(base * 0.85) : base;
      const subtotal = unitPrice * pdpQty;
      const shipping = subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
      const total = subtotal + shipping;
      const shipText = shipping === 0 ? 'FREE shipping' : `₹${shipping} shipping`;

      const res = await postApi(
        '/api/order',
        {
          items: [{ id: productId, pack, name, label, price: unitPrice, qty: pdpQty }],
          subtotal,
          shipping,
          total,
          website: '',
        },
        1500
      );

      const refLine = res?.ok && res?.ref_code ? `\nRef: ${res.ref_code}` : '';
      const text = `Hi GERGIN! I'd like to order ${pdpQty}× ${name} (${label}) — ₹${subtotal.toLocaleString('en-IN')} + ${shipText} = ₹${total.toLocaleString('en-IN')}.${refLine}`;
      openWhatsAppUrl(`https://wa.me/919412047564?text=${encodeURIComponent(text)}`);
      showToast('Opening WhatsApp quick order...');
    } finally {
      delete pdpWaBtn.dataset.submitting;
      pdpWaBtn.disabled = false;
    }
  });

  /* ---------- Bag Drawer UI ---------- */
  const bagDrawer = document.getElementById('bagDrawer');
  const bagBackdrop = document.getElementById('bagBackdrop');
  const bagItemsEl = document.getElementById('bagItems');
  const bagFooter = document.getElementById('bagFooter');
  const bagCount = document.getElementById('bagCount');
  const bagSubtitle = document.getElementById('bagSubtitle');
  const bagSubtotal = document.getElementById('bagSubtotal');
  const bagShipping = document.getElementById('bagShipping');
  const bagTotal = document.getElementById('bagTotal');
  const shippingText = document.getElementById('shippingText');
  const shippingFill = document.getElementById('shippingFill');

  let lastFocusedEl = null;
  function openBag() {
    if (!bagDrawer || !bagBackdrop) return;
    lastFocusedEl = document.activeElement;
    bagDrawer.classList.add('open');
    bagBackdrop.classList.add('open');
    bagDrawer.setAttribute('aria-hidden', 'false');
    bagBackdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => document.getElementById('closeBagBtn')?.focus(), 40);
  }

  function closeBag() {
    if (!bagDrawer || !bagBackdrop) return;
    bagDrawer.classList.remove('open');
    bagBackdrop.classList.remove('open');
    bagDrawer.setAttribute('aria-hidden', 'true');
    bagBackdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      const prev = lastFocusedEl;
      lastFocusedEl = null;
      setTimeout(() => prev.focus(), 30);
    }
  }

  document.getElementById('openBagBtn')?.addEventListener('click', openBag);
  document.getElementById('closeBagBtn')?.addEventListener('click', closeBag);
  bagBackdrop?.addEventListener('click', closeBag);

  function renderBag() {
    if (!bagItemsEl || !bagCount) return;
    const totalQty = bag.reduce((s, x) => s + x.qty, 0);
    const subtotal = bag.reduce((s, x) => s + x.price * x.qty, 0);
    bagCount.textContent = String(totalQty);
    if (bagSubtitle) bagSubtitle.textContent = `${totalQty} ${totalQty === 1 ? 'item' : 'items'}`;

    const pct = Math.min(100, (subtotal / FREE_SHIP_THRESHOLD) * 100);
    if (shippingFill) shippingFill.style.width = `${pct}%`;
    if (shippingText) {
      if (subtotal >= FREE_SHIP_THRESHOLD) {
        shippingText.innerHTML = 'You have unlocked <strong>free cold-chain shipping.</strong>';
      } else {
        const rem = FREE_SHIP_THRESHOLD - subtotal;
        shippingText.innerHTML = `Add <strong>₹${rem.toLocaleString('en-IN')}</strong> more for free cold-chain shipping.`;
      }
    }

    if (bag.length === 0) {
      const href = isHome ? '#drinks' : 'index.html#drinks';
      bagItemsEl.innerHTML = `
        <div class="bag-empty">
          <p>Nothing in here yet.</p>
          <span>Start with Crisp, Bold, or the Mixed 4-Pack.</span>
          <a href="${href}" class="pill-btn pill-btn-dark" id="emptyShopDyn">Shop 500ml Drops</a>
        </div>`;
      document.getElementById('emptyShopDyn')?.addEventListener('click', closeBag);
      if (bagFooter) bagFooter.hidden = true;
      return;
    }

    if (bagFooter) bagFooter.hidden = false;
    bagItemsEl.innerHTML = bag
      .map((item) => {
        const meta = PRODUCT_META[item.id] || PRODUCT_META.crisp;
        const thumbSrc = resolveBagThumb(item);
        return `
          <div class="bag-item">
            <div class="bag-item-thumb ${meta.isBold ? 'thumb-bold' : ''}">
              <img src="${thumbSrc}" alt="${item.name} — ${item.label}" />
            </div>
            <div class="bag-item-info">
              <strong>${item.name}</strong>
              <span>${item.label}</span>
            </div>
            <div class="bag-item-controls">
              <strong>₹${(item.price * item.qty).toLocaleString('en-IN')}</strong>
              <div class="qty-box">
                <button type="button" data-dec="${item.key}" aria-label="Decrease quantity">−</button>
                <span>${item.qty}</span>
                <button type="button" data-inc="${item.key}" aria-label="Increase quantity">+</button>
              </div>
            </div>
          </div>`;
      })
      .join('');

    bagItemsEl.querySelectorAll('[data-inc]').forEach((b) =>
      b.addEventListener('click', () => {
        const entry = bag.find((x) => x.key === b.dataset.inc);
        if (entry) { entry.qty += 1; saveBag(); renderBag(); }
      })
    );
    bagItemsEl.querySelectorAll('[data-dec]').forEach((b) =>
      b.addEventListener('click', () => {
        const idx = bag.findIndex((x) => x.key === b.dataset.dec);
        if (idx >= 0) {
          bag[idx].qty -= 1;
          if (bag[idx].qty <= 0) bag.splice(idx, 1);
          saveBag();
          renderBag();
        }
      })
    );

    const shipping = subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
    if (bagSubtotal) bagSubtotal.textContent = `₹${subtotal.toLocaleString('en-IN')}`;
    if (bagShipping) bagShipping.textContent = shipping === 0 ? 'FREE' : `₹${shipping}`;
    if (bagTotal) bagTotal.textContent = `₹${(subtotal + shipping).toLocaleString('en-IN')}`;
  }
  renderBag();

  const waCheckoutBtn = document.getElementById('whatsappCheckoutBtn');
  waCheckoutBtn?.addEventListener('click', async () => {
    if (!bag.length || waCheckoutBtn.dataset.submitting === '1') return;
    waCheckoutBtn.dataset.submitting = '1';
    waCheckoutBtn.disabled = true;
    try {
      const lines = bag.map((x) => `• ${x.qty}× ${x.name} (${x.label}) — ₹${x.price * x.qty}`);
      const items = bag.map((x) => ({
        id: x.id || 'crisp',
        pack: x.pack || 'single',
        name: x.name,
        label: x.label || '',
        price: Number(x.price),
        qty: Number(x.qty),
      }));
      const subtotal = bag.reduce((s, x) => s + x.price * x.qty, 0);
      const shipping = subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
      const total = subtotal + shipping;

      const res = await postApi('/api/order', { items, subtotal, shipping, total, website: '' }, 1500);
      const refLine = res?.ok && res?.ref_code ? `\nRef: ${res.ref_code}` : '';
      const text = `Hi GERGIN! I'd like to order:\n${lines.join('\n')}\nTotal: ₹${total} (incl. ${shipping === 0 ? 'free shipping' : `₹${shipping} shipping`}).${refLine}`;
      openWhatsAppUrl(`https://wa.me/919412047564?text=${encodeURIComponent(text)}`);
      showToast('Opening WhatsApp order summary...');
    } finally {
      delete waCheckoutBtn.dataset.submitting;
      waCheckoutBtn.disabled = false;
    }
  });

  /* ---------- Nutrition Facts Serving Toggle (All Pages) ---------- */
  const NUTR = {
    '100': { head: 'per 100 ml', energy: '34.5 Kcal', protein: '0.03 g', fat: '0 g (<0.1 g)', carb: '8.6 g', sugar: '8.5 g' },
    '500': { head: 'per 500 ml bottle', energy: '172.5 Kcal', protein: '0.15 g', fat: '0 g (<0.5 g)', carb: '43.0 g', sugar: '42.5 g' },
  };
  const nutrHead = document.getElementById('nutrColHead');
  document.querySelectorAll('.nutr-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nutr-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const d = NUTR[btn.dataset.serving];
      if (nutrHead) nutrHead.textContent = d.head;
      Object.entries(d).forEach(([k, v]) => {
        if (k === 'head') return;
        const cell = document.querySelector(`[data-val="${k}"]`);
        if (cell) cell.textContent = v;
      });
    });
  });

  /* ---------- Pour Rituals Tabs (Homepage) ---------- */
  const ritualImgEl = document.getElementById('ritualImg');
  const ritualVisualEl = document.getElementById('ritualVisual');
  const ritualShopBtn = document.getElementById('ritualShopBtn');
  if (ritualImgEl && ritualVisualEl) {
    const RITUALS = {
      straight: {
        best: 'BEST WITH: CRISP (1:2)',
        img: 'assets/gergin-crisp-pour-angle.webp',
        alt: 'Hand pouring GERGIN Crisp 500 ml bottle diagonally over ice and lemon wheel beside the open gold lug cap',
        href: 'crisp.html',
        time: '⏱ 15 SECONDS',
        temp: '❄ 1:2 WITH COLD WATER/SODA',
        title: 'The everyday 1:2 Crisp glass.',
        desc: 'One 500 ml bottle stretches to about 1.5 L. Give it a quick shake and mix 1 part Crisp with 2 parts cold water or soda over ice.',
        ing: ['60 ml GERGIN Crisp concentrate', '120 ml cold water or sparkling soda (1:2)', 'Fresh lime wheel & slapped rosemary'],
        cta: 'Shop GERGIN Crisp',
      },
      shot: {
        best: 'BEST WITH: BOLD (NEAT POUR)',
        img: 'assets/gergin-bold-shot.webp',
        alt: 'GERGIN Bold 500 ml gold-cap bottle beside a neat 30 to 45 ml ginger concentrate pour, nimbu wedge and flaky sea salt',
        href: 'bold.html',
        time: '⏱ 5 SECONDS',
        temp: '☀ 7 AM RITUAL',
        title: 'A slow 30–45 ml neat pour.',
        desc: 'Pour a small chilled measure of Bold with a squeeze of nimbu, or add equal warm water (1:1) to soften the ginger heat.',
        ing: ['30–45 ml chilled GERGIN Bold (concentrate)', 'Quick squeeze of fresh pahadi nimbu', 'Pinch of sea salt or splash of warm water'],
        cta: 'Shop GERGIN Bold',
      },
      highball: {
        best: 'BEST WITH: BOLD (1:1)',
        img: 'assets/gergin-bold-flatlay.webp',
        alt: 'Top-down flat-lay of GERGIN Bold 500 ml bottle beside a rocks glass with amber ginger drink, clear ice, orange twist and rosemary',
        href: 'bold.html',
        time: '⏱ 30 SECONDS',
        temp: '☾ EVENING SERVE',
        title: 'A proper ginger highball.',
        desc: 'Mix Bold 1:1 with cold soda for a sharp non-alcoholic glass (180 ml), or add 45 ml gin, vodka, whiskey, or dark rum.',
        ing: ['90 ml GERGIN Bold + 90 ml cold soda (1:1)', 'Optional: 45 ml gin, vodka, whiskey, or dark rum', 'Tall glass packed with ice & orange peel'],
        cta: 'Shop GERGIN Bold',
      },
      spritz: {
        best: 'BEST WITH: CRISP (1:2)',
        img: 'assets/gergin-crisp-spritz.webp',
        alt: 'Overhead sunlit shot of a sparkling GERGIN Crisp rosemary ginger spritz casting golden liquid caustics beside the angled 500 ml bottle',
        href: 'recipes.html',
        time: '⏱ 20 SECONDS',
        temp: '✦ SUNDAY BRUNCH',
        title: 'Rosemary & ginger spritz.',
        desc: 'Light, fizzy, and built on real ginger rather than soda-fountain sweetness. Add extra soda or ice until it tastes right to you.',
        ing: ['60 ml GERGIN Crisp concentrate', '120 ml chilled soda or tonic water (1:2)', 'Thin ginger ribbon, lime wheel & rosemary'],
        cta: 'See All 10 Recipes',
      },
    };
    let activeRitualHref = 'crisp.html';
    document.querySelectorAll('.ritual-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.ritual-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        const r = RITUALS[tab.dataset.ritual];
        activeRitualHref = r.href;
        document.getElementById('ritualBestFor').textContent = r.best;
        document.getElementById('ritualTime').textContent = r.time;
        document.getElementById('ritualTemp').textContent = r.temp;
        document.getElementById('ritualTitle').textContent = r.title;
        document.getElementById('ritualDesc').textContent = r.desc;
        document.getElementById('ritualIngredients').innerHTML = r.ing
          .map((line, i) => `<li><span>${i + 1}</span> ${line}</li>`)
          .join('');
        ritualShopBtn?.querySelector('span')?.replaceChildren(document.createTextNode(r.cta));
        ritualImgEl.src = r.img;
        if (r.alt) ritualImgEl.alt = r.alt;
      });
    });
    ritualShopBtn?.addEventListener('click', () => {
      window.location.href = activeRitualHref;
    });
  }

  /* ---------- FAQ Accordion ---------- */
  const accItems = document.querySelectorAll('.acc-item');
  function syncAccHeight(item) {
    const panel = item.querySelector('.acc-panel');
    if (panel) panel.style.maxHeight = item.classList.contains('open') ? `${panel.scrollHeight}px` : '0px';
  }
  accItems.forEach((item) => {
    syncAccHeight(item);
    item.querySelector('.acc-trigger')?.addEventListener('click', () => {
      const wasOpen = item.classList.contains('open');
      accItems.forEach((other) => {
        other.classList.remove('open');
        other.querySelector('.acc-trigger')?.setAttribute('aria-expanded', 'false');
        syncAccHeight(other);
      });
      if (!wasOpen) {
        item.classList.add('open');
        item.querySelector('.acc-trigger')?.setAttribute('aria-expanded', 'true');
        syncAccHeight(item);
      }
    });
  });
  window.addEventListener('resize', () => accItems.forEach(syncAccHeight));

  /* ---------- Wholesale Qualification Modal & Inline Form ---------- */
  const wsModal = document.getElementById('wholesaleModal');
  const wsInlineForm = document.getElementById('wholesaleInlineForm');
  const WS_INTENT_MAP = {
    tasting: 'Book a Tasting (1 Crisp + 1 Bold, 500 ml each)',
    starter: 'Request a Starter Kit (Available on request)',
    standing: 'Monthly Standing-Order Restock (35-bottle box)',
    menu: 'Menu Placement Kit + Bulk Order',
  };

  const applyWsIntent = (form, intentKey) => {
    if (!form || !intentKey) return;
    const resolved = WS_INTENT_MAP[intentKey] || intentKey;
    const intentSelect = form.querySelector('[data-ws-field="intent"]');
    if (intentSelect) {
      const match = Array.from(intentSelect.options).find((o) => o.value === resolved);
      if (match) intentSelect.value = resolved;
    }
    const menuKitBox = form.querySelector('[data-ws-field="menuKit"]');
    if (menuKitBox && (intentKey === 'menu' || resolved.includes('Menu Placement Kit'))) {
      menuKitBox.checked = true;
    }
  };

  const openWS = (intentKey) => {
    toggleMobileMenu(false);
    const modalForm = wsModal?.querySelector('.ws-qual-form');
    if (intentKey && modalForm) applyWsIntent(modalForm, intentKey);
    wsModal?.classList.add('open');
    wsModal?.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      modalForm?.querySelector('[data-ws-field="name"]')?.focus();
    }, 60);
  };

  const closeWS = () => {
    wsModal?.classList.remove('open');
    wsModal?.setAttribute('aria-hidden', 'true');
    if (!bagDrawer?.classList.contains('open')) {
      document.body.style.overflow = '';
    }
  };

  ['openWholesaleBtn', 'footerWholesaleBtn', 'mobileWholesaleBtn', 'aboutTradeBtn'].forEach((id) => {
    const el = document.getElementById(id);
    el?.addEventListener('click', () => openWS(el.dataset.wsIntent));
  });

  document.querySelectorAll('[data-ws-intent]').forEach((trigger) => {
    if (['openWholesaleBtn', 'footerWholesaleBtn', 'mobileWholesaleBtn', 'aboutTradeBtn'].includes(trigger.id)) return;
    trigger.addEventListener('click', () => {
      const intentKey = trigger.dataset.wsIntent;
      if (wsInlineForm && trigger.dataset.wsModal !== 'true') {
        applyWsIntent(wsInlineForm, intentKey);
        wsInlineForm.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
        setTimeout(() => {
          wsInlineForm.querySelector('[data-ws-field="name"]')?.focus({ preventScroll: true });
        }, prefersReduced ? 0 : 280);
      } else {
        openWS(intentKey);
      }
    });
  });

  document.getElementById('closeWholesaleBtn')?.addEventListener('click', closeWS);
  wsModal?.addEventListener('click', (e) => {
    if (e.target === wsModal) closeWS();
  });

  document.querySelectorAll('.ws-qual-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (form.dataset.submitting === '1') return;
      const submitBtn = form.querySelector('button[type="submit"]');
      form.dataset.submitting = '1';
      if (submitBtn) submitBtn.disabled = true;
      try {
        const intent = (form.querySelector('[data-ws-field="intent"]')?.value || '').trim();
        const name = (form.querySelector('[data-ws-field="name"]')?.value || '').trim();
        const venue = (form.querySelector('[data-ws-field="venue"]')?.value || '').trim();
        const venueType = (form.querySelector('[data-ws-field="venueType"]')?.value || '').trim();
        const city = (form.querySelector('[data-ws-field="city"]')?.value || '').trim();
        const volume = (form.querySelector('[data-ws-field="volume"]')?.value || '').trim();
        const menuKit = Boolean(form.querySelector('[data-ws-field="menuKit"]')?.checked);
        const website = (form.querySelector('input[name="website"]')?.value || '').trim();
        const maps_ig = extractMapsOrIgFromVenue(venue);
        const action = menuKit
          ? `${intent || 'HORECA Trade Inquiry'} + Menu Placement Kit`
          : intent || 'HORECA Trade Inquiry';

        await postApi(
          '/api/horeca',
          {
            name_role: name,
            venue,
            maps_ig,
            venue_type: venueType,
            city,
            volume,
            action,
            website,
          },
          1500
        );

        const msg = [
          'Hi GERGIN Trade Team!',
          `Request: ${intent || 'HORECA Trade Inquiry'}`,
          `Name & Role: ${name}`,
          `Venue & Link: ${venue}`,
          `Venue Type: ${venueType}`,
          `City: ${city}`,
          `Est. Monthly Volume: ${volume}`,
          `Menu Placement Kit: ${menuKit ? 'Yes' : 'No'}`,
        ].join('\n');
        openWhatsAppUrl(`https://wa.me/919412047564?text=${encodeURIComponent(msg)}`);
        if (form.closest('#wholesaleModal')) closeWS();
        form.reset();
        showToast('Opening WhatsApp to send your trade request...');
      } finally {
        delete form.dataset.submitting;
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });

  /* ---------- Newsletter & Flavour Suggestion Forms (D1 API + Offline Fallback) ---------- */
  const refillForm = document.getElementById('refillForm');
  refillForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (refillForm.dataset.submitting === '1') return;
    const submitBtn = refillForm.querySelector('button[type="submit"]');
    refillForm.dataset.submitting = '1';
    if (submitBtn) submitBtn.disabled = true;
    try {
      const email = (document.getElementById('refillEmail')?.value || '').trim();
      const website = (refillForm.querySelector('input[name="website"]')?.value || '').trim();
      await postApi('/api/waitlist', { email, source: 'refill_club', website });
      if (!website && email) {
        saveLocalEntry('gergin_waitlist_v1', { email, source: 'refill_club' });
      }
      refillForm.reset();
      showToast('Saved ✓');
    } finally {
      delete refillForm.dataset.submitting;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  const suggestForm = document.getElementById('suggestFlavourForm');
  suggestForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (suggestForm.dataset.submitting === '1') return;
    const submitBtn = suggestForm.querySelector('button[type="submit"]');
    suggestForm.dataset.submitting = '1';
    if (submitBtn) submitBtn.disabled = true;
    try {
      const idea = (document.getElementById('flavourIdea')?.value || '').trim();
      const email = (document.getElementById('flavourEmail')?.value || '').trim();
      const website = (suggestForm.querySelector('input[name="website"]')?.value || '').trim();
      const res = await postApi('/api/suggest', { idea, email, website });
      if (res?.ok && !res.ignored && email) {
        postApi('/api/waitlist', { email, source: 'drop09_pitch', website });
      }
      if (!website && idea && email) {
        saveLocalEntry('gergin_suggestions_v1', { idea, email });
      }
      suggestForm.reset();
      showToast('Saved ✓');
    } finally {
      delete suggestForm.dataset.submitting;
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  /* ---------- Escape key ---------- */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeBag();
      closeWS();
      closeQuiz();
      toggleMobileMenu(false);
    }
  });

  /* ---------- Top Scroll Progress Bar ---------- */
  const scrollProg = document.getElementById('scrollProgress');
  if (scrollProg) {
    const updateProg = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      scrollProg.style.width = `${pct}%`;
    };
    window.addEventListener('scroll', updateProg, { passive: true });
    updateProg();
  }

  /* ---------- PDP Subscription Frequency (One-time vs Monthly Refill -15%) ---------- */
  const freqBtns = document.querySelectorAll('.freq-opt');
  if (freqBtns.length && pdpProxy) {
    freqBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        freqBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentFreq = btn.dataset.freq;
        updatePdpPriceDisplay(pdpProxy);
      });
    });
    updatePdpPriceDisplay(pdpProxy);
  }

  /* ---------- Sticky Mobile ATC Bar ---------- */
  const stickyAtc = document.getElementById('stickyMobileAtc');
  const pdpBuyCol = document.querySelector('.pdp-buy-col');
  if (stickyAtc && pdpBuyCol) {
    const syncSticky = () => {
      const rect = pdpBuyCol.getBoundingClientRect();
      stickyAtc.classList.toggle('visible', rect.bottom < 120);
    };
    window.addEventListener('scroll', syncSticky, { passive: true });
    document.getElementById('stickyAtcBtn')?.addEventListener('click', () => pdpAddBtn?.click());
  }

  /* ---------- Cold-Chain Pincode Delivery Checker ---------- */
  const pincodeForm = document.getElementById('pincodeForm');
  const pincodeInput = document.getElementById('pincodeInput');
  const pincodeResult = document.getElementById('pincodeResult');
  pincodeForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const pin = (pincodeInput?.value || '').trim();
    const pinNum = Number(pin);
    if (!/^[1-8][0-9]{5}$/.test(pin) || /^(\d)\1{5}$/.test(pin) || pinNum < 110000 || pinNum > 855999) {
      pincodeResult.className = 'pincode-result err';
      pincodeResult.textContent = 'Enter a valid Indian pincode (110000–855999, e.g., 248001).';
      return;
    }
    const prefix3 = pin.slice(0, 3);
    const prefix2 = pin.slice(0, 2);
    let eta = 'Estimated 4–6 business days (confirm exact ETA on WhatsApp).';
    if (['248', '249', '263', '244'].includes(prefix3)) {
      eta = 'Estimated 1–2 business days · Dehradun / Uttarakhand dispatch.';
    } else if (['11', '12', '20', '14', '16', '30'].includes(prefix2)) {
      eta = 'Estimated 2–3 business days · North India zone.';
    } else if (['40', '41', '50', '56', '60', '70'].includes(prefix2)) {
      eta = 'Estimated 3–4 business days · Metro zone.';
    }
    pincodeResult.className = 'pincode-result ok';
    pincodeResult.textContent = `Est. transit for ${pin}: ${eta} Free shipping over ₹999.`;
  });

  /* ---------- 30-Second "Find Your Burn" Quiz ---------- */
  const quizModal = document.getElementById('quizModal');
  const quizBody = document.getElementById('quizBody');
  let quizAnswers = [];
  const QUIZ_STEPS = [
    {
      label: 'Question 1 of 3',
      q: 'When do you reach for a cold glass?',
      opts: [
        { text: 'Daytime & work hours', sub: 'Afternoon break, desk hours, light lift', score: 'crisp' },
        { text: 'Evenings & nights out', sub: 'Dinners, house parties, big ice', score: 'bold' },
        { text: 'Honestly, both', sub: 'One for the afternoon, one for night', score: 'duo' },
      ],
    },
    {
      label: 'Question 2 of 3',
      q: 'How bold do you like your ginger?',
      opts: [
        { text: 'Bright & lighter', sub: 'Clean sip, fresh rosemary aroma', score: 'crisp' },
        { text: 'Deep & fiery', sub: 'Warm spice that stays on the palate', score: 'bold' },
        { text: 'Compare side by side', sub: 'Try both at home', score: 'duo' },
      ],
    },
    {
      label: 'Question 3 of 3',
      q: 'How do you usually pour?',
      opts: [
        { text: 'Lightly mixed with cold water or soda', sub: 'Easy 1:2 ratio for Crisp refreshment', score: 'crisp' },
        { text: 'Bold 1:1 over big ice or with a spirit', sub: 'Stands up to soda, citrus, or evenings', score: 'bold' },
      ],
    },
  ];

  function renderQuizStep(idx) {
    if (!quizBody) return;
    if (idx >= QUIZ_STEPS.length) {
      const counts = { crisp: 0, bold: 0, duo: 0 };
      quizAnswers.forEach((a) => { counts[a] = (counts[a] || 0) + 1; });
      const pick =
        counts.duo >= 2 || counts.crisp === counts.bold
          ? { id: 'duo', title: 'Mixed 4-Pack', sub: '2× Crisp + 2× Bold · Best of both bottles', price: 1020, img: 'assets/gergin-starter-4pack.webp', href: 'index.html#drinks', label: '2 Crisp + 2 Bold (500 ml)' }
          : counts.bold > counts.crisp
          ? { id: 'bold', title: 'GERGIN Bold', sub: 'Bolder ginger heat for big ice and late evenings.', price: 300, img: 'assets/gergin-bold-solo.webp', href: 'bold.html', label: 'Single (500 ml)' }
          : { id: 'crisp', title: 'GERGIN Crisp', sub: 'Lighter ginger with Chakrata rosemary for daytime pours.', price: 300, img: 'assets/gergin-crisp-solo.webp', href: 'crisp.html', label: 'Single (500 ml)' };

      quizBody.innerHTML = `
        <span class="quiz-step-label">Your Match</span>
        <h3>We recommend <em>${pick.title}</em></h3>
        <div class="quiz-result-box">
          <img src="${pick.img}" alt="${pick.title}" />
          <p>${pick.sub}</p>
          <strong>₹${pick.price}</strong>
          <button class="pill-btn pill-btn-dark full-width" id="quizAddBtn"><span>Add ${pick.title} to Bag</span><span class="pill-arrow">+</span></button>
          <a href="${pick.href}" class="card-details-link">View details ↗</a>
        </div>`;
      document.getElementById('quizAddBtn')?.addEventListener('click', () => {
        closeQuiz();
        addToBag({
          key: `${pick.id}-quiz`,
          id: pick.id,
          pack: pick.id === 'duo' ? 'starter' : 'single',
          name: pick.title,
          label: pick.label,
          price: pick.price,
        });
      });
      return;
    }
    const step = QUIZ_STEPS[idx];
    quizBody.innerHTML = `
      <span class="quiz-step-label">${step.label}</span>
      <h3>${step.q}</h3>
      <div class="quiz-opts">
        ${step.opts.map((o) => `<button type="button" class="quiz-opt" data-score="${o.score}">${o.text}<small>${o.sub}</small></button>`).join('')}
      </div>`;
    quizBody.querySelectorAll('.quiz-opt').forEach((btn) =>
      btn.addEventListener('click', () => {
        quizAnswers.push(btn.dataset.score);
        renderQuizStep(idx + 1);
      })
    );
  }

  const openQuiz = () => {
    quizAnswers = [];
    renderQuizStep(0);
    quizModal?.classList.add('open');
    quizModal?.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  };
  const closeQuiz = () => {
    quizModal?.classList.remove('open');
    quizModal?.setAttribute('aria-hidden', 'true');
    if (!bagDrawer?.classList.contains('open') && !wsModal?.classList.contains('open')) {
      document.body.style.overflow = '';
    }
  };
  document.getElementById('openQuizBtn')?.addEventListener('click', openQuiz);
  document.getElementById('closeQuizBtn')?.addEventListener('click', closeQuiz);
  quizModal?.addEventListener('click', (e) => {
    if (e.target === quizModal) closeQuiz();
  });

  /* ---------- Interactive Flavour Voting (coming-soon.html) ---------- */
  const VOTE_KEY = 'gergin_votes_v1';
  const voteButtons = document.querySelectorAll('.vote-btn');
  if (voteButtons.length) {
    let localVotes = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(VOTE_KEY) || '{}');
      localVotes = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      localVotes = {};
    }

    let onlineVotesHydrated = false;
    let serverCounts = {};
    let serverVoted = new Set();

    const saveLocalVotes = () => {
      try {
        localStorage.setItem(VOTE_KEY, JSON.stringify(localVotes));
      } catch {
        // ignore
      }
    };

    const paintAllVotes = () => {
      voteButtons.forEach((btn) => {
        const id = btn.dataset.vote;
        const baseCount = Number(btn.dataset.base || 0);
        const countEl = btn.querySelector('[data-count]');
        const labelEl = btn.querySelector('[data-label]');
        const isVoted = onlineVotesHydrated ? serverVoted.has(id) : Boolean(localVotes[id]);
        const count = onlineVotesHydrated
          ? baseCount + Number(serverCounts[id] ?? 0)
          : baseCount + (isVoted ? 1 : 0);
        btn.classList.toggle('voted', isVoted);
        if (countEl) countEl.textContent = String(count);
        if (labelEl) labelEl.textContent = isVoted ? 'Voted ✓' : 'Upvote';
      });
    };

    paintAllVotes();

    getApi('/api/votes', 2500).then((data) => {
      if (data?.ok && data.counts && typeof data.counts === 'object') {
        onlineVotesHydrated = true;
        serverCounts = { ...data.counts };
        serverVoted = new Set(Array.isArray(data.voted) ? data.voted : []);
        paintAllVotes();
      }
    });

    voteButtons.forEach((btn) => {
      const id = btn.dataset.vote;
      btn.addEventListener('click', async () => {
        if (!id) return;

        if (onlineVotesHydrated) {
          if (btn.dataset.voting === '1') return;

          btn.dataset.voting = '1';
          btn.disabled = true;

          // Optimistic toggle while awaiting server response
          const wasVoted = serverVoted.has(id);
          if (wasVoted) {
            serverVoted.delete(id);
            serverCounts[id] = Math.max(0, Number(serverCounts[id] ?? 0) - 1);
          } else {
            serverVoted.add(id);
            serverCounts[id] = Number(serverCounts[id] ?? 0) + 1;
          }
          paintAllVotes();

          try {
            const res = await postApi('/api/votes', { flavour_id: id, website: '' }, 2500);
            if (res?.ok) {
              if (!res.ignored && res.counts && typeof res.counts === 'object') {
                serverCounts = { ...res.counts };
                serverVoted = new Set(Array.isArray(res.voted) ? res.voted : []);
                if (res.removed) delete localVotes[id];
                else localVotes[id] = true;
                saveLocalVotes();
                paintAllVotes();
              }
              showToast(res.removed ? 'Vote removed' : 'Vote saved! Thanks for steering Drop 09.');
            } else {
              // Network or server error during click: fall back to offline localStorage mode
              onlineVotesHydrated = false;
              localVotes[id] = !wasVoted;
              if (!localVotes[id]) delete localVotes[id];
              saveLocalVotes();
              paintAllVotes();
              showToast(localVotes[id] ? 'Vote saved! Thanks for steering Drop 09.' : 'Vote removed');
            }
          } finally {
            delete btn.dataset.voting;
            btn.disabled = false;
          }
          return;
        }

        // Offline / static local preview toggle fallback
        localVotes[id] = !localVotes[id];
        if (!localVotes[id]) delete localVotes[id];
        saveLocalVotes();
        paintAllVotes();
        showToast(localVotes[id] ? 'Vote saved! Thanks for steering Drop 09.' : 'Vote removed');
      });
    });
  }

  /* ---------- Scroll Reveal Observer (Tall-Card & Jump-Safe) ---------- */
  const revealEls = Array.from(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window && !prefersReduced && revealEls.length) {
    const pending = new Set(revealEls);
    const showEl = (el) => {
      if (!pending.has(el)) return;
      el.classList.add('visible');
      pending.delete(el);
    };
    const sweepAll = () => {
      const vh = window.innerHeight || 900;
      pending.forEach((el) => {
        if (el.getBoundingClientRect().top < vh * 1.12) showEl(el);
      });
    };
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight * 1.05) {
            showEl(entry.target);
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0, rootMargin: '140px 0px 80px 0px' }
    );
    revealEls.forEach((el) => io.observe(el));
    sweepAll();
    let rTick = false;
    const onCheck = () => {
      if (!pending.size || rTick) return;
      rTick = true;
      requestAnimationFrame(() => { sweepAll(); rTick = false; });
    };
    window.addEventListener('scroll', onCheck, { passive: true });
    window.addEventListener('resize', onCheck, { passive: true });
    window.addEventListener('load', sweepAll);
    setTimeout(sweepAll, 400);
  } else {
    revealEls.forEach((el) => el.classList.add('visible'));
  }

  /* ==========================================================================
     V7 UNSEEN-INSPIRED MOTION (#2 Curtain, #3 Caustics, #4 Kinetic, #5 Morph)
     ========================================================================== */

  /* ---------- #2: Curtain Page Transitions & First-Visit Preloader ---------- */
  if (!prefersReduced) {
    const curtain = document.createElement('div');
    curtain.className = 'page-curtain';
    curtain.id = 'pageCurtain';
    curtain.setAttribute('aria-hidden', 'true');
    curtain.innerHTML =
      '<div class="curtain-inner">' +
        '<div class="curtain-line"><span class="curtain-wordmark">GERGIN</span></div>' +
        '<div class="curtain-line"><span class="curtain-sub">The good kind of burn.</span></div>' +
      '</div>';
    document.body.appendChild(curtain);

    const isDarkPage = () => document.body.classList.contains('pdp-bold');
    const isTargetDark = (pathname) => /(^|\/)bold\.html$/i.test(pathname);
    const setCurtainTheme = (theme) => {
      curtain.classList.remove('theme-dark', 'theme-light');
      curtain.classList.add(theme === 'dark' ? 'theme-dark' : 'theme-light');
    };

    const navEntry = performance.getEntriesByType?.('navigation')?.[0];
    const isReload = navEntry ? navEntry.type === 'reload' : false;
    const isFirstVisit = !sessionStorage.getItem('gergin_entered');
    const isNavigating = sessionStorage.getItem('gergin_navigating') === '1';
    const arrivalTheme = sessionStorage.getItem('gergin_curtain_theme') || (isDarkPage() ? 'dark' : 'light');

    // Home hero staggered text fade plays on first visit OR page refresh,
    // NEVER when switching back to Home from another tab in the same session.
    const heroCin = document.querySelector('.hero-cinematic');
    const shouldPlayHeroIntro = Boolean(heroCin && (isFirstVisit || isReload) && !isNavigating);
    if (shouldPlayHeroIntro) {
      heroCin.classList.add('hero-intro-armed');
    }

    const triggerHeroIntro = () => {
      if (!shouldPlayHeroIntro || !heroCin) return;
      void heroCin.offsetWidth;
      heroCin.classList.add('hero-intro-play');
      heroCin.classList.remove('hero-intro-armed');
    };

    if (isFirstVisit) sessionStorage.setItem('gergin_entered', '1');

    if (isNavigating) {
      setCurtainTheme(arrivalTheme);
      curtain.classList.add('is-instant', 'is-visible');
      void curtain.offsetWidth; // flush layout
      curtain.classList.remove('is-instant');
      sessionStorage.removeItem('gergin_navigating');
      sessionStorage.removeItem('gergin_curtain_theme');
      const holdMs = 50;
      setTimeout(() => {
        curtain.classList.remove('is-visible');
        curtain.classList.add('is-leaving');
        triggerHeroIntro();
      }, holdMs);
      setTimeout(() => {
        curtain.classList.add('is-done');
      }, holdMs + 360);
    } else {
      curtain.classList.add('is-done');
      triggerHeroIntro();
    }

    // Smooth exit curtain on internal page navigation
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target.closest('a[href]');
      if (!link) return;
      const rawHref = link.getAttribute('href') || '';
      if (
        link.target === '_blank' ||
        link.hasAttribute('download') ||
        rawHref.startsWith('#') ||
        rawHref.startsWith('mailto:') ||
        rawHref.startsWith('tel:') ||
        rawHref.startsWith('javascript:')
      ) {
        return;
      }
      let targetUrl;
      try {
        targetUrl = new URL(link.href, window.location.href);
      } catch {
        return;
      }
      if (targetUrl.origin !== window.location.origin) return;
      if (targetUrl.pathname === window.location.pathname && targetUrl.hash) return;

      e.preventDefault();
      window.gerginPlaySfx?.('whoosh');
      const nextTheme = isTargetDark(targetUrl.pathname) ? 'dark' : 'light';
      setCurtainTheme(nextTheme);
      sessionStorage.setItem('gergin_navigating', '1');
      sessionStorage.setItem('gergin_curtain_theme', nextTheme);
      curtain.classList.remove('is-leaving', 'is-done');
      curtain.classList.add('is-entering');
      setTimeout(() => {
        window.location.href = targetUrl.href;
      }, 220);
    });

    // Clear stuck curtain if restored via browser back/forward cache
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) {
        curtain.classList.remove('is-entering', 'is-visible');
        curtain.classList.add('is-leaving', 'is-done');
      }
    });
  }

  /* ---------- #3: Interactive Liquid Amber Caustic / Glow Canvas ---------- */
  const heroMedia = document.querySelector('.hero-media');
  if (heroMedia && !prefersReduced) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-caustic-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    heroMedia.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let w = 0;
    let h = 0;
    let rafId = null;
    let active = true;
    const pointer = { x: 0.65, y: 0.45, tx: 0.65, ty: 0.45 };
    const ripples = [];

    const resize = () => {
      const rect = heroMedia.getBoundingClientRect();
      // Half-res canvas keeps liquid glows silky 60fps with tiny GPU cost
      w = canvas.width = Math.max(320, Math.round(rect.width * 0.5));
      h = canvas.height = Math.max(240, Math.round(rect.height * 0.5));
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const heroEl = heroMedia.closest('.hero');
    let lastRipple = 0;
    heroEl?.addEventListener(
      'pointermove',
      (e) => {
        const rect = heroMedia.getBoundingClientRect();
        pointer.tx = (e.clientX - rect.left) / rect.width;
        pointer.ty = (e.clientY - rect.top) / rect.height;
        const now = performance.now();
        if (now - lastRipple > 110 && ripples.length < 8) {
          ripples.push({ x: pointer.tx * w, y: pointer.ty * h, r: 8, max: Math.max(w, h) * 0.22, alpha: 0.32 });
          lastRipple = now;
        }
      },
      { passive: true }
    );

    const drawBlob = (cx, cy, radius, r, g, b, alpha) => {
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
      grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${alpha * 0.32})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    const tick = (t) => {
      if (!active) return;
      const s = t * 0.00055;
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      ctx.clearRect(0, 0, w, h);

      // Slow organic liquid amber & warm cream caustics
      drawBlob(
        w * (0.58 + Math.sin(s * 1.1) * 0.08 + (pointer.x - 0.5) * 0.18),
        h * (0.42 + Math.cos(s * 0.9) * 0.09 + (pointer.y - 0.5) * 0.16),
        w * 0.36,
        245, 178, 92, 0.38
      );
      drawBlob(
        w * (0.32 + Math.cos(s * 0.7) * 0.1 + (pointer.x - 0.5) * 0.08),
        h * (0.64 + Math.sin(s * 1.3) * 0.08),
        w * 0.32,
        220, 128, 64, 0.28
      );
      drawBlob(
        pointer.x * w,
        pointer.y * h,
        w * 0.2,
        255, 232, 186, 0.34
      );

      // Delicate expanding liquid ripple rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 2.1;
        rp.alpha *= 0.955;
        if (rp.r > rp.max || rp.alpha < 0.01) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(255, 224, 170, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    // Pause automatically when hero leaves viewport
    if ('IntersectionObserver' in window && heroEl) {
      const heroIO = new IntersectionObserver(
        (entries) => {
          const vis = entries[0]?.isIntersecting;
          if (vis && !active) {
            active = true;
            rafId = requestAnimationFrame(tick);
          } else if (!vis && active) {
            active = false;
            cancelAnimationFrame(rafId);
          }
        },
        { threshold: 0 }
      );
      heroIO.observe(heroEl);
    }
  }

  /* ---------- #4: Chrome-Safe Headline Rise Reveals (IO + Scroll Sweep) ---------- */
  const kineticTargets = document.querySelectorAll(
    'main h1, main h2, .manifesto-inner blockquote, .hero-tagline'
  );
  if (!prefersReduced && kineticTargets.length) {
    const revealSet = new Set();
    const markVisible = (el) => {
      if (!el.classList.contains('k-visible')) {
        el.classList.remove('k-armed');
        el.classList.add('k-visible');
        revealSet.delete(el);
      }
    };

    const filtered = Array.from(kineticTargets).filter(
      (el) => !el.closest('.modal-card, .bag-drawer, .product-card, .cs-full-card, .cs-spotlight-card, .hero-cinematic')
    );

    const vhInit = window.innerHeight || 900;
    filtered.forEach((el) => {
      el.classList.add('k-reveal');
      const rect = el.getBoundingClientRect();
      // Above or already scrolled past viewport -> always visible immediately
      if (rect.top < vhInit * 1.08) {
        markVisible(el);
      } else {
        el.classList.add('k-armed');
        revealSet.add(el);
      }
    });

    const sweepReveals = () => {
      if (!revealSet.size) return;
      const vh = window.innerHeight || 900;
      revealSet.forEach((el) => {
        const rect = el.getBoundingClientRect();
        // Reveal anything entering the viewport OR already jumped past via anchor link
        if (rect.top < vh * 1.04) {
          markVisible(el);
        }
      });
    };

    if (revealSet.size && 'IntersectionObserver' in window) {
      const kio = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
              markVisible(entry.target);
              kio.unobserve(entry.target);
            }
          });
        },
        { threshold: 0, rootMargin: '80px 0px 80px 0px' }
      );
      revealSet.forEach((el) => kio.observe(el));
    }

    // Bulletproof passive scroll + resize + hashchange fallback so Chrome never strands a headline
    let kTick = false;
    const onRevealCheck = () => {
      if (!kTick) {
        kTick = true;
        requestAnimationFrame(() => {
          sweepReveals();
          kTick = false;
        });
      }
    };
    window.addEventListener('scroll', onRevealCheck, { passive: true });
    window.addEventListener('resize', onRevealCheck, { passive: true });
    window.addEventListener('hashchange', () => setTimeout(sweepReveals, 80));
    // Also sweep once shortly after load in case fonts/layout shifted scroll position
    setTimeout(sweepReveals, 350);
  }

  /* ---------- #4: Smooth Scroll-Linked Image Parallax ---------- */
  if (!prefersReduced) {
    const parallaxTargets = document.querySelectorAll(
      '.clean-card-media .media-parallax-wrap, .future-teaser-media img, .cs-hero-lineup img'
    );
    parallaxTargets.forEach((img) => img.classList.add('parallax-media'));

    let pTicking = false;
    const updateParallax = () => {
      const vh = window.innerHeight || 800;
      // Subtle drift on hero media wrapper (keeps CSS Ken Burns on <img> untouched)
      if (heroMedia) {
        const y = Math.min(90, Math.max(-20, window.scrollY * 0.14));
        heroMedia.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
      parallaxTargets.forEach((img) => {
        const rect = img.parentElement.getBoundingClientRect();
        if (rect.bottom < -120 || rect.top > vh + 120) return;
        const progress = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
        const py = progress * -22;
        img.style.setProperty('--py', `${py.toFixed(1)}px`);
      });
      pTicking = false;
    };

    window.addEventListener(
      'scroll',
      () => {
        if (!pTicking) {
          pTicking = true;
          requestAnimationFrame(updateParallax);
        }
      },
      { passive: true }
    );
    updateParallax();
  }

  /* ---------- #5: Contrast-Safe Atmospheric Shift on Dark Rituals Band ---------- */
  const ritualsBand = document.querySelector('.rituals-dark');
  if (ritualsBand && !prefersReduced) {
    // Smoothly deepens Rituals oxblood from #4D0700 (warm) to #260300 (deep midnight) as you center it —
    // never turning light cream chapters dark behind dark ink!
    const WARM_OX = [77, 7, 0];
    const DEEP_OX = [38, 3, 0];
    const lerp = (a, b, t) => Math.round(a + (b - a) * t);
    let mTicking = false;
    const updateMorph = () => {
      const vh = window.innerHeight || 800;
      const rRect = ritualsBand.getBoundingClientRect();
      const centerDist = Math.abs(rRect.top + rRect.height * 0.5 - vh * 0.5);
      const t = Math.max(0, Math.min(1, 1 - centerDist / (vh * 0.9)));
      ritualsBand.style.backgroundColor = `rgb(${lerp(WARM_OX[0], DEEP_OX[0], t)}, ${lerp(WARM_OX[1], DEEP_OX[1], t)}, ${lerp(WARM_OX[2], DEEP_OX[2], t)})`;
      mTicking = false;
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!mTicking) {
          mTicking = true;
          requestAnimationFrame(updateMorph);
        }
      },
      { passive: true }
    );
    updateMorph();
  }

  /* ==========================================================================
     V8 HYBRID WEB AUDIO SFX ENGINE (Opt-in · Muted by Default · Foley-Ready)
     When you record bespoke clips later, drop them into `assets/sfx/` and set
     their paths below — the engine automatically prefers real audio files.
     ========================================================================== */
  const SFX_KEY = 'gergin_sfx_v1';
  const FOLEY_FILES = {
    tick: null,   // e.g. 'assets/sfx/tap-soft.mp3'
    clink: null,  // e.g. 'assets/sfx/ice-clink.mp3'
    pop: null,    // e.g. 'assets/sfx/cap-pop.mp3'
    whoosh: null, // e.g. 'assets/sfx/curtain-whoosh.mp3'
  };

  let sfxEnabled = false;
  try {
    sfxEnabled = localStorage.getItem(SFX_KEY) === '1';
  } catch {
    sfxEnabled = false;
  }

  let audioCtx = null;
  let noiseBuffer = null;
  const decodedFoley = {};

  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    if (!noiseBuffer && audioCtx) {
      const len = Math.floor(audioCtx.sampleRate * 0.5);
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    // Preload any future bespoke foley clips declared in FOLEY_FILES
    Object.entries(FOLEY_FILES).forEach(([k, url]) => {
      if (!url || decodedFoley[k] !== undefined) return;
      decodedFoley[k] = null;
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((buf) => (buf && audioCtx ? audioCtx.decodeAudioData(buf) : null))
        .then((audioBuf) => {
          if (audioBuf) decodedFoley[k] = audioBuf;
        })
        .catch(() => {});
    });
    return audioCtx;
  }

  function playSynth(type) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Prefer bespoke foley clip if loaded
    const clip = decodedFoley[type];
    if (clip) {
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      g.gain.value = 0.24;
      src.buffer = clip;
      src.connect(g).connect(ctx.destination);
      src.start(now);
      return;
    }

    if (type === 'tick') {
      // Subtle muted glass/wood micro-tap
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.038);
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.065, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
      return;
    }

    if (type === 'clink') {
      // Delicate chilled crystal/ice clink (dual inharmonic partials)
      [
        { freq: 2140, amp: 0.042, dur: 0.24 },
        { freq: 3560, amp: 0.022, dur: 0.16 },
      ].forEach((p) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(p.amp, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + p.dur + 0.02);
      });
      return;
    }

    if (type === 'pop') {
      // Crisp metal bottle-cap pop + whisper-soft fizz tail
      const osc = ctx.createOscillator();
      const gPop = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.026);
      gPop.gain.setValueAtTime(0.0001, now);
      gPop.gain.exponentialRampToValueAtTime(0.11, now + 0.004);
      gPop.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(gPop).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);

      if (noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(3200, now + 0.015);
        bp.Q.value = 1.6;
        const gFizz = ctx.createGain();
        gFizz.gain.setValueAtTime(0.0001, now + 0.015);
        gFizz.gain.exponentialRampToValueAtTime(0.045, now + 0.032);
        gFizz.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
        src.connect(bp).connect(gFizz).connect(ctx.destination);
        src.start(now + 0.015);
        src.stop(now + 0.19);
      }
      return;
    }

    if (type === 'whoosh' && noiseBuffer) {
      // Silky low-pass air brush for curtain transitions & bag drawer
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(260, now);
      lp.frequency.exponentialRampToValueAtTime(1080, now + 0.12);
      lp.frequency.exponentialRampToValueAtTime(220, now + 0.34);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.075, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      src.connect(lp).connect(gain).connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.37);
    }
  }

  function playSfx(type = 'tick') {
    if (!sfxEnabled) return;
    try {
      playSynth(type);
    } catch {
      // ignore audio restrictions silently
    }
  }
  window.gerginPlaySfx = playSfx;

  // Inject minimal Sound toggle button beside the shopping bag icon on every page
  const navActions = document.querySelector('.nav-actions');
  const openBagBtnEl = document.getElementById('openBagBtn');
  if (navActions) {
    const sfxBtn = document.createElement('button');
    sfxBtn.type = 'button';
    sfxBtn.className = 'sfx-btn';
    sfxBtn.id = 'sfxToggleBtn';
    sfxBtn.innerHTML = '<span class="sfx-bar"></span><span class="sfx-bar"></span><span class="sfx-bar"></span>';

    const syncSfxUI = () => {
      sfxBtn.classList.toggle('is-on', sfxEnabled);
      sfxBtn.setAttribute('aria-pressed', String(sfxEnabled));
      sfxBtn.setAttribute('aria-label', sfxEnabled ? 'Mute sound effects' : 'Enable sound effects');
      sfxBtn.title = sfxEnabled ? 'Sound On' : 'Sound Off (click to enable)';
    };
    syncSfxUI();

    sfxBtn.addEventListener('click', () => {
      sfxEnabled = !sfxEnabled;
      try {
        localStorage.setItem(SFX_KEY, sfxEnabled ? '1' : '0');
      } catch {
        // ignore
      }
      syncSfxUI();
      if (sfxEnabled) {
        ensureAudio();
        playSynth('clink');
        showToast('Sound on · Subtle Web Audio active');
      } else {
        showToast('Sound muted');
      }
    });

    if (openBagBtnEl) {
      navActions.insertBefore(sfxBtn, openBagBtnEl);
    } else {
      navActions.appendChild(sfxBtn);
    }
  }

  // Unlock AudioContext silently on first gesture if user had SFX enabled previously
  const unlockOnce = () => {
    if (sfxEnabled) ensureAudio();
    document.removeEventListener('pointerdown', unlockOnce);
  };
  document.addEventListener('pointerdown', unlockOnce, { passive: true });

  // Bind tactile micro-SFX cleanly via delegation (zero extra clutter in HTML)
  document.addEventListener('click', (e) => {
    if (!sfxEnabled) return;
    const t = e.target;
    if (t.closest('#sfxToggleBtn')) return;
    if (t.closest('.add-to-bag-btn, .add-bundle-btn, #pdpAddBtn, #quizAddBtn')) {
      playSfx('pop');
    } else if (t.closest('.vote-btn, #openQuizBtn')) {
      playSfx('clink');
    } else if (t.closest('#openBagBtn, #closeBagBtn, #openWholesaleBtn, #footerWholesaleBtn, #mobileWholesaleBtn')) {
      playSfx('whoosh');
    } else if (t.closest('.pack-opt, .ritual-tab, .nutr-btn, .pdp-thumb, .freq-opt, .acc-trigger, .quiz-opt')) {
      playSfx('tick');
    }
  });

  /* ==========================================================================
     V9 REAL-TIME SCROLL-TYPED PARAGRAPH TAILS (Inertial Ease-Out Quart Curve)
     As you scroll through each paragraph, its final ~14 characters appear one
     by one in real time using `easeOutQuart = 1 - (1 - t)^4` with smooth lerp
     damping — preserving all inline HTML tags, kerning, and line breaks.
     ========================================================================== */
  if (!prefersReduced) {
    const TAIL_COUNT = 14;
    const easeOutQuart = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 4);

    const wrapLastChars = (el, maxChars) => {
      // Collect visible text nodes in DOM order (skip empty & inside <code>)
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim().length && !/\s/.test(node.nodeValue)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (node.parentElement?.closest('code, .live-ch')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      const textNodes = [];
      let n;
      while ((n = walker.nextNode())) textNodes.push(n);
      if (!textNodes.length) return [];

      // Walk backwards collecting up to maxChars non-whitespace characters
      let remaining = maxChars;
      const wrapped = [];

      for (let i = textNodes.length - 1; i >= 0 && remaining > 0; i--) {
        const node = textNodes[i];
        const str = node.nodeValue;
        // Skip trailing whitespace-only nodes after last visible glyph
        if (wrapped.length === 0 && !str.trim().length) continue;

        let cutIdx = str.length;
        // Determine where the tail slice inside this node begins
        let nonWs = 0;
        for (let j = str.length - 1; j >= 0; j--) {
          if (!/\s/.test(str[j])) nonWs++;
          cutIdx = j;
          if (nonWs >= remaining) break;
        }
        // Snap cutIdx back to word boundary so tokens like "100%" or "that." never split mid-word!
        while (cutIdx > 0 && !/\s/.test(str[cutIdx]) && !/\s/.test(str[cutIdx - 1])) {
          cutIdx--;
        }
        // Trim leading spaces from the cut only when crossing full count
        while (cutIdx < str.length && /\s/.test(str[cutIdx]) && nonWs >= remaining) {
          cutIdx++;
        }

        const beforeText = str.slice(0, cutIdx);
        const tailText = str.slice(cutIdx);
        if (!tailText.length) continue;

        const frag = document.createDocumentFragment();
        if (beforeText) frag.appendChild(document.createTextNode(beforeText));

        const localSpans = [];
        let wordWrap = null;
        for (let k = 0; k < tailText.length; k++) {
          const ch = tailText[k];
          if (/\s/.test(ch)) {
            // Leave spaces as plain text nodes so word wrapping stays 100% natural!
            wordWrap = null;
            frag.appendChild(document.createTextNode(ch));
          } else {
            // Keep characters of a word inside a nowrap wrapper so words never split mid-word
            if (!wordWrap) {
              wordWrap = document.createElement('span');
              wordWrap.className = 'live-word';
              frag.appendChild(wordWrap);
            }
            const sp = document.createElement('span');
            sp.className = 'live-ch';
            sp.dataset.live = '1';
            sp.textContent = ch;
            sp.style.setProperty('--ch-o', '0');
            sp.style.setProperty('--ch-y', '7px');
            wordWrap.appendChild(sp);
            localSpans.push(sp);
            remaining--;
          }
        }

        node.parentNode.replaceChild(frag, node);
        // Prepend so final `wrapped` array is left-to-right reading order
        wrapped.unshift(...localSpans);
      }
      return wrapped;
    };

    const paraSelectors = [
      '.origin-lead',
      '.section-subtitle',
      '.subpage-lead',
      '.clean-card-body .card-desc',
      '.clean-starter .starter-copy p',
      '.pdp-tagline',
      '.future-teaser-copy p',
      '.ritual-content > p',
      '.journey-body p',
      '.cs-spotlight-body p',
      '.cs-mockup-card p',
      '.manifesto-pillars p',
      '.b2b-card p',
      '.refill-inner p',
      '.review-card blockquote',
    ].join(',');

    const liveItems = [];
    document.querySelectorAll(paraSelectors).forEach((el) => {
      if (el.closest('.modal-card, .bag-drawer')) return;
      if ((el.textContent || '').trim().length < 28) return;
      const chars = wrapLastChars(el, TAIL_COUNT);
      if (chars.length < 4) return;
      liveItems.push({
        el,
        chars,
        current: 0,
        target: 0,
        settled: false,
      });
    });

    if (liveItems.length) {
      let loopId = null;

      const computeTargets = () => {
        const vh = window.innerHeight || 800;
        const atBottom = window.scrollY + vh >= document.documentElement.scrollHeight - 48;

        liveItems.forEach((item) => {
          if (atBottom) {
            item.target = 1;
            return;
          }
          const rect = item.el.getBoundingClientRect();
          // Finishes crisply by ~68% viewport height so fast readers never see truncated words
          const start = vh * 0.96;
          const end = vh * 0.86;
          const raw = (start - rect.top) / (start - end);
          // Apply slight extra boost for paragraphs already visible above the fold on load
          item.target = Math.max(0, Math.min(1, raw));
        });
      };

      const renderFrame = () => {
        let needsMore = false;
        liveItems.forEach((item) => {
          const diff = item.target - item.current;
          if (Math.abs(diff) > 0.002) {
            // Snappy inertial lerp so headline endings settle cleanly on stop
            item.current += diff * 0.44;
            needsMore = true;
          } else {
            item.current = item.target;
          }

          const total = item.chars.length;
          // Stagger each character inside a narrow overlapping window for silk flow
          const spread = 0.58;
          const width = 1 - spread;
          for (let i = 0; i < total; i++) {
            const cStart = (i / Math.max(1, total - 1)) * spread;
            const localRaw = (item.current - cStart) / width;
            const eased = easeOutQuart(localRaw);
            const sp = item.chars[i];
            sp.style.setProperty('--ch-o', eased.toFixed(3));
            sp.style.setProperty('--ch-y', `${((1 - eased) * 7).toFixed(2)}px`);
          }
        });

        if (needsMore) {
          loopId = requestAnimationFrame(renderFrame);
        } else {
          loopId = null;
        }
      };

      const kick = () => {
        computeTargets();
        if (!loopId) loopId = requestAnimationFrame(renderFrame);
      };

      window.addEventListener('scroll', kick, { passive: true });
      window.addEventListener('resize', kick, { passive: true });
      // Initial pass — snap above-the-fold hero text in gracefully after load
      computeTargets();
      liveItems.forEach((item) => {
        if (item.target >= 0.85) item.current = 0.25; // silky first-load tail finish
      });
      loopId = requestAnimationFrame(renderFrame);
    }
  }

  /* ==========================================================================
     V13 UTTARAKHAND SOURCING MAP, HANDWRITTEN LETTER, RATIO GUIDE & RECIPES
     ========================================================================== */

  /* ---------- 1. Interactive Uttarakhand Sourcing Map (1 Unique Ingredient per Region) ---------- */
  const ukMapSvg = document.getElementById('ukMapSvg');
  const ukMapTriggers = document.querySelectorAll('.uk-station[data-uk-region], .uk-pill[data-uk-region], .uk-tr-stop[data-uk-region]');
  const ukStations = document.querySelectorAll('.uk-station[data-uk-region]');
  const ukZoneEls = document.querySelectorAll('.uk-zone[data-uk-region]');
  const ukTrStops = document.querySelectorAll('.uk-tr-stop[data-uk-region]');
  const ukCard = document.getElementById('ukRegionCard');
  if (ukMapTriggers.length && ukCard) {
    const UK_REGIONS = {
      kumaon: {
        name: 'Kumaon',
        alt: 'Pahadi Ginger · Almora & Champawat',
        elevText: '~5,400 ft',
        elevPct: 62,
        elevRange: null,
        desc: 'Terraced hills and red soil give Kumaon ginger a dense, sharp heat. It is what makes GERGIN actually taste like ginger.',
        notes: ['Pahadi Ginger', 'Terraced Slopes', 'Long Warmth'],
        labelEcho: 'Label: Water, Sugar, <strong>Ginger</strong>, Botanical Extracts, Rosemary.',
        caption: 'Kumaon — where our Pahadi ginger comes from.',
        accent: '#7D2F12',
        href: 'bold.html',
        cta: 'Taste in Bold ↗',
      },
      chakrata: {
        name: 'Chakrata',
        alt: 'Fresh Rosemary · Jaunsar-Bawar Ridge',
        elevText: '~6,950 ft',
        elevPct: 86,
        elevRange: null,
        desc: 'Cool air and deodar cover above Doon suit rosemary well. It keeps every cold glass smelling pine-fresh rather than syrupy.',
        notes: ['Fresh Rosemary', 'Cool Ridge Air', 'Pine-Fresh Finish'],
        labelEcho: 'Label: Water, Sugar, Ginger, Botanical Extracts, <strong>Rosemary</strong>.',
        caption: 'Chakrata — where our cool, pine-fresh rosemary grows.',
        accent: '#465438',
        href: 'crisp.html',
        cta: 'Taste in Crisp ↗',
      },
      garhwal: {
        name: 'Garhwal',
        alt: 'Botanical Extracts · Western Himalayan Valleys',
        elevText: '4,500–10,000+ ft',
        elevPct: 74,
        elevRange: [44, 54],
        desc: 'Steep valleys across Garhwal grow the wild herbs and mountain spices behind our botanical extracts, adding warmth beneath the ginger bite.',
        notes: ['Botanical Extracts', 'Hill Spices', 'Warm Depth'],
        labelEcho: 'Label: Water, Sugar, Ginger, <strong>Botanical Extracts</strong>, Rosemary.',
        caption: 'Garhwal — where our hill botanical extracts are sourced.',
        accent: '#4D0700',
        href: 'about.html',
        cta: 'Read our story ↗',
      },
      dehradun: {
        name: 'Dehradun · Brewed Earth',
        alt: 'Water, Cane Sugar & Small-Batch Brewing · Dehradun (UK-07)',
        elevText: '~2,100 ft',
        elevPct: 14,
        elevRange: null,
        desc: 'Doon foothill water and valley cane sugar bring Kumaon ginger, Chakrata rosemary, and Garhwal botanicals together. We brew, bottle, and gold-cap every batch right here.',
        notes: ['Water & Cane Sugar', 'Small-Batch Brew', 'Dehradun'],
        labelEcho: 'Label: <strong>Water</strong>, <strong>Sugar</strong>, Ginger, Botanical Extracts, Rosemary.',
        caption: 'Dehradun — Doon water, valley sugar, and where every bottle is brewed.',
        accent: '#360500',
        href: 'recipes.html',
        cta: 'See mixing ratios ↗',
      },
    };

    const ukOrder = ['kumaon', 'chakrata', 'garhwal', 'dehradun'];
    let ukIdx = 0;

    const setUkRegion = (key) => {
      const r = UK_REGIONS[key];
      if (!r) return;
      ukIdx = ukOrder.indexOf(key);
      ukCard.style.setProperty('--uk-accent', r.accent);
      if (ukMapSvg) ukMapSvg.dataset.activeRegion = key;
      const nameEl = document.getElementById('ukCardName');
      const altEl = document.getElementById('ukCardAlt');
      const descEl = document.getElementById('ukCardDesc');
      const notesEl = document.getElementById('ukCardNotes');
      if (nameEl) nameEl.textContent = r.name;
      if (altEl) altEl.textContent = r.alt;
      if (descEl) descEl.textContent = r.desc;
      if (notesEl) notesEl.innerHTML = r.notes.map((n) => `<span>${n}</span>`).join('');
      const elevText = document.getElementById('ukElevText');
      if (elevText) elevText.textContent = r.elevText;
      const elevDot = document.getElementById('ukElevDot');
      if (elevDot) elevDot.style.left = `${r.elevPct}%`;
      const elevRange = document.getElementById('ukElevRange');
      if (elevRange) {
        if (r.elevRange) {
          elevRange.style.left = `${r.elevRange[0]}%`;
          elevRange.style.width = `${r.elevRange[1]}%`;
          elevRange.style.opacity = '0.62';
        } else {
          elevRange.style.opacity = '0';
        }
      }
      const echo = document.getElementById('ukLabelEcho');
      if (echo) echo.innerHTML = r.labelEcho;
      const cap = document.getElementById('ukMapCaption');
      if (cap) cap.textContent = r.caption;
      const cta = document.getElementById('ukCardCta');
      if (cta) {
        cta.href = r.href;
        cta.textContent = r.cta;
      }
      ukMapTriggers.forEach((el) => {
        const isActive = el.dataset.ukRegion === key;
        el.classList.toggle('is-active', isActive);
        if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(isActive));
      });
      ukStations.forEach((st) => {
        st.classList.toggle('is-active', st.dataset.ukRegion === key);
      });
      ukZoneEls.forEach((z) => {
        z.classList.toggle('is-active', z.dataset.ukRegion === key);
      });
      ukTrStops.forEach((tr) => {
        tr.classList.toggle('is-active', tr.dataset.ukRegion === key);
      });
    };

    ukMapTriggers.forEach((el) => {
      el.addEventListener('click', () => setUkRegion(el.dataset.ukRegion));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setUkRegion(el.dataset.ukRegion);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setUkRegion(ukOrder[(ukIdx + 1) % ukOrder.length]);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setUkRegion(ukOrder[(ukIdx - 1 + ukOrder.length) % ukOrder.length]);
        }
      });
    });
    document.getElementById('ukNextBtn')?.addEventListener('click', () => {
      setUkRegion(ukOrder[(ukIdx + 1) % ukOrder.length]);
    });
    setUkRegion('kumaon');
  }

  /* ---------- 2. Interactive Handwritten Letter Envelope ---------- */
  document.querySelectorAll('[data-letter-wrap]').forEach((wrap) => {
    const trigger = wrap.querySelector('[data-letter-open]');
    const closeBtn = wrap.querySelector('[data-letter-close]');
    const openLetter = () => {
      wrap.classList.add('is-open');
      wrap.querySelector('.letter-paper')?.setAttribute('aria-hidden', 'false');
      trigger?.setAttribute('aria-expanded', 'true');
      playSfx('whoosh');
    };
    const closeLetter = () => {
      wrap.classList.remove('is-open');
      wrap.querySelector('.letter-paper')?.setAttribute('aria-hidden', 'true');
      trigger?.setAttribute('aria-expanded', 'false');
      playSfx('tick');
    };
    trigger?.addEventListener('click', openLetter);
    closeBtn?.addEventListener('click', closeLetter);
  });

  /* ---------- 3. Clean 3-Way Recipe Filter (recipes.html) ---------- */
  const rpSegBtns = document.querySelectorAll('.rp-seg-btn');
  const rpNaSection = document.getElementById('rpNaSection');
  const rpAlcSection = document.getElementById('rpAlcSection');
  if (rpSegBtns.length && rpNaSection && rpAlcSection) {
    rpSegBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.rpFilter;
        rpSegBtns.forEach((b) => {
          const on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', String(on));
        });
        rpNaSection.hidden = mode === 'alc';
        rpAlcSection.hidden = mode === 'na';
      });
    });
  }

  /* ---------- 4. Quiet Batch Ratio Scaler (Easy 1:2 / 1:1 vs Exact Brew Spec) ---------- */
  const scGerginMl = document.getElementById('scGerginMl');
  const scWaterMl = document.getElementById('scWaterMl');
  if (scGerginMl && scWaterMl) {
    // Exact ratios from brewer spec:
    // Crisp: 121 ml GERGIN + 200 ml water = 321 ml total (fraction: 121/321)
    // Bold:  429 ml GERGIN + 571 ml water = 1000 ml total (fraction: 429/1000)
    // Easy consumer shortcuts:
    // Crisp: 1:2 (fraction: 1/3)
    // Bold:  1:1 (fraction: 1/2)
    let scV = 'crisp';
    let scS = 180;
    let scM = 'easy';

    const updateScaler = () => {
      const frac =
        scM === 'exact'
          ? scV === 'crisp' ? 121 / 321 : 429 / 1000
          : scV === 'crisp' ? 1 / 3 : 1 / 2;
      const g = Math.round(scS * frac);
      const w = scS - g;
      document.getElementById('scGerginLabel').textContent = scV === 'crisp' ? 'GERGIN Crisp' : 'GERGIN Bold';
      scGerginMl.textContent = `${g} ml`;
      scWaterMl.textContent = `${w} ml`;
      const sizeLabel = scS === 180 ? '180 ml glass' : scS === 720 ? '4 × 180 ml glasses' : '1 L pitcher';
      const ratioLabel =
        scM === 'exact'
          ? scV === 'crisp' ? 'Exact brew ratio (121:200)' : 'Exact brew ratio (429:571)'
          : scV === 'crisp' ? 'Easy 1:2 ratio' : 'Easy 1:1 ratio';
      document.getElementById('scCaption').textContent = `${ratioLabel} · ${sizeLabel}. Adjust to taste.`;
    };

    document.querySelectorAll('#scVariant button').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelectorAll('#scVariant button').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        scV = b.dataset.scV;
        updateScaler();
      })
    );
    document.querySelectorAll('#scSize button').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelectorAll('#scSize button').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        scS = Number(b.dataset.scS);
        updateScaler();
      })
    );
    document.querySelectorAll('#scMode button').forEach((b) =>
      b.addEventListener('click', () => {
        document.querySelectorAll('#scMode button').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        scM = b.dataset.scM;
        updateScaler();
      })
    );
    updateScaler();
  }

  /* ==========================================================================
     ANONYMOUS SESSION & CTA EVENT TRACKING (/api/track)
     Zero PII: stores only a random session ID in sessionStorage.
     ========================================================================== */
  (() => {
    const SID_KEY = 'gergin_sid_v1';
    const SID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
    const MAX_TRACK_EVENTS = 50;

    function generateSessionId() {
      if (typeof crypto !== 'undefined') {
        if (typeof crypto.randomUUID === 'function') {
          return crypto.randomUUID();
        }
        if (typeof crypto.getRandomValues === 'function') {
          const bytes = new Uint8Array(16);
          crypto.getRandomValues(bytes);
          return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        }
      }
      let hex = '';
      for (let i = 0; i < 32; i++) {
        hex += Math.floor(Math.random() * 16).toString(16);
      }
      return hex;
    }

    let memorySid = '';
    function getSessionId() {
      try {
        const existing = sessionStorage.getItem(SID_KEY);
        if (existing && SID_RE.test(existing)) return existing;
        const fresh = generateSessionId();
        sessionStorage.setItem(SID_KEY, fresh);
        return fresh;
      } catch {
        if (!memorySid) memorySid = generateSessionId();
        return memorySid;
      }
    }

    function getDeviceType() {
      const w = window.innerWidth || document.documentElement?.clientWidth || 0;
      if (w < 768) return 'mobile';
      if (w <= 1024) return 'tablet';
      return 'desktop';
    }

    const CTA_RULES = [
      {
        cta: 'Add to Bag',
        selector: '.add-to-bag-btn, .add-bundle-btn, #pdpAddBtn, #quizAddBtn',
      },
      {
        cta: 'WhatsApp Checkout',
        selector: '#whatsappCheckoutBtn, #pdpWaBtn',
      },
      {
        cta: 'Wholesale',
        selector: '#openWholesaleBtn, #footerWholesaleBtn, #mobileWholesaleBtn, #aboutTradeBtn, [data-ws-intent], .ws-qual-form button[type="submit"], a[href*="wholesale"]',
      },
      {
        cta: 'Upvote',
        selector: '.vote-btn',
      },
    ];

    function extractCtaLabel(el) {
      const attr =
        el.getAttribute('data-id') ||
        el.getAttribute('data-vote') ||
        el.getAttribute('data-ws-intent') ||
        el.getAttribute('data-name') ||
        '';
      if (attr.trim()) return attr.trim().slice(0, 80);
      return (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    }

    let pageStartMs = Date.now();
    let trackQueue = [];
    let hasFlushedCurrentWindow = false;

    // Initialize session ID on load
    getSessionId();

    document.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      for (let i = 0; i < CTA_RULES.length; i++) {
        const rule = CTA_RULES[i];
        const matched = target.closest(rule.selector);
        if (matched) {
          if (trackQueue.length < MAX_TRACK_EVENTS) {
            trackQueue.push({
              cta: rule.cta,
              label: extractCtaLabel(matched),
              ts: Date.now(),
            });
          }
          hasFlushedCurrentWindow = false;
          break;
        }
      }
    });

    function sendTrackBatch() {
      const elapsedSec = Math.max(0, Math.min(86400, Math.round((Date.now() - pageStartMs) / 1000)));
      const payload = {
        session_id: getSessionId(),
        page: (window.location.pathname || '/').slice(0, 200),
        time_on_page_sec: elapsedSec,
        referrer: document.referrer ? document.referrer.slice(0, 300) : '',
        device: getDeviceType(),
        events: trackQueue.slice(0, MAX_TRACK_EVENTS),
      };
      const body = JSON.stringify(payload);
      let sent = false;
      if (typeof navigator.sendBeacon === 'function') {
        try {
          sent = navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }));
        } catch {
          sent = false;
        }
      }
      if (!sent) {
        try {
          fetch('/api/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            keepalive: true,
          }).catch(() => {});
        } catch {
          // ignore transport errors silently
        }
      }
    }

    function flushCurrentWindow() {
      if (hasFlushedCurrentWindow) return;
      sendTrackBatch();
      trackQueue = [];
      hasFlushedCurrentWindow = true;
    }

    window.addEventListener('pagehide', () => {
      flushCurrentWindow();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushCurrentWindow();
      } else if (document.visibilityState === 'visible') {
        pageStartMs = Date.now();
        trackQueue = [];
        hasFlushedCurrentWindow = true;
      }
    });

    window.addEventListener('pageshow', (e) => {
      if (e.persisted) {
        pageStartMs = Date.now();
        trackQueue = [];
        hasFlushedCurrentWindow = false;
      }
    });
  })();
})();
