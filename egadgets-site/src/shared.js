/* E-gadgets shared code: runs in the build (Node) and in the browser.
   Keep it free of DOM and Node-only APIs. */

export const STORE = {
  name: 'E-gadgets',
  whatsapp: '923058891722',          // international format for wa.me
  phoneDisplay: '0305 8891722',
  phoneIntl: '+92 305 8891722',
  email: 'hello@e-gadgets.store',
  city: 'Rahim Yar Khan',
  region: 'Punjab',
  country: 'PK',
  delivery: 300,
  currency: 'PKR',
  projectId: 'egadgets-fc843',
};

export const CATEGORIES = [
  { slug: 'mens-watches',   name: "Men's Watches",   short: 'Men',
    title: "Men's Watches Price in Pakistan",
    intro: "Shop men's wrist watches online in Pakistan: leather strap, steel chain, day-date, skeleton and luxury-style designs. Cash on Delivery to every city." },
  { slug: 'womens-watches', name: "Women's Watches", short: 'Women',
    title: "Women's Watches Price in Pakistan",
    intro: "Elegant ladies' watches online in Pakistan, from everyday wear to party looks. Cash on Delivery to every city." },
  { slug: 'smart-watches',  name: 'Smart Watches',   short: 'Smart',
    title: 'Smart Watches Price in Pakistan',
    intro: 'Smart watches with calls, fitness tracking and notifications. Cash on Delivery all over Pakistan.' },
  { slug: 'accessories',    name: 'Wallets & Bags',  short: 'Accessories',
    title: 'Wallets & Bags Online in Pakistan',
    intro: "Men's leather wallets and women's handbags online in Pakistan. Cash on Delivery to every city." },
  { slug: 'gadgets',        name: 'Gadgets',         short: 'Gadgets',
    title: 'Gadgets Online in Pakistan',
    intro: 'Useful everyday gadgets: power banks, chargers and more. Cash on Delivery all over Pakistan.' },
];
export const categoryBySlug = s => CATEGORIES.find(c => c.slug === s);

/* ---------- Firestore REST helpers (public read, no SDK) ---------- */
export const FS_BASE = `https://firestore.googleapis.com/v1/projects/${STORE.projectId}/databases/(default)/documents`;

export function fsValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsValue);
  if ('mapValue' in v) return fsFields(v.mapValue.fields || {});
  return null;
}
export function fsFields(fields) {
  const o = {};
  for (const k in fields) o[k] = fsValue(fields[k]);
  return o;
}
export function fsDoc(doc) {
  const id = doc.name.split('/').pop();
  return normalizeProduct({ id, ...fsFields(doc.fields || {}) });
}
export async function fetchAllProducts(fetchFn = fetch) {
  let out = [], token = '';
  for (let i = 0; i < 20; i++) {
    const url = `${FS_BASE}/products?pageSize=300${token ? '&pageToken=' + encodeURIComponent(token) : ''}`;
    const r = await fetchFn(url);
    if (!r.ok) throw new Error('Firestore ' + r.status);
    const j = await r.json();
    out = out.concat((j.documents || []).map(fsDoc));
    if (!j.nextPageToken) break;
    token = j.nextPageToken;
  }
  return sortProducts(out);
}
export async function fetchProduct(id, fetchFn = fetch) {
  const r = await fetchFn(`${FS_BASE}/products/${encodeURIComponent(id)}`);
  if (!r.ok) return null;
  return fsDoc(await r.json());
}
export const sortProducts = list =>
  list.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

