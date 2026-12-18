/* Automatic product SEO with Gemini (free tier) + real Google search suggestions.
   Used by the admin panel. Works in the browser; also importable in Node for testing. */
import { CATEGORIES, cld, fmt, inferCategory, slugify } from './shared.js';

const MODELS = ['gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest', 'gemini-flash-lite-latest'];
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const LUXURY = /\b(rolex|hublot|patek|philippe|audemars|piguet|\bap\b|tissot|omega|cartier|rado|tag ?heuer|longines|breitling|panerai|richard mille|franck muller|vacheron|chopard|bvlgari|gucci|louis vuitton|lv|michael kors|armani|fossil)\b/i;

/* ---------- Google autocomplete: what people in Pakistan actually type ---------- */
let jsonpN = 0;
function jsonp(url) {
  return new Promise((resolve, reject) => {
    const cb = '__egs' + (++jsonpN) + Date.now();
    const s = document.createElement('script');
    const done = () => { delete window[cb]; s.remove(); };
    const t = setTimeout(() => { done(); reject(new Error('timeout')); }, 6000);
    window[cb] = data => { clearTimeout(t); done(); resolve(data); };
    s.src = url + '&callback=' + cb;
    s.onerror = () => { clearTimeout(t); done(); reject(new Error('blocked')); };
    document.head.appendChild(s);
  });
}
async function suggest(q) {
  const base = `https://suggestqueries.google.com/complete/search?hl=en&gl=pk&q=${encodeURIComponent(q)}`;
  try {
    if (typeof document !== 'undefined') return (await jsonp(base + '&client=chrome'))[1] || [];
    const r = await fetch(base + '&client=firefox');
    return (await r.json())[1] || [];
  } catch { return []; }
}
/* the model words of a product name, e.g. "TOMI T-084 Men's Watch Quartz" -> "tomi t-084" */
function seedsFor(p, category) {
  const name = String(p.name || '').toLowerCase().replace(/[|–—].*$/, '').replace(/[^a-z0-9\- ]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = name.split(' ').filter(w => w.length > 1 && !/^(new|best|high|higher|quality|premium|for|the|with|and|stylish|luxury)$/.test(w));
  const generic = { 'mens-watches': 'men watch', 'womens-watches': 'ladies watch', 'smart-watches': 'smart watch', accessories: words.includes('wallet') ? 'men wallet' : 'handbag for women', gadgets: words.slice(0, 2).join(' ') }[category] || 'watch';
  return [...new Set([words.slice(0, 2).join(' '), words.slice(0, 3).join(' '), `${generic} price in pakistan`, `${words.slice(0, 2).join(' ')} price in pakistan`].filter(s => s.trim().length > 3))];
}
export async function keywordIdeas(p, category) {
  const lists = await Promise.all(seedsFor(p, category).map(suggest));
  const all = [...new Set(lists.flat().map(s => s.toLowerCase().trim()))];
  return all.filter(s => !/\b(olx|daraz|amazon|aliexpress|temu|login|apk|app)\b/.test(s)).slice(0, 30);
}

/* ---------- image as base64 (small copy from Cloudinary) ---------- */
async function imagePart(url) {
  if (!url) return null;
  try {
    const r = await fetch(cld(url, 512).replace('f_auto', 'f_jpg'));
    if (!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(buf).toString('base64');
    return { inline_data: { mime_type: 'image/jpeg', data: b64 } };
  } catch { return null; }
}

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'SEO title, max 60 characters, no store name' },
    metaDescription: { type: 'STRING', description: '140-158 characters' },
    slug: { type: 'STRING', description: '3-7 lowercase words joined by hyphens' },
    category: { type: 'STRING', enum: CATEGORIES.map(c => c.slug) },
    brand: { type: 'STRING', description: 'Real maker, or empty string' },
    focusKeyword: { type: 'STRING' },
    keywords: { type: 'ARRAY', items: { type: 'STRING' } },
    imageAlt: { type: 'STRING' },
    intro: { type: 'STRING' },
    highlights: { type: 'ARRAY', items: { type: 'STRING' } },
    longDescription: { type: 'STRING' },
    faq: { type: 'ARRAY', items: { type: 'OBJECT', properties: { q: { type: 'STRING' }, a: { type: 'STRING' } }, required: ['q', 'a'] } },
  },
  required: ['title', 'metaDescription', 'slug', 'category', 'brand', 'focusKeyword', 'keywords', 'imageAlt', 'intro', 'highlights', 'longDescription', 'faq'],
};

