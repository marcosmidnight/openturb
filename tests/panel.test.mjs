import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createCollector } from "../server/collector.mjs";
import { confidence, countryOf, extractConversion, parseUserAgent } from "../server/panel.mjs";

async function serve(options = {}) {
  const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), "openturb-media-"));
  const collector = createCollector({ adminToken: "admin-secret", mediaDir, ...options });
  const server = http.createServer((req, res) => void collector.handle(req, res));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const call = (method, p, body, headers = {}) => fetch(url + p, {
    method, headers: { Authorization: "Bearer admin-secret", "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const post = (p, body, headers = {}) => fetch(url + p, { method: "POST", headers: { "Content-Type": "text/plain", ...headers }, body: JSON.stringify(body) });
  return { collector, url, call, post, mediaDir, close: () => new Promise((r) => server.close(() => (collector.close(), fs.rmSync(mediaDir, { recursive: true, force: true }), r()))) };
}
const at = () => new Date().toISOString();
const watch = (s, sessionId, token, to, extra = []) => s.post("/events", { session: sessionId, token, events: [
  { seq: 0, type: "play", position: 0, elapsed: 0, playback_rate: 1, at: at() },
  { seq: 1, type: "heartbeat", position: to, from: 0, to, elapsed: to, playback_rate: 1, at: at() },
  ...extra.map((type, i) => ({ seq: 2 + i, type, position: to, elapsed: 0, playback_rate: 1, at: at() })),
] });

test("user agent, country and payload helpers", () => {
  assert.deepEqual(parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 357"), { device: "Mobile", os: "iOS", browser: "Instagram" });
  assert.deepEqual(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0"), { device: "Desktop", os: "Windows", browser: "Edge" });
  assert.equal(countryOf({ "cf-ipcountry": "pt" }), "PT");
  assert.equal(countryOf({}, "pt-BR"), "BR");
  assert.equal(countryOf({ "cf-ipcountry": "XX" }, "en"), "");
  const sid = "0b6c3a1e-1f2a-4c3d-9e8f-123456789abc";
  const c = extractConversion({ data: { purchase: { transaction: "T1", status: "APPROVED", price: { value: 197 }, origin: { sck: sid } } } }, (id) => id === sid);
  assert.equal(c.session, sid);
  assert.equal(c.value, 197);
  assert.equal(c.external, "T1");
  assert.equal(c.ignored, false);
  assert.equal(extractConversion({ order_status: "refunded", Commissions: { charge_amount: 9700 } }, () => false).ignored, true);
  assert.equal(extractConversion({ status: "paid", charge_amount: 9700 }, () => false).value, 97);
  assert.ok(confidence(60, 500, 30, 500) > 0.99);
  assert.ok(confidence(30, 500, 30, 500) < 0.6);
});

test("panel API requires the admin token and serves the panel shell", async () => {
  const s = await serve();
  try {
    assert.equal((await fetch(s.url + "/api/panel/me")).status, 401);
    assert.equal((await s.call("GET", "/api/panel/me")).status, 200);
    const shell = await fetch(s.url + "/admin/");
    assert.equal(shell.status, 200);
    assert.match(shell.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.equal((await fetch(s.url + "/admin/../collector.mjs")).status, 404);
    assert.equal((await fetch(s.url + "/admin", { redirect: "manual" })).status, 302);
  } finally {
    await s.close();
  }
});

test("videos: create, publish, edit, trash, restore and purge", async () => {
  const s = await serve();
  try {
    const created = await (await s.call("POST", "/api/panel/videos", { title: "VSL", src: "https://cdn.example/v.m3u8", duration: 100, config: { color: "#FF0000" } })).json();
    assert.match(created.id, /^[\w-]+$/);
    assert.equal((await s.call("POST", "/api/panel/videos", { id: created.id, title: "dup" })).status, 409);
    assert.equal((await s.call("POST", "/api/panel/videos", { id: "bad id!", title: "x" })).status, 400);
    const pub = await (await fetch(`${s.url}/p/${created.id}.json`)).json();
    assert.equal(pub.src, "https://cdn.example/v.m3u8");
    assert.equal(pub.config.color, "#FF0000");
    assert.equal(pub.tracking, s.url);
    await s.call("PATCH", `/api/panel/videos/${created.id}`, { pitch_time: 40, config: { overlays: [{ kind: "cta", start: 40 }] } });
    const lib = await (await s.call("GET", "/api/panel/library")).json();
    assert.equal(lib.videos.length, 1);
    await s.call("DELETE", `/api/panel/videos/${created.id}`);
    assert.equal((await fetch(`${s.url}/p/${created.id}.json`)).status, 404);
    assert.equal((await (await s.call("GET", "/api/panel/library?trash=1")).json()).videos.length, 1);
    await s.call("POST", `/api/panel/videos/${created.id}/restore`, {});
    assert.equal((await fetch(`${s.url}/p/${created.id}.json`)).status, 200);
    await s.call("DELETE", `/api/panel/videos/${created.id}?purge=1`);
    assert.equal((await s.call("GET", `/api/panel/videos/${created.id}`)).status, 404);
    const audit = await (await s.call("GET", "/api/panel/audit")).json();
    assert.ok(audit.entries.some((e) => e.action === "vídeo excluído definitivamente"));
  } finally {
    await s.close();
  }
});

test("analytics: pitch metrics, breakdowns, conversions and A/B tagging", async () => {
  const s = await serve();
  try {
    await s.call("POST", "/api/panel/videos", { id: "a", title: "A", src: "/media/a.mp4", duration: 100, pitch_time: 50 });
    await s.call("POST", "/api/panel/videos", { id: "b", title: "B", src: "/media/b.mp4", duration: 100 });
    const ab = await (await s.call("POST", "/api/panel/ab", { name: "teste", variants: [{ video: "a", weight: 50 }, { video: "b", weight: 50 }] })).json();
    const ua = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1", "CF-IPCountry": "BR" };
    const one = await (await s.post("/sessions", { vsl: "a", duration: 100, device_id: "v1", traffic: { utm_campaign: "bf" } }, ua)).json();
    await watch(s, one.session, one.token, 80, ["click"]);
    const two = await (await s.post("/sessions", { vsl: "a", duration: 100, device_id: "v2", language: "pt-PT" })).json();
    await watch(s, two.session, two.token, 20);
    await s.post("/sessions", { vsl: "a", duration: 100, device_id: "v3" });
    const tagged = await (await s.post(`/ab/${ab.id}/sessions`, { vsl: "b", duration: 100, device_id: "v4" })).json();
    await watch(s, tagged.session, tagged.token, 100);

    const { webhook_key } = await (await s.call("GET", "/api/panel/settings")).json();
    const sale = await (await fetch(`${s.url}/webhooks/conversions/${webhook_key}?platform=hotmart`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: { purchase: { transaction: "T9", status: "APPROVED", price: { value: 297, currency_value: "BRL" }, origin: { sck: one.session } } } }) })).json();
    assert.deepEqual(sale, { recorded: true, attributed: true, vsl: "a" });

    const stats = await (await s.call("GET", "/api/panel/analytics/a?breakdown=country")).json();
    assert.equal(stats.totals.views, 3);
    assert.equal(stats.totals.unique_plays, 2);
    assert.equal(stats.totals.pitch_audience, 1);
    assert.equal(stats.totals.pitch_retention, 0.5);
    assert.equal(stats.totals.clicks, 1);
    assert.equal(stats.totals.conversions, 1);
    assert.deepEqual(stats.totals.revenue, { BRL: 297 });
    assert.ok(Math.abs(stats.totals.engagement - 0.5) < 0.02);
    assert.deepEqual(stats.segments.map((x) => x.name).sort(), ["BR", "Desconhecido", "PT"]);
    const traffic = await (await s.call("GET", "/api/panel/analytics/a?breakdown=traffic&utm=utm_campaign")).json();
    assert.ok(traffic.segments.some((x) => x.name === "bf" && x.conversions === 1));
    const devices = await (await s.call("GET", "/api/panel/analytics/a?breakdown=device")).json();
    assert.ok(devices.segments.some((x) => x.name === "Mobile"));
    const daily = await (await s.call("GET", "/api/panel/analytics/a/daily?tz=America/Sao_Paulo")).json();
    assert.equal(daily.days.reduce((n, d) => n + d.views, 0), 3);
    const heat = await (await s.call("GET", "/api/panel/analytics/a/heatmap")).json();
    assert.equal(heat.cells.flat().reduce((n, c) => n + c.views, 0), 3);
    const csv = await (await s.call("GET", "/api/panel/analytics/a/export")).text();
    assert.match(csv, /^segmento,views/);

    const results = await (await s.call("GET", `/api/panel/ab/${ab.id}`)).json();
    assert.equal(results.variants.find((v) => v.video === "b").totals.plays, 1);
    assert.equal(results.variants.find((v) => v.video === "a").totals.plays, 0);
    const pub = await (await fetch(`${s.url}/ab/${ab.id}.json`)).json();
    assert.equal(pub.tracked, true);
    await s.call("PATCH", `/api/panel/ab/${ab.id}`, { winner: "b" });
    assert.deepEqual((await (await fetch(`${s.url}/ab/${ab.id}.json`)).json()).variants, [{ video: "b", weight: 1 }]);
  } finally {
    await s.close();
  }
});

test("panel domains restrict which pages may report", async () => {
  const s = await serve();
  try {
    assert.equal((await s.post("/sessions", { vsl: "x" }, { Origin: "https://evil.example" })).status, 200);
    await s.call("POST", "/api/panel/domains", { domain: "https://www.Shop.example/offer" });
    const { domains } = await (await s.call("GET", "/api/panel/domains")).json();
    assert.deepEqual(domains.map((d) => d.domain), ["shop.example"]);
    assert.equal((await s.post("/sessions", { vsl: "x" }, { Origin: "https://evil.example" })).status, 403);
    assert.equal((await s.post("/sessions", { vsl: "x" }, { Origin: "https://lp.shop.example" })).status, 200);
    await s.call("DELETE", "/api/panel/domains/shop.example");
    assert.equal((await s.post("/sessions", { vsl: "x" }, { Origin: "https://evil.example" })).status, 200);
  } finally {
    await s.close();
  }
});

test("uploads are stored and served with byte ranges", async () => {
  const s = await serve();
  try {
    assert.equal((await s.call("PUT", "/api/panel/upload?name=x.exe", "MZ")).status, 415);
    const body = Buffer.alloc(1000, 7);
    const up = await (await fetch(`${s.url}/api/panel/upload?name=clip.mp4`, { method: "PUT", headers: { Authorization: "Bearer admin-secret" }, body })).json();
    assert.match(up.url, /^\/media\/[\w-]+\.mp4$/);
    const part = await fetch(s.url + up.url, { headers: { Range: "bytes=10-19" } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-range"), "bytes 10-19/1000");
    assert.equal((await part.arrayBuffer()).byteLength, 10);
    assert.equal((await fetch(s.url + "/media/..%2Fsecret.mp4")).status, 404);
  } finally {
    await s.close();
  }
});
