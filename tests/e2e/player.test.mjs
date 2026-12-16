// Browser tests: the built embed script against a real collector.
// Run `npm run build` first. Uses Playwright's Chromium (CHROMIUM_PATH overrides).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { chromium } from "playwright";
import { createCollector } from "../../server/collector.mjs";

const root = new URL("../../", import.meta.url).pathname;
let server, collector, browser, base;

const page = (config, extra = "") => `<!doctype html><html><body style="margin:0;background:#fff">
<div id="v" data-openturb-player="clip" data-src="/clip.webm" data-tracking="/ot"
  data-config='${JSON.stringify(config)}' style="width:640px"></div>
<div id="offer" style="display:none">Buy now</div>${extra}
<script>window.events=[];document.addEventListener("openturb:event",e=>events.push(e.detail.type));</script>
<script src="/openturb.min.js"></script></body></html>`;

before(async () => {
  collector = createCollector({ adminToken: "t", base: "/ot" });
  const pages = new Map();
  server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/ot/")) return void collector.handle(req, res);
    if (url.pathname === "/openturb.min.js") return res.end(fs.readFileSync(root + "dist/openturb.min.js"));
    if (url.pathname === "/clip.webm") {
      // Range support so the browser can seek.
      const file = fs.readFileSync(root + "tests/fixtures/clip.webm");
      const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
      const start = m ? Number(m[1]) : 0, end = m && m[2] ? Number(m[2]) : file.length - 1;
      res.writeHead(m ? 206 : 200, { "Content-Type": "video/webm", "Accept-Ranges": "bytes", "Content-Length": end - start + 1,
        ...(m ? { "Content-Range": `bytes ${start}-${end}/${file.length}` } : {}) });
      return res.end(file.subarray(start, end + 1));
    }
    const html = pages.get(url.pathname);
    if (html) return res.writeHead(200, { "Content-Type": "text/html" }), res.end(html);
    res.writeHead(404).end();
  });
  server.pages = pages;
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
});
after(async () => {
  await browser?.close();
  server?.close();
  collector?.close();
});

const open = async (path, config, extra) => {
  server.pages.set(path, page(config, extra));
  const context = await browser.newContext();
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + path);
  await p.waitForFunction(() => document.querySelector("#v")?.shadowRoot?.querySelector("video"));
  return { p, context, errors };
};
const inShadow = (p, fn, arg) => p.evaluate(([f, a]) => new Function("root", "arg", `return (${f})(root, arg)`)(document.querySelector("#v").shadowRoot, a), [fn.toString(), arg]);

test("mounts, plays on click and reports a session to the collector", async () => {
  const { p, context, errors } = await open("/basic", { progress: true, progressSurgeSeconds: 4, progressSurgeTarget: 60 });
  assert.equal(await inShadow(p, (r) => !r.querySelector(".start").hidden), true);
  await inShadow(p, (r) => r.querySelector(".start").click());
  await p.waitForFunction(() => document.querySelector("#v").shadowRoot.querySelector("video").currentTime > 2.5);
  const state = await inShadow(p, (r) => {
    const v = r.querySelector("video");
    return { paused: v.paused, width: parseFloat(r.querySelector(".progress span").style.width), t: v.currentTime, d: v.duration };
  });
  assert.equal(state.paused, false);
  // Surge: the bar is well ahead of media time early in the video.
  assert.ok(state.width > (state.t / state.d) * 100 * 1.5, `bar ${state.width}% at ${state.t}s`);
  await inShadow(p, (r) => r.querySelector("video").pause());
  await p.waitForTimeout(1500);
  const events = await p.evaluate(() => window.events);
  assert.ok(events.includes("ready") && events.includes("play") && events.includes("pause"), events.join());
  const stats = collector.stats({ vsl: "clip" });
  assert.equal(stats.totals.sessions, 1);
  assert.equal(stats.totals.plays, 1);
  assert.ok(stats.totals.watch_time > 2, `watch ${stats.totals.watch_time}`);
  assert.deepEqual(errors, []);
  await context.close();
});

