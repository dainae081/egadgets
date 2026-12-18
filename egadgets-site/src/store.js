/* E-gadgets storefront script (cart, checkout, product page, live product refresh). */
import { STORE, fmt, esc, cld, cardHTML, fetchAllProducts, fetchProduct, productUrl, isSoldOut,
  thumbOf, normalizeProduct, waLink, categoryBySlug } from './shared.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const readJSON = id => { const el = document.getElementById(id); if (!el) return null; try { return JSON.parse(el.textContent); } catch { return null; } };

/* ---------- product registry (what this page knows about) ---------- */
const products = new Map();
(readJSON('plist') || []).forEach(p => products.set(p.id, p));
const pageProduct = readJSON('pdata');
if (pageProduct) products.set(pageProduct.id, pageProduct);

function colorExtra(p, key) {
  const c = key && (p.colors || []).find(x => (x.c || x.name) === key);
  return c ? Number(c.price) || 0 : 0;
}
function optionsExtra(p, opts) {
  let s = 0;
  (p.optGroups || []).forEach(g => { const o = (g.options || []).find(o => o.label === (opts || {})[g.name]); if (o) s += Number(o.price) || 0; });
  return s;
}
const unitPrice = (p, color, opts) => Number(p.price) + colorExtra(p, color) + optionsExtra(p, opts);

/* ---------- cart (saved in the browser) ---------- */
const CART_KEY = 'eg_cart_v2';
let cart = [];
try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { cart = []; }
const saveCart = () => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch {} };
const itemKey = (id, color, opts) => id + '|' + (color || '') + '|' + JSON.stringify(opts || {});
const cartCount = () => cart.reduce((s, c) => s + c.qty, 0);
const cartSubtotal = () => cart.reduce((s, c) => s + c.price * c.qty, 0);

function addToCart(id, { color = null, colorName = null, options = {}, qty = 1, silent = false } = {}) {
  const p = products.get(id);
  if (!p) return false;
  if (isSoldOut(p)) { toast('Sorry, this item is sold out'); return false; }
  const key = itemKey(id, color, options);
  const ex = cart.find(c => c.key === key);
  if (ex) ex.qty = Math.min(50, ex.qty + qty);
  else cart.push({ key, id, name: p.name, slug: p.slug, img: thumbOf(p), color, colorName, options, qty,
    price: unitPrice(p, color, options) });
  saveCart(); renderCart();
  if (!silent) { toast('Added to cart'); bumpCart(); }
  return true;
}
function refreshCartPrices() {
  let changed = false;
  cart.forEach(c => {
    const p = products.get(c.id);
    if (!p) return;
    const np = unitPrice(p, c.color, c.options);
    if (np !== c.price) { c.price = np; changed = true; }
  });
  if (changed) { saveCart(); renderCart(); }
}

function renderCart() {
  const n = cartCount();
  $$('[data-cart-count]').forEach(el => { el.textContent = n; el.hidden = !n; });
  const body = $('#cartBody'), foot = $('#cartFoot');
  if (!body) return;
  if (!cart.length) {
    body.innerHTML = `<div class="cart-empty"><p>Your cart is empty.</p><a class="btn btn-dark" href="/#shop">Browse products</a></div>`;
    foot.hidden = true;
    return;
  }
  foot.hidden = false;
  body.innerHTML = cart.map(c => {
    const sel = [c.colorName || c.color, ...Object.entries(c.options || {}).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join(' · ');
    return `<div class="ci" data-key="${esc(c.key)}">
      <a href="/product/${esc(c.slug)}/"><img src="${esc(cld(c.img, 160))}" alt="" width="72" height="72" loading="lazy"></a>
      <div class="ci-info">
        <a class="ci-name" href="/product/${esc(c.slug)}/">${esc(c.name)}</a>
        ${sel ? `<div class="ci-sel">${esc(sel)}</div>` : ''}
        <div class="ci-row">
          <div class="qty qty-sm"><button type="button" data-ci="-1" aria-label="Less">−</button><span>${c.qty}</span><button type="button" data-ci="1" aria-label="More">+</button></div>
          <b>${fmt(c.price * c.qty)}</b>
        </div>
      </div>
      <button type="button" class="ci-del" data-ci="del" aria-label="Remove">×</button>
    </div>`;
  }).join('');
  $('#cartSubtotal').textContent = fmt(cartSubtotal());
  $('#cartTotal').textContent = fmt(cartSubtotal() + STORE.delivery);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ci]');
  if (!b) return;
  const key = b.closest('.ci').dataset.key;
  const item = cart.find(c => c.key === key);
  if (!item) return;
  const a = b.dataset.ci;
  if (a === 'del') cart = cart.filter(c => c !== item);
  else { item.qty += Number(a); if (item.qty <= 0) cart = cart.filter(c => c !== item); }
  saveCart(); renderCart();
});

