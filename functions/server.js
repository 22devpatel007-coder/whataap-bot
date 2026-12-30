require("dotenv").config();
const express = require("express");
const { handleWebhook } = require("./src/router");
const { handleNotify } = require("./src/handlers/notify");

const app = express();

// Keep the raw body: router.js verifies Meta's HMAC signature against req.rawBody.
app.use(
  express.json({
    limit: "1mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Log incoming webhook/notify requests (method + path only, no body or secrets).
app.use((req, _res, next) => {
  if (req.path === "/webhook" || req.path === "/notify") {
    console.log(new Date().toISOString(), req.method, req.path);
  }
  next();
});

app.get("/health", (_req, res) => res.status(200).send("ok"));
app.all("/webhook", handleWebhook);
app.all("/notify", handleNotify);

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`Bot listening on port ${port}`));