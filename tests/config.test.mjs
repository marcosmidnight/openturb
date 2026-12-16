import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const { normalizeConfig, visualProgress, defaults, safeUrl } = await loadTs("config.ts");
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("normalizeConfig returns defaults for empty or invalid input", () => {
  assert.deepEqual(normalizeConfig(), defaults);
  assert.deepEqual(normalizeConfig(null), defaults);
  assert.deepEqual(normalizeConfig("nope"), defaults);
});

test("numbers are clamped, wrong types fall back", () => {
  const c = normalizeConfig({ radius: 999, progressHeight: "12", playbackRate: "fast", autoplay: "true", loop: 1 });
  assert.equal(c.radius, 40);
  assert.equal(c.progressHeight, 12);
  assert.equal(c.playbackRate, 1);
  assert.equal(c.autoplay, true);
  assert.equal(c.loop, false);
});

test("colors, choices and URLs are validated (no CSS or script injection)", () => {
  const c = normalizeConfig({
    color: "red;}body{display:none", background: "#11223344", aspectRatio: "21/9",
    poster: "javascript:alert(1)", endImage: "https://cdn.example.com/end.png", progressColor: "",
  });
  assert.equal(c.color, defaults.color);
  assert.equal(c.background, "#11223344");
  assert.equal(c.aspectRatio, "16/9");
  assert.equal(c.poster, "");
  assert.equal(c.endImage, "https://cdn.example.com/end.png");
  assert.equal(c.progressColor, "");
  assert.equal(safeUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(safeUrl("data:text/html,<script>"), "");
  assert.equal(safeUrl("/img/a.png"), "/img/a.png");
});

test("overlays, chapters and markers are sanitized", () => {
  const c = normalizeConfig({
    overlays: [{ kind: "cta", text: "Buy", url: "javascript:void(0)", start: -5 }, "junk", { kind: "weird", placement: "left" }],
    chapters: [{ title: "B", at: 20 }, { title: "A", at: 5 }, { at: 1 }],
    markers: [{ name: "pitch", at: 300 }],
  });
  assert.equal(c.overlays.length, 2);
  assert.equal(c.overlays[0].url, "");
  assert.equal(c.overlays[0].start, 0);
  assert.equal(c.overlays[1].kind, "headline");
  assert.equal(c.overlays[1].placement, "below");
  assert.deepEqual(c.chapters.map((x) => x.title), ["A", "B"]);
  assert.equal(c.markers[0].at, 300);
});

const surge = { progressMode: "surge", progressSurgeSeconds: 30, progressSurgeTarget: 60, progressAdaptive: true };

test("linear mode is media time", () => {
  near(visualProgress({ ...surge, progressMode: "linear" }, 30, 120), 25);
});

test("surge reaches its target at the end of the window and 100% at the end", () => {
  near(visualProgress(surge, 0, 600), 0);
  near(visualProgress(surge, 30, 600), 60);
  assert.equal(visualProgress(surge, 600, 600), 100);
  assert.ok(visualProgress(surge, 10, 600) > 100 * 10 / 600 * 5);
});

test("surge curve is monotonic and C1-continuous at the join", () => {
  let previous = -1;
  for (let t = 0; t <= 600; t += 0.5) {
    const p = visualProgress(surge, t, 600);
    assert.ok(p >= previous, `not monotonic at ${t}`);
    previous = p;
  }
  const h = 1e-4;
  const left = (visualProgress(surge, 30, 600) - visualProgress(surge, 30 - h, 600)) / h;
  const right = (visualProgress(surge, 30 + h, 600) - visualProgress(surge, 30, 600)) / h;
  near(left, right, 1e-3);
});

test("short videos fall back to linear", () => {
  near(visualProgress(surge, 10, 20), 50);
  near(visualProgress(surge, 10, 40), 25);
});

test("adaptive profile is blended by sample confidence and ignored when weak", () => {
  const profile = { surgeSeconds: 60, targetPercent: 70, samples: 600, duration: 600 };
  near(visualProgress(surge, 30, 600, { ...profile, samples: 50 }), 60);
  const blended = visualProgress(surge, 52.5, 600, profile);
  near(blended, 30 * 0.25 * 0 + 60 * 0.25 + 70 * 0.75, 1e-6);
  near(visualProgress({ ...surge, progressAdaptive: false }, 30, 600, profile), 60);
  near(visualProgress(surge, 30, 600, { ...profile, duration: 300 }), 60);
});

test("invalid input never produces NaN", () => {
  assert.equal(visualProgress(surge, NaN, 100), 0);
  assert.equal(visualProgress(surge, 10, 0), 0);
  assert.equal(visualProgress(surge, -5, 100), 0);
});
