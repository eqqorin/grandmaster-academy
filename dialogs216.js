// Dialog owners retain their listeners. A closed dialog leaves the document,
// including when Escape closes it or an earlier close event arrives late.
export function dialog(id, labelledBy) {
  const node = document.createElement("dialog");
  node.id = id;
  node.className = "shell115";
  node.setAttribute("aria-labelledby", labelledBy);
  // Native close events can wait for the next frame in a background tab.
  // Observe the actual open state and tolerate close/reopen in one task.
  new MutationObserver(() => {
    if (!node.open) node.remove();
  }).observe(node, {attributes:true, attributeFilter:["open"]});
  return node;
}

export function show(node) {
  if (node.open) return;
  if (!node.isConnected) document.body.append(node);
  try {
    node.showModal();
  } catch (error) {
    node.remove();
    throw error;
  }
}
