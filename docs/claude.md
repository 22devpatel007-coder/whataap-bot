# Agent Working Instructions

Use this file as project-specific guidance when an LLM or coding agent works in this repository.

## Before changing code

1. Read `docs/context.md` and `docs/architeture.md` for current behavior. `README.md` describes an older implementation and may be stale.
2. Trace the relevant route from `functions/src/router.js` through its handler and service before editing.
3. Treat the checked-in implementation as the source of truth; verify that a feature is actually wired up rather than relying on the older README.
4. The active route is the TapSystem website-draft flow in `draftOrder.js`, not the legacy Firestore catalog/cart flow. Do not assume AWS hosting or POS integration has been implemented.

## Implementation principles

- Make the smallest change that fully addresses the request.
- Follow the existing CommonJS style and established handler/service boundaries.
- Keep secrets in environment configuration, never in code, examples with real values, or logs.
- Treat customer phone numbers and conversation contents as sensitive operational data.
- Preserve TapSystem-backed deduplication and its fail-closed behavior unless the task explicitly changes it.
- Make order creation and external POS delivery idempotent if implementing integrations; webhook or worker retries must not create duplicate orders.
- Preserve prompt, confirmation, and failure behavior for customers unless the requested change explicitly alters it.
- Report integration and persistence failures clearly. Do not present an order as successfully delivered to a POS if that delivery failed.
- Update relevant documentation whenever deployment, configuration, state, or customer-facing behavior changes.

## Validate changes

The project currently has no test script in `functions/package.json`. Use the narrowest available validation for a change; for JavaScript edits, at minimum check syntax for changed files with Node.js. For behavior changes, add focused tests if a test framework is introduced or already available. Do not claim tests were run unless they were.

## Known areas requiring care

- `functions/src/router.js`: validates signatures before acknowledging valid POST requests; processes each message with TapSystem-backed deduplication and fails closed if dedup cannot be checked.
- `functions/src/handlers/draftOrder.js`: active draft lookup, edit, menu, confirmation, and payment-link workflow.
- `functions/src/services/tapsystem.js`: external TapSystem API contract for drafts and deduplication; requires `TAPSYSTEM_URL` and `BOT_API_KEY`.
- `functions/src/handlers/notify.js`: authenticated TapSystem-to-bot WhatsApp notification endpoint.
- `functions/src/services/whatsapp.js`: sends WhatsApp messages and writes outbound conversation logs through Firestore.
- `functions/src/services/firestore.js`, `officeNumber.js`, `order.js`, `orderConfirmation.js`, and `textOrder.js`: legacy session/order flow, not dispatched by the active router.
- `firestore.rules`: conversation documents currently have broad public read/write permissions.
- `functions/.env.example` is missing `TAPSYSTEM_URL` and `BOT_API_KEY`, although current code requires them.
- `README.md` contains architecture and feature descriptions from the older flow and should not be treated as authoritative for current routing.

