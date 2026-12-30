async function lookupDraft(orderId, phone) {
  const base = process.env.TAPSYSTEM_URL;
  const key = process.env.BOT_API_KEY;
  if (!base || !key) {
    console.error("TAPSYSTEM_URL or BOT_API_KEY missing");
    return { status: "error" };
  }
  try {
    const res = await fetch(`${base}/api/bot/draft/lookup`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ orderId, phone }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { status: "notfound" };
    if (!res.ok) return { status: "error" };
    return { status: "ok", cart: await res.json() };
  } catch (err) {
    console.error("lookupDraft failed:", err.name);
    return { status: "error" };
  }
}

async function confirmDraft(orderId, phone) {
  const base = process.env.TAPSYSTEM_URL;
  const key = process.env.BOT_API_KEY;
  if (!base || !key) {
    console.error("TAPSYSTEM_URL or BOT_API_KEY missing");
    return { status: "error" };
  }
  try {
    const res = await fetch(`${base}/api/bot/draft/confirm`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ orderId, phone }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { status: "notfound" };
    if (!res.ok) return { status: "error" };
    return { status: "ok", pay: await res.json() };
  } catch (err) {
    console.error("confirmDraft failed:", err.name);
    return { status: "error" };
  }
}
async function postDraft(path, body) {
  const base = process.env.TAPSYSTEM_URL;
  const key = process.env.BOT_API_KEY;
  if (!base || !key) {
    console.error("TAPSYSTEM_URL or BOT_API_KEY missing");
    return { status: "error" };
  }
  try {
    const res = await fetch(`${base}/api/bot/draft/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { status: "notfound" };
    if (res.status === 409) return { status: "locked" };
    if (res.status === 422) return { status: "empty" };
    if (!res.ok) return { status: "error" };
    return { status: "ok", data: await res.json() };
  } catch (err) {
    console.error(`draft ${path} failed:`, err.name);
    return { status: "error" };
  }
}

const draftMenu = (orderId, phone, opts = {}) =>
  postDraft("menu", { orderId, phone, ...opts });

const draftPending = (phone) => postDraft("pending", { phone });

const draftEdit = (orderId, phone, action, menuItemId) =>
  postDraft("edit", { orderId, phone, action, menuItemId });

async function claimMessage(messageId) {
  const base = process.env.TAPSYSTEM_URL;
  const key = process.env.BOT_API_KEY;
  if (!base || !key) {
    console.error("TAPSYSTEM_URL or BOT_API_KEY missing");
    return { status: "error" };
  }
  try {
    const res = await fetch(`${base}/api/bot/dedupe`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messageId }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { status: "error" };
    const j = await res.json();
    return { status: j.duplicate ? "duplicate" : "new" };
  } catch (err) {
    console.error("claimMessage failed:", err.name);
    return { status: "error" };
  }
}
module.exports = { lookupDraft, confirmDraft, draftMenu, draftEdit, draftPending, claimMessage };