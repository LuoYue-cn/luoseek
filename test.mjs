import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("setup, sessions, tenant isolation, streaming, quota and revocation", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "luo-"));
  const mock = createServer(async (req, res) => {
    assert.equal(req.headers.authorization, "Bearer secret");
    if (req.url === "/models") return res.end('{"data":[{"id":"mock"}]}');
    assert.equal(req.url, "/chat/completions");
    let s = "";
    for await (const chunk of req) s += chunk;
    assert.equal(
      JSON.parse(s).model,
      JSON.parse(s).messages.at(-1).content.startsWith("think")
        ? "think-model"
        : "mock",
    );
    const payload = JSON.parse(s);
    assert.equal(
      payload.reasoning_effort,
      { think: "high", normal: "low" }[payload.messages.at(-1).content],
    );
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.write('data: {"choices":[{"delta":{"content":"你好"}}]}\n\n');
    res.end('data: {"usage":{"total_tokens":12}}\n\ndata: [DONE]\n\n');
  });
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
  const server = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: "0", DATA_DIR: dir, SETUP_TOKEN: "test" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(async () => {
    mock.close();
    server.kill();
    await once(server, "exit");
    rmSync(dir, { recursive: true });
  });
  let log = "";
  for await (const chunk of server.stdout.iterator({
    destroyOnReturn: false,
  })) {
    log += chunk;
    if (log.includes("Listening")) break;
  }
  const url = "http://127.0.0.1:" + log.match(/Listening (\d+)/)[1] + "/api/";
  function client() {
    let cookie = "";
    return async (path, method = "GET", body, status = 200) => {
      const r = await fetch(url + path, {
        method,
        body: JSON.stringify(body),
        headers: { cookie, "Content-Type": "application/json" },
      });
      const data = await r.text();
      assert.equal(r.status, status, path + " " + data);
      if (r.headers.has("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      return data.startsWith("data:") ? data : JSON.parse(data);
    };
  }
  const a = client(),
    b = client(),
    auth = { username: "owner", password: "12345678" };
  await a("setup", "POST", auth, 403);
  const page = (path) => fetch(new URL(path, url), { redirect: "manual" });
  for (const path of ["/", "/admin"]) {
    assert.equal((await page(path)).headers.get("location"), "/install");
  }
  const setup = { ...auth, setupToken: "test", siteName: "My Site" };
  assert.equal((await a("setup", "POST", setup)).settings.siteName, "My Site");
  await a("setup", "POST", setup, 404);
  for (const path of ["/install", "/install/", "/install?reset=true"]) {
    assert.equal((await page(path)).status, 404);
  }
  const credentials = { username: "member", password: "initial123" };
  const member = client();
  const { id } = await a("admin/users", "POST", credentials);
  const path = "admin/users/" + id;
  await a("admin/users", "POST", credentials, 409);
  await member("login", "POST", credentials);
  await member("admin/users", "POST", credentials, 403);
  await member(path, "DELETE", undefined, 403);
  await member(path + "/password", "PUT", credentials, 403);
  await member("chats/user-data", "PUT", { title: "private", messages: [] });
  const changed = { ...credentials, password: "updated123" };
  await a(path + "/password", "PUT", changed);
  await member("chats", "GET", undefined, 401);
  await member("login", "POST", credentials, 401);
  await member("login", "POST", changed);
  assert.equal((await member("chats")).length, 1);
  await a("admin/users/1", "DELETE", undefined, 403);
  await a(path, "DELETE");
  await member("chats", "GET", undefined, 401);
  await member("login", "POST", changed, 401);
  const replacement = await a("admin/users", "POST", credentials);
  assert.notEqual(replacement.id, id);
  await member("login", "POST", credentials);
  assert.deepEqual(await member("chats"), []);
  await a("admin/users/" + replacement.id, "DELETE");
  const baseUrl = "http://127.0.0.1:" + mock.address().port;
  const cfg = await a("admin/config", "PUT", {
    baseUrl,
    apiKey: "secret",
    model: "mock",
    reasoningModel: "think-model",
    normalEffort: " low ",
    reasoningEffort: " high ",
    models: ["Decorative"],
    tavilyKey: "secretT",
    keenableKey: "secretK",
    searchPriority: "keenable",
    registration: true,
  });
  assert.equal(cfg.reasoningEffort, "high");
  assert.equal(cfg.apiKey, undefined);
  assert.equal(cfg.tavilyKey, undefined);
  assert.equal(cfg.keenableKey, undefined);
  assert.equal(cfg.searchEnabled, true);
  assert.equal(
    (await a("admin/config", "PUT", { tavilyKey: "", keenableKey: "" }))
      .keenableKeySet,
    true,
  );
  assert.equal(
    (
      await a("admin/config", "PUT", {
        clearTavilyKey: true,
        clearKeenableKey: true,
      })
    ).searchEnabled,
    false,
  );
  assert.match(
    await a("chat", "POST", {
      model: "Decorative",
      reasoning: true,
      messages: [{ role: "user", content: "think" }],
    }),
    /你好/,
  );
  assert.deepEqual((await a("admin/test", "POST", {})).models, ["mock"]);
  await a("chat", "POST", { messages: [{ role: "user", content: "normal" }] });
  await a("admin/config", "PUT", { reasoningEffort: "" });
  await a("chat", "POST", {
    reasoning: true,
    messages: [{ role: "user", content: "think-default" }],
  });
  await a("chat", "POST", { messages: [{ role: "user", content: "normal" }] });
  await a("admin/config", "PUT", { normalEffort: "" });
  await a("chats/abc", "PUT", { title: "private", messages: [] });
  await b("register", "POST", { ...auth, username: "other" });
  await b("admin/config", "GET", undefined, 403);
  await b("chats/abc", "GET", undefined, 404);
  await b("chats/abc", "PATCH", { title: "other" }, 404);
  await a("chats/abc", "PATCH", { title: " " }, 400);
  await a("chats/abc", "PATCH", { title: "renamed" });
  assert.equal((await a("chats/abc")).title, "renamed");
  await a("chats/abc", "PATCH", { title: "private" });
  assert.deepEqual(await b("chats"), []);
  await a("admin/users/4", "PATCH", { quota: 1 });
  const payload = {
    model: "Decorative",
    messages: [{ role: "user", content: "hi" }],
  };
  assert.match(await b("chat", "POST", payload), /你好/);
  await b("chat", "POST", payload, 429);
  assert.equal((await a("admin/users"))[1].tokens, 12);
  await a("admin/users/4", "PATCH", { disabled: true });
  await b("chats", "GET", undefined, 401);
  assert.equal(
    (await a("admin/config", "PUT", { baseUrl: baseUrl + "/v1" })).apiKeySet,
    false,
  );
  await a("logout", "POST", {});
  await a("login", "POST", auth);
  assert.equal((await a("chats/abc")).title, "private");
  await a(
    "admin/users/1/password",
    "PUT",
    { password: "newowner123", currentPassword: "invalid" },
    403,
  );
  await a("admin/users/1/password", "PUT", {
    password: "newowner123",
    currentPassword: auth.password,
  });
  await a("admin/users", "GET", undefined, 401);
  await a("login", "POST", {
    username: auth.username,
    password: "newowner123",
  });
});
import { webSearch } from "./search.mjs";
test("search priority, provider authentication, empty results and fallback", async () => {
  const c = {
    tavilyKey: "T",
    keenableKey: "K",
    searchPriority: "keenable",
    searchFallback: true,
  };
  const calls = [];
  const request = async (url, opts) => {
    calls.push([url, opts.headers, JSON.parse(opts.body).query]);
    return Response.json({
      results:
        calls.length === 1
          ? []
          : [{ url: "https://example.org/", snippet: "ok" }],
    });
  };
  const signal = new AbortController().signal;
  assert.equal(
    (await webSearch(c, "hello", signal, request)).hits[0].summary,
    "ok",
  );
  assert.equal(calls[0][1]["X-API-Key"], "K");
  assert.equal(calls[1][1].Authorization, "Bearer T");
  assert.equal(calls[1][2], "hello");
  calls.length = 0;
  await assert.rejects(
    webSearch({ ...c, searchFallback: false }, "x", signal, request),
    { status: 502 },
  );
  assert.equal(calls.length, 1);
  let n = 0;
  await webSearch(
    { ...c, searchPriority: "tavily" },
    "hi",
    signal,
    async (...args) => {
      if (++n === 1) return new Response(null, { status: 429 });
      return request(...args);
    },
  );
  assert.equal(n, 2);
  assert.equal(calls.at(-1)[1]["X-API-Key"], "K");
});
