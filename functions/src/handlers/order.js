const { setAwaitingOfficeNumber } = require("../services/firestore");
const { sendTextMessage } = require("../services/whatsapp");

const OFFICE_NUMBER_PROMPT =
  `📍 Please enter your *office number* for delivery. 😊`;

const FALLBACK_TEXT =
  `We received your order but had a small technical issue.\n` +
  `Please call us at *${process.env.CAFE_PHONE}* to confirm. Sorry for the inconvenience!`;

/**
 * Handles an incoming order from the WhatsApp Product Catalog.
 *
 * Flow:
 *   1. Store the catalog order data in the session as a pending order
 *   2. Ask customer for their delivery location
 *   3. officeNumber.js completes the order once the location arrives
 */
async function handleOrder(from, orderData) {
  try {
    // Persist catalog order payload in session for officeNumber.js to retrieve
    await setAwaitingOfficeNumber(from, "catalog", {
      pendingOrderData: {
        product_items: orderData.product_items || [],
        text:          orderData.text          || "",
        catalog_id:    orderData.catalog_id    || "",
      },
    });

    await sendTextMessage(from, OFFICE_NUMBER_PROMPT);

  } catch (error) {
    console.error("Error handling catalog order:", error);
    await sendTextMessage(from, FALLBACK_TEXT).catch(() => {});
  }
}

module.exports = { handleOrder };
