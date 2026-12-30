# WhatsApp Restaurant Ordering Bot

A production-grade WhatsApp Business API bot that lets restaurants take orders directly through WhatsApp — with a native product catalog, real-time cart management, Firestore-backed sessions, and instant email notifications to staff.

**Built and deployed for a live restaurant. Processing real customer orders 24/7.**

---

## Features

- **Native WhatsApp Catalog** — Customers browse the full menu with AI-generated food photos directly inside WhatsApp using Meta's built-in catalog UI
- **Smart Cart System** — Add items, view cart, update quantities, checkout — all inside WhatsApp without leaving the app
- **Instant Staff Email** — Every confirmed order fires an itemised email to restaurant staff with order ID, items, total, and delivery location
- **Three Order Flows** — Supports catalog orders (native WhatsApp), cart orders (interactive list), and free-text orders
- **Firestore Sessions** — Stateful multi-step conversations with 24-hour auto-expiry
- **Zero Duplicate Orders** — In-memory deduplication prevents duplicate responses from Meta retries and user double-taps
- **Always-Warm Function** — `minInstances: 1` keeps one Cloud Run instance alive at all times, eliminating cold-start delays
- **Webhook Signature Validation** — HMAC-SHA256 verification on every inbound Meta request
- **Conversation Dashboard** — React-based staff dashboard (separate deployment) to monitor all customer conversations in real time
- **AI-Generated Food Images** — Automated script generates product photos using Pollinations.ai (free, no API key required)

---

## Architecture

```
Customer (WhatsApp)
        │
        ▼
Meta Cloud API  ──── webhook ────▶  Firebase Cloud Function (asia-south1)
                                            │
                              ┌─────────────▼──────────────┐
                              │         router.js           │
                              │  • Signature validation     │
                              │  • Message deduplication    │
                              │  • State-based routing      │
                              └─────────────┬──────────────┘
                                            │
                 ┌──────────────────────────┼──────────────────────────┐
                 ▼                          ▼                          ▼
          handlers/                   services/                  config/
      ┌───────────────┐          ┌──────────────────┐       ┌──────────────┐
      │ welcome.js    │          │ whatsapp.js       │       │ catalog.js   │
      │ buttonReply   │          │ (Meta Graph API)  │       │ (ID → name   │
      │ listReply     │          ├──────────────────┤       │  mappings)   │
      │ order         │          │ firestore.js      │       └──────────────┘
      │ orderConfirm  │          │ (sessions/orders) │
      │ officeNumber  │          ├──────────────────┤
      │ textOrder     │          │ mailer.js         │
      │ fallback      │          │ (staff email)     │
      └───────────────┘          └──────────────────┘
                                            │
                              ┌─────────────▼──────────────┐
                              │         Firestore           │
                              │  sessions/    ← cart state  │
                              │  orders/      ← completed   │
                              │  conversations/ ← dashboard │
                              └────────────────────────────┘
```

---

## Order Flows

### Flow 1 — Native Catalog (Primary)
```
Customer sends "hi"
  → Bot: Welcome card (banner image + 3 buttons)
Customer taps "Explore Menu"
  → Bot: Native WhatsApp catalog opens (all items with photos, prices, +/− buttons)
Customer adds items and taps "Place Order"
  → Bot: "Please enter your office number for delivery"
Customer types their location
  → Bot: "✅ Order Placed! Delivering to Office No. 5B..."
  → Staff receives email with full order details
```

### Flow 2 — Interactive Cart (List Menu)
```
Customer taps a menu category
  → Bot: Shows interactive list of items in that category
Customer taps an item
  → Bot: "Added to cart! 2 items | Rs. 250 total" [Add More | View Cart | Checkout]
Customer taps "Checkout"
  → Bot: Shows full cart + "Reply YES to confirm"
Customer replies "yes"
  → Bot: "Please enter your office number"
Customer types location
  → Bot: Order confirmed + email to staff
```

