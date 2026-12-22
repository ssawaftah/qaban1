import assert from "node:assert/strict";
import test from "node:test";
import { onRequest } from "../functions/[[path]].ts";

function call(path, options = {}) {
  return onRequest({
    request: new Request("https://example.test" + path, options),
    env: { APP_BASE_PATH: "/qaban/" },
    next: async () => new Response("frontend"),
  });
}

test("Pages serves non-API routes and health checks work under a base path", async () => {
  for (const path of ["/qaban/archive", "/qaban/tools", "/qaban/apiary", "/qaban/mixer.svg"]) {
    assert.equal(await (await call(path)).text(), "frontend");
  }
  assert.deepEqual(await (await call("/qaban/api/healthz")).json(), { status: "ok" });
});

test("private routes require a session before querying D1", async () => {
  for (const path of ["summary", "mixers", "operations", "scale/latest", "unknown"]) {
    assert.equal((await call("/qaban/api/" + path)).status, 401);
  }
});

test("cross-site writes are rejected before dispatch", async () => {
  for (const path of ["auth/login", "scale/weight", "operations", "mixers/1/tare"]) {
    const res = await call("/qaban/api/" + path, {
      method: "POST",
      headers: { Origin: "https://other.test" },
    });
    assert.equal(res.status, 403);
  }
});
