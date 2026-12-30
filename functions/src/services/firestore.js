const admin = require("firebase-admin");

/**
 * Saves an incoming catalog order to the Firestore `orders` collection.
 * Returns the auto-generated document ID.
 */
async function saveOrder(customerPhone, orderData, officeNumber = null) {
  const db = admin.firestore();

  const items = orderData.product_items.map((item) => ({
    productId: item.product_retailer_id,
    quantity: item.quantity,
    price: item.item_price,
    currency: item.currency,
  }));

  const total = orderData.product_items.reduce((sum, item) => {
    return sum + parseFloat(item.item_price) * item.quantity;
  }, 0);

  const orderDoc = {
    customerPhone,
    items,
    total: parseFloat(total.toFixed(2)),
    status: "received",
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
    catalogId: orderData.catalog_id || "",
    customerNote: orderData.text || "",
    ...(officeNumber && { officeNumber }),
  };

  const docRef = await db.collection("orders").add(orderDoc);
  console.log(`Order saved | ID: ${docRef.id} | Customer: +${customerPhone} | Total: ₹${orderDoc.total}`);
  return docRef.id;
}

/**
 * Marks a customer as awaiting order (just received the menu PDF).
 * State expires automatically after 24 hours.
 */
async function setAwaitingOrder(customerPhone) {
  const db = admin.firestore();
  await db.collection("sessions").doc(customerPhone).set({
    state: "awaiting_order",
    updatedAt: new Date(),
  });
}

/**
 * Returns the session doc for a customer, or null if none / expired.
 * Treats sessions older than 24 hours as expired.
 */
async function getSession(customerPhone) {
  const db = admin.firestore();
  const doc = await db.collection("sessions").doc(customerPhone).get();
  if (!doc.exists) return null;

  const data = doc.data();
  const updatedAt = data.updatedAt?.toDate?.();
  if (updatedAt) {
    const ageMs = Date.now() - updatedAt.getTime();
    if (ageMs > 24 * 60 * 60 * 1000) {
      await db.collection("sessions").doc(customerPhone).delete();
      return null;
    }
  }
  return data;
}

/**
 * Clears the session for a customer (after order is taken or reset).
 */
async function clearSession(customerPhone) {
  const db = admin.firestore();
  await db.collection("sessions").doc(customerPhone).delete();
}

/**
 * Saves a text-based order (customer typed their order).
 * Returns the auto-generated document ID.
 */
async function saveTextOrder(customerPhone, orderText, officeNumber = null) {
  const db = admin.firestore();
  const orderDoc = {
    customerPhone,
    orderText,
    type: "text_order",
    status: "received",
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
    ...(officeNumber && { officeNumber }),
  };
  const docRef = await db.collection("orders").add(orderDoc);
  console.log(`Text order saved | ID: ${docRef.id} | Customer: +${customerPhone}`);
  return docRef.id;
}

/**
 * Firestore-backed deduplication — cross-instance safe.
 *
 * NOT used by the current router (which uses a faster in-memory Set).
 * Kept as a production safety net for high-traffic scenarios where
 * multiple Cloud Run instances may be active simultaneously.
 *
 * To activate: replace the isDuplicate() call in router.js with this function.
 */
async function deduplicateMessage(messageId) {
  const db = admin.firestore();
  const ref = db.collection("processed_messages").doc(messageId);
  try {
    const result = await db.runTransaction(async (t) => {
      const doc = await t.get(ref);
      if (doc.exists) return false;
      t.set(ref, { processedAt: admin.firestore.FieldValue.serverTimestamp() });
      return true;
    });
    return result;
  } catch {
    return true; // Fail open — process the message if dedup fails
  }
}

/**
 * Adds one unit of an item to the customer's cart (stored in their session).
 * If the item is already in the cart, its quantity is incremented by 1.
 * Uses a Firestore transaction to prevent race conditions.
 * Returns the updated cart array.
 */