/* ---------- drawer / modals / toast ---------- */
const overlay = $('#overlay');
function openPanel(id) { $(id).classList.add('open'); overlay.classList.add('open'); document.body.classList.add('locked'); }
function closePanels() { $$('.drawer.open, .modal.open').forEach(el => el.classList.remove('open')); overlay.classList.remove('open'); document.body.classList.remove('locked'); }
const openCart = () => { renderCart(); openPanel('#cartDrawer'); };
$$('[data-open-cart]').forEach(b => b.addEventListener('click', openCart));
$$('[data-close]').forEach(b => b.addEventListener('click', closePanels));
overlay && overlay.addEventListener('click', closePanels);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanels(); });

let toastT;
function toast(msg) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}
function bumpCart() { $$('.cart-btn').forEach(b => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }); }

/* mobile menu */
const menuBtn = $('#menuBtn');
menuBtn && menuBtn.addEventListener('click', () => {
  const open = document.body.classList.toggle('menu-open');
  menuBtn.setAttribute('aria-expanded', open);
});

/* quick add buttons on cards */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-add]');
  if (!b) return;
  e.preventDefault();
  const p = products.get(b.dataset.add);
  // products with required-looking options: send people to the product page to choose
  if (p && (p.optGroups || []).length) { location.href = productUrl(p); return; }
  addToCart(b.dataset.add);
});

/* ---------- checkout ---------- */
const checkoutBtn = $('#checkoutBtn');
checkoutBtn && checkoutBtn.addEventListener('click', () => { if (cart.length) openCheckout(); });

function openCheckout() {
  closePanels();
  $('#orderSummary').innerHTML = cart.map(c => `<div class="os-row"><span>${esc(c.name)} × ${c.qty}</span><span>${fmt(c.price * c.qty)}</span></div>`).join('')
    + `<div class="os-row muted"><span>Delivery (advance)</span><span>${fmt(STORE.delivery)}</span></div>`
    + `<div class="os-row total"><span>Total</span><span>${fmt(cartSubtotal() + STORE.delivery)}</span></div>`;
  try {
    const saved = JSON.parse(localStorage.getItem('eg_customer') || '{}');
    ['custName', 'custPhone', 'custCity', 'custAddress'].forEach(k => { if (saved[k] && !$('#' + k).value) $('#' + k).value = saved[k]; });
  } catch {}
  openPanel('#checkoutModal');
  setTimeout(() => { const f = $('#custName'); if (f && !f.value) f.focus(); }, 250);
}