### Flow 3 — Free Text
```
Customer types their order as plain text
  → Bot asks for delivery location
  → Order saved + staff email sent
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 22 on Firebase Cloud Functions v2 (2nd Gen) |
| Database | Cloud Firestore |
| WhatsApp API | Meta Cloud API — Graph API v22.0 |
| Image Hosting | Firebase Hosting |
| AI Image Generation | Pollinations.ai (flux model — free, no API key) |
| Email | Nodemailer with Gmail App Password |
| Staff Dashboard | React + Vite, deployed on Vercel |
| Region | asia-south1 (Mumbai) |
| HTTP Client | Axios with persistent HTTPS agent (connection reuse) |

---

## Project Structure

```
├── functions/
│   ├── index.js                     Entry point — exports the Cloud Function
│   ├── package.json
│   ├── .env.example                 Required environment variables (template)
│   │
│   ├── src/
│   │   ├── router.js                Message routing, dedup, signature validation
│   │   │
│   │   ├── handlers/
│   │   │   ├── welcome.js           Greeting → branded welcome card
│   │   │   ├── buttonReply.js       Button taps (menu, cart actions, info)
│   │   │   ├── listReply.js         List item taps → add to cart
│   │   │   ├── order.js             Native catalog order received
│   │   │   ├── orderConfirmation.js YES/NO checkout confirmation
│   │   │   ├── officeNumber.js      Collects delivery location, finalises order
│   │   │   ├── textOrder.js         Free-text order handling
│   │   │   └── fallback.js          Voice notes / stickers / images → friendly reply
│   │   │
│   │   ├── services/
│   │   │   ├── whatsapp.js          All Meta Graph API calls
│   │   │   ├── firestore.js         Session management, cart, order persistence
│   │   │   └── mailer.js            Nodemailer staff email notifications
│   │   │
│   │   └── config/
│   │       └── catalog.js           Retailer ID → product name mappings
│   │
│   └── scripts/
│       └── generate-catalog-images.js  AI image generation via Pollinations.ai
│
├── firebase.json                    Firebase project config
├── firestore.rules                  Firestore security rules
└── firestore.indexes.json
```

---

## Setup Guide

### Prerequisites

- Node.js 22+
- Firebase CLI: `npm install -g firebase-tools`
- A [Meta Developer App](https://developers.facebook.com/) with WhatsApp Business API access
- A WhatsApp Business Account (WABA) with a registered phone number
- A Meta Commerce Manager catalog linked to your WhatsApp phone number

### 1. Clone and install dependencies

```bash
git clone https://github.com/avig14/whatsapp-restaurant-bot.git
cd whatsapp-restaurant-bot/functions
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in all values. See `.env.example` for descriptions of each variable.

### 3. Configure your catalog

Edit `functions/src/config/catalog.js` and add your menu item ID-to-name mappings. These are used in order confirmation messages and staff emails.

Edit `functions/src/services/whatsapp.js` and populate the `sections` array in `sendMenuCategoryButtons()` with your actual menu items.

### 4. Set up Firebase

```bash
firebase login
firebase use --add   # select or create your Firebase project
```

### 5. Deploy

```bash
# Deploy Cloud Function
firebase deploy --only functions

# Deploy product images (after running generate-catalog-images.js)
firebase deploy --only hosting
```

### 6. Register the webhook with Meta

1. Go to your Meta Developer App → WhatsApp → Configuration
2. Set the webhook URL to your function URL (shown after deploy)
3. Set the verify token to match `WHATSAPP_VERIFY_TOKEN` in your `.env`
4. Subscribe to the `messages` webhook field

---

## Generating AI Product Images

The script at `functions/scripts/generate-catalog-images.js` automates food photo generation using [Pollinations.ai](https://pollinations.ai/) — completely free with no API key required.

1. Edit the `ITEMS` array in the script with your menu items and prompts
2. Run: `node functions/scripts/generate-catalog-images.js`
3. Images are saved to `functions/scripts/catalog-images/`
4. Copy them to `public/images/` and deploy hosting

**Prompt tips:**
- `"top-down view, professional food photography, white background, soft lighting"`
- Be specific about garnishes, sauces, and presentation
- 15–25 words per prompt gives the best results

---

## Key Design Decisions

**Why in-memory deduplication instead of Firestore?**
Firestore dedup caused 60–90 second delays on the first message after idle periods due to gRPC connection re-establishment. In-memory dedup is synchronous and instant. With `minInstances: 1`, there's only ever one active instance, so the Set is shared across all requests.

**Why send HTTP 200 before processing?**
Meta's webhook retries if it doesn't receive a 200 within 5 seconds. Processing a message can take longer (Firestore reads, API calls). Sending 200 immediately and processing asynchronously prevents duplicate messages from retry floods.

**Why a persistent HTTPS agent?**
Without connection reuse, each outbound Meta API call re-negotiates a TLS handshake (~100–150ms overhead). The persistent agent keeps connections warm across invocations, saving latency on every single message.

**Why `minInstances: 1`?**
Cloud Functions with zero minimum instances go "cold" after ~15 minutes of inactivity. A cold start for this function takes 3–8 seconds — unacceptable for a live restaurant bot. One always-warm instance costs ~$2/month on the Blaze plan.

---

## License

MIT — see [LICENSE](LICENSE)
