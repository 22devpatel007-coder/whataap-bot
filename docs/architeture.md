# Architecture and Workflows

## System overview

```text
Customer on WhatsApp
        │
        ▼
Meta WhatsApp Cloud API
        │ signed webhook
        ▼
Firebase Cloud Function: webhook
        │
        ├── router.js ── validates signature, parses messages, claims IDs
        ├── handlers/draftOrder.js
        │       ├── services/tapsystem.js ──► External TapSystem API
        │       └── services/whatsapp.js ───► Meta Graph API
        └── services/firestore.js ──────────► Firestore conversation logs

External TapSystem
        │ authenticated POST /notify
        ▼
Firebase Cloud Function: notify
        └── services/whatsapp.js ───────────► Meta Graph API
```

`functions/index.js` exports two public HTTPS functions. `webhook` handles Meta verification and incoming WhatsApp events. `notify` accepts a protected server-to-server request from TapSystem to send a WhatsApp text message. Both currently run on Firebase Cloud Functions v2, in `asia-south1`; global settings include `minInstances: 1`, `maxInstances: 10`, 60-second timeout, and 256 MiB memory. The `notify` function overrides `minInstances` to zero.

The TapSystem application, website, payment processing, and staff dashboard are external; their source code is not in this repository.

## Webhook lifecycle

### GET verification

Meta sends `hub.mode`, `hub.verify_token`, and `hub.challenge`. `router.js` compares the mode and token to `WHATSAPP_VERIFY_TOKEN`, returning the challenge on success or HTTP 403 otherwise.

### POST incoming message

1. The router validates `X-Hub-Signature-256` against the raw request body using `META_APP_SECRET`.
2. Invalid or unverifiable signatures receive HTTP 401. If `META_APP_SECRET` is absent, the request is rejected.
3. After successful validation, the router responds HTTP 200 before processing messages.
4. It traverses every entry, change, and message under the payload. Status-only changes naturally produce no messages to process.
5. `processMessage()` validates the sender number (8–15 digits) and message ID (non-empty, maximum 200 characters).
6. It calls TapSystem's deduplication endpoint. Duplicate IDs are skipped. If the check fails, processing fails closed and the message is skipped.
7. Text and interactive replies are dispatched to the draft-order workflow. Other message types and unsupported button/list IDs receive the website-ordering fallback.

Messages within one webhook payload are processed sequentially. Processing errors are logged by error name; the webhook has already returned 200, so Meta will not receive a processing failure response.

## Active website-draft ordering workflow

The website creates a draft order and sends or presents the customer with an order UUID. The customer sends a WhatsApp text in this exact form:

```text
order <UUID>
```

The UUID must match the canonical 8-4-4-4-12 hexadecimal pattern.

### Draft lookup and cart actions

1. `router.js` extracts the UUID and calls `handleDraftOrder()`.
2. `draftOrder.js` calls TapSystem `POST /api/bot/draft/lookup` with `{ orderId, phone }`.
3. TapSystem returns draft/order details. The bot formats the cart and sends it with **Confirm**, **Add item**, and **Remove item** buttons.
4. Button/list reply IDs contain the draft UUID and action data. The router parses supported action IDs and calls `handleDraftAction()`.
5. Add-item and category browsing actions use TapSystem's `/menu` endpoint; cart changes use `/edit`. Removing an item displays an updated cart. User-visible errors distinguish missing, locked, empty, and unavailable drafts.

### Confirmation and payment

1. A Confirm button calls TapSystem `POST /api/bot/draft/confirm` with `{ orderId, phone }`.
2. TapSystem responds with a total and payment URL.
3. The bot sends the payment link to the customer.
4. The bot message says the restaurant will confirm after payment. This repository does **not** receive payment status, save a completed order to Firestore, or submit the order to a POS. Those actions belong to the external TapSystem/website integration.
5. TapSystem can send a later WhatsApp text by calling this bot's `notify` endpoint.

TapSystem HTTP calls use Bearer authentication with `BOT_API_KEY` and an eight-second timeout. The base URL comes from `TAPSYSTEM_URL`.

## TapSystem-to-bot notification endpoint

`notify` accepts only POST requests and requires an `Authorization: Bearer <BOT_API_KEY>` header. The body must contain a 10–15 digit `phone` and non-empty `text` of at most 1,000 characters. Invalid requests receive 400, invalid authorization receives 401, a failed WhatsApp send returns 502, and a successful send returns 200.

The authorization comparison hashes both values and uses `timingSafeEqual`. The endpoint is publicly invokable at the function level so TapSystem can reach it; the bearer key is the application-level access control.

## Firestore usage and legacy implementation

The active draft lookup, cart edits, order confirmation, and deduplication go through TapSystem, not Firestore. However, `whatsapp.js` logs successfully sent outbound messages with `firestore.js` to:

- `conversations/{phone}`: last-message metadata.
- `conversations/{phone}/messages/{autoId}`: message text, sender, and timestamp.

The repository still contains older Firestore-backed session, cart, and order helpers plus handlers for the native Meta catalog, welcome messages, office-number collection, YES/NO checkout, free-text orders, and Gmail staff emails. The current `router.js` does not import or dispatch those handlers. Treat them as legacy/unwired until an explicit change reconnects them.

Firestore Admin SDK calls bypass Firestore Security Rules. Current `firestore.rules` denies direct reads/writes to sessions and orders but permits public reads and writes to conversation documents; that policy should be reviewed before handling real customer data.

## Failure and reliability behavior

- TapSystem calls return status values such as `ok`, `notfound`, `locked`, `empty`, or `error`; transport failures are logged and surfaced to the customer as a retry/help message.
- Deduplication is server-side via TapSystem, not an in-memory Set in this bot. A failed dedup request causes a message to be skipped to avoid processing a message without duplicate protection.
- Signature validation occurs before the 200 acknowledgement. Once a valid POST has received 200, later processing failures are logged but cannot trigger a Meta webhook retry.
- `sendMessage()` in `whatsapp.js` catches Graph API failures, logs them, and returns `null`. The `notify` endpoint checks this result and returns 502.
- Outbound message logging is designed not to affect delivery; Firestore logging failures are caught in `logMessage()`.

## Configuration and planned integrations

The checked-in `functions/.env.example` currently documents WhatsApp and former restaurant/email settings but omits `TAPSYSTEM_URL` and `BOT_API_KEY`, both required by the active workflow. Add them to deployment configuration securely; never place real credentials in source or docs.

The owner has discussed moving from Firebase to AWS and connecting a POS. Neither is implemented here. Any migration must account for both functions, signature handling, TapSystem integration, Firestore conversation logging, configuration/secrets, and deployment. A POS integration additionally needs the POS provider's supported API, product mapping, idempotent order submission, explicit payment/order statuses, and failure/retry handling.