function normalizePhone(s) {
  let d = String(s).replace(/\D/g, '');
  if (d.startsWith('92')) d = '0' + d.slice(2);
  if (d.length === 10 && d.startsWith('3')) d = '0' + d;
  return d;
}
function whatsappOrderText(orderId, f) {
  const L = [];
  L.push('New Order — E-gadgets', 'Order ID: #' + orderId, '');
  L.push('Name: ' + f.name, 'Phone: ' + f.phone, 'City: ' + f.city, 'Address: ' + f.address, 'Notes: ' + (f.notes || '-'), '');
  L.push('Items Ordered:');
  cart.forEach(c => {
    let line = `- ${c.name} x${c.qty} — ${fmt(c.price * c.qty)}`;
    if (c.color) line += ' | Colour: ' + (c.colorName || c.color);
    Object.entries(c.options || {}).forEach(([k, v]) => { line += ` | ${k}: ${v}`; });
    L.push(line);
  });
  L.push('', 'Product Total (Cash on Delivery): ' + fmt(cartSubtotal()));
  L.push('Delivery Charge (Advance): ' + fmt(STORE.delivery));
  L.push('Grand Total: ' + fmt(cartSubtotal() + STORE.delivery), '');
  L.push('I want to pay the delivery charges, please give me the account number.');
  return L.join('\n');
}
const form = $('#checkoutForm');
form && form.addEventListener('submit', e => {
  e.preventDefault();
  const f = {
    name: $('#custName').value.trim(), phone: normalizePhone($('#custPhone').value),
    city: $('#custCity').value.trim(), address: $('#custAddress').value.trim(), notes: $('#custNotes').value.trim(),
  };
  const err = $('#formErr');
  let msg = '';
  if (!f.name || !f.city || !f.address) msg = 'Please fill in your name, city and address.';
  else if (!/^03\d{9}$/.test(f.phone)) msg = 'Please enter a valid mobile number, e.g. 0300 1234567.';
  if (msg) { err.textContent = msg; err.hidden = false; return; }
  err.hidden = true;
  try { localStorage.setItem('eg_customer', JSON.stringify({ custName: f.name, custPhone: f.phone, custCity: f.city, custAddress: f.address })); } catch {}
  const orderId = 'EG-' + Math.floor(10000 + Math.random() * 89999);
  const url = waLink(whatsappOrderText(orderId, f));
  window.open(url, '_blank');
  $('#orderIdDisplay').textContent = '#' + orderId;
  $('#successMsg').textContent = `Thanks ${f.name.split(' ')[0]}! WhatsApp has opened with your order. Just press send, and we'll reply with the account number for the ${fmt(STORE.delivery)} delivery charge.`;
  $('#waRetry').href = url;
  closePanels();
  openPanel('#successModal');
  cart = []; saveCart(); renderCart();
});

/* ---------- listing pages: search, sort, live refresh ---------- */
const grid = $('#grid');
const pageCategory = grid ? grid.dataset.category || '' : '';
let liveList = null;

function visibleList() {
  let list = liveList || [...products.values()];
  if (pageCategory) list = list.filter(p => p.category === pageCategory);
  const q = ($('#q') && $('#q').value || '').trim().toLowerCase();
  if (q) {
    const words = q.split(/\s+/);
    list = list.filter(p => { const hay = [p.name, p.tagline, p.description, ...(p.tags || [])].join(' ').toLowerCase(); return words.every(w => hay.includes(w)); });
  }
  const sort = $('#sort') ? $('#sort').value : 'new';
  if (sort === 'low') list = list.slice().sort((a, b) => a.price - b.price);
  if (sort === 'high') list = list.slice().sort((a, b) => b.price - a.price);
  if (sort === 'new') list = list.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  // sold-out items go last
  return list.slice().sort((a, b) => isSoldOut(a) - isSoldOut(b));
}
const builtSlugs = new Set((readJSON('built') || []));
const hrefFor = p => builtSlugs.has(p.slug) ? productUrl(p) : `/product/?id=${encodeURIComponent(p.id)}`;
function renderGrid() {
  if (!grid) return;
  const list = visibleList();
  grid.innerHTML = list.map((p, i) => cardHTML(p, { eager: i < 2, href: hrefFor(p) })).join('');
  const none = $('#noResults'); if (none) none.hidden = !!list.length;
  const count = $('#resultCount'); if (count) count.textContent = list.length + (list.length === 1 ? ' product' : ' products');
}
if (grid) {
  const q = $('#q');
  if (q) {
    const u = new URLSearchParams(location.search).get('q');
    if (u) { q.value = u; renderGrid(); }
    let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(renderGrid, 120); });
  }
  const s = $('#sort'); s && s.addEventListener('change', renderGrid);
}
/* header search box: jump to the shop with ?q= */
$$('form[data-search]').forEach(f => f.addEventListener('submit', e => {
  const v = f.querySelector('input').value.trim();
  if (grid && $('#q')) { e.preventDefault(); $('#q').value = v; renderGrid(); $('#shop').scrollIntoView({ behavior: 'smooth' }); }
}));

