# E-gadgets: setup guide (v2)

Site ab **static + SEO-ready** hai. Har product ka apna page banta hai (`/product/<naam>/`), category pages (`/mens-watches/` waghera), `sitemap.xml`, Google schema, aur photos Cloudinary se choti/fast aati hain. Hosting free, sirf domain ka kharcha.

```
src/            design + code (style.css, store.js, shared.js, templates.js, seo-ai.js, admin.html, img/)
build.mjs       Firestore se products parh kar dist/ banata hai (koi npm install nahi chahiye)
dist/           tayyar website (ye host hoti hai; git mein nahi jati)
firestore.rules Firebase security rules (Step 1)
vercel.json / render.yaml   hosting settings
_old/           purani backup files (zaroorat nahi)
```

Local check: `node build.mjs` phir `python -m http.server 4173 -d dist` → http://localhost:4173

---

## Step 1 — Firestore rules (zaroori, ek dafa)

Abhi ke rules mein koi bhi banda Firebase par khud account bana kar products badal sakta hai. Naye rules sirf admin email ko ijazat dete hain, aur Gemini key wali `settings` ko private rakhte hain.

1. `firestore.rules` kholo, `ADMIN_EMAIL_HERE` ki jagah client ka admin email likho (jo admin panel login mein use hota hai).
2. Firebase console → project **egadgets** → Firestore Database → **Rules** → sab delete karo, file ka content paste karo → **Publish**.
3. (Behtar) Authentication → Settings → User actions → **Enable create (sign-up)** ka tick hata do.

## Step 2 — Hosting

### Render: "Static Site" (recommended, kabhi sleep nahi hoti)
Render ki free **Web Service** 15 minute baad so jati hai (pehla visitor ~50 sec wait karta hai). **Static Site** free bhi hai aur kabhi nahi soti, CDN se fast chalti hai.

1. Render → **New → Static Site** → repo `egadgets-site` chuno.
2. **Root Directory:** `egadgets-site` · **Build Command:** `node build.mjs` · **Publish Directory:** `dist`
3. Environment → `SITE_URL` = site ka asli address (jaise `https://egadgets.onrender.com` ya apna domain).
4. Settings → **Deploy Hook** → URL copy karo (Step 3 mein chahiye).
5. Purani Web Service ko **Suspend/Delete** karo. Agar `egadgets.onrender.com` wala naam wapas chahiye to pehle purani service delete karo, phir Static Site ka naam `egadgets` rakho. Apna domain lagana ho to naam ki fikar nahi.

Purani Web Service bhi abhi kaam karti rahegi (`server.js` naya `dist/` serve karta hai), bas wo sleep wali hai.

### Vercel (bhi chalta hai)
Vercel → Add New Project → GitHub repo import → settings `vercel.json` se khud aa jati hain. Environment variable `SITE_URL` daalo. Project → Settings → Git → **Deploy Hooks** → hook banao, URL copy karo.
Note: Vercel ka free (Hobby) plan sirf non-commercial use ke liye hai; selling store ke liye Render ya Cloudflare Pages safe free option hai.

### Apna domain
Render/Vercel → Custom Domains → domain add karo → jo DNS records batayein wo domain provider par lagao. Phir `SITE_URL` update karo aur ek dafa redeploy.

## Step 3 — Admin panel settings (ek dafa)

`/admin.html` → login → **⚙ Settings**:
- **Gemini API key:** https://aistudio.google.com/apikey → Create API key → paste (free).
- **Deploy hook URL:** Step 2 wala (Render ya Vercel ya dono).
- Save.

Phir **"✨ Write SEO for all products without it"** dabao (har product ~20 sec, page khula rakhein). Is ke baad website khud update ho jayegi.

## Step 4 — Google (free)

1. https://search.google.com/search-console → property add karo (domain) → verify.
2. Sitemaps → `sitemap.xml` submit karo.
3. URL Inspection → homepage → **Request indexing**.
4. Google Business Profile (Rahim Yar Khan) bana lo, website aur WhatsApp number ke sath.

**Bulk SEO pehle chalao, phir sitemap submit karo** — SEO ke baad product URLs chhote/behtar ho jate hain; uske baad URL fix rehta hai.

---

## Client ke liye (rozana kaam)

1. `/admin.html` kholo, login karo.
2. Product ka naam, description, price, photos daalo → **Publish Product**.
3. Bas. AI khud Google SEO likhta hai, product store par foran aa jata hai, aur Google wala page 1–2 minute mein ban jata hai.
4. Agar kabhi website update na lage to upar **🚀 Update website** dabao.

Tips jo sales barhate hain:
- Ek product ki 4–6 saaf photos (pehli photo white/simple background par).
- Ek hi watch ke alag colours ko alag product mat banao — ek product mein **Colours** mein add karo (duplicate products Google par ek doosre ko kaat dete hain).
- Purani price dikhani ho to **Badge** mein sirf number likho (jaise `3500`) — site khud "-37%" aur kati hui price dikhati hai.
- Stock 0 karo to "Sold out" ho jata hai.
