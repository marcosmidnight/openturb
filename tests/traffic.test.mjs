import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./load-ts.mjs";

const { trafficParameters } = await loadTs("traffic.ts");

test("collects UTM parameters only", () => {
  assert.deepEqual(trafficParameters("?utm_source=meta&utm_campaign=bf&gclid=x"), { utm_source: "meta", utm_campaign: "bf" });
});

test("repeated or oversized values become empty", () => {
  assert.deepEqual(trafficParameters("?utm_source=a&utm_source=b"), { utm_source: "" });
  assert.deepEqual(trafficParameters("?utm_term=" + "x".repeat(301)), { utm_term: "" });
});
