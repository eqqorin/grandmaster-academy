import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHandler } from "../supabase/functions/verify-adult/handler.mjs";

test("the retired endpoint rejects all legacy requests without reading a body or redirecting", async () => {
  const unused = () => assert.fail("no credentials or network operations");
  const handler = createHandler(unused, unused);
  for (const method of ["OPTIONS", "GET", "POST", "DELETE"]) {
    for (const action of ["start", "status", "check", "callback"]) {
      const req = new Request("https://example.invalid/verify-adult?action=" + action, {
        method,
        headers: { Authorization: "Bearer test", "Content-Type": "application/json" },
        body: method === "POST" ? JSON.stringify({ action }) : undefined
      });
      const res = await handler(req);
      assert.equal(req.bodyUsed, false);
      assert.equal(res.status, 410);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.equal(res.headers.get("location"), null);
      assert.equal(await res.text(), "");
    }
  }
});

test("neither the entrypoint nor its handler depends on a provider, credentials or a client", async () => {
  for (const file of ["index.ts", "handler.mjs"]) {
    const src = readFileSync(new URL("../supabase/functions/verify-adult/" + file, import.meta.url), "utf8");
    assert.doesNotMatch(src, /Deno\.env|process\.env|fetch\s*\(|createClient|https?:\/\//);
  }
  const unreadable = new Proxy({}, { get() { assert.fail("the request must be ignored"); } });
  assert.equal((await createHandler()(unreadable)).status, 410);
});
