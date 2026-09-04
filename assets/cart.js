/* ==========================================================================
   TacticalPrints — cart (localStorage based)
   No payment provider wired up — checkout submits a formatted order summary
   through Web3Forms (see app.js submitForm), with a copy-to-clipboard
   fallback. Swap in a payment provider by replacing the checkout handler
   in cart.html.
   ========================================================================== */

const CART_KEY = "tp_cart_v2";

// Some browsers block localStorage entirely (private/incognito mode, or a page
// opened straight from disk via file:// with strict storage settings). Detect
// that up front and fall back to an in-memory cart for the session instead of
// letting every add-to-cart click throw silently.
let _memoryCart = [];
let _storageOK = false;
try {
  const testKey = "__tp_storage_test__";
  localStorage.setItem(testKey, "1");
  localStorage.removeItem(testKey);
  _storageOK = true;
} catch (e) {
  _storageOK = false;
  console.warn("TacticalPrints: localStorage unavailable, using in-memory cart for this session.", e);
}

function getCart() {
  if (!_storageOK) return _memoryCart;
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch (e) {
    return _memoryCart;
  }
}

function saveCart(cart) {
  if (_storageOK) {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (e) {
      _storageOK = false;
      _memoryCart = cart;
      console.warn("TacticalPrints: localStorage write failed, switching to in-memory cart.", e);
    }
  } else {
    _memoryCart = cart;
  }
  updateCartBadge();
}

// Cart lines are keyed by id + color so the same product in two colors
// shows up as two separate lines.
function addToCart(id, qty = 1, color = null) {
  const cart = getCart();
  const existing = cart.find(item => item.id === id && (item.color || null) === (color || null));
  if (existing) {
    existing.qty += qty;
  } else {
    cart.push({ id, qty, color: color || null });
  }
  saveCart(cart);
  showToast(typeof TP !== "undefined" ? TP.t("cart.added_toast") : "Added to cart");
}

function removeFromCart(id, color = null) {
  saveCart(getCart().filter(item => !(item.id === id && (item.color || null) === (color || null))));
}

function setQty(id, qty, color = null) {
  const cart = getCart();
  const item = cart.find(i => i.id === id && (i.color || null) === (color || null));
  if (!item) return;
  item.qty = Math.max(1, qty);
  saveCart(cart);
}

function cartCount() {
  return getCart().reduce((sum, i) => sum + i.qty, 0);
}

// Joins the stored cart (id/qty/color) with live product data.
// Needs the current product list since cart.js has no data of its own.
function cartLines(products) {
  if (!products) return [];
  return getCart()
    .map(item => {
      const product = products.find(p => p.id === item.id);
      if (!product) return null;
      return { ...product, qty: item.qty, color: item.color || null, lineTotal: product.price * item.qty };
    })
    .filter(Boolean);
}

function cartSubtotal(products) {
  return cartLines(products).reduce((sum, l) => sum + l.lineTotal, 0);
}

function updateCartBadge() {
  const count = cartCount();
  document.querySelectorAll(".cart-count").forEach(el => {
    const changed = el.textContent !== String(count);
    el.textContent = count;
    if (changed) {
      el.classList.remove("pulse");
      void el.offsetWidth;
      el.classList.add("pulse");
    }
  });
}

function showToast(msg) {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.remove("show"), 2200);
}

document.addEventListener("DOMContentLoaded", updateCartBadge);
