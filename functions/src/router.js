const crypto = require("crypto");
const { sendTextMessage } = require("./services/whatsapp");
const { claimMessage } = require("./services/tapsystem");
const {
  extractDraftId,
  handleDraftOrder,
  extractConfirmId,
  handleConfirmButton,
  extractDraftAction,
  handleDraftAction,
} = require("./handlers/draftOrder");

const FALLBACK_TEXT = "Please order on our website";

async function processMessage(message) {
  const from = message?.from;
  const messageId = message?.id;
  if (typeof from !== "string" || !/^\d{8,15}$/.test(from)) return;
  if (typeof messageId !== "string" || !messageId || messageId.length > 200) return;

  // Duplicate check in TapSystem Postgres. Fail closed: if it cannot be checked, skip.
  const claim = await claimMessage(messageId);
  if (claim.status === "duplicate") return;
  if (claim.status !== "new") {
    console.error("Dedupe unavailable - message skipped");
    return;
  }

  const type = message.type;
  console.log(`Message type: ${type}`);

  if (type === "text") {
    const draftId = extractDraftId(message.text?.body);
    if (draftId) return handleDraftOrder(from, draftId);
    const p = await require("./services/tapsystem").draftPending(from);
    const drafts = p.status === "ok" ? p.data.drafts || [] : [];
    if (drafts.length > 0) {
      await handleDraftOrder(from, drafts[0].orderId);
      if (drafts.length > 1) {
        return sendTextMessage(from, `You have ${drafts.length} pending orders. This is the latest one.`);
      }
      return;
    }
    return sendTextMessage(from, FALLBACK_TEXT);
  }

  if (type === "interactive") {
    const reply =
      message.interactive?.type === "button_reply"
        ? message.interactive.button_reply
        : message.interactive?.type === "list_reply"
          ? message.interactive.list_reply
          : null;
    const id = reply?.id;

    const confirmId = extractConfirmId(id);
    if (confirmId) return handleConfirmButton(from, confirmId);

    const action = extractDraftAction(id);
    if (action) return handleDraftAction(from, action);
  }

  return sendTextMessage(from, FALLBACK_TEXT);
}

async function handleWebhook(req, res) {
  if (req.method === "GET") {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    console.warn("Webhook verification failed");
    return res.status(403).send("Forbidden");
  }

  if (req.method === "POST") {
    if (!validateSignature(req)) {
      console.warn("Invalid webhook signature");
      return res.status(401).send("Unauthorized");
    }
    res.status(200).send("OK");

    try {
      const messages = [];
      for (const entry of req.body?.entry || []) {
        for (const change of entry?.changes || []) {
          for (const m of change?.value?.messages || []) messages.push(m);
        }
      }
      for (const m of messages) {
        try {
          await processMessage(m);
        } catch (err) {
          console.error("Message processing error:", err && err.name);
        }
      }
    } catch (err) {
      console.error("Webhook error:", err && err.name);
    }
    return;
  }

  return res.status(405).send("Method Not Allowed");
}

function validateSignature(req) {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret) {
    console.error("META_APP_SECRET not set - rejecting request");
    return false;
  }

  const signatureHeader = req.headers["x-hub-signature-256"];
  if (!signatureHeader) return false;

  const rawBody = req.rawBody;
  if (!rawBody) return false;

  const expected =
    "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex");

  try {
    return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
  } catch {
    return false;
  }
}

module.exports = { handleWebhook };