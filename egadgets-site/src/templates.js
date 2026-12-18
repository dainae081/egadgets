/* Product page body. Used by the build (static pages that Google reads)
   and by /product/?id=... for products added after the last build. */
import { STORE, CATEGORIES, categoryBySlug, esc, fmt, cld, srcset, thumbOf, isSoldOut,
  discountPct, starsHTML, cardHTML, ICON, waLink, productUrl } from './shared.js';

export function productFaq(p) {
  const own = (p.seo.faq || []).filter(f => f && f.q && f.a);
  const base = [
    { q: `What is the price of ${p.name} in Pakistan?`,
      a: `The price is ${fmt(p.price)}. Delivery anywhere in Pakistan is ${fmt(STORE.delivery)}, paid in advance; the product price is paid in cash when it arrives.` },
    { q: 'Is Cash on Delivery available?',
      a: `Yes. You pay the product price in cash to the rider. Only the ${fmt(STORE.delivery)} delivery charge is paid in advance, after you confirm the order on WhatsApp.` },
    { q: 'How long does delivery take?',
      a: 'Orders are dispatched within 24 to 48 hours after the delivery charge is confirmed, to every city in Pakistan.' },
  ];
  const seen = new Set(own.map(f => f.q.toLowerCase().slice(0, 25)));
  return own.concat(base.filter(f => !seen.has(f.q.toLowerCase().slice(0, 25)))).slice(0, 7);
}

export function relatedProducts(p, all, n = 8) {
  const same = all.filter(x => x.id !== p.id && x.category === p.category && !isSoldOut(x));
  const other = all.filter(x => x.id !== p.id && x.category !== p.category && !isSoldOut(x));
  return same.concat(other).slice(0, n);
}

