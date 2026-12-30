const { onRequest } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");
const { handleWebhook } = require("./src/router");
const { handleNotify } = require("./src/handlers/notify");

// Initialize Firebase Admin SDK
admin.initializeApp();

// Global options: Mumbai region (closest to target area), stays within free tier.
// Adjust region to match your customer geography.
setGlobalOptions({
  region: "asia-south1",
  minInstances: 1,   // Keeps 1 instance always warm — eliminates cold-start delay
  maxInstances: 10,
  timeoutSeconds: 60,
  memory: "256MiB",
});

// Single Cloud Function — handles all WhatsApp webhook traffic
exports.webhook = onRequest(
  {
    invoker: "public", // Meta needs to reach this without auth
  },
  handleWebhook
);

// TapSystem -> bot: send a WhatsApp text. Protected by Bearer BOT_API_KEY.
exports.notify = onRequest(
  { invoker: "public", minInstances: 0 }, // minInstances 0: no always-on cost for this one
  handleNotify
);