test("muted autoplay hook restarts with sound on click", async () => {
  const { p, context } = await open("/autoplay", { autoplay: true });
  await p.waitForFunction(() => document.querySelector("#v").shadowRoot.querySelector("video").currentTime > 1.5);
  const before = await inShadow(p, (r) => ({ muted: r.querySelector("video").muted, overlay: !r.querySelector(".autoplay").parentElement.hidden }));
  assert.deepEqual(before, { muted: true, overlay: true });
  await inShadow(p, (r) => r.querySelector(".autoplay").click());
  const afterClick = await inShadow(p, (r) => ({ muted: r.querySelector("video").muted, t: r.querySelector("video").currentTime, overlay: !r.querySelector(".autoplay").parentElement.hidden }));
  assert.equal(afterClick.muted, false);
  assert.equal(afterClick.overlay, false);
  assert.ok(afterClick.t < 0.5, `restarted at ${afterClick.t}`);
  await context.close();
});

test("locked timeline undoes skip-ahead; timed CTA and reveal appear", async () => {
  const { p, context } = await open("/locked", {
    timeline: false,
    overlays: [
      { id: "cta", kind: "cta", text: "Get access", url: "https://example.com/buy", start: 1, placement: "below" },
      { id: "offer", kind: "reveal", selector: "#offer", start: 1 },
    ],
  });
  await inShadow(p, (r) => r.querySelector(".start").click());
  await p.waitForFunction(() => document.querySelector("#v").shadowRoot.querySelector("video").currentTime > 1.3);
  await inShadow(p, (r) => (r.querySelector("video").currentTime = 10));
  await p.waitForTimeout(400);
  assert.ok((await inShadow(p, (r) => r.querySelector("video").currentTime)) < 5);
  assert.equal(await inShadow(p, (r) => r.querySelector(".below .content a")?.textContent), "Get access");
  assert.equal(await inShadow(p, (r) => r.querySelector(".below .content").hidden), false);
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector("#offer")).display), "block");
  await context.close();
});

test("resume prompt offers to continue on the next visit", async () => {
  const { p, context } = await open("/resume", { resume: true });
  await inShadow(p, (r) => r.querySelector(".start").click());
  await p.waitForFunction(() => document.querySelector("#v").shadowRoot.querySelector("video").currentTime > 3);
  await inShadow(p, (r) => r.querySelector("video").pause());
  await p.reload();
  await p.waitForFunction(() => document.querySelector("#v")?.shadowRoot?.querySelector(".resume"));
  const prompt = await inShadow(p, (r) => ({ visible: !r.querySelector(".resume").hidden, text: r.querySelector(".resume p").textContent }));
  assert.equal(prompt.visible, true);
  assert.match(prompt.text, /already started/);
  await inShadow(p, (r) => r.querySelector(".resume-actions button").click());
  await p.waitForTimeout(300);
  assert.ok((await inShadow(p, (r) => r.querySelector("video").currentTime)) > 2.5);
  await context.close();
});

test("JavaScript API: mount, events, destroy", async () => {
  const extra = `<div id="api" style="width:400px"></div>`;
  const { p, context, errors } = await open("/api", {}, extra);
  const result = await p.evaluate(async () => {
    const seen = [];
    const player = await window.OpenTurb.mount(document.querySelector("#api"), {
      id: "api", src: "/clip.webm", messages: { watch: "Assistir ao vídeo" }, preview: true, onEvent: (e) => seen.push(e.type),
    });
    const label = document.querySelector("#api").shadowRoot.querySelector(".start").getAttribute("aria-label");
    player.destroy();
    return { label, empty: document.querySelector("#api").shadowRoot.childElementCount, seen };
  });
  assert.equal(result.label, "Assistir ao vídeo");
  assert.equal(result.empty, 0);
  assert.deepEqual(errors, []);
  await context.close();
});
