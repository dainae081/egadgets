/* E-gadgets static site builder.
   Reads products from Firestore and writes a fast, SEO-ready site into ./dist
   (one page per product + category pages + sitemap). No npm packages needed.

   node build.mjs                    build with live products
   SITE_URL=https://yourdomain.pk node build.mjs
*/
import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STORE, CATEGORIES, categoryBySlug, fetchAllProducts, esc, fmt, cld, thumbOf, isSoldOut,
  productUrl, cardHTML, ICON, waLink, cleanText } from './src/shared.js';
import { productMainHTML, productClientData, productFaq } from './src/templates.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'dist');
const SITE = (process.env.SITE_URL || process.env.URL || process.env.RENDER_EXTERNAL_URL || 'https://egadgets.onrender.com').replace(/\/+$/, '');
const TODAY = new Date().toISOString().slice(0, 10);
const YEAR = new Date().getFullYear();

/* ---------- helpers ---------- */
const abs = p => SITE + p;
const clip = (s, n) => { s = cleanText(String(s || '').replace(/\s+/g, ' ')); return s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,.;:–—-]+\S*$/, '') + '…'; };
const jsonld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
const jsonData = (id, o) => `<script type="application/json" id="${id}">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
async function write(rel, content) {
  const f = path.join(OUT, rel);
  await mkdir(path.dirname(f), { recursive: true });
  await writeFile(f, content);
}

/* ---------- assets (versioned folder so browsers can cache them for a year) ---------- */
const ASSET_FILES = ['style.css', 'store.js', 'shared.js', 'templates.js', 'seo-ai.js'];
async function assetVersion() {
  const h = createHash('sha1');
  for (const f of ASSET_FILES) h.update(await readFile(path.join(SRC, f)));
  return h.digest('hex').slice(0, 10);
}

/* ---------- layout ---------- */
function head({ title, description, canonical, image, type = 'website', noindex = false, schema = [], A, preload = '' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta name="theme-color" content="#111113">
<link rel="icon" type="image/png" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta property="og:site_name" content="E-gadgets">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<meta property="og:image" content="${esc(image || abs('/img/og-image.jpg'))}">
<meta property="og:locale" content="en_PK">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://res.cloudinary.com" crossorigin>
${preload}
<link rel="stylesheet" href="/assets/${A}/style.css">
${schema.map(jsonld).join('\n')}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="announce">${ICON.cash}<span><b>Cash on Delivery</b> all over Pakistan · Delivery ${fmt(STORE.delivery)}</span></div>`;
}

function header(navCats, current = '') {
  return `
<header class="site-header">
  <div class="wrap hdr">
    <button class="icon-btn menu-btn" id="menuBtn" type="button" aria-label="Menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round"/></svg></button>
    <a class="brand" href="/" aria-label="E-gadgets home"><img src="/img/logo-mark.webp" alt="" width="46" height="32"><span>E-gadgets</span></a>
    <nav class="main-nav" aria-label="Categories">
      ${navCats.map(c => `<a href="/${c.slug}/"${current === c.slug ? ' aria-current="page"' : ''}>${esc(c.name)}</a>`).join('')}
    </nav>
    <form class="hdr-search" action="/" method="get" role="search" data-search>
      <input type="search" name="q" placeholder="Search watches, wallets…" aria-label="Search products">
      <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5" stroke-linecap="round"/></svg></button>
    </form>
    <a class="icon-btn wa-btn" href="${esc(waLink('Hi E-gadgets, I have a question.'))}" target="_blank" rel="noopener" aria-label="WhatsApp us">${ICON.wa}</a>
    <button class="icon-btn cart-btn" type="button" data-open-cart aria-label="Open cart">${ICON.cart}<span class="count" data-cart-count hidden>0</span></button>
  </div>
</header>`;
}

