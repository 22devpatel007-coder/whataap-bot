# Project Structure

This repository contains a Firebase-hosted WhatsApp bot that connects to an external TapSystem service for draft-order data and message deduplication. The separate TapSystem application and staff dashboard are not included here.

```text
.
├── .gitignore
├── LICENSE
├── README.md
├── firebase.json
├── firestore.rules
├── firestore.indexes.json
├── docs/
│   ├── strture.md
│   ├── context.md
│   ├── claude.md
│   └── architeture.md
└── functions/
    ├── index.js
    ├── package.json
    ├── .env.example
    ├── src/
    │   ├── router.js
    │   ├── config/
    │   │   └── catalog.js
    │   ├── handlers/
    │   │   ├── draftOrder.js
    │   │   ├── notify.js
    │   │   ├── welcome.js
    │   │   ├── buttonReply.js
    │   │   ├── listReply.js
    │   │   ├── order.js
    │   │   ├── orderConfirmation.js
    │   │   ├── officeNumber.js
    │   │   ├── textOrder.js
    │   │   └── fallback.js
    │   └── services/
    │       ├── whatsapp.js
    │       ├── tapsystem.js
    │       ├── firestore.js
    │       └── mailer.js
    └── scripts/
        └── generate-catalog-images.js
```

## What belongs where

- `functions/index.js` initializes Firebase Admin, configures Cloud Functions v2, and exports the public `webhook` and `notify` HTTPS functions.
- `functions/src/router.js` handles Meta verification and inbound webhooks. It validates signatures, validates/iterates message events, claims message IDs through TapSystem, then routes draft-order text and interactive replies.
- `functions/src/handlers/draftOrder.js` implements the active website-draft flow: retrieve an order draft, display its cart, browse/add/remove items, and confirm the draft to obtain a payment link.
- `functions/src/handlers/notify.js` exposes the authenticated TapSystem-to-bot endpoint for sending one WhatsApp text message.
- `functions/src/services/tapsystem.js` calls the external TapSystem API for draft lookup, confirmation, menu data, edits, and deduplication.
- `functions/src/services/whatsapp.js` constructs outbound WhatsApp messages and calls Meta Graph API v22.0. Successful outbound messages are also logged through Firestore.
- `functions/src/services/firestore.js` contains older session/cart/order helpers and the current conversation-message logging helper.
- `functions/src/handlers/` also contains the earlier catalog, list-cart, welcome, and free-text order flow. Those handlers are still in the repository but are not dispatched by the current router.
- `functions/src/services/mailer.js` and `functions/src/config/catalog.js` support the earlier Firebase order flow; they are not used by the current draft-order route.
- `functions/scripts/generate-catalog-images.js` downloads generated food images into an ignored output directory.
- `firebase.json`, `firestore.rules`, and `firestore.indexes.json` configure Firebase Hosting, Functions, Firestore, and emulators.
- `functions/.env.example` documents WhatsApp and business settings, but does not yet list the `TAPSYSTEM_URL` and `BOT_API_KEY` variables required by the active TapSystem integration.

## Current implementation notes

- The active text flow expects `order <UUID>`; it does not use greeting keywords or the old native-catalog welcome flow.
- Interactive button/list IDs are parsed for draft confirmation and draft menu/edit actions.
- Invalid/unrecognized messages receive the website-ordering fallback.
- The bot still runs on Firebase and still uses Firestore for conversation logs. AWS deployment and POS integration are not present in the repository.
- `README.md` primarily describes the previous Firebase catalog/cart flow and is not an accurate guide to the current router behavior. Use `context.md` and `architeture.md` for current behavior.

