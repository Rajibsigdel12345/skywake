// Skywake - I58 tests: campaign checkpoint save. Pure core.
import test from "node:test";
import assert from "node:assert/strict";
import { CAMPAIGN_KEY, parseCampaign, campaignToRaw } from "../src/core/campaignSave.js";

test("parseCampaign: valid values 0..5 round-trip", () => {
  for (const n of [0, 1, 2, 3, 4, 5]) {
    assert.deepEqual(parseCampaign(JSON.stringify({ cleared: n })), { cleared: n });
  }
});

test("parseCampaign: garbage -> cleared 0", () => {
  assert.deepEqual(parseCampaign("not json"), { cleared: 0 });
  assert.deepEqual(parseCampaign(""), { cleared: 0 });
  assert.deepEqual(parseCampaign(null), { cleared: 0 });
  assert.deepEqual(parseCampaign(undefined), { cleared: 0 });
  assert.deepEqual(parseCampaign(42), { cleared: 0 });
});

test("parseCampaign: wrong shapes -> cleared 0", () => {
  assert.deepEqual(parseCampaign("[]"), { cleared: 0 });
  assert.deepEqual(parseCampaign('"5"'), { cleared: 0 });
  assert.deepEqual(parseCampaign("{}"), { cleared: 0 });
  assert.deepEqual(parseCampaign('{"cleared":"3"}'), { cleared: 0 });
  assert.deepEqual(parseCampaign('{"cleared":1.5}'), { cleared: 0 });
  assert.deepEqual(parseCampaign('{"cleared":NaN}'), { cleared: 0 });
});

test("parseCampaign: clamps out-of-range to [0, max]", () => {
  assert.deepEqual(parseCampaign('{"cleared":-3}'), { cleared: 0 });
  assert.deepEqual(parseCampaign('{"cleared":99}'), { cleared: 5 });
});

test("parseCampaign: bare numeric string is NOT accepted (strict shape)", () => {
  assert.deepEqual(parseCampaign("3"), { cleared: 0 });
});

test("campaignToRaw: stable key order + clamps", () => {
  assert.equal(campaignToRaw({ cleared: 2 }), '{"cleared":2}');
  assert.equal(campaignToRaw({ cleared: 99 }), '{"cleared":5}');
  assert.equal(campaignToRaw({ cleared: -1 }), '{"cleared":0}');
  assert.equal(campaignToRaw(null), '{"cleared":0}');
  assert.equal(campaignToRaw({ cleared: 1.9 }), '{"cleared":1}');
});

test("round-trip: toRaw(parse(raw)) is idempotent for valid saves", () => {
  for (const n of [0, 3, 5]) {
    const raw = campaignToRaw({ cleared: n });
    assert.equal(campaignToRaw(parseCampaign(raw)), raw);
  }
});

test("CAMPAIGN_KEY is the frozen localStorage key", () => {
  assert.equal(CAMPAIGN_KEY, "voidrunner-flight.campaign");
});
