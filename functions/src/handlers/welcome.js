const { sendWelcomeMessage } = require("../services/whatsapp");

/**
 * Triggered whenever a customer sends a greeting keyword.
 * Clears any existing session and shows the branded welcome card.
 */
async function sendWelcome(from) {
  await sendWelcomeMessage(from);
}

module.exports = { sendWelcome };