async function addToCart(phone, item) {
  const db = admin.firestore();
  const ref = db.collection("sessions").doc(phone);
  let updatedCart;

  await db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    const data = doc.exists ? doc.data() : {};
    const cart = data.cart || [];

    const idx = cart.findIndex((c) => c.id === item.id);
    if (idx >= 0) {
      cart[idx] = { ...cart[idx], qty: cart[idx].qty + 1 };
    } else {
      cart.push({ id: item.id, name: item.name, price: item.price, qty: 1 });
    }

    updatedCart = cart;
    t.set(ref, { state: "browsing", cart, updatedAt: new Date() });
  });

  return updatedCart;
}

/**
 * Transitions the session to "confirming" state — customer has tapped Checkout
 * and is waiting to reply YES/NO.
 */
async function setConfirmingState(phone) {
  const db = admin.firestore();
  await db.collection("sessions").doc(phone).update({
    state: "confirming",
    updatedAt: new Date(),
  });
}

/**
 * Saves a confirmed cart order to the Firestore `orders` collection.
 * Returns the auto-generated document ID.
 */
async function saveCartOrder(phone, cart, officeNumber = null) {
  const db = admin.firestore();
  const total = cart.reduce((sum, i) => sum + i.price * i.qty, 0);

  const orderDoc = {
    customerPhone: phone,
    items: cart.map((i) => ({ name: i.name, quantity: i.qty, price: i.price })),
    total,
    status: "received",
    type: "cart_order",
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
    ...(officeNumber && { officeNumber }),
  };

  const docRef = await db.collection("orders").add(orderDoc);
  console.log(`Cart order saved | ID: ${docRef.id} | Customer: +${phone} | Total: Rs. ${total}`);
  return docRef.id;
}

/**
 * Transitions the session to "awaiting_office_number" state.
 *
 * Cart orders  → update() preserves the existing cart array in the session.
 * Catalog/text → set() writes a fresh session containing the pending order data.
 *
 * @param {string} phone            - Customer phone number
 * @param {string} pendingOrderType - "cart" | "catalog" | "text"
 * @param {object} extra            - Extra fields (pendingOrderData / pendingOrderText)
 */
async function setAwaitingOfficeNumber(phone, pendingOrderType, extra = {}) {
  const db = admin.firestore();
  const ref = db.collection("sessions").doc(phone);

  const data = {
    state: "awaiting_office_number",
    pendingOrderType,
    updatedAt: new Date(),
    ...extra,
  };

  if (pendingOrderType === "cart") {
    await ref.update(data);
  } else {
    await ref.set(data);
  }
}

/**
 * Logs a message to the conversations/{phone}/messages subcollection
 * and updates the conversation document's last-message metadata.
 *
 * Designed to be called fire-and-forget — catches all errors internally
 * so a logging failure never interrupts the bot response.
 *
 * @param {string} phone  - Customer phone e.g. "919876543210"
 * @param {string} text   - Human-readable message text or preview
 * @param {string} sender - "customer" | "bot"
 */
async function logMessage(phone, text, sender) {
  try {
    const db      = admin.firestore();
    const convRef = db.collection("conversations").doc(phone);
    const msgRef  = convRef.collection("messages").doc();
    const ts      = admin.firestore.FieldValue.serverTimestamp();

    const batch = db.batch();
    batch.set(msgRef, { text, sender, timestamp: ts });
    batch.set(convRef, {
      lastMessageTime:   ts,
      lastMessageText:   text.length > 80 ? text.substring(0, 80) + "…" : text,
      lastMessageSender: sender,
      isDone:            false,
    }, { merge: true });

    await batch.commit();
  } catch (err) {
    console.error("logMessage failed:", err.message);
  }
}

module.exports = {
  saveOrder,
  saveTextOrder,
  setAwaitingOrder,
  setAwaitingOfficeNumber,
  getSession,
  clearSession,
  deduplicateMessage,
  addToCart,
  setConfirmingState,
  saveCartOrder,
  logMessage,
};
