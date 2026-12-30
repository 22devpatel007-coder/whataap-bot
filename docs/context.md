# Project Context for LLMs and Agents

## Purpose

This project is a Node.js WhatsApp bot. Customers interact with it in WhatsApp; Meta delivers incoming events to a webhook; the bot responds through Meta's WhatsApp Cloud API. The current backend is deployed as Firebase Cloud Functions. The active order workflow retrieves and edits website-created draft orders through an external TapSystem API.

The owner has said they use or plan to use AWS instead of Firebase and have a POS system. Treat AWS hosting, AWS persistence, and POS order submission as **future requirements**, not as features already implemented in this repository. Before implementing those integrations, identify the POS vendor and its supported order-ingestion interface. The TapSystem application itself is external and is not included in this repository.

## Current technology and runtime

- Node.js 22, CommonJS modules.
- Firebase Cloud Functions v2, configured for `asia-south1`.
- Cloud Firestore via Firebase Admin SDK, currently used for outbound conversation logging and retained legacy session/order functions.
- Meta WhatsApp Cloud API, Graph API v22.0.
- External TapSystem HTTP API, configured in code through `TAPSYSTEM_URL` and `BOT_API_KEY`.
- Nodemailer with Gmail SMTP remains in the repository for the legacy order flow.
- Dependencies and scripts are listed in `functions/package.json`.

## Main runtime flow

1. Meta calls the public `webhook` function exported by `functions/index.js`.
2. `functions/src/router.js` handles GET verification or POST message events.
3. For POST, the router validates `X-Hub-Signature-256` using `META_APP_SECRET`. Invalid signatures receive HTTP 401; valid requests receive HTTP 200 before message processing begins.
4. The router traverses all entries, changes, and messages in the payload. It validates each sender phone and message ID, then claims the ID through TapSystem before processing. If the dedup service is unavailable, the message is skipped.
5. Text containing `order <UUID>` triggers a TapSystem draft lookup and a WhatsApp cart summary with Confirm/Add item/Remove item actions.
6. Interactive replies invoke TapSystem draft/menu/edit operations or confirm the draft and return a payment link.
7. TapSystem can call the separate public `notify` function to send a WhatsApp text after authenticating with the shared bearer key.

The current router does not retrieve the customer cart or order from Firestore. The older Firestore session/cart/order code remains in the repository but is not used by the current webhook route.

## Configuration and sensitive data

See `functions/.env.example` for variable names. It includes Meta access and verification credentials, the Meta app secret, catalog ID, restaurant phone/address, Gmail SMTP credentials, staff email, and welcome image media ID.

- Never put real credentials in source files or documentation.
- `.env` is ignored by `.gitignore`; `.env.example` contains placeholders.
- The active TapSystem service also requires `TAPSYSTEM_URL` and `BOT_API_KEY`, but they are currently missing from `.env.example`. Treat them as required configuration and do not commit real values.
- The router rejects webhook POST requests if `META_APP_SECRET` is absent or the signature cannot be validated.
- Customer phone numbers are sent to TapSystem for draft lookup/edit/confirmation and are written to conversation logs in Firestore. Handle them as personal data.
- Current `firestore.rules` denies client access to orders and sessions, but permits public reads and writes to conversation documents. Review and restrict these rules before exposing real customer conversation data.

## Constraints and known gaps

- `README.md` describes an earlier catalog/cart workflow and makes claims that do not match the current router. Verify code paths before relying on it.
- The active webhook accepts the draft order ID only in the text format `order <UUID>`; arbitrary text, greetings, and unsupported events receive the website-ordering fallback.
- TapSystem API calls use an eight-second timeout. The service converts HTTP and network failures to statuses; the handler returns retry/help text for errors.
- Message deduplication is external: `claimMessage()` calls TapSystem. The router fails closed and skips the message if the claim endpoint is misconfigured or unavailable.
- A successful draft confirmation returns a payment URL. This repository does not itself verify payment, persist the completed order in Firestore, or submit it to a POS. The customer-facing text says the restaurant will confirm after payment; that later notification can use `notify`.
- `notify` is public at the function URL but requires a Bearer `BOT_API_KEY`; it accepts only POST, checks the phone/text fields, and returns 502 if WhatsApp sending fails.
- `whatsapp.js` logs outbound messages through Firestore. Firestore is therefore still used even though the current draft cart and deduplication use TapSystem.
- Older welcome/catalog/list-cart/text-order handlers, Firestore order/session helpers, and mailer remain in the tree but are not imported by the active router.
- `TAPSYSTEM_URL` and `BOT_API_KEY` must be added to deployment configuration; the checked-in `.env.example` is currently incomplete for the active flow.

## Guidance for future changes

- Keep current behavior and future migration plans clearly distinguished.
- Preserve the distinction between signature validation and acknowledgement: reject invalid signatures with 401, then acknowledge valid POST requests before processing.
- Keep message deduplication fail-closed unless the product owner explicitly chooses another reliability trade-off.
- Make order submissions idempotent so retries cannot create duplicate POS orders.
- Do not log or expose access tokens, app secrets, SMTP passwords, or unnecessary customer data.
- If replacing Firebase, update both Cloud Function endpoints, conversation logging, deployment entry points, configuration, local development workflow, and deployment documentation—not only database calls.
- Prefer focused tests for webhook routing, state transitions, order persistence, and failure/retry behavior when adding those capabilities.

