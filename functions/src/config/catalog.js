/**
 * Maps WhatsApp Catalog retailer IDs → human-readable product names.
 *
 * Used by officeNumber.js to resolve product IDs in order confirmation
 * messages and staff emails. Retailer IDs come directly from Meta's
 * webhook payload when a customer places an order via the catalog.
 *
 * Naming convention used in this project:
 *   s_*   → Sandwiches     b_*  → Burgers
 *   p_*   → Pizza          t_*  → Tacos
 *   to_*  → Toast          f_*  → Fries
 *   pa_*  → Pasta          w_*  → Wraps
 *   sa_*  → Saute
 *
 * Add your own categories and items below following the same pattern.
 */
const PRODUCT_NAMES = {

  // ── Example entries — replace with your actual catalog items ─────────────
  // "s_veg_cheese":   "Veg Cheese Sandwich",
  // "b_aloo_tikki":   "Aloo Tikki Burger",
  // "p_margherita":   "Margherita Pizza",

};

/**
 * Category lookup for the smart prefix fallback.
 * If a product ID is not in PRODUCT_NAMES, we extract the prefix and build
 * a human-readable name so the output is always meaningful, never raw IDs.
 *
 * Add your category prefixes here to match your retailer ID naming convention.
 */
const PREFIX_CATEGORY = {
  // s:  "Sandwich",
  // b:  "Burger",
  // p:  "Pizza",
  // pa: "Pasta",
  // f:  "Fries",
};

/**
 * Returns the human-readable display name for a catalog product retailer ID.
 *
 * Priority order:
 *   1. Exact match in PRODUCT_NAMES  → "Mushroom Saute"
 *   2. Prefix match in PREFIX_CATEGORY → auto-built from ID + category
 *   3. Full string title-cased         → last resort
 *
 * @param {string} retailerId - e.g. "sa_mushroom"
 * @returns {string}          - e.g. "Mushroom Saute"
 */
function getProductName(retailerId) {
  if (!retailerId) return "Unknown Item";

  // 1. Direct lookup — fastest and most accurate
  if (PRODUCT_NAMES[retailerId]) return PRODUCT_NAMES[retailerId];

  // 2. Smart prefix fallback — handles any un-mapped ID gracefully
  const match = retailerId.match(/^([a-z]+)_(.+)$/);
  if (match) {
    const prefix   = match[1];
    const base     = match[2]
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const category = PREFIX_CATEGORY[prefix];
    if (category) return `${base} ${category}`;
  }

  // 3. Last resort — title-case the raw ID
  return retailerId
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

module.exports = { getProductName };