function footer(navCats, A, extraScripts = '') {
  return `
<section class="cta-band">
  <div class="wrap cta-inner">
    <div><h2>Need help choosing?</h2><p>Send us a message on WhatsApp. We reply with real photos and answers.</p></div>
    <a class="btn btn-wa btn-lg" href="${esc(waLink('Hi E-gadgets, please help me choose a product.'))}" target="_blank" rel="noopener">${ICON.wa}Chat on WhatsApp</a>
  </div>
</section>
<footer class="site-footer">
  <div class="wrap foot-grid">
    <div class="foot-brand">
      <a class="brand foot-logo" href="/"><img src="/img/logo-mark.webp" alt="" width="46" height="32" loading="lazy"><span>E-gadgets</span></a>
      <p>Watches, accessories and everyday gadgets, checked before dispatch and delivered with Cash on Delivery all over Pakistan.</p>
    </div>
    <div><h3>Shop</h3>${navCats.map(c => `<a href="/${c.slug}/">${esc(c.name)}</a>`).join('')}</div>
    <div><h3>Help</h3><a href="/#how">How to order</a><a href="/#faq">FAQ</a><a href="${esc(waLink())}" target="_blank" rel="noopener">WhatsApp support</a></div>
    <div><h3>Contact</h3>
      <a href="tel:${STORE.phoneIntl.replace(/\s/g, '')}">${STORE.phoneDisplay}</a>
      <a href="${esc(waLink())}" target="_blank" rel="noopener">WhatsApp: ${STORE.phoneDisplay}</a>
      <a href="mailto:${STORE.email}">${STORE.email}</a>
      <span>${STORE.city}, ${STORE.region}, Pakistan</span>
    </div>
  </div>
  <div class="wrap foot-bottom"><span>© ${YEAR} E-gadgets. All rights reserved.</span><span>Cash on Delivery · Nationwide delivery</span></div>
</footer>

<a class="float-wa" href="${esc(waLink('Hi E-gadgets, I have a question about a product.'))}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">${ICON.wa}</a>

<div class="overlay" id="overlay"></div>
<aside class="drawer" id="cartDrawer" aria-label="Shopping cart">
  <div class="drawer-head"><h2>Your cart</h2><button class="x-btn" type="button" data-close aria-label="Close">×</button></div>
  <div class="drawer-body" id="cartBody"></div>
  <div class="drawer-foot" id="cartFoot" hidden>
    <div class="row"><span>Subtotal</span><b id="cartSubtotal">Rs. 0</b></div>
    <div class="row muted"><span>Delivery (advance)</span><span>${fmt(STORE.delivery)}</span></div>
    <div class="row total"><span>Total</span><b id="cartTotal">Rs. 0</b></div>
    <button class="btn btn-gold btn-block btn-lg" type="button" id="checkoutBtn">Checkout · Cash on Delivery</button>
    <p class="fine">Product price is paid in cash at delivery.</p>
  </div>
</aside>

<div class="modal" id="checkoutModal" role="dialog" aria-modal="true" aria-labelledby="coTitle">
  <div class="modal-box">
    <div class="modal-head"><h2 id="coTitle">Delivery details</h2><button class="x-btn" type="button" data-close aria-label="Close">×</button></div>
    <form id="checkoutForm" novalidate>
      <label>Full name<input id="custName" autocomplete="name" placeholder="e.g. Ahmed Raza" required></label>
      <div class="two">
        <label>Mobile number<input id="custPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="03XX XXXXXXX" required></label>
        <label>City<input id="custCity" list="cities" autocomplete="address-level2" placeholder="e.g. Lahore" required></label>
      </div>
      <label>Full address<textarea id="custAddress" rows="2" autocomplete="street-address" placeholder="House #, street, area, landmark" required></textarea></label>
      <label>Notes <small>(optional)</small><input id="custNotes" placeholder="Colour, size, best time to deliver…"></label>
      <datalist id="cities">${['Karachi', 'Lahore', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Gujranwala', 'Sialkot', 'Hyderabad', 'Bahawalpur', 'Rahim Yar Khan', 'Sargodha', 'Sukkur', 'Abbottabad', 'Sahiwal', 'Okara', 'Mardan', 'Gujrat', 'Sheikhupura', 'Jhang', 'Dera Ghazi Khan', 'Kasur', 'Mirpur Khas'].map(c => `<option value="${c}">`).join('')}</datalist>
      <p class="form-err" id="formErr" hidden></p>
      <div class="order-summary" id="orderSummary"></div>
      <div class="note-wa">${ICON.wa}<span>Placing the order opens WhatsApp with everything filled in. Send it, and we reply with the account number for the ${fmt(STORE.delivery)} delivery charge.</span></div>
      <button class="btn btn-gold btn-block btn-lg" type="submit">Place order on WhatsApp</button>
    </form>
  </div>
</div>

<div class="modal" id="successModal" role="dialog" aria-modal="true" aria-labelledby="okTitle">
  <div class="modal-box center">
    <div class="ok-ring">${ICON.check}</div>
    <h2 id="okTitle">Order ready to send</h2>
    <p id="successMsg"></p>
    <p>Order ID: <b id="orderIdDisplay"></b></p>
    <a class="btn btn-wa btn-block" id="waRetry" href="#" target="_blank" rel="noopener">${ICON.wa}Open WhatsApp again</a>
    <button class="btn btn-ghost btn-block" type="button" data-close>Continue shopping</button>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
${extraScripts}
<script type="module" src="/assets/${A}/store.js"></script>
</body>
</html>`;
}

/* ---------- schema.org ---------- */
const orgSchema = () => ({
  '@context': 'https://schema.org', '@type': 'OnlineStore', '@id': abs('/#store'),
  name: 'E-gadgets', url: abs('/'), logo: abs('/img/logo-full.webp'), image: abs('/img/og-image.jpg'),
  email: STORE.email, telephone: STORE.phoneIntl,
  address: { '@type': 'PostalAddress', addressLocality: STORE.city, addressRegion: STORE.region, addressCountry: STORE.country },
  areaServed: { '@type': 'Country', name: 'Pakistan' },
  contactPoint: { '@type': 'ContactPoint', telephone: STORE.phoneIntl, contactType: 'customer service', areaServed: 'PK', availableLanguage: ['en', 'ur'] },
  paymentAccepted: 'Cash', currenciesAccepted: 'PKR',
});
const websiteSchema = () => ({
  '@context': 'https://schema.org', '@type': 'WebSite', '@id': abs('/#website'), name: 'E-gadgets', url: abs('/'),
  publisher: { '@id': abs('/#store') },
  potentialAction: { '@type': 'SearchAction', target: abs('/?q={search_term_string}'), 'query-input': 'required name=search_term_string' },
});
const crumbSchema = items => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: abs(it[1]) })),
});
function productSchema(p) {
  const nextYear = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);
  const o = {
    '@context': 'https://schema.org', '@type': 'Product', '@id': abs(productUrl(p)) + '#product',
    name: p.seo.title ? clip(p.name, 150) : p.name,
    description: clip(p.seo.description || p.seo.longDescription || p.description || p.tagline || p.name, 5000),
    image: p.images.slice(0, 6).map(u => cld(u, 1200)),
    sku: p.id, url: abs(productUrl(p)),
    category: (categoryBySlug(p.category) || {}).name,
    offers: {
      '@type': 'Offer', url: abs(productUrl(p)), priceCurrency: 'PKR', price: p.price, priceValidUntil: nextYear,
      availability: isSoldOut(p) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': abs('/#store') },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: STORE.delivery, currency: 'PKR' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'PK' },
      },
    },
  };
  // Only real makers go in "brand". Style/inspired items get no brand (never claim a luxury brand).
  if (p.seo.brand) o.brand = { '@type': 'Brand', name: p.seo.brand };
  if (p.colors.length) o.color = p.colors.map(c => c.name).filter(Boolean).slice(0, 10).join(', ');
  return o;
}
const faqSchema = faq => ({
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
});

/* data the browser needs for cards (search, quick add, live refresh) */
const listData = list => list.map(p => ({
  id: p.id, name: p.name, price: p.price, oldPrice: p.oldPrice, badgeText: p.badgeText, slug: p.slug, category: p.category,
  images: p.images.slice(0, 1).concat(p.images.length > 1 ? [] : []), thumb: 0, colors: p.colors, optGroups: p.optGroups,
  stock: p.stock ?? null, tags: p.tags, tagline: p.tagline || '', description: clip(p.description, 300),
  createdAt: p.createdAt || '', rating: p.rating || 0, ratingCount: p.ratingCount || 0, seo: { imageAlt: p.seo.imageAlt || '' },
})).map((d, i) => ({ ...d, images: [thumbOf(list[i])].filter(Boolean) }));

