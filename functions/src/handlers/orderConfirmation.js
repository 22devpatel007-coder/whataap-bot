const { setAwaitingOfficeNumber, clearSession } = require("../services/firestore");
const { sendTextMessage } = require("../services/whatsapp");

const OFFICE_NUMBER_PROMPT =
  `📍 Please enter your *office number* for delivery. 😊`;

/**
 * Handles the customer's YES/NO reply during the "confirming" session state.
 *
 * YES    → ask for delivery location (transitions to "awaiting_office_number")
 * NO     → cancel order, clear session
 * Other  → remind them what to type
 */
async function handleOrderConfirmation(from, textBody, cart) {
  const reply = textBody.trim().toLowerCase();

  if (reply === "yes" || reply === "y") {
    try {
      // Preserve cart in session and transition to delivery location collection
      await setAwaitingOfficeNumber(from, "cart");
      await sendTextMessage(from, OFFICE_NUMBER_PROMPT);
    } catch (error) {
      console.error("Error transitioning to delivery location collection:", error);
      await sendTextMessage(
        from,
        `Something went wrong. Please call us at *${process.env.CAFE_PHONE}* to place your order directly. Sorry for the inconvenience!`
      );
    }

  } else if (reply === "no" || reply === "n" || reply === "cancel") {
    // Clear session and reply to customer in parallel — independent operations
    await Promise.all([
      clearSession(from),
      sendTextMessage(from, "Order cancelled. Type *hi* to start over anytime. 😊"),
    ]);

  } else {
    await sendTextMessage(
      from,
      "Please reply *YES* to confirm your order or *NO* to cancel."
    );
  }
}

module.exports = { handleOrderConfirmation };
