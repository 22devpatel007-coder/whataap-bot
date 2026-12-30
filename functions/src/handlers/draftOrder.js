const {
  sendTextMessage,
  sendDraftCart,
  sendCategoryList,
  sendItemList,
} = require("../services/whatsapp");
const { lookupDraft, confirmDraft, draftMenu, draftEdit } = require("../services/tapsystem");

const DRAFT_RE = /^order\s+([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function extractDraftId(text) {
  const m = DRAFT_RE.exec((text || "").trim());
  return m ? m[1].toLowerCase() : null;
}

async function handleDraftOrder(from, orderId) {
  const r = await lookupDraft(orderId, from);

  if (r.status === "notfound") {
    return sendTextMessage(
      from,
      "Sorry, we could not find this order for your number. Please place it again from our website."
    );
  }
  if (r.status !== "ok") {
    return sendTextMessage(from, "Something went wrong. Please try again in a few minutes.");
  }

  return sendDraftCart(from, cartText(r.cart), orderId);
}
const CONFIRM_RE = /^confirm:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function extractConfirmId(buttonId) {
  const m = CONFIRM_RE.exec(buttonId || "");
  return m ? m[1].toLowerCase() : null;
}

async function handleConfirmButton(from, orderId) {
  const r = await confirmDraft(orderId, from);

  if (r.status === "notfound") {
    return sendTextMessage(
      from,
      "Sorry, we could not find this order for your number. Please place it again from our website."
    );
  }
  if (r.status !== "ok") {
    return sendTextMessage(from, "Something went wrong. Please try again in a few minutes.");
  }

  return sendTextMessage(
    from,
    `Please pay *₹${r.pay.total}* using this link:\n${r.pay.payUrl}\n\n` +
      `After you pay, the restaurant will confirm your order here.`
  );
}

function cartText(c) {
  const lines = c.items.map(
    (i) => `• ${i.name} x${i.quantity} - ₹${i.totalPrice}${i.note ? ` (${i.note})` : ""}`
  );
  return (
    `Hi ${c.customerName}! 👋\n\nYour order *${c.orderNumber}*:\n\n` +
    `${lines.join("\n")}\n\n` +
    (Number(c.taxAmount) > 0 ? `Tax: ₹${c.taxAmount}\n` : "") +
    `*Total: ₹${c.total}*`
  );
}

const FAIL = {
  notfound: "Sorry, we could not find this order for your number. Please place it again from our website.",
  locked: "This order is already sent for payment and can no longer be changed.",
  empty: "Your order must keep at least one item.",
  error: "Something went wrong. Please try again in a few minutes.",
};
const fail = (from, status) => sendTextMessage(from, FAIL[status] || FAIL.error);

const U = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ACTION_RE = new RegExp(`^(add|rmenu|cat|more|item|rm):(${U})(?::([^:]+))?$`, "i");
const UUID_RE = new RegExp(`^${U}$`, "i");

function extractDraftAction(id) {
  const m = ACTION_RE.exec(id || "");
  if (!m) return null;
  const kind = m[1].toLowerCase();
  const arg = m[3] || null;
  if (["cat", "item", "rm"].includes(kind)) {
    if (!arg || !UUID_RE.test(arg)) return null;
    return { kind, orderId: m[2].toLowerCase(), arg: arg.toLowerCase() };
  }
  if (kind === "more") {
    if (!arg || !/^\d{1,2}$/.test(arg)) return null;
    return { kind, orderId: m[2].toLowerCase(), arg };
  }
  if (arg) return null;
  return { kind, orderId: m[2].toLowerCase(), arg: null };
}

async function handleDraftAction(from, a) {
  const { kind, orderId, arg } = a;

  if (kind === "add" || kind === "more") {
    const page = kind === "more" ? Number(arg) : 0;
    const r = await draftMenu(orderId, from, { page });
    if (r.status !== "ok") return fail(from, r.status);
    if (!r.data.categories.length) {
      return sendTextMessage(from, "No menu items are available right now.");
    }
    return sendCategoryList(from, orderId, r.data.categories, page, r.data.hasMore);
  }

  if (kind === "cat") {
    const r = await draftMenu(orderId, from, { categoryId: arg });
    if (r.status !== "ok") return fail(from, r.status);
    if (!r.data.items.length) {
      return sendTextMessage(from, "No items are available in this category right now.");
    }
    return sendItemList(from, orderId, r.data.items, "add");
  }

  if (kind === "rmenu") {
    const r = await lookupDraft(orderId, from);
    if (r.status !== "ok") return fail(from, r.status);
    return sendItemList(from, orderId, r.cart.items, "rm");
  }

  // item (add 1) or rm (remove 1)
  const r = await draftEdit(orderId, from, kind === "item" ? "add" : "remove", arg);
  if (r.status !== "ok") return fail(from, r.status);
  return sendDraftCart(from, cartText(r.data), orderId);
}

module.exports = {
  extractDraftId,
  handleDraftOrder,
  extractConfirmId,
  handleConfirmButton,
  extractDraftAction,
  handleDraftAction,
};