# E-gadgets — Setup Guide (READ THIS ONCE)

Your store is now **live-powered**: products you add in the admin panel appear on the
home page instantly, for every customer, on every device.

- **Store (customers):** `index.html`
- **Admin panel (only you):** `admin.html`  → open it as `.../admin.html`
- **Data:** Firestore (free) · **Images:** Cloudinary (free)

---

## ⚠️ STEP 1 — Set Firestore Security Rules (DO THIS FIRST)

Right now anyone could theoretically write to your database. These rules fix that:
**everyone can VIEW products, but only YOU (logged in) can add/edit/delete.**

1. Go to [console.firebase.google.com](https://console.firebase.google.com) → your project **egadgets**
2. Left menu → **Build → Firestore Database** → top tab **Rules**
3. Delete everything there and paste this exactly:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /products/{productId} {
      allow read: if true;                 // anyone can view products
      allow write: if request.auth != null; // only logged-in admin can change
    }
  }
}
```

4. Click **Publish**. Done. ✅

---

## STEP 2 — Log in to the admin panel

1. Open **admin.html** in your browser.
2. Sign in with the **email + password** you created in
   Firebase → Authentication → Users.
   (Forgot it? Add a new user there, or use "Add user" again.)

---

## STEP 3 — Add your first product

In the admin panel (left side form):

| Field | What to put |
|---|---|
| **Product name** | The title customers see |
| **Tagline** | One line shown on card hover |
| **Description** | Full details, shown in the product popup |
| **Price** | Just the number, e.g. `1700` |
| **Badge** | Optional little label (e.g. `Waterproof`, `New`) |
| **Colours** | Pick a colour → "+ Add colour". Repeat for each. |
| **Feature tags** | Short highlights, press Enter after each |
| **Images** | Click the upload box, choose photos. **Click any photo to make it the thumbnail ⭐** (the one shown on the store card) |
| **Rating** | Click the stars — you decide 1 to 5 (or leave blank) |

Hit **Publish Product** → it's live on the store immediately.

- **Edit** or **Delete** any product from the "Live Products" list on the right.
- Changes reflect on the store the moment you save.

---

## How customers use the store

1. Browse cards → hover shows quick details.
2. Click a card → popup with full description, colours, all photos, big **Add to Cart**.
3. Or tap the little **+** on a card to add straight to cart.
4. Open cart → **Checkout** → fill name, phone, city, address.
5. **Place Order** → opens WhatsApp to your number with the full order pre-filled.
   (Product price = Cash on Delivery, Rs. 300 delivery = advance — same as before.)

---

## Notes

- `index.backup.html` is your **original site** (safe copy). Delete it whenever you like.
- Firebase free tier: 50,000 reads + 20,000 writes **per day** — far more than a small store needs.
- Cloudinary free tier: 25 GB — thousands of product photos.
- Never share your Firebase admin password. The `apiKey` in the code is safe to be public
  (that's normal for Firebase) — your data is protected by the **rules** in Step 1, not by hiding the key.
