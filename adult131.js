// Compatibility for older cached account templates. Retired controls and
// profile marks have no action, network requests or background observers.
for (const root of new Set([document,globalThis.academyViews])) {
  root?.querySelectorAll?.('#adult131,.badge131').forEach(node=>node.remove());
}
