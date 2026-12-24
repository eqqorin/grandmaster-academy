// Retired endpoint. Cached clients must never initiate another identity check.
export function createHandler() {
  return () => new Response(null, {
    status: 410,
    headers: { "Cache-Control": "no-store" }
  });
}
