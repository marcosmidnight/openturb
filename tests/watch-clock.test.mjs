import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const { WatchClock } = await loadTs("watch-clock.ts");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("pause freezes elapsed time and resume counts only playback", () => {
  const c = new WatchClock(100);
  c.reset(0, 0);
  c.active = true;
  c.sample(2.125, 2125);
  near(c.take().elapsed, 2.125);
  c.active = false;
  c.sample(2.125, 65000);
  near(c.take().elapsed, 0);
  c.reset(2.125, 65000);
  c.active = true;
  c.sample(3.25, 66125);
  const r = c.take();
  near(r.elapsed, 1.125);
  near(r.from, 2.125);
  near(r.to, 3.25);
});

test("a seek is a discontinuity, not watch time", () => {
  const c = new WatchClock(100);
  c.reset(10, 0);
  c.active = true;
  assert.equal(c.sample(60, 1000), true);
  near(c.take().elapsed, 0);
});

test("faster playback rates count wall time, not media time", () => {
  const c = new WatchClock(100);
  c.reset(0, 0, 2);
  c.active = true;
  c.sample(4, 2000);
  near(c.take().elapsed, 2);
});

test("range never exceeds the duration", () => {
  const c = new WatchClock(10);
  c.reset(9.5, 0);
  c.active = true;
  c.sample(10.04, 500);
  assert.equal(c.take().to, 10);
});
