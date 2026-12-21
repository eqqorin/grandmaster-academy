// Render only the signed-in player's progress or the current admin row.
// Eligibility, activity credit and reward transitions are decided by the server.
const titles = ["First Knight", "Royal Scout"];
const stages = {
  active: "Your playtest",
  review: "Feedback received",
  ready: "Reward approved",
  sending: "Payment in progress",
  paid: "$5 paid"
};

function node(tag, text, cls) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (cls) element.className = cls;
  return element;
}
function button(op, label, run, primary = false) {
  const control = node("button", label, primary ? "primary" : "");
  control.type = run ? "button" : "submit";
  control.dataset.op = op;
  if (run) control.onclick = run;
  return control;
}
function agreement(name, text) {
  const label = node("label", "", "agree104");
  const input = node("input");
  input.type = "checkbox";
  input.name = name;
  input.value = "yes";
  input.required = true;
  input.autocomplete = "off";
  label.append(input, node("span", text));
  return label;
}

export function terms104(form) {
  if (form.elements.consent) return;
  const terms = node("div", "", "terms104");
  terms.append(node("strong", "$5 via PayPal and a permanent profile title"),
    node("p", "An admin reviews each application. After approval, finish one casual online game, open its free review, try five different Daily puzzles from your playtest and share honest feedback."),
    node("small", "One reward per person. Choose First Knight or Royal Scout. No win, purchase, like, follow or share is required."),
    node("small", "We keep a transaction record and a fingerprint of your payment email to prevent repeat payouts, even if you delete your account."));
  form.prepend(terms);
  form.querySelector('button[type="submit"]').before(agreement("consent",
    "I’m 18 or older, live in the U.S. and can receive PayPal payments at my verified Academy email. I’m applying only once."));
}

function complete(test) {
  return test.game === true && test.review === true && test.puzzles >= 5;
}
function checklist(test) {
  const list = node("ol", "", "steps104");
  const count = Math.min(5, Math.max(0, Number(test.puzzles) || 0));
  const items = [
    [test.game, "Finish a casual online game"],
    [test.review, "Open that game’s free review"],
    [count === 5, "Try Daily puzzles · " + count + " of 5"],
    [test.stage !== "active", "Share private feedback"]
  ];
  items.forEach(([done, text], index) => {
    const row = node("li");
    const mark = node("span", done ? "✓" : String(index + 1));
    mark.setAttribute("aria-hidden", "true");
    if (done) {
      row.className = "done104";
      row.setAttribute("aria-label", text + ", complete");
    }
    row.append(mark, node("span", text));
    list.append(row);
  });
  return list;
}
function openHistory() {
  // Start with the same controls as a fresh search, filtered to casual games.
  for (const key of ["opponent", "pace", "result", "side", "since"])
    document.getElementById(key + "84").value = "";
  document.getElementById("mode84").value = "casual";
  window.page("journal84");
}
function activities(box, test) {
  const actions = node("div", "", "betaActions100");
  if (!test.game) actions.append(button("game", "Play online", () => window.page("online"), true));
  else if (!test.review) actions.append(button("review", "Find my game", openHistory, true));
  if (test.puzzles < 5) actions.append(button("puzzles", "Try Daily puzzles",
    () => window.location.assign("./puzzle/?playtest=1"), test.review));
  const hint = !test.game ? "Choose Casual match. Any result counts. " :
    !test.review ? "Choose Review game for a casual match you finished after approval. " : "";
  box.append(actions, node("small", hint +
    (test.puzzles < 5 ? "Use Try Daily puzzles here so each attempt counts. " : "") +
    "Return to My account to check your progress and send feedback."));
}
function feedbackForm(test, send) {
  const form = node("form");
  form.id = "feedback104";
  form.autocomplete = "off";
  const prompt = node("label", "What worked, and where did you get stuck?");
  const feedback = node("textarea");
  feedback.name = "feedback";
  feedback.rows = 4;
  feedback.required = true;
  feedback.minLength = 10;
  feedback.maxLength = 1000;
  feedback.setAttribute("aria-describedby", "privacy104");
  feedback.oninput = () => feedback.setCustomValidity("");
  prompt.append(feedback);
  const privacy = node("small", "Write 10–1,000 characters for Academy admins only. Critical feedback is welcome. Leave out contact and payment details.");
  privacy.id = "privacy104";
  const choice = node("label", "Choose your permanent profile title");
  const title = node("select");
  title.name = "title";
  title.required = true;
  title.append(new Option("Choose a title", ""), ...titles.map(value => new Option(value, value)));
  choice.append(title);
  const destination = node("div", "", "recipient104");
  destination.append(node("small", "PayPal · $5 USD to your verified Academy email"),
    node("bdi", test.email));
  form.append(prompt, privacy, choice, destination, agreement("confirm",
    "I confirm my title choice and authorize the Academy admin to use this email for my PayPal payment."),
    button("feedback", "Submit feedback", null, true));
  form.onsubmit = event => {
    event.preventDefault();
    const note = feedback.value.trim();
    if ([...note].length < 10) {
      feedback.setCustomValidity("Please enter at least 10 characters after trimming spaces.");
      return feedback.reportValidity();
    }
    if (!form.reportValidity() || !titles.includes(title.value)) return;
    if (window.confirm("Submit your feedback and choose " + title.value +
      "? The admin will review your test and pay $5 via PayPal to " + test.email + "."))
      send("feedback", {feedback:note, title:title.value, email:test.email, confirm:true});
  };
  return form;
}
function receipt(box, test) {
  if (test.title) box.append(node("strong", test.title, "title104"));
  if (test.feedback) box.append(node("small", "Private feedback"), node("p", test.feedback, "note104"));
}

