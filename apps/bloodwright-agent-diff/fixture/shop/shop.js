const PRODUCTS = [
  { id: "mug", name: "Ceramic mug", price: "$12" },
  { id: "tote", name: "Linen tote", price: "$18" },
  { id: "spoon", name: "Oak spoon", price: "$8" },
];

function cart() {
  try {
    return JSON.parse(localStorage.getItem("corner-shop-cart") || "[]");
  } catch {
    return [];
  }
}

function saveCart(items) {
  localStorage.setItem("corner-shop-cart", JSON.stringify(items));
}

function addItem(id) {
  const items = cart();
  items.push(id);
  saveCart(items);
  const status = document.getElementById("cart-status");
  if (status) status.textContent = items.length + " in cart";
}

function renderProducts(query) {
  const list = document.getElementById("product-list");
  if (!list) return;
  const needle = (query || "").trim().toLowerCase();
  list.replaceChildren();
  for (const product of PRODUCTS) {
    const item = document.createElement("li");
    const matched = !needle || product.name.toLowerCase().includes(needle);
    const label = document.createElement("span");
    label.textContent = product.name + " · " + product.price + (needle && matched ? " · match" : "");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Add " + product.name;
    button.addEventListener("click", () => addItem(product.id));
    item.append(label, button);
    list.append(item);
  }
}

function renderCart() {
  const list = document.getElementById("cart-list");
  if (!list) return;
  list.replaceChildren();
  const items = cart();
  if (items.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "Cart is empty";
    list.append(empty);
    return;
  }
  for (const id of items) {
    const product = PRODUCTS.find((entry) => entry.id === id);
    const item = document.createElement("li");
    item.textContent = product ? product.name : id;
    list.append(item);
  }
}

function bindSearch() {
  const input = document.getElementById("search");
  if (!input) return;
  renderProducts("");
  input.addEventListener("input", () => renderProducts(input.value));
}

function bindCheckout() {
  const form = document.getElementById("checkout-form");
  if (!form) return;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("customer-name").value.trim();
    const delivery = document.getElementById("delivery").value;
    const params = new URLSearchParams({ name, delivery });
    location.href = "confirm.html?" + params.toString();
  });
}

function renderConfirm() {
  const box = document.getElementById("confirm-box");
  if (!box) return;
  const params = new URLSearchParams(location.search);
  const name = params.get("name") || "guest";
  const delivery = params.get("delivery") || "standard";
  box.textContent = "Order confirmed for " + name + " · " + delivery + " delivery";
}

bindSearch();
renderCart();
bindCheckout();
renderConfirm();
