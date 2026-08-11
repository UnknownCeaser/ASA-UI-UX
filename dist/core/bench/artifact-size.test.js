import { test } from "node:test";
import assert from "node:assert/strict";
import { ASPECTS, ARTIFACT_SCALES, isAspect, isArtifactScale, aspectRatioValue, aspectRatioCss, orientation, toWanAspect, pickScale, dimsForAspect, } from "./artifact-size.js";
test("aspect ratio values + css are correct", () => {
    assert.equal(aspectRatioValue("16:9").toFixed(4), (16 / 9).toFixed(4));
    assert.equal(aspectRatioValue("1:1"), 1);
    assert.equal(aspectRatioValue("9:16").toFixed(4), (9 / 16).toFixed(4));
    assert.equal(aspectRatioCss("16:9"), "16 / 9");
    assert.equal(aspectRatioCss("3:4"), "3 / 4");
});
test("orientation buckets landscape / square / portrait", () => {
    assert.equal(orientation("16:9"), "landscape");
    assert.equal(orientation("4:3"), "landscape");
    assert.equal(orientation("1:1"), "square");
    assert.equal(orientation("3:4"), "portrait");
    assert.equal(orientation("9:16"), "portrait");
});
test("toWanAspect maps any aspect onto Wan's three supported shapes by orientation", () => {
    assert.equal(toWanAspect("16:9"), "16:9");
    assert.equal(toWanAspect("4:3"), "16:9"); // landscape → 16:9
    assert.equal(toWanAspect("1:1"), "1:1");
    assert.equal(toWanAspect("3:4"), "9:16"); // portrait → 9:16
    assert.equal(toWanAspect("9:16"), "9:16");
});
test("pickScale defaults to md and honours the triple", () => {
    const triple = { sm: 240, md: 320, lg: 420 };
    assert.equal(pickScale("sm", triple), 240);
    assert.equal(pickScale("lg", triple), 420);
    assert.equal(pickScale(undefined, triple), 320);
    assert.equal(pickScale("bogus", triple), 320); // unknown → md
});
test("dimsForAspect returns integer dims at the aspect for a given long edge", () => {
    assert.deepEqual(dimsForAspect("16:9", 1280), { width: 1280, height: 720 });
    assert.deepEqual(dimsForAspect("1:1", 1024), { width: 1024, height: 1024 });
    assert.deepEqual(dimsForAspect("9:16", 1280), { width: 720, height: 1280 });
    const d = dimsForAspect("4:3", 1200);
    assert.ok(Number.isInteger(d.width) && Number.isInteger(d.height));
    assert.equal((d.width / d.height).toFixed(2), (4 / 3).toFixed(2));
});
test("guards", () => {
    assert.ok(isAspect("16:9") && !isAspect("21:9") && !isAspect(9));
    assert.ok(isArtifactScale("lg") && !isArtifactScale("xl"));
    assert.deepEqual(ASPECTS, ["1:1", "4:3", "16:9", "3:4", "9:16"]);
    assert.deepEqual(ARTIFACT_SCALES, ["sm", "md", "lg"]);
});
//# sourceMappingURL=artifact-size.test.js.map