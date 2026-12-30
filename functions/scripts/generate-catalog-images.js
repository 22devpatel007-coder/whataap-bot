/**
 * generate-catalog-images.js
 *
 * Generates AI product images for all catalog items using Pollinations.ai
 * and saves them as JPGs ready for Firebase Hosting deployment.
 *
 * ── How it works ────────────────────────────────────────────────────────────
 * 1. Define each menu item with an id and an AI image prompt
 * 2. Script fetches a generated image from Pollinations.ai (free, no API key)
 * 3. Image is saved to scripts/catalog-images/{id}.jpg
 * 4. Run `firebase deploy --only hosting` to serve them at:
 *    https://<your-project>.web.app/images/{id}.jpg
 *
 * ── Usage ───────────────────────────────────────────────────────────────────
 *   node scripts/generate-catalog-images.js
 *
 * ── Rate limiting ────────────────────────────────────────────────────────────
 * Pollinations.ai is free but rate-limited. DELAY_MS controls the gap between
 * requests. 15000ms (15s) is safe for batches of 80+ images. Reduce if you
 * have fewer items or increase if you hit 429 errors.
 */

const https = require("https");
const fs    = require("fs");
const path  = require("path");

const OUTPUT_DIR = path.join(__dirname, "catalog-images");
const DELAY_MS   = 15000; // 15 seconds between requests — avoids HTTP 429

// ── Define your menu items here ──────────────────────────────────────────────
// Each item needs:
//   id:     matches the retailer_id in your Meta catalog (used as filename)
//   name:   human-readable name (used in prompt)
//   price:  display price in rupees
//   prompt: detailed description for the AI image generator
//
// Prompt tips for best results:
//   - Be specific about presentation: "top-down view", "served on white plate"
//   - Mention the style: "professional food photography", "soft natural lighting"
//   - Keep it concise — 15-30 words works well
//
const ITEMS = [
  // Example items — replace with your actual menu:
  {
    id:     "b_classic_burger",
    name:   "Classic Burger",
    price:  120,
    prompt: "Classic beef burger with lettuce, tomato, cheese, top-down view, professional food photography, white background, soft lighting",
  },
  {
    id:     "p_margherita",
    name:   "Margherita Pizza",
    price:  200,
    prompt: "Freshly baked margherita pizza with mozzarella and basil, top-down view, professional food photography, rustic wooden table, warm lighting",
  },
  {
    id:     "s_grilled_veg",
    name:   "Grilled Veg Sandwich",
    price:  100,
    prompt: "Grilled vegetable sandwich on toasted bread, cross-section view, professional food photography, white plate, soft natural lighting",
  },
];

// ── Script logic — no changes needed below this line ─────────────────────────

if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function downloadImage(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (response) => {
      if (response.statusCode === 429) {
        file.close();
        fs.unlink(dest, () => {});
        return reject(new Error("HTTP 429 — rate limited"));
      }
      if (response.statusCode !== 200) {
        file.close();
        fs.unlink(dest, () => {});
        return reject(new Error(`HTTP ${response.statusCode}`));
      }
      response.pipe(file);
      file.on("finish", () => file.close(resolve));
    }).on("error", (err) => {
      file.close();
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function generateImages() {
  let success = 0, failed = 0;

  for (let i = 0; i < ITEMS.length; i++) {
    const item = ITEMS[i];
    const dest = path.join(OUTPUT_DIR, `${item.id}.jpg`);

    // Skip if image already exists — allows resuming interrupted runs
    if (fs.existsSync(dest)) {
      console.log(`[${i + 1}/${ITEMS.length}] SKIP  ${item.id} (already exists)`);
      success++;
      continue;
    }

    const encodedPrompt = encodeURIComponent(item.prompt);
    const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?model=flux&width=800&height=800&nologo=true`;

    try {
      process.stdout.write(`[${i + 1}/${ITEMS.length}] Generating ${item.id}... `);
      await downloadImage(url, dest);
      console.log("✓");
      success++;
    } catch (err) {
      console.log(`✗ ${err.message}`);
      failed++;
    }

    // Delay between requests to stay within rate limits
    if (i < ITEMS.length - 1) await sleep(DELAY_MS);
  }

  console.log(`\nDone: ${success} succeeded, ${failed} failed out of ${ITEMS.length} total`);
  if (failed > 0) {
    console.log("Re-run the script to retry failed items — existing images are skipped automatically.");
  }
}

generateImages().catch(console.error);