/* ---------- pages ---------- */
const HOME_FAQ = [
  { q: 'Do you offer Cash on Delivery?', a: `Yes. The product price is paid in cash to the rider when your order arrives. Only the ${fmt(STORE.delivery)} delivery charge is paid in advance, after you confirm your order on WhatsApp.` },
  { q: 'Which cities do you deliver to?', a: 'We deliver to every city and town in Pakistan, including Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan and Peshawar.' },
  { q: 'How long does delivery take?', a: 'Orders are dispatched within 24 to 48 hours after the delivery charge is confirmed.' },
  { q: 'Can I check the product before paying?', a: 'Yes. Open and check your order at the doorstep, then pay the product price to the rider.' },
  { q: 'How do I place an order?', a: 'Add products to your cart, enter your name, phone and address, and press "Place order on WhatsApp". Your order opens in WhatsApp; send it and we confirm it with you.' },
];

function gridSection({ id = 'shop', title, sub, list, category = '', built, showTools = true, eagerCount = 4 }) {
  return `
<section class="shop" id="${id}">
  <div class="wrap">
    <div class="sec-head">
      <div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
      ${showTools ? `<div class="tools">
        <label class="search-in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5" stroke-linecap="round"/></svg><input type="search" id="q" placeholder="Search" aria-label="Search products"></label>
        <select id="sort" aria-label="Sort products"><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      </div>` : ''}
    </div>
    <p class="result-count" id="resultCount">${list.length} products</p>
    <div class="grid" id="grid" data-category="${esc(category)}">
      ${list.map((p, i) => cardHTML(p, { eager: i < eagerCount })).join('\n')}
    </div>
    <p class="no-results" id="noResults" hidden>No products match your search. <a href="${esc(waLink('Hi, I am looking for a product that is not on the website.'))}" target="_blank" rel="noopener">Ask us on WhatsApp</a>, we may have it.</p>
  </div>
</section>`;
}

function trustStrip() {
  return `
<section class="trust" aria-label="Why shop with us">
  <div class="wrap trust-grid">
    <div>${ICON.cash}<span><b>Cash on Delivery</b>Pay the rider when it arrives</span></div>
    <div>${ICON.shield}<span><b>Check before paying</b>Open it at your door first</span></div>
    <div>${ICON.truck}<span><b>All over Pakistan</b>Dispatched in 24–48 hours</span></div>
    <div>${ICON.wa}<span><b>WhatsApp support</b>Real photos, quick replies</span></div>
  </div>
</section>`;
}

function howSection() {
  return `
<section class="how" id="how">
  <div class="wrap">
    <div class="sec-head center"><div><h2>How to order</h2><p>Three simple steps, no account needed.</p></div></div>
    <ol class="steps">
      <li><span>1</span><h3>Add to cart</h3><p>Pick your product, colour and quantity, then check out with your name, phone and address.</p></li>
      <li><span>2</span><h3>Confirm on WhatsApp</h3><p>Your order opens in WhatsApp. Send it and pay the ${fmt(STORE.delivery)} delivery charge in advance.</p></li>
      <li><span>3</span><h3>Receive and pay cash</h3><p>Your order is dispatched in 24–48 hours. Check it at your door and pay the rider.</p></li>
    </ol>
  </div>
</section>`;
}

function faqSection(faq, id = 'faq', title = 'Frequently asked questions') {
  return `
<section class="faq-sec" id="${id}">
  <div class="wrap narrow">
    <h2>${esc(title)}</h2>
    <div class="faq">${faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>
  </div>
</section>`;
}

