const https = require("https");
const axios = require("axios");

const GRAPH_API_BASE = "https://graph.facebook.com/v22.0";

// Persistent HTTPS agent — reuses TLS connections across all warm-instance
// invocations instead of re-negotiating the handshake every time (~100-150ms
// saved per API call). Works reliably with minInstances:1.
const httpsAgent = new https.Agent({
  keepAlive:      true,
  maxSockets:     25,   // concurrent connections to Meta's API
  maxFreeSockets: 5,    // idle connections to keep open
  keepAliveMsecs: 3000, // send TCP keep-alive probes every 3s
});

// Single axios instance — reused across warm function invocations
const api = axios.create({
  baseURL:    GRAPH_API_BASE,
  headers:    { "Content-Type": "application/json" },
  timeout:    10000,
  httpsAgent,
});

function getAuthHeader() {
  return { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` };
}

function getPhoneNumberId() {
  return process.env.WHATSAPP_PHONE_NUMBER_ID;
}

/**
 * Sends the welcome message: branded banner image + body text + 3 reply buttons.
 */
async function sendWelcomeMessage(to) {
  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      header: {
        type: "image",
        image: {
          id: process.env.CAFE_IMAGE_MEDIA_ID,
        },
      },
      body: {
        text: "👋 Welcome to our restaurant!\n\nWe're delighted to have you here. How can we help you today?",
      },
      footer: {
        text: "Tap a button below to get started",
      },
      action: {
        buttons: [
          {
            type: "reply",
            reply: { id: "btn_explore_menu", title: "🍽️ Explore Menu" },
          },
          {
            type: "reply",
            reply: { id: "btn_contact_us", title: "📞 Contact Us" },
          },
          {
            type: "reply",
            reply: { id: "btn_our_location", title: "📍 Our Location" },
          },
        ],
      },
    },
  };

  return sendMessage(payload);
}

/**
 * Sends the interactive list menu with all menu items grouped by category.
 *
 * WhatsApp constraints:
 *   - Max 10 sections
 *   - Max 10 rows per section
 *   - Row title max 24 characters
 *
 * Each row has: id (unique), title (item name), description (price).
 * When tapped, the id and title are sent back as a list_reply event — handled
 * by listReply.js which adds the item to the customer's Firestore cart.
 *
 * Populate the sections array below with your menu categories and items.
 *
 * Example row format:
 *   { id: "i_item_name", title: "Item Display Name", description: "Rs. 100" }
 */
async function sendMenuCategoryButtons(to) {
  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      header: { type: "text", text: "🍽️ Our Menu" },
      body: {
        text: "Browse our full menu and tap any item to add it to your cart. 😊",
      },
      footer: { text: `📞 ${process.env.CAFE_PHONE}  |  10 AM – 10 PM` },
      action: {
        button: "View Full Menu",
        sections: [
          // ── Add your menu sections here ───────────────────────────────────
          // Each section = one category. Each row = one menu item.
          //
          // {
          //   title: "🍔 Burgers",
          //   rows: [
          //     { id: "i_classic_burger", title: "Classic Burger", description: "Rs. 120" },
          //     { id: "i_cheese_burger",  title: "Cheese Burger",  description: "Rs. 140" },
          //   ],
          // },
          // {
          //   title: "🍕 Pizza",
          //   rows: [
          //     { id: "i_margherita",  title: "Margherita Pizza", description: "Rs. 200" },
          //     { id: "i_veg_supreme", title: "Veg Supreme Pizza", description: "Rs. 220" },
          //   ],
          // },
        ],
      },
    },
  };
  return sendMessage(payload);
}

/**
 * Sends a plain text message to the customer.
 */
async function sendTextMessage(to, text) {
  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "text",
    text: { body: text },
  };

  return sendMessage(payload);
}

/**
 * Extracts a human-readable preview string from an outbound payload.
 * Used only for dashboard logging — never affects message delivery.
 */
function extractPreview(payload) {
  try {
    const { type, interactive, text, document: doc } = payload;
    if (type === "text")     return text.body;
    if (type === "document") return `[PDF: ${doc.filename}]`;
    if (type === "interactive") {
      if (interactive.type === "catalog_message") return interactive.body?.text || "[Catalog menu]";
      return interactive.body?.text || "[Interactive message]";
    }
    return `[${type}]`;
  } catch {
    return "[message]";
  }
}

/**
 * Internal helper — makes the POST request to Meta Graph API.
 * Catches all errors and logs them. Never throws.
 */
async function sendMessage(payload) {
  const phoneNumberId = getPhoneNumberId();
  try {
    const response = await api.post(
      `/${phoneNumberId}/messages`,
      payload,
      { headers: getAuthHeader() }
    );
    console.log("Message sent | id:", response.data?.messages?.[0]?.id);
    return response.data;
  } catch (error) {
    const err = error.response?.data || error.message;
    console.error("Failed to send WhatsApp message:", JSON.stringify(err));
    return null;
  }
}

/**
 * Sent immediately after a customer taps a menu item (adds it to cart).
 * Shows the item added + current cart totals + 3 action buttons.
 */
async function sendCartUpdate(to, itemName, itemPrice, cart) {
  const totalItems = cart.reduce((sum, i) => sum + i.qty, 0);
  const totalPrice = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: {
        text:
          `Added to cart!\n\n` +
          `*${itemName}* - Rs. ${itemPrice}\n\n` +
          `Cart: ${totalItems} item${totalItems > 1 ? "s" : ""} | Rs. ${totalPrice} total`,
      },
      action: {
        buttons: [
          { type: "reply", reply: { id: "cart_add_more", title: "Add More Items" } },
          { type: "reply", reply: { id: "cart_view",     title: "View Cart"       } },
          { type: "reply", reply: { id: "cart_checkout", title: "Checkout"        } },
        ],
      },
    },
  };
  return sendMessage(payload);
}

/**
 * Shows the customer's full cart with all items, quantities, and total.
 */
async function sendCartSummary(to, cart) {
  const totalItems = cart.reduce((sum, i) => sum + i.qty, 0);
  const totalPrice = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  const itemLines = cart
    .map((i) => `- ${i.name}${i.qty > 1 ? ` x${i.qty}` : ""} - Rs. ${i.price * i.qty}`)
    .join("\n");

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: {
        text:
          `Your Cart\n\n${itemLines}\n\n` +
          `Items: ${totalItems} | Total: Rs. ${totalPrice}`,
      },
      action: {
        buttons: [
          { type: "reply", reply: { id: "cart_add_more", title: "Add More Items" } },
          { type: "reply", reply: { id: "cart_checkout", title: "Checkout"        } },
        ],
      },
    },
  };
  return sendMessage(payload);
}

/**
 * Sends the final order summary asking the customer to confirm with YES or NO.
 */
async function sendCheckoutPrompt(to, cart) {
  const totalPrice = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const itemLines = cart
    .map((i) => `- ${i.name}${i.qty > 1 ? ` x${i.qty}` : ""} - Rs. ${i.price * i.qty}`)
    .join("\n");

  const text =
    `Confirm Your Order\n\n` +
    `${itemLines}\n\n` +
    `*Total: Rs. ${totalPrice}*\n\n` +
    `Reply *YES* to place your order or *NO* to cancel.`;

  return sendTextMessage(to, text);
}

/**
 * Sends the native WhatsApp catalog message.
 *
 * Requires the catalog to be linked to the WhatsApp phone number in Meta
 * Commerce Manager. Customers see all items with photos, prices, and +/−
 * quantity buttons — a native shopping experience inside WhatsApp.
 *
 * Orders placed via catalog come back as webhook type "order" → handled by
 * handlers/order.js.
 *
 * The thumbnail_product_retailer_id sets the cover image shown in the chat
 * before the customer opens the catalog. Set it to a popular/visual item.
 */
async function sendCatalogMessage(to) {
  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "catalog_message",
      body: {
        text: "🍽️ Browse our full menu below!\n\nTap any item to view details and add to your cart. When you're ready, place your order directly from WhatsApp. 😊",
      },
      footer: {
        text: "Freshly made with love",
      },
      action: {
        name: "catalog_message",
        parameters: {
          // Set this to the retailer_id of the item you want as the catalog cover
          thumbnail_product_retailer_id: "your_featured_item_retailer_id",
        },
      },
    },
  };
  return sendMessage(payload);
}

/**
 * Sends text + one Confirm button. Button id = "confirm:<orderId>".
 */
async function sendConfirmButton(to, text, orderId) {
  return sendMessage({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text },
      action: {
        buttons: [
          { type: "reply", reply: { id: `confirm:${orderId}`, title: "Confirm" } },
        ],
      },
    },
  });
}

const cut = (s, n) => {
  const t = String(s);
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

/**
 * Draft cart text + 3 buttons. IDs: confirm:<id>, add:<id>, rmenu:<id>.
 */
async function sendDraftCart(to, text, orderId) {
  return sendMessage({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: cut(text, 1024) },
      action: {
        buttons: [
          { type: "reply", reply: { id: `confirm:${orderId}`, title: "Confirm" } },
          { type: "reply", reply: { id: `add:${orderId}`, title: "Add item" } },
          { type: "reply", reply: { id: `rmenu:${orderId}`, title: "Remove item" } },
        ],
      },
    },
  });
}

function sendList(to, body, button, title, rows) {
  return sendMessage({
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: body },
      action: { button, sections: [{ title, rows }] },
    },
  });
}

/**
 * Category list (max 9 rows + "More"). IDs: cat:<id>:<categoryId>, more:<id>:<page>.
 */
async function sendCategoryList(to, orderId, categories, page, hasMore) {
  const rows = categories.map((c) => ({
    id: `cat:${orderId}:${c.id}`,
    title: cut(c.name, 24),
  }));
  if (hasMore) rows.push({ id: `more:${orderId}:${page + 1}`, title: "More categories" });
  return sendList(to, "Choose a category", "Categories", "Categories", rows);
}

/**
 * mode "add": rows from menu items {id,name,price} -> item:<id>:<menuItemId>
 * mode "rm":  rows from cart lines {menuItemId,name,quantity,totalPrice} -> rm:<id>:<menuItemId>
 * Max 10 rows (WhatsApp limit).
 */
async function sendItemList(to, orderId, entries, mode) {
  const rows = entries.slice(0, 10).map((e) =>
    mode === "add"
      ? { id: `item:${orderId}:${e.id}`, title: cut(e.name, 24), description: `₹${e.price}` }
      : {
          id: `rm:${orderId}:${e.menuItemId}`,
          title: cut(e.name, 24),
          description: `x${e.quantity} - ₹${e.totalPrice}`,
        }
  );
  return sendList(
    to,
    mode === "add" ? "Tap an item to add 1" : "Tap an item to remove 1",
    mode === "add" ? "Items" : "Remove",
    mode === "add" ? "Items" : "Your cart",
    rows
  );
}

module.exports = {
  sendDraftCart,
  sendCategoryList,
  sendItemList,
  sendConfirmButton,
  sendWelcomeMessage,
  sendMenuCategoryButtons,
  sendCartUpdate,
  sendCartSummary,
  sendCheckoutPrompt,
  sendCatalogMessage,
  sendTextMessage,
};
