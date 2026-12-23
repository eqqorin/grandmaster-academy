import {titles,stages,button,agreement,complete,checklist,receipt,node} from "./playtest104.js?v=105";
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
