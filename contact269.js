// Submit through the visitor’s email client. Keep the form available if no handler is set.
const form = document.getElementById("contact269");
form.addEventListener("submit", event => {
  event.preventDefault();
  const fields = new FormData(form);
  const message = fields.get("message").trim();
  const name = fields.get("name").trim();
  const status = document.getElementById("contactStatus269");
  if (!message) {
    status.textContent = "Please enter your message.";
    form.elements.message.focus();
    return;
  }
  const subject = "GM Academy · " + fields.get("topic");
  const body = message + (name ? "\n\n" + name : "");
  status.textContent = "Send the draft in your email app. If it didn’t open, copy the message and email Eqqorin@gmail.com.";
  location.href = "mailto:Eqqorin@gmail.com?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
});
