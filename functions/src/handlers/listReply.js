const { sendCartUpdate } = require("../services/whatsapp");
const { addToCart } = require("../services/firestore");

/**
 * Fires when a customer taps any item in a category list message.
 * Adds the item to their Firestore cart and sends an updated cart summary
 * with three buttons: Add More Items | View Cart | Checkout.
 */
async function handleListReply(from, listReply) {
  const item = {
    id:    listReply.id,                                           // e.g. "i_veg_cheese_sw"
    name:  listReply.title,                                        // e.g. "Veg Cheese Sandwich"
    price: parseInt(listReply.description.replace("Rs. ", ""), 10), // e.g. 100
  };

  const updatedCart = await addToCart(from, item);
  await sendCartUpdate(from, item.name, item.price, updatedCart);
}

module.exports = { handleListReply };