function homePage(all, navCats, A, built) {
  const inStock = all.filter(p => !isSoldOut(p));
  const seenN = new Set(); const watchesFirst = [...inStock.filter(p => /watches/.test(p.category)), ...inStock.filter(p => !/watches/.test(p.category))]; const heroP = watchesFirst.filter(p => { const k = p.name.toLowerCase().slice(0, 18); if (seenN.has(k)) return false; seenN.add(k); return true; }).slice(0, 6);
  const minPrice = Math.min(...inStock.map(p => p.price).filter(Boolean));
  const title = 'Watches Online in Pakistan, Cash on Delivery | E-gadgets';
  const description = clip(`Shop men's watches, wallets and gadgets online in Pakistan from ${fmt(minPrice)}. Cash on Delivery in every city, check before you pay, dispatched in 24–48 hours.`, 158);
  const heroImg = heroP[0] ? thumbOf(heroP[0]) : '';
  const preload = heroImg ? `<link rel="preload" as="image" href="${esc(cld(heroImg, 500))}" imagesrcset="${esc([300, 500, 700].map(w => cld(heroImg, w) + ' ' + w + 'w').join(', '))}" imagesizes="(max-width:900px) 60vw, 380px" fetchpriority="high">` : '';
  return head({ title, description, canonical: abs('/'), A, preload, schema: [orgSchema(), websiteSchema(), faqSchema(HOME_FAQ)] })
    + header(navCats)
    + `
<main id="main">
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="eyebrow">New arrivals every week</p>
      <h1>Watches &amp; gadgets online in Pakistan, <em>with Cash on Delivery</em></h1>
      <p class="lead">Stylish watches, wallets and everyday tech from ${fmt(minPrice)}. Every order is checked before dispatch, and you pay the rider only after you see it.</p>
      <div class="hero-ctas">
        <a class="btn btn-gold btn-lg" href="#shop">Shop now</a>
        <a class="btn btn-outline btn-lg" href="${esc(waLink('Hi E-gadgets, I want to see your latest watches.'))}" target="_blank" rel="noopener">${ICON.wa}Order on WhatsApp</a>
      </div>
      <ul class="hero-points"><li>${ICON.check}Cash on Delivery</li><li>${ICON.check}Check before paying</li><li>${ICON.check}All over Pakistan</li></ul>
    </div>
    <div class="hero-visual" aria-hidden="true">
      ${heroP.map((p, i) => `<a href="${productUrl(p)}" class="hv" data-pos="${i === 0 ? 'c' : i === 1 ? 'r' : i === heroP.length - 1 ? 'l' : 'h'}" tabindex="-1"><img src="${esc(cld(thumbOf(p), 500))}" srcset="${esc([300, 500, 700].map(w => cld(thumbOf(p), w) + ' ' + w + 'w').join(', '))}" sizes="(max-width:900px) 60vw, 380px" ${i === 0 ? 'fetchpriority="high"' : 'decoding="async"'} width="500" height="500" alt=""><span>${fmt(p.price)}</span></a>`).join('')}
    </div>
  </div>
</section>
${trustStrip()}
<section class="cats">
  <div class="wrap">
    <div class="sec-head"><div><h2>Shop by category</h2></div></div>
    <div class="cat-grid" style="--cats:${Math.min(4, navCats.length)}">
      ${navCats.map(c => { const first = all.find(p => p.category === c.slug && !isSoldOut(p)) || all.find(p => p.category === c.slug); const n = all.filter(p => p.category === c.slug).length;
        return `<a class="cat" href="/${c.slug}/">${first ? `<img src="${esc(cld(thumbOf(first), 300))}" alt="${esc(c.name)}" width="300" height="300" loading="lazy">` : ''}<span><b>${esc(c.name)}</b>${n} products</span></a>`; }).join('')}
    </div>
  </div>
</section>
${gridSection({ title: 'All products', sub: 'Newest first. Prices include no hidden charges: only Rs. 300 delivery.', list: all, built, eagerCount: 0 })}
${howSection()}
<section class="why">
  <div class="wrap why-grid">
    <div><h2>Why people buy from E-gadgets</h2><p>Buying online should not feel like a gamble. This is how every order is handled.</p></div>
    <ul>
      <li>${ICON.shield}<span><b>Checked before dispatch</b>Every item is inspected for fit and function before it leaves.</span></li>
      <li>${ICON.cash}<span><b>Simple, honest pricing</b>The price you see, plus ${fmt(STORE.delivery)} delivery. Nothing else.</span></li>
      <li>${ICON.box}<span><b>Real photos on request</b>Ask on WhatsApp and we send real photos and videos before you order.</span></li>
    </ul>
  </div>
</section>
${faqSection(HOME_FAQ)}
<section class="seo-text">
  <div class="wrap narrow">
    <h2>Buy watches online in Pakistan</h2>
    <p>E-gadgets is an online store for men's watches, wallets, bags and everyday gadgets, based in ${STORE.city}, ${STORE.region}. We deliver to Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar and every other city in Pakistan, with Cash on Delivery on the product price.</p>
    <p>Browse ${navCats.map(c => `<a href="/${c.slug}/">${esc(c.name.toLowerCase())}</a>`).join(', ')}. Prices start from ${fmt(minPrice)}, and new designs are added every week.</p>
  </div>
</section>
</main>`
    + jsonData('plist', listData(all)) + jsonData('built', built)
    + footer(navCats, A);
}