/* ---------- product normalising ---------- */
export function normalizeProduct(p) {
  p = { ...p };
  p.name = cleanText(p.name || 'Product');
  p.price = Number(p.price) || 0;
  p.images = (p.images && p.images.length) ? p.images.filter(Boolean) : (p.img ? [p.img] : []);
  p.thumb = Math.min(Math.max(0, Number(p.thumb) || 0), Math.max(0, p.images.length - 1));
  p.colors = (p.colors || []).map(c => typeof c === 'string'
    ? { c, name: c, price: 0, img: '' }
    : { c: c.c || '', name: c.name || c.c || '', price: Number(c.price) || 0, img: c.img || '' });
  p.optGroups = (p.optGroups || []).filter(g => g && g.name && (g.options || []).length)
    .map(g => ({ name: g.name, options: g.options.map(o => ({ label: o.label, price: Number(o.price) || 0 })) }));
  p.tags = (p.tags || []).filter(Boolean);
  p.seo = p.seo || {};
  p.category = categoryBySlug(p.category) ? p.category : inferCategory(p);
  p.slug = productSlug(p);
  // A purely numeric badge bigger than the price is the old (compare-at) price.
  const b = String(p.badge || '').replace(/[,\s]|rs\.?/gi, '');
  p.oldPrice = /^\d+$/.test(b) && Number(b) > p.price ? Number(b) : 0;
  p.badgeText = p.oldPrice ? '' : cleanText(p.badge || '');
  return p;
}
export function cleanText(s) {
  return String(s || '').replace(/\uFFFD/g, '').replace(/\s*\|\s*$/g, '').replace(/\s+[—–-]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
}
export function inferCategory(p) {
  const t = `${p.name} ${p.tagline || ''}`.toLowerCase();
  if (/\b(wallet|hand ?bag|bag|purse|belt|backpack)\b/.test(t)) return 'accessories';
  if (/smart ?watch|fitness band|smart band/.test(t)) return 'smart-watches';
  if (/watch|timepiece|chronograph|mechanical|automatic|quartz|dial\b|wrist|rolex|hublot|tissot|patek|tomi|curren|naviforce|skmei|poedagar/.test(t)) {
    return /\b(women|woman|ladies|lady|girls?)\b/.test(t) ? 'womens-watches' : 'mens-watches';
  }
  return 'gadgets';
}
export function slugify(s) {
  return String(s || '').toLowerCase()
    .replace(/['’]/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/, '');
}
export function productSlug(p) {
  const base = slugify(p.seo && p.seo.slug ? p.seo.slug : p.name) || 'product';
  return `${base}-${String(p.id).slice(0, 5).toLowerCase()}`;
}
export const productUrl = p => `/product/${p.slug}/`;
export const isSoldOut = p => p.stock !== undefined && p.stock !== null && p.stock !== '' && Number(p.stock) <= 0;
export const thumbOf = p => p.images[p.thumb] || p.images[0] || '';

/* ---------- money ---------- */
export const fmt = n => 'Rs. ' + Number(n || 0).toLocaleString('en-PK');
export const discountPct = p => p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;

/* ---------- images: Cloudinary does resizing + WebP/AVIF for free ---------- */
export function cld(url, w, extra = '') {
  if (!url || !/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url)) return url || '';
  if (/\/upload\/[^/]*(f_auto|w_\d)/.test(url)) return url;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${w}${extra ? ',' + extra : ''}/`);
}
export const srcset = (url, widths) => widths.map(w => `${cld(url, w)} ${w}w`).join(', ');

/* ---------- html ---------- */
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

export const ICON = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke-linecap="round"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 4h2l2.4 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 8H6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="21" r="1.3"/><circle cx="17" cy="21" r="1.3"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2Zm5.6 14.3c-.2.6-1.4 1.2-1.9 1.3-.5.1-1.1.1-1.8-.1a16 16 0 0 1-1.6-.6 12.6 12.6 0 0 1-4.8-4.2c-.4-.5-1-1.5-1-2.9 0-1.3.7-2 1-2.3.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.5c-.1.1-.3.3-.1.6.2.3.7 1.2 1.5 1.9 1 .9 1.9 1.2 2.2 1.3.3.1.4.1.6-.1l.8-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/></svg>',
  cash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5" stroke-linecap="round"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3Z" stroke-linejoin="round"/><path d="M8.5 12l2.5 2.5 4.5-5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" stroke-linejoin="round"/><path d="M3 7.5 12 12l9-4.5M12 12v9" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17.8 5.9 20.4l1.5-6.8L2.2 9l6.9-.7L12 2z"/></svg>',
};

export function starsHTML(p) {
  const r = Number(p.rating) || 0;
  if (!r) return '';
  let s = '<span class="stars" aria-label="Rated ' + r.toFixed(1) + ' out of 5">';
  for (let i = 1; i <= 5; i++) s += `<i class="${i <= Math.round(r) ? 'on' : ''}">${ICON.star}</i>`;
  return s + `<b>${r.toFixed(1)}</b>${p.ratingCount ? `<span>(${Number(p.ratingCount)})</span>` : ''}</span>`;
}

/* Product card, used by the build (static html) and by live refresh in the browser.
   `eager` = the first cards above the fold get normal loading. */
export function cardHTML(p, { eager = false, href } = {}) {
  const img = thumbOf(p);
  const sold = isSoldOut(p);
  const pct = discountPct(p);
  const alt = p.seo.imageAlt || p.name;
  const link = href || productUrl(p);
  return `<article class="card${sold ? ' is-sold' : ''}" data-id="${esc(p.id)}">
  <a class="card-link" href="${esc(link)}">
    <div class="card-media">
      ${img ? `<img src="${esc(cld(img, 400))}" srcset="${esc(srcset(img, [240, 400, 600]))}" sizes="(max-width:640px) 46vw, (max-width:1100px) 30vw, 260px" width="400" height="400" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>` : ''}
      ${sold ? '<span class="tag tag-sold">Sold out</span>' : pct >= 5 ? `<span class="tag tag-off">-${pct}%</span>` : p.badgeText ? `<span class="tag">${esc(p.badgeText)}</span>` : ''}
      ${p.colors.length > 1 ? `<span class="card-colors">${p.colors.length} colours</span>` : ''}
    </div>
    <div class="card-body">
      <h3>${esc(p.name)}</h3>
      ${starsHTML(p)}
      <div class="card-price"><strong>${fmt(p.price)}</strong>${p.oldPrice ? `<s>${fmt(p.oldPrice)}</s>` : ''}</div>
      <div class="card-cod">${ICON.cash}Cash on Delivery</div>
    </div>
  </a>
  ${sold ? '' : `<button class="card-add" type="button" data-add="${esc(p.id)}" aria-label="Add ${esc(p.name)} to cart">${ICON.plus}<span>Add</span></button>`}
</article>`;
}

/* WhatsApp link with a pre-filled message */
export const waLink = text => `https://wa.me/${STORE.whatsapp}${text ? '?text=' + encodeURIComponent(text) : ''}`;
