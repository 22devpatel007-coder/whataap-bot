const crypto = require("crypto");
const { sendTextMessage } = require("../services/whatsapp");

function keyOk(header) {
  const key = process.env.BOT_API_KEY;
  if (!key || !header || !header.startsWith("Bearer ")) return false;
  const a = crypto.createHash("sha256").update(header.slice(7)).digest();
  const b = crypto.createHash("sha256").update(key).digest();
  return crypto.timingSafeEqual(a, b);
}

/** TapSystem -> bot: send one WhatsApp text. Body: { phone: "91XXXXXXXXXX", text }. */
async function handleNotify(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");
  if (!keyOk(req.headers.authorization)) return res.status(401).send("Unauthorized");

  const { phone, text } = req.body || {};
  if (
    typeof phone !== "string" ||
    !/^\d{10,15}$/.test(phone) ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 1000
  ) {
    return res.status(400).send("Bad request");
  }

  const r = await sendTextMessage(phone, text);
  if (!r) return res.status(502).send("Send failed");
  return res.status(200).send("OK");
}

module.exports = { handleNotify };