function categoryPage(cat, list, all, navCats, A, built) {
  const minPrice = Math.min(...list.map(p => p.price).filter(Boolean));
  const title = `${cat.title} ${YEAR} | E-gadgets`;
  const description = clip(`${cat.intro} ${list.length} designs from ${fmt(minPrice)}.`, 158);
  const faq = [
    { q: `What is the price of ${cat.name.toLowerCase()} in Pakistan?`, a: `Our ${cat.name.toLowerCase()} start from ${fmt(minPrice)}. Delivery anywhere in Pakistan is ${fmt(STORE.delivery)}.` },
    HOME_FAQ[0], HOME_FAQ[2],
  ];
  const items = list.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(productUrl(p)), name: p.name }));
  return head({ title, description, canonical: abs(`/${cat.slug}/`), A, schema: [
      crumbSchema([['Home', '/'], [cat.name, `/${cat.slug}/`]]),
      { '@context': 'https://schema.org', '@type': 'ItemList', name: cat.name, itemListElement: items },
      faqSchema(faq)] })
    + header(navCats, cat.slug)
    + `
<nav class="crumbs wrap" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><span aria-current="page">${esc(cat.name)}</span></nav>
<main id="main">
<section class="cat-hero"><div class="wrap"><h1>${esc(cat.title)}</h1><p>${esc(cat.intro)}</p>
  <div class="cat-links">${navCats.filter(c => c.slug !== cat.slug).map(c => `<a href="/${c.slug}/">${esc(c.name)}</a>`).join('')}</div></div></section>
${gridSection({ title: `${list.length} ${cat.name.toLowerCase()}`, list, category: cat.slug, built, eagerCount: 4 })}
${faqSection(faq, 'faq', `${cat.name}: common questions`)}
</main>`
    + jsonData('plist', listData(list)) + jsonData('built', built)
    + footer(navCats, A);
}

function productPage(p, all, navCats, A) {
  const cat = categoryBySlug(p.category);
  const title = p.seo.title ? (p.seo.title.length <= 52 ? p.seo.title + ' | E-gadgets' : clip(p.seo.title, 65)) : clip(p.name, 42) + ' Price in Pakistan';
  const description = p.seo.description ? clip(p.seo.description, 160)
    : clip(`${p.name} for ${fmt(p.price)}. ${p.tagline ? p.tagline + '. ' : ''}Cash on Delivery all over Pakistan, check before you pay.`, 158);
  const img = thumbOf(p);
  const preload = img ? `<link rel="preload" as="image" href="${esc(cld(img, 800))}" imagesrcset="${esc([400, 600, 800, 1100].map(w => cld(img, w) + ' ' + w + 'w').join(', '))}" imagesizes="(max-width:900px) 100vw, 560px" fetchpriority="high">` : '';
  return head({ title, description, canonical: abs(productUrl(p)), image: img ? cld(img, 1200, 'c_pad,b_white,h_630,ar_1.9') : '', type: 'product', A, preload,
      schema: [productSchema(p), crumbSchema([['Home', '/'], [cat.name, `/${cat.slug}/`], [p.name, productUrl(p)]]), faqSchema(productFaq(p))] })
    + header(navCats, p.category)
    + productMainHTML(p, all)
    + jsonData('pdata', productClientData(p))
    + footer(navCats, A);
}

