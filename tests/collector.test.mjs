import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createCollector, coverage, progressProfile } from "../server/collector.mjs";

async function serve(options = {}) {
  const collector = createCollector({ adminToken: "admin-secret", ...options });
  const server = http.createServer((req, res) => void collector.handle(req, res));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}${options.base || ""}`;
  const post = (path, body, headers = {}) =>
    fetch(url + path, { method: "POST", headers: { "Content-Type": "text/plain", ...headers }, body: JSON.stringify(body) });
  const get = (path, token = "admin-secret") => fetch(url + path, { headers: { Authorization: "Bearer " + token } });
  return { collector, url, post, get, close: () => new Promise((r) => server.close(() => (collector.close(), r()))) };
}

const at = (offset = 0) => new Date(Date.now() + offset).toISOString();

test("coverage merges intervals and ignores gaps", () => {
  const c = coverage([[0, 10], [10.2, 20], [50, 60]], 100, 10);
  assert.deepEqual([...c], [1, 1, 0, 0, 0, 1, 0, 0, 0, 0]);
});

test("progressProfile needs evidence and finds the steepest drop", () => {
  assert.equal(progressProfile([[[0, 100]]], 100), null);
  const visitors = [...Array(150).fill([[0, 12]]), ...Array(50).fill([[0, 100]])];
  const p = progressProfile(visitors, 100);
  assert.equal(p.samples, 200);
  assert.equal(p.surgeSeconds, 15);
  assert.ok(p.targetPercent > 60 && p.targetPercent <= 75);
});

test("session → events → stats round trip, idempotent by sequence", async () => {
  const s = await serve();
  try {
    const opened = await (await s.post("/sessions", { vsl: "demo", duration: 100, device_id: "d1", source: "meta", traffic: { utm_source: "meta", evil: "x" } }, { Origin: "https://shop.example" })).json();
    assert.ok(opened.session && opened.token && opened.started_at);
    const events = [
      { seq: 0, type: "ready", position: 0, elapsed: 0, playback_rate: 1, at: at() },
      { seq: 1, type: "play", position: 0, elapsed: 0, playback_rate: 1, at: at() },
      { seq: 2, type: "heartbeat", position: 15, from: 0, to: 15, elapsed: 15, playback_rate: 1, at: at() },
      { seq: 3, type: "heartbeat", position: 30, from: 15, to: 30, elapsed: 15, playback_rate: 1, at: at() },
      { seq: 4, type: "click", position: 30, elapsed: 0, playback_rate: 1, at: at() },
      { seq: 5, type: "bogus", position: 30, elapsed: 0, playback_rate: 1, at: at() },
    ];
    const first = await (await s.post("/events", { session: opened.session, token: opened.token, events })).json();
    assert.equal(first.accepted, 5);
    const again = await (await s.post("/events", { session: opened.session, token: opened.token, events })).json();
    assert.equal(again.accepted, 0);
    const forged = await s.post("/events", { session: opened.session, token: "x".repeat(43), events });
    assert.equal(forged.status, 403);

    await s.post("/sessions", { vsl: "demo", duration: 100, device_id: "d2" });
    const stats = await (await s.get("/api/stats?vsl=demo")).json();
    assert.equal(stats.totals.sessions, 2);
    assert.equal(stats.totals.plays, 1);
    assert.equal(stats.totals.play_rate, 0.5);
    assert.equal(stats.totals.watch_time, 30);
    assert.equal(stats.totals.clicks, 1);
    assert.equal(stats.duration, 100);
    assert.equal(stats.retention[10].share, 1);
    assert.equal(stats.retention[50].share, 0);
    assert.equal(stats.sources.find((r) => r.name === "meta").plays, 1);
    const videos = await (await s.get("/api/videos")).json();
    assert.equal(videos.videos[0].vsl, "demo");
  } finally {
    await s.close();
  }
});

test("admin API requires the token", async () => {
  const s = await serve();
  try {
    assert.equal((await s.get("/api/videos", "wrong")).status, 401);
    assert.equal((await fetch(s.url + "/api/videos")).status, 401);
    assert.equal((await fetch(s.url + "/dashboard")).status, 200);
  } finally {
    await s.close();
  }
});

test("origin allow-list and CORS", async () => {
  const s = await serve({ origins: ["https://shop.example"], base: "/ot" });
  try {
    const ok = await s.post("/sessions", { vsl: "v" }, { Origin: "https://shop.example" });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("access-control-allow-origin"), "https://shop.example");
    const denied = await s.post("/sessions", { vsl: "v" }, { Origin: "https://evil.example" });
    assert.equal(denied.status, 403);
    const missing = await s.post("/sessions", {}, { Origin: "https://shop.example" });
    assert.equal(missing.status, 400);
  } finally {
    await s.close();
  }
});

test("rejects oversized bodies and batches", async () => {
  const s = await serve();
  try {
    const opened = await (await s.post("/sessions", { vsl: "v" })).json();
    const many = Array.from({ length: 61 }, (_, i) => ({ seq: i, type: "heartbeat", position: 0, elapsed: 0, at: at() }));
    assert.equal((await s.post("/events", { session: opened.session, token: opened.token, events: many })).status, 400);
    const huge = await fetch(s.url + "/sessions", { method: "POST", body: "x".repeat(70 * 1024) }).catch(() => ({ status: 413 }));
    assert.equal(huge.status, 413);
  } finally {
    await s.close();
  }
});