/* fetch live data so new products / price changes show before the next rebuild */
async function liveRefresh() {
  try {
    const all = await fetchAllProducts();
    all.forEach(p => products.set(p.id, p));
    refreshCartPrices();
    if (grid) {
      const before = grid.querySelectorAll('.card').length;
      const sig = l => l.map(p => p.id + ':' + p.price + ':' + isSoldOut(p)).join(',');
      const staticIds = (readJSON('plist') || []).filter(p => !pageCategory || p.category === pageCategory);
      liveList = all;
      if (sig(visibleListFrom(staticIds)) !== sig(visibleList()) || !before) renderGrid();
    }
  } catch (e) { /* offline or blocked: the static page is still complete */ }
}
function visibleListFrom(list) { const keep = liveList; liveList = list; const r = visibleList(); liveList = keep; return r; }

/* old links like /#product/<id> from the previous site */
async function legacyRedirect() {
  const m = location.hash.match(/^#product\/(.+)$/);
  if (!m) return;
  const id = decodeURIComponent(m[1]);
  const p = products.get(id) || await fetchProduct(id);
  if (p) location.replace(hrefFor(p));
}

/* ---------- product page ---------- */
function initProductPage(p) {
  const main = $('#main'); if (!main || !p) return;
  const state = { color: null, colorName: null, options: {}, i: p.thumb || 0 };
  const img = $('#pdImg');
  // one photo size that fits this screen, so the other photos can be loaded in advance
  const fullW = (() => { const need = Math.min(1100, ((img && img.clientWidth) || 400) * Math.min(2, window.devicePixelRatio || 1)); return [400, 600, 800, 1100].find(w => w >= need) || 1100; })();
  const loaded = new Set();
  const preload = u => new Promise(res => { const url = cld(u, fullW); if (loaded.has(url)) return res(url); const im = new Image(); im.onload = () => { loaded.add(url); res(url); }; im.onerror = () => res(url); im.src = url; });
  let showToken = 0;
  const showImg = i => {
    if (!p.images.length || !img) return;
    state.i = (i + p.images.length) % p.images.length;
    const u = p.images[state.i], url = cld(u, fullW), my = ++showToken;
    img.removeAttribute('srcset');
    if (loaded.has(url)) { img.src = url; img.classList.remove('loading'); }
    else {
      img.src = cld(u, 160); img.classList.add('loading');   // the small photo is already loaded, so it shows at once
      preload(u).then(done => { if (my === showToken) { img.src = done; img.classList.remove('loading'); } });
    }
    $$('.pd-thumb').forEach(t => { const on = +t.dataset.i === state.i; t.classList.toggle('on', on); if (on) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); });
  };
  // quietly load the other photos once the page is ready, so switching is instant
  const warm = () => p.images.reduce((chain, u) => chain.then(() => preload(u)), Promise.resolve());
  if (p.images.length > 1) { if (document.readyState === 'complete') setTimeout(warm, 600); else addEventListener('load', () => setTimeout(warm, 600), { once: true }); }
  const updatePrice = () => {
    const v = fmt(unitPrice(p, state.color, state.options));
    $('#pdPrice').textContent = v;
    $$('[data-sticky-price]').forEach(el => { el.textContent = v; });
  };
  document.addEventListener('click', e => {
    const t = e.target.closest('.pd-thumb'); if (t) return showImg(+t.dataset.i);
    const n = e.target.closest('.pd-nav'); if (n) return showImg(state.i + Number(n.dataset.step));
    const sw = e.target.closest('.swatch');
    if (sw) {
      const on = sw.classList.contains('on');
      $$('.swatch').forEach(x => x.classList.remove('on'));
      if (on) { state.color = state.colorName = null; }
      else {
        sw.classList.add('on'); state.color = sw.dataset.color; state.colorName = sw.dataset.colorname;
        const ci = sw.dataset.cimg ? p.images.indexOf(sw.dataset.cimg) : -1;
        if (ci >= 0) showImg(ci);
      }
      const lbl = $('[data-colorlabel]', main); if (lbl) lbl.textContent = state.colorName || 'Choose';
      return updatePrice();
    }
    const ch = e.target.closest('.chip[data-opt]');
    if (ch) {
      const box = ch.closest('[data-group]'); const g = box.dataset.group;
      const on = ch.classList.contains('on');
      $$('.chip', box).forEach(x => x.classList.remove('on'));
      if (on) delete state.options[g]; else { ch.classList.add('on'); state.options[g] = ch.dataset.opt; }
      return updatePrice();
    }
    const q = e.target.closest('[data-qty]');
    if (q) { const inp = $('#pdQty'); inp.value = Math.max(1, Math.min(20, (+inp.value || 1) + Number(q.dataset.qty))); return; }
    const act = e.target.closest('[data-act]');
    if (act && !act.disabled) {
      const qty = Math.max(1, Math.min(20, +$('#pdQty').value || 1));
      const ok = addToCart(p.id, { color: state.color, colorName: state.colorName, options: { ...state.options }, qty, silent: act.dataset.act === 'buy' });
      if (ok && act.dataset.act === 'buy') openCheckout();
    }
  });
  /* swipe on the main photo */
  const wrap = $('#pdMain'); let sx = null;
  wrap && wrap.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  wrap && wrap.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) showImg(state.i + (dx < 0 ? 1 : -1)); sx = null; });
  /* sticky buy bar on mobile once the main buttons scroll away */
  const buy = $('#pdBuy'), sticky = $('#stickyBuy');
  if (buy && sticky && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { const show = !en.isIntersecting && en.boundingClientRect.top < 0; sticky.classList.toggle('show', show); sticky.setAttribute('aria-hidden', !show); }).observe(buy);
  }
  /* live price / stock check */
  fetchProduct(p.id).then(live => {
    if (!live) return;
    products.set(live.id, live); Object.assign(p, { price: live.price, stock: live.stock, colors: live.colors, optGroups: live.optGroups });
    updatePrice(); refreshCartPrices();
    if (isSoldOut(live)) $$('[data-act]').forEach(b => { b.disabled = true; b.textContent = 'Sold out'; });
  }).catch(() => {});
}

