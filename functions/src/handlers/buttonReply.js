const {
  sendCatalogMessage,
  sendCartSummary,
  sendCheckoutPrompt,
  sendTextMessage,
} = require("../services/whatsapp");
const { getSession, setConfirmingState } = require("../services/firestore");

// Replace these with your own restaurant details via environment variables
const CONTACT_TEXT =
  `📞 *Our Contact*\n\n` +
  `Phone: ${process.env.CAFE_PHONE}\n` +
  `Hours: 10:00 AM – 10:00 PM (all days)\n\n` +
  `Feel free to call us for any queries! 😊`;

const LOCATION_TEXT =
  `📍 *Find Us Here*\n\n` +
  `${process.env.CAFE_ADDRESS}\n\n` +
  `We look forward to seeing you! ☕`;

/**
 * Routes all button_reply events.
 * Handles welcome buttons, category buttons, and cart action buttons.
 */
async function handleButtonReply(from, buttonReply) {
  const buttonId = buttonReply.id;

  switch (buttonId) {

    // ── Native WhatsApp catalog with food photos ─────────────────────────────
    case "btn_explore_menu":
      await sendCatalogMessage(from);
      break;

    // ── Cart: Add More → reopen catalog ──────────────────────────────────────
    case "cart_add_more":
      await sendCatalogMessage(from);
      break;

    // ── Cart: View Cart → show full cart summary ──────────────────────────────
    case "cart_view": {
      const session = await getSession(from);
      const cart = session?.cart || [];
      if (cart.length === 0) {
        await sendTextMessage(
          from,
          "Your cart is empty! Tap *Explore Menu* to start adding items. 😊"
        );
      } else {
        await sendCartSummary(from, cart);
      }
      break;
    }

    // ── Cart: Checkout → show order summary and ask for confirmation ──────────
    case "cart_checkout": {
      const session = await getSession(from);
      const cart = session?.cart || [];
      if (cart.length === 0) {
        await sendTextMessage(
          from,
          "Your cart is empty! Add some items first. 😊"
        );
      } else {
        await setConfirmingState(from);
        await sendCheckoutPrompt(from, cart);
      }
      break;
    }

    // ── Info buttons ─────────────────────────────────────────────────────────
    case "btn_contact_us":
      await sendTextMessage(from, CONTACT_TEXT);
      break;

    case "btn_our_location":
      await sendTextMessage(from, LOCATION_TEXT);
      break;

    default:
      console.warn(`Unknown button ID received: ${buttonId}`);
      await sendTextMessage(
        from,
        "Sorry, I didn't catch that! 😊 Type *hi* to see our menu and start over."
      );
  }
}

module.exports = { handleButtonReply };
