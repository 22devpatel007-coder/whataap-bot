const { setAwaitingOfficeNumber, clearSession } = require("../services/firestore");
const { sendTextMessage } = require("../services/whatsapp");

const OFFICE_NUMBER_PROMPT =
  `📍 Please enter your *office number* for delivery. 😊`;

const FALLBACK_TEXT =
  `✅ *Order Received & Confirmed!*\n\n` +
  `Thank you for your order! 🍰\n\n` +
  `For more details, call us at *${process.env.CAFE_PHONE}*. 😊`;

/**
 * Handles a text message that arrived while customer was in "awaiting_order" state.
 *
 * Flow:
 *   1. Store the order text in the session as a pending order
 *   2. Ask customer for their delivery location
 *   3. officeNumber.js completes the order once the location arrives
 */
async function handleTextOrder(from, orderText) {
  try {
    await setAwaitingOfficeNumber(from, "text", { pendingOrderText: orderText });
    await sendTextMessage(from, OFFICE_NUMBER_PROMPT);
  } catch (error) {
    console.error("Error handling text order:", error);
    await clearSession(from).catch(() => {});
    await sendTextMessage(from, FALLBACK_TEXT).catch(() => {});
  }
}

module.exports = { handleTextOrder };