/* /product/?id=... : product added after the last site update */
async function renderShell() {
  const holder = $('#shell'); if (!holder) return;
  const id = new URLSearchParams(location.search).get('id');
  const [p, all, tpl] = await Promise.all([id ? fetchProduct(id) : null, fetchAllProducts().catch(() => []), import('./templates.js')]);
  if (!p) { holder.innerHTML = '<main class="wrap empty-page"><h1>Product not found</h1><p>It may have been removed.</p><a class="btn btn-dark" href="/">Back to the shop</a></main>'; return; }
  all.forEach(x => products.set(x.id, x));
  products.set(p.id, p);
  if (builtSlugs.has(p.slug)) { location.replace(productUrl(p)); return; }
  document.title = (p.seo.title || p.name) + ' | E-gadgets';
  holder.innerHTML = tpl.productMainHTML(p, all, { hrefFor });
  initProductPage(p);
}


/* ---------- hero watches: auto-rotate + swipe ---------- */
function initHero() {
  const box = $('.hero-visual'); if (!box) return;
  const cards = [...box.querySelectorAll('.hv')]; const n = cards.length; if (n < 2) return;
  let cur = 0, timer = null, x0 = null, y0 = 0;
  const draw = () => cards.forEach((c, i) => { const d = (i - cur + n) % n; c.dataset.pos = d === 0 ? 'c' : d === 1 ? 'r' : d === n - 1 ? 'l' : 'h'; });
  const go = (step) => { cur = (cur + step + n) % n; draw(); };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = () => { stop(); if (!reduce) timer = setInterval(() => { if (!document.hidden) go(1); }, 3200); };
  const stop = () => { clearInterval(timer); timer = null; };
  box.addEventListener('click', (e) => { const c = e.target.closest('.hv'); if (!c) return; const p = c.dataset.pos; if (p === 'l' || p === 'r') { e.preventDefault(); go(p === 'r' ? 1 : -1); start(); } });
  box.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') stop(); });
  box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') start(); });
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; stop(); }, { passive: true });
  box.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1); start(); }, { passive: true });
  draw(); start();
}

/* ---------- start ---------- */
initHero();
renderCart();
if (pageProduct) initProductPage(pageProduct);
if (grid) { legacyRedirect(); liveRefresh(); }
else if (!pageProduct) { renderShell(); refreshFromNetworkLater(); }
function refreshFromNetworkLater() { if (!$('#shell')) setTimeout(() => fetchAllProducts().then(l => { l.forEach(p => products.set(p.id, p)); refreshCartPrices(); }).catch(() => {}), 1500); }
