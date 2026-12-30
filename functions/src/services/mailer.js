const nodemailer = require("nodemailer");

// Transporter is created once and reused across warm function invocations
let transporter = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS, // Must be a Gmail App Password (16 chars), NOT your login password
      },
    });
  }
  return transporter;
}

/**
 * Sends a new order notification email to restaurant staff.
 * Silently skips if email credentials are not configured.
 * Never throws — email failure must never affect order processing.
 */
async function sendOrderEmail(orderId, customerPhone, items, total, customerNote, officeNumber = null) {
  const staffEmail = process.env.STAFF_EMAIL;

  if (!staffEmail || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn("Email credentials not configured — skipping staff email");
    return;
  }

  // IST timestamp
  const timestamp = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  // Support both catalog orders (items array) and text orders (customerNote only)
  const isTextOrder = items.length === 0 && customerNote;
  const itemLines = isTextOrder
    ? `  ${customerNote}`
    : items
        .map((item) => {
          const label = item.name || item.productId;
          const qty   = item.quantity || item.qty || 1;
          return `  • ${label}  |  Qty: ${qty}  |  Rs. ${item.price} each`;
        })
        .join("\n");

  const totalLine = isTextOrder
    ? "Total     : (to be confirmed with customer)"
    : `Total     : ₹${total}`;

  const officeBlock = officeNumber
    ? `\nOffice No. : ${officeNumber}`
    : "";

  const emailBody = `
New Order Received
==========================================
Order ID  : ${orderId}
Customer  : +${customerPhone}
Time (IST): ${timestamp}${officeBlock}
------------------------------------------
Order:
${itemLines}
------------------------------------------
${totalLine}
==========================================
Please call the customer to confirm and prepare the order.
Customer phone: +${customerPhone}
  `.trim();

  try {
    const transport = getTransporter();
    const info = await transport.sendMail({
      from: `"Restaurant Bot 🍰" <${process.env.SMTP_USER}>`,
      to: staffEmail,
      subject: isTextOrder
        ? `🛎️ New Order #${orderId.slice(-6).toUpperCase()} — +${customerPhone}${officeNumber ? ` | Office ${officeNumber}` : ""}`
        : `🛎️ New Order #${orderId.slice(-6).toUpperCase()} — ₹${total}${officeNumber ? ` | Office ${officeNumber}` : ""}`,
      text: emailBody,
    });
    console.log("Staff email sent | messageId:", info.messageId);
  } catch (error) {
    console.error("Failed to send staff email:", error.message);
  }
}

module.exports = { sendOrderEmail };
