# GERGIN Website

Static storefront for **GERGIN** by Brewed Earth (Dehradun, Uttarakhand) — 500 ml concentrated ginger & botanical drinks (**Crisp** and **Bold**).

No build step, no frameworks, no backend. Plain HTML, CSS, and JavaScript. Orders go through WhatsApp (`+91 94120 47564`).

> [!NOTE]
> See [DOCS.md](DOCS.md) for how to edit prices, swap photos, update copy, and check pending items.

## Run Locally

Start a quick local server from this folder:

```bash
python -m http.server 4173 --bind 127.0.0.1
```

Open `http://127.0.0.1:4173/` in your browser.

*(You can also use VS Code Live Server or `npx serve .`.)*

## Folder Structure

```text
.
├── index.html          # Homepage (hero, origin map, shop cards, rituals, FAQ)
├── crisp.html          # GERGIN Crisp product page
├── bold.html           # GERGIN Bold product page
├── recipes.html        # Mixing ratios & recipes (no alcohol + legal-age spirits)
├── coming-soon.html    # 200 ml syrup concept mockups + flavour poll
├── about.html          # Brand story & Dehradun brewhouse
├── privacy.html        # Privacy policy
├── terms.html          # Terms & conditions
├── shipping.html       # Shipping policy
├── refunds.html        # Refunds & cancellations
├── styles.css          # Shared styles
├── app.js              # Cart, pack-size image switching, quiz, map & forms
├── assets/             # 25 active images used by the live site (5.18 MB)
├── legacy-assets/      # 21 archived old images (not loaded by the site)
└── fonts/              # Local font files
```

## Products & Pricing (INR, incl. taxes)

| Variant | Mix Ratio | 1 Bottle | 4-Pack (-12%) | Case 12 (-20%) |
| :--- | :--- | :---: | :---: | :---: |
| **Crisp** (`500 ml`) | Easy `1:2` (`~1.5 L`) | ₹300 | ₹1,056 | ₹2,880 |
| **Bold** (`500 ml`) | Easy `1:1` (`~1 L`) | ₹300 | ₹1,056 | ₹2,880 |

- **Mixed 4-Pack** (`2 Crisp + 2 Bold`): ₹1,020 (`-15%`, ships free)
- **Monthly Repeat** (`-15%`): WhatsApp reminder only, no auto-debit
- **Shipping:** ₹99 flat, free over ₹999

## Deploy

Since everything is plain static files with `index.html` at the root, you can deploy this repo directly on **GitHub Pages**, **Netlify**, or **Vercel** with no build command and output directory `.`.