function buildPrompt(p, ideas, avoidTitles) {
  const lux = (String(p.name).match(LUXURY) || [])[0];
  const facts = {
    name: p.name, price: fmt(p.price), oldPrice: p.oldPrice ? fmt(p.oldPrice) : undefined,
    tagline: p.tagline || undefined, description: p.description || undefined, featureTags: p.tags && p.tags.length ? p.tags : undefined,
    colours: (p.colors || []).map(c => c.name).filter(Boolean), options: (p.optGroups || []).map(g => `${g.name}: ${g.options.map(o => o.label).join(' / ')}`),
  };
  return `You write SEO for E-gadgets, a small online shop in Pakistan (Cash on Delivery everywhere, delivery Rs. 300, ships in 24-48 hours).
Write search-engine content for ONE product so it can rank on Google Pakistan and convince shoppers to order.

PRODUCT FACTS (the only facts you may state; the photo is attached):
${JSON.stringify(facts, null, 1)}

REAL GOOGLE SEARCHES IN PAKISTAN related to this product (use the ones that truly match this product; never use a brand or model that is not this product):
${ideas.length ? ideas.map(s => '- ' + s).join('\n') : '- (none available)'}

${avoidTitles.length ? `Other products in the shop have these titles; make this one clearly different:\n${avoidTitles.slice(0, 15).map(t => '- ' + t).join('\n')}\n` : ''}
RULES
1. Honesty: never invent specs, materials, water-resistance ratings, warranties, guarantees or discounts. Describe only what the facts and the photo show. Write numbers (mm, ATM, grams, mAh, years) only if they appear in the facts. No words like "original", "genuine", "authentic", "100%", "official".
2. ${lux ? `The name mentions "${lux}". At ${fmt(p.price)} this is NOT made by that brand: set brand to "" and do not present it as that brand. You may mention "${lux}-style design" at most once (in the title or the description, not in the slug or alt text). Prefer design keywords people search (dial colour, strap, diamond, skeleton, gold, chain, day-date...).` : 'brand: the real maker only if the name clearly states it (e.g. TOMI, REWARD, Curren, Naviforce, Skmei), otherwise "".'}
3. title: max 60 characters, starts with the main keyword, include "Price in Pakistan" when it fits, no store name, no ALL CAPS.
4. metaDescription: 140-158 characters, include the price ${fmt(p.price)}, "Cash on Delivery" and a clear reason to buy. Natural sentence, no keyword lists.
5. slug: 3-7 words, lowercase, hyphens, keyword based, no numbers unless they are the model number.
6. category: the best match.
7. focusKeyword: the single best search phrase from the list above (or a close natural variant). keywords: 5-8 related phrases people really search.
8. imageAlt: max 110 characters, plainly describe what the photo shows (colour, dial, strap...).
9. intro: 1-2 sentences, max 220 characters, benefit first.
10. highlights: 4-6 short bullet points (max 8 words each), facts only.
11. longDescription: 130-220 words, unique, warm and simple English for Pakistani shoppers, short paragraphs separated by a blank line. Cover what it looks like, who it suits, when to wear or use it, and how to order with Cash on Delivery. Use the focus keyword once or twice naturally. No headings, no bullet points, no emojis.
12. faq: 3 or 4 questions shoppers ask about THIS product (looks, size, use, gifting, colours, care). Do not ask about delivery time, COD or price; those are added automatically. Answers 1-2 sentences, facts only; if unknown, say how to ask on WhatsApp.`;
}

export async function generateSEO(p, { apiKey, avoidTitles = [], onStatus = () => {} } = {}) {
  if (!apiKey) throw new Error('Gemini API key is missing (Settings).');
  const category = p.category || inferCategory(p);
  onStatus('Reading Google searches…');
  const ideas = await keywordIdeas(p, category);
  onStatus('Looking at the photo…');
  const img = await imagePart((p.images || [])[p.thumb || 0] || (p.images || [])[0]);
  const parts = [{ text: buildPrompt(p, ideas, avoidTitles) }];
  if (img) parts.push(img);
  const body = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.6, responseMimeType: 'application/json', responseSchema: SCHEMA },
  });
  let lastErr;
  for (const model of MODELS) {
    onStatus(`Writing SEO with ${model}…`);
    try {
      const r = await fetch(`${API}${model}:generateContent?key=${encodeURIComponent(apiKey)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = (j.error && j.error.message) || ('HTTP ' + r.status);
        if (r.status === 400 && /API key/i.test(msg)) throw Object.assign(new Error('Gemini API key is not valid. Check Settings.'), { fatal: true });
        lastErr = new Error(r.status === 429 ? 'Gemini daily/minute limit reached. Wait a minute or try tomorrow.' : msg);
        continue; // try the next model
      }
      const text = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts.map(x => x.text || '').join('');
      const out = JSON.parse(text);
      return finalize(out, p, ideas, model);
    } catch (e) {
      if (e.fatal) throw e;
      lastErr = e;
    }
  }
  throw lastErr || new Error('Gemini did not answer.');
}

const BANNED = /\b(original|genuine|authentic|100%|official)\b/gi;
function finalize(o, p, ideas, model) {
  const s = v => String(v || '').replace(BANNED, '').replace(/\s{2,}/g, ' ').trim();
  const clip = (v, n) => { v = s(v); return v.length <= n ? v : v.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
  const isLux = LUXURY.test(p.name);
  const brand = isLux ? '' : s(o.brand);
  return {
    title: clip(o.title, 62),
    description: clip(o.metaDescription, 160),
    slug: slugify(o.slug).split('-').slice(0, 8).join('-'),
    category: CATEGORIES.some(c => c.slug === o.category) ? o.category : (p.category || inferCategory(p)),
    brand,
    focusKeyword: s(o.focusKeyword).toLowerCase(),
    keywords: (o.keywords || []).map(k => s(k).toLowerCase()).filter(Boolean).slice(0, 8),
    imageAlt: clip(o.imageAlt, 120),
    intro: clip(o.intro, 240),
    highlights: (o.highlights || []).map(h => clip(h, 70)).filter(Boolean).slice(0, 6),
    longDescription: s(o.longDescription).replace(/\n{3,}/g, '\n\n'),
    faq: (o.faq || []).filter(f => f && f.q && f.a).slice(0, 4).map(f => ({ q: clip(f.q, 140), a: clip(f.a, 320) })),
    searchIdeas: ideas.slice(0, 15),
    model,
    generatedAt: new Date().toISOString(),
  };
}
