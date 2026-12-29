import test from "node:test";
import assert from "node:assert/strict";
import { previewGuard } from "../server/preview-guard.ts";
const password = "test-password-at-least-20-chars";
const hash = Buffer.from("preview:" + password).toString("base64");
function run(method: string, path: string, headers: Record<string,string> = {}) {
  const result = { next: false, status: 200, headers: {} as Record<string,string> };
  const req = { method, path, get: (name: string) => headers[name] };
  const res = { setHeader: (name: string,value: string) => { result.headers[name] = value; }, status: (n: number) => { result.status = n; return res; }, type: () => res, send: () => res };
  previewGuard(password)(req as any, res as any, () => { result.next = true; });
  return result;
}
test("preview rejects anonymous and incorrect passwords", () => {
  assert.equal(run("GET", "/").status,401);
  assert.equal(run("GET", "/", {authorization:"Basic aW52YWxpZA=="}).status,401);
  assert.equal(run("POST", "/api/churches/apply").status,401);
});
test("valid credentials allow preview, block indexing", () => {
  const r=run("GET","/",{authorization:"Basic "+hash});
  assert.equal(r.next,true);
  assert.match(r.headers["X-Robots-Tag"],/noindex/);
});
test("only exact signed webhook path is exempt from preview auth", () => {
  assert.equal(run("POST","/api/stripe/webhook",{"stripe-signature":"fake"}).next,true);
  assert.equal(run("POST","/api/stripe/webhook").status,401);
  assert.equal(run("GET","/api/stripe/webhook",{"stripe-signature":"fake"}).status,401);
  assert.equal(run("POST","/api/marketplace/webhook",{"stripe-signature":"fake"}).status,401);
});
test("weak or empty password fails closed", () => assert.throws(()=>previewGuard("")));