export function productMainHTML(p, all, { hrefFor } = {}) {
  const imgs = p.images.length ? p.images : [];
  const start = imgs.length ? p.thumb : 0;
  const sold = isSoldOut(p);
  const pct = discountPct(p);
  const cat = categoryBySlug(p.category) || CATEGORIES[0];
  const alt = p.seo.imageAlt || p.name;
  const stock = Number(p.stock);
  const lowStock = !sold && p.stock !== null && p.stock !== undefined && p.stock !== '' && stock > 0 && stock <= 5;
  const highlights = (p.seo.highlights && p.seo.highlights.length ? p.seo.highlights : p.tags).slice(0, 6);
  const faq = productFaq(p);
  const related = relatedProducts(p, all);
  const waAsk = waLink(`Hi E-gadgets, I want to ask about: ${p.name} (${fmt(p.price)})`);

  const colorsHTML = p.colors.length ? `
      <div class="opt">
        <div class="opt-label">Colour: <span data-colorlabel>Choose</span></div>
        <div class="opt-choices">
          ${p.colors.map((c, i) => {
            const key = c.c || c.name;
            const extra = c.price ? ` (+${fmt(c.price)})` : '';
            if (c.img) return `<button type="button" class="swatch swatch-img" data-color="${esc(key)}" data-colorname="${esc(c.name || key)}" data-cimg="${esc(c.img)}" aria-label="${esc((c.name || key) + extra)}" title="${esc((c.name || key) + extra)}"><img src="${esc(cld(c.img, 120))}" alt="" width="56" height="56" loading="lazy"><span>${esc(c.name || '')}</span></button>`;
            return `<button type="button" class="swatch" data-color="${esc(key)}" data-colorname="${esc(c.name || key)}" aria-label="${esc((c.name || key) + extra)}" title="${esc((c.name || key) + extra)}"><i style="background:${esc(c.c)}"></i><span>${esc(c.name || '')}</span></button>`;
          }).join('')}
        </div>
      </div>` : '';

  const optsHTML = p.optGroups.map(g => `
      <div class="opt">
        <div class="opt-label">${esc(g.name)}</div>
        <div class="opt-choices" data-group="${esc(g.name)}">
          ${g.options.map(o => `<button type="button" class="chip" data-opt="${esc(o.label)}">${esc(o.label)}${o.price ? ` <em>+${fmt(o.price)}</em>` : ''}</button>`).join('')}
        </div>
      </div>`).join('');

  return `
<nav class="crumbs wrap" aria-label="Breadcrumb">
  <a href="/">Home</a><span>/</span><a href="/${cat.slug}/">${esc(cat.name)}</a><span>/</span><span aria-current="page">${esc(p.name)}</span>
</nav>
<main class="pd wrap" id="main" data-product-id="${esc(p.id)}">
  <div class="pd-grid">
    <div class="pd-gallery">
      <div class="pd-main" id="pdMain">
        ${imgs.length ? `<img id="pdImg" src="${esc(cld(imgs[start], 800))}" srcset="${esc(srcset(imgs[start], [400, 600, 800, 1100]))}" sizes="(max-width:900px) 100vw, 560px" width="800" height="800" alt="${esc(alt)}" fetchpriority="high">` : ''}
        ${sold ? '<span class="tag tag-sold">Sold out</span>' : pct >= 5 ? `<span class="tag tag-off">-${pct}%</span>` : ''}
        ${imgs.length > 1 ? `<button class="pd-nav prev" type="button" data-step="-1" aria-label="Previous photo">&#8249;</button><button class="pd-nav next" type="button" data-step="1" aria-label="Next photo">&#8250;</button>` : ''}
      </div>
      ${imgs.length > 1 ? `<div class="pd-thumbs" role="list">${imgs.map((u, i) => `<button type="button" role="listitem" class="pd-thumb${i === start ? ' on' : ''}" data-i="${i}" aria-label="Photo ${i + 1}"><img src="${esc(cld(u, 160))}" alt="" width="80" height="80" loading="lazy"></button>`).join('')}</div>` : ''}
    </div>

    <div class="pd-info">
      ${p.badgeText ? `<span class="pd-badge">${esc(p.badgeText)}</span>` : ''}
      <h1>${esc(p.name)}</h1>
      ${starsHTML(p)}
      <div class="pd-price">
        <strong id="pdPrice">${fmt(p.price)}</strong>
        ${p.oldPrice ? `<s>${fmt(p.oldPrice)}</s><span class="save">Save ${fmt(p.oldPrice - p.price)}</span>` : ''}
      </div>
      <p class="pd-deliv">${ICON.cash}<span><b>Cash on Delivery</b> · Delivery ${fmt(STORE.delivery)} anywhere in Pakistan</span></p>
      ${lowStock ? `<p class="pd-stock">Only ${stock} left in stock</p>` : ''}
      ${p.seo.intro ? `<p class="pd-intro">${esc(p.seo.intro)}</p>` : p.tagline ? `<p class="pd-intro">${esc(p.tagline)}</p>` : ''}

      <div class="pd-options">${colorsHTML}${optsHTML}</div>

      <div class="pd-buy" id="pdBuy">
        <div class="qty" aria-label="Quantity">
          <button type="button" data-qty="-1" aria-label="Less">−</button><input id="pdQty" type="number" min="1" max="20" value="1" inputmode="numeric" aria-label="Quantity"><button type="button" data-qty="1" aria-label="More">+</button>
        </div>
        <button type="button" class="btn btn-dark" data-act="add"${sold ? ' disabled' : ''}>${ICON.cart}${sold ? 'Sold out' : 'Add to cart'}</button>
      </div>
      <button type="button" class="btn btn-gold btn-block btn-lg" data-act="buy"${sold ? ' disabled' : ''}>Order now · Cash on Delivery</button>
      <a class="btn btn-wa btn-block" href="${esc(waAsk)}" target="_blank" rel="noopener">${ICON.wa}Ask on WhatsApp</a>

      <ul class="pd-trust">
        <li>${ICON.cash}<span><b>Pay at your door</b>Product price is paid in cash to the rider</span></li>
        <li>${ICON.shield}<span><b>Check before you pay</b>Open and check your order at the doorstep</span></li>
        <li>${ICON.truck}<span><b>Dispatched in 24–48 hours</b>Delivery to every city in Pakistan</span></li>
      </ul>

      ${highlights.length ? `<ul class="pd-highlights">${highlights.map(h => `<li>${ICON.check}${esc(h)}</li>`).join('')}</ul>` : ''}
    </div>
  </div>

  <section class="pd-section">
    <h2>Product details</h2>
    <div class="pd-desc">${esc(p.seo.longDescription || p.description || p.tagline || '').replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>').replace(/^/, '<p>').replace(/$/, '</p>')}</div>
    ${p.seo.longDescription && p.description ? `<details class="pd-more"><summary>Seller notes</summary><div class="pd-desc"><p>${esc(p.description).replace(/\n/g, '<br>')}</p></div></details>` : ''}
  </section>

  <section class="pd-section">
    <h2>How to order</h2>
    <ol class="steps-mini">
      <li><b>Place your order</b> with your name, phone and address. It takes one minute.</li>
      <li><b>Confirm on WhatsApp.</b> Your order opens in WhatsApp; send it and pay the ${fmt(STORE.delivery)} delivery charge.</li>
      <li><b>Receive and pay cash.</b> Check the product at your door and pay the rider.</li>
    </ol>
  </section>

  <section class="pd-section">
    <h2>Questions &amp; answers</h2>
    <div class="faq">${faq.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>
  </section>

  ${related.length ? `<section class="pd-section">
    <h2>You may also like</h2>
    <div class="grid grid-scroll">${related.map(r => cardHTML(r, { href: hrefFor ? hrefFor(r) : productUrl(r) })).join('')}</div>
  </section>` : ''}
</main>

<div class="sticky-buy" id="stickyBuy" aria-hidden="true">
  <div><b data-sticky-price>${fmt(p.price)}</b><span>Cash on Delivery</span></div>
  <button type="button" class="btn btn-gold" data-act="buy"${sold ? ' disabled' : ''}>${sold ? 'Sold out' : 'Order now'}</button>
</div>`;
}

/* Data the browser needs on a product page (kept small). */
export function productClientData(p) {
  return {
    id: p.id, name: p.name, price: p.price, oldPrice: p.oldPrice, slug: p.slug,
    images: p.images, thumb: p.thumb, colors: p.colors, optGroups: p.optGroups, stock: p.stock ?? null,
  };
}
