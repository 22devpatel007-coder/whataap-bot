const { clearSession, saveCartOrder, saveOrder, saveTextOrder } = require("../services/firestore");
const { sendOrderEmail } = require("../services/mailer");
const { sendTextMessage } = require("../services/whatsapp");
const { getProductName }  = require("../config/catalog");

const FALLBACK_TEXT =
  `✅ *Order Received!*\n\n` +
  `Thank you for your order! 🍰\n\n` +
  `We've noted your order. For any questions, call us at *${process.env.CAFE_PHONE}*. 😊`;

/**
 * Builds the order confirmation text sent to the customer.
 * Shows a clean itemised receipt with total and delivery location.
 *
 * @param {string} itemLines  - Pre-formatted bullet list of items
 * @param {number|null} total - Order total (null for free-text orders)
 * @param {string} officeNumber
 */
function buildConfirmation(itemLines, total, officeNumber) {
  const totalLine = total !== null
    ? `💰 *Total: ₹${Math.round(total)}*\n`
    : "";

  return (
    `✅ *Order Placed!*\n\n` +
    `📋 *Your Order:*\n${itemLines}\n\n` +
    `${totalLine}` +
    `📍 *Delivering to Office No. ${officeNumber}*\n\n` +
    `We're preparing your order right away! ⏰\n` +
    `Call us at *${process.env.CAFE_PHONE}* if you need anything.\n\n` +
    `See you soon! 😊`
  );
}

/**
 * Formats a single item line for the confirmation message.
 */
function itemLine(name, qty, lineTotal) {
  const qtyTag = qty > 1 ? ` × ${qty}` : "";
  return `• ${name}${qtyTag} — ₹${Math.round(lineTotal)}`;
}

/**
 * Called when the customer types their delivery location while the session is
 * in the "awaiting_office_number" state.
 *
 * Responsibilities:
 *   1. Validate input — re-prompt if blank
 *   2. Complete the pending order (cart / catalog / text) with the location
 *   3. Save to Firestore, email staff, confirm to customer, clear session
 *
 * @param {string} from       - Customer's WhatsApp number
 * @param {string} inputText  - Raw text the customer typed
 * @param {object} session    - Current Firestore session document
 */
async function handleOfficeNumber(from, inputText, session) {
  const officeNumber = inputText.trim();

  // Re-prompt if customer sent blank text
  if (!officeNumber) {
    await sendTextMessage(
      from,
      "Please enter your *office number* to complete your order. 😊"
    );
    return;
  }

  try {
    const pendingOrderType = session.pendingOrderType;
    let orderId, confirmationText;
    let emailItems = [], emailTotal = 0, emailNote = "";

    // ── Cart order (customer built cart via the list menu) ──────────────────
    if (pendingOrderType === "cart") {
      const cart = session.cart || [];
      emailTotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
      emailItems = cart.map((i) => ({ name: i.name, quantity: i.qty, price: i.price }));
      orderId    = await saveCartOrder(from, cart, officeNumber);

      const lines = cart
        .map((i) => itemLine(i.name, i.qty, i.price * i.qty))
        .join("\n");
      confirmationText = buildConfirmation(lines, emailTotal, officeNumber);

    // ── Catalog order (customer ordered via WhatsApp native catalog) ────────
    } else if (pendingOrderType === "catalog") {
      const od           = session.pendingOrderData || {};
      const productItems = od.product_items || [];
      emailTotal = parseFloat(
        productItems
          .reduce((sum, i) => sum + parseFloat(i.item_price) * i.quantity, 0)
          .toFixed(2)
      );
      // Resolve retailer IDs to human-readable names for the email
      emailItems = productItems.map((i) => ({
        name:     getProductName(i.product_retailer_id),
        quantity: i.quantity,
        price:    i.item_price,
        currency: i.currency,
      }));
      emailNote = od.text || "";
      orderId   = await saveOrder(from, od, officeNumber);

      const lines = productItems
        .map((i) => itemLine(
          getProductName(i.product_retailer_id),
          i.quantity,
          parseFloat(i.item_price) * i.quantity
        ))
        .join("\n");
      confirmationText = buildConfirmation(lines, emailTotal, officeNumber);

    // ── Text order (customer typed their order) ─────────────────────────────
    } else if (pendingOrderType === "text") {
      emailNote = session.pendingOrderText || "";
      orderId   = await saveTextOrder(from, emailNote, officeNumber);

      const lines = `"${emailNote}"`;
      confirmationText = buildConfirmation(lines, null, officeNumber);

    } else {
      console.error(`handleOfficeNumber: unknown pendingOrderType "${pendingOrderType}"`);
      await clearSession(from).catch(() => {});
      await sendTextMessage(from, FALLBACK_TEXT);
      return;
    }

    // Notify staff — fire-and-forget so it never delays customer confirmation
    sendOrderEmail(orderId, from, emailItems, emailTotal, emailNote, officeNumber)
      .catch((err) => console.error("Staff email error:", err.message));

    // Clear session and confirm to customer — independent, run in parallel
    await Promise.all([
      clearSession(from),
      sendTextMessage(from, confirmationText),
    ]);

    console.log(
      `Order completed | ID: ${orderId} | Type: ${pendingOrderType} | ` +
      `Location: ${officeNumber} | Customer: +${from}`
    );

  } catch (error) {
    console.error("Error completing order in handleOfficeNumber:", error);
    await clearSession(from).catch(() => {});
    await sendTextMessage(from, FALLBACK_TEXT).catch(() => {});
  }
}

module.exports = { handleOfficeNumber };
