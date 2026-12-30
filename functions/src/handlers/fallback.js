const { sendTextMessage } = require("../services/whatsapp");

/**
 * Sent for unsupported message types:
 * voice notes, stickers, images, videos, reactions, etc.
 */
async function handleFallback(from) {
  await sendTextMessage(
    from,
    "Hi there! 👋\n\nI can only understand text messages and button taps right now.\n\nType *hi* to see our menu and get started! 🍰"
  );
}

module.exports = { handleFallback };