export function member104(container, test, send) {
  if (!test || !Object.hasOwn(stages, test.stage)) return container.replaceChildren();
  const current = container.querySelector("#feedback104");
  // Retain draft, focus and selection across retries. A changed destination
  // needs fresh consent even if the player is still on the same screen.
  const ready = test.stage === "active" && complete(test) && test.email;
  if (ready && current && current.querySelector("bdi").textContent === test.email) return;
  const box = node("section", "", "testPanel104");
  box.id = "playtest104";
  box.dataset.stage = test.stage;
  box.append(node("h4", stages[test.stage]));
  if (test.stage === "active") {
    box.append(node("small", "$5 via PayPal and your choice of profile title"), checklist(test));
    if (!complete(test)) activities(box, test);
    else if (ready) {
      const form = feedbackForm(test, send);
      if (current) {
        form.elements.feedback.value = current.elements.feedback.value;
        form.elements.namedItem("title").value = current.elements.namedItem("title").value;
      }
      box.append(form);
    } else box.append(node("p", "Check your verified account email and refresh to continue."));
  } else {
    const message = {
      review: "An admin will check your activity and feedback. Return to My account for updates.",
      ready: "Your $5 PayPal payment is awaiting manual processing.",
      sending: "An admin is checking your $5 PayPal payment. Check back for confirmation.",
      paid: "Your $5 PayPal payment is recorded and your profile title is unlocked."
    };
    box.append(node("p", message[test.stage]));
    receipt(box, test);
  }
  container.replaceChildren(box);
}

function paymentForm(entry, send) {
  const {email,closedAccount} = entry.test;
  const memo = "GMA-" + entry.id.slice(0,8);
  const form = node("form", "", "payment104");
  form.autocomplete = "off";
  const target = node("div", "", "recipient104");
  target.append(node("small", "$5 USD via PayPal · Payment note " + memo), node("bdi", email));
  const label = node("label", "Completed PayPal transaction ID");
  const reference = node("input");
  reference.name = "reference";
  reference.required = true;
  reference.pattern = "[A-Za-z0-9]{8,32}";
  reference.title = "Use 8–32 letters or digits.";
  reference.spellcheck = false;
  label.append(reference);
  form.append(target, node("p", closedAccount
    ? "This account was deleted. Do not send a payment. Only record a transfer already confirmed by PayPal using the matching payment note."
    : "Check PayPal activity for this recipient first. If a payment exists, is pending or is uncertain, do not pay again. Otherwise send $5 once in PayPal with the note above. Record it here only after PayPal confirms completion."),
    label, node("small", "Use 8–32 letters or digits. This form only records an existing payment."),
    agreement("confirm", closedAccount ? "I verified a completed $5 USD payment with the matching note in PayPal." :
      "I verified one completed $5 USD payment to the email above in PayPal."),
    button("record_paid", "Record completed payment", null, true));
  form.onsubmit = event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (window.confirm("Record the completed $5 USD payment for " + (email || memo) +
      " with transaction ID " + reference.value + "?" + (closedAccount ? "" : " This grants the title and closes the record.")))
      send("record_paid", {id:entry.id, reference:reference.value, confirm:true});
  };
  return form;
}

export function admin104(row, entry, send) {
  const {test, id} = entry;
  if (!test || !Object.hasOwn(stages, test.stage)) return;
  const box = node("section", "", "reward104 testPanel104");
  box.dataset.stage = test.stage;
  box.dataset.applicationId = id;
  box.append(node("h4", stages[test.stage]));
  if (test.stage === "active" || test.stage === "review") box.append(checklist(test));
  if (test.stage !== "active") receipt(box, test);
  const name = entry.handle || "this player";
  if (test.stage === "review" && complete(test) && test.feedback && titles.includes(test.title)) {
    box.append(node("small", "Reward participation regardless of the player's opinion or game result."),
      button("approve_reward", "Approve $5 reward", () => {
        if (window.confirm("Have you checked " + name + "’s activity and feedback and approved the $5 reward? No money moves here."))
          send("approve_reward", {id});
      }, true));
  } else if (test.stage === "ready") {
    box.append(button("begin_payout", "Review manual payout", () => {
      if (window.confirm("Start the $5 manual payout for " + name +
        "? This marks payment in progress and reveals the verified email. It sends no money."))
        send("begin_payout", {id});
    }));
  } else if (test.stage === "sending") {
    if (test.email || test.closedAccount) {
      const form = paymentForm(entry, send);
      // Copy only the transaction ID across a list redraw for the same record.
      // Never persist the reference or the confirmation outside the current DOM.
      for (const old of document.querySelectorAll("#betaAdmin100 .reward104[data-stage=sending]")) {
        if (old.dataset.applicationId === id && old.querySelector("bdi")?.textContent === test.email)
          form.elements.reference.value = old.querySelector("[name=reference]").value;
      }
      box.append(form);
    } else box.append(node("p", "Recipient unavailable. Check the payout record before sending any money."));
  } else if (test.stage === "paid" && test.reference) {
    box.append(node("small", "PayPal transaction " + test.reference));
  }
  row.append(box);
}
