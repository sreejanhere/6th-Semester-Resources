const form = document.getElementById("accessForm");
const button = document.getElementById("payButton");
const message = document.getElementById("formMessage");
const nameInput = document.getElementById("name");
const emailInput = document.getElementById("email");
document.getElementById("year").textContent = new Date().getFullYear();

document.querySelectorAll(".delivery-option").forEach(option => {
  option.addEventListener("click", () => {
    document.querySelectorAll(".delivery-option").forEach(item => item.classList.remove("selected"));
    option.classList.add("selected");
    option.querySelector("input").checked = true;
  });
});

function showMessage(text, type = "") {
  message.textContent = text;
  message.className = `form-message ${type}`;
}
function setBusy(busy) {
  button.disabled = busy;
  button.querySelector("span:first-child").textContent = busy ? "Please wait…" : "Continue to payment";
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  showMessage("");
  const name = nameInput.value.trim();
  const email = emailInput.value.trim();
  const delivery = document.querySelector('input[name="delivery"]:checked')?.value;

  if (name.length < 2) return showMessage("Please enter your name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showMessage("Please enter a valid email address.");
  if (!delivery) return showMessage("Please choose a delivery method.");

  if (!window.Razorpay) return showMessage("Checkout could not load. Please refresh and try again.");
  setBusy(true);

  try {
    const configResponse = await fetch("/api/config");
    const config = await configResponse.json();
    if (!config.keyId) throw new Error("Payment gateway is not configured yet.");

    const orderResponse = await fetch("/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, delivery })
    });
    const order = await orderResponse.json();
    if (!orderResponse.ok) throw new Error(order.error || "Could not create payment order.");

    const checkout = new Razorpay({
      key: config.keyId,
      amount: order.amount,
      currency: order.currency,
      name: config.siteName,
      description: "One-time resource access",
      order_id: order.orderId,
      prefill: { name, email },
      theme: { color: "#1d1d21" },
      modal: { ondismiss: () => setBusy(false) },
      handler: async response => {
        showMessage("Payment received. Verifying securely…");
        try {
          const verifyResponse = await fetch("/api/verify-payment", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response)
          });
          const result = await verifyResponse.json();
          if (!verifyResponse.ok || !result.success) throw new Error(result.error || "Verification failed.");
          showMessage(result.message || "Verified! Check your inbox for delivery.", "success");
          form.reset();
          document.querySelectorAll(".delivery-option").forEach(item => item.classList.remove("selected"));
          document.querySelector('.delivery-option input[value="drive"]').closest(".delivery-option").classList.add("selected");
        } catch (err) {
          showMessage(err.message + (err.paymentId ? ` Payment ID: ${err.paymentId}` : ""));
        } finally {
          setBusy(false);
        }
      }
    });
    checkout.on("payment.failed", response => {
      showMessage(response.error?.description || "Payment failed. You have not been charged successfully.");
      setBusy(false);
    });
    checkout.open();
  } catch (err) {
    showMessage(err.message || "Something went wrong. Please try again.");
    setBusy(false);
  }
});