function shellPage(navCats, A, built) {
  return head({ title: 'Product | E-gadgets', description: 'E-gadgets product', A, noindex: true })
    + header(navCats) + `<div id="shell"><main class="wrap empty-page" id="main"><div class="spinner" aria-label="Loading"></div></main></div>`
    + jsonData('built', built) + footer(navCats, A);
}

function notFoundPage(all, navCats, A) {
  return head({ title: 'Page not found | E-gadgets', description: 'This page could not be found.', A, noindex: true })
    + header(navCats) + `<main class="wrap empty-page" id="main"><h1>Page not found</h1><p>The product may have been removed or renamed. Here are our latest products.</p><a class="btn btn-dark" href="/">Go to the shop</a></main>`
    + `<section class="shop"><div class="wrap"><div class="grid">${all.filter(p => !isSoldOut(p)).slice(0, 8).map(p => cardHTML(p)).join('')}</div></div></section>`
    + jsonData('plist', listData(all.slice(0, 8)))
    + footer(navCats, A);
}

/* ---------- main ---------- */
async function main() {
  const t0 = Date.now();
  const all = await fetchAllProducts();
  if (!all.length) console.warn('Warning: no products found in Firestore.');
  // make slugs unique (two products could share a name and id prefix)
  const seen = new Map();
  all.forEach(p => { let s = p.slug, n = 2; while (seen.has(s)) s = `${p.slug}-${n++}`; p.slug = s; seen.set(s, p.id); });
  const built = all.map(p => p.slug);
  const navCats = CATEGORIES.filter(c => all.some(p => p.category === c.slug));

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  const A = await assetVersion();
  for (const f of ASSET_FILES) await cp(path.join(SRC, f), path.join(OUT, 'assets', A, f));
  await cp(path.join(SRC, 'img'), path.join(OUT, 'img'), { recursive: true });

  await write('index.html', homePage(all, navCats, A, built));
  for (const c of navCats) {
    const list = all.filter(p => p.category === c.slug);
    await write(`${c.slug}/index.html`, categoryPage(c, list, all, navCats, A, built));
  }
  for (const p of all) await write(`product/${p.slug}/index.html`, productPage(p, all, navCats, A));
  await write('product/index.html', shellPage(navCats, A, built));
  await write('404.html', notFoundPage(all, navCats, A));

  // admin panel (not indexed); served at /admin.html and /admin/
  const admin = (await readFile(path.join(SRC, 'admin.html'), 'utf8')).replaceAll('{{A}}', A).replaceAll('{{SITE}}', SITE);
  await write('admin.html', admin);
  await write('admin/index.html', admin);

  // sitemap + robots + manifest
  const urls = [['/', TODAY, '1.0'], ...navCats.map(c => [`/${c.slug}/`, TODAY, '0.8']),
    ...all.map(p => [productUrl(p), String(p.seo.generatedAt || p.updatedAt || p.createdAt || TODAY).slice(0, 10), '0.7', p])];
  await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(([u, d, pr, p]) => `  <url><loc>${esc(abs(u))}</loc><lastmod>${d}</lastmod><priority>${pr}</priority>${p ? p.images.slice(0, 5).map(im => `<image:image><image:loc>${esc(cld(im, 1200))}</image:loc></image:image>`).join('') : ''}</url>`).join('\n')}
</urlset>
`);
  await write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /admin.html\nDisallow: /product/?id=\n\nSitemap: ${abs('/sitemap.xml')}\n`);
  await write('site.webmanifest', JSON.stringify({ name: 'E-gadgets', short_name: 'E-gadgets', start_url: '/', display: 'standalone', background_color: '#111113', theme_color: '#111113',
    icons: [{ src: '/img/icon-192.png', sizes: '192x192', type: 'image/png' }] }));
  await write('_headers', `/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/img/*\n  Cache-Control: public, max-age=604800\n`);

  console.log(`Built ${all.length} products, ${navCats.length} categories → dist/ in ${Date.now() - t0} ms (site: ${SITE}, assets: ${A})`);
}
main().catch(e => { console.error('BUILD FAILED:', e); process.exit(1); });
