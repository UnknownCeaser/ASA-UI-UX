import assert from "node:assert/strict";
import test from "node:test";
import { assessV7PublishEligibility } from "./publishing.js";
import type { V7ArtifactArtistry } from "./artifacts.js";

function artistry(decision: NonNullable<V7ArtifactArtistry["decision"]>, status: "accepted" | "eliminated"): V7ArtifactArtistry {
  return {
    schemaVersion: 1,
    decision,
    static: {} as V7ArtifactArtistry["static"],
    rendered: {
      schemaVersion: 2,
      algorithm: "asa-structural-distance-v1",
      viewports: [],
      candidates: [{ candidateId: "authored", archetypeId: "editorial", status } as never],
      acceptedCandidateIds: status === "accepted" ? ["authored"] : [],
      eliminatedCandidateIds: status === "eliminated" ? ["authored"] : [],
      pendingCandidateIds: [],
    },
  };
}

test("publication requires an accepted decision and accepted authored candidate", () => {
  assert.deepEqual(assessV7PublishEligibility({ archetypeId: "editorial", artistry: artistry("accepted", "accepted"), registerMode: "active" }), {
    eligible: true,
    candidateId: "authored",
  });
});

test("publication rejects an unassessed or eliminated authored candidate", () => {
  const result = assessV7PublishEligibility({ archetypeId: "editorial", artistry: artistry("rejected", "eliminated"), registerMode: "active" });
  assert.equal(result.eligible, false);
  if (!result.eligible) assert.deepEqual(result.blockers, ["ARTISTRY_NOT_ACCEPTED", "AUTHORED_CANDIDATE_NOT_ACCEPTED"]);
});

test("register measure mode is a hard publication blocker even for accepted evidence", () => {
  const result = assessV7PublishEligibility({
    archetypeId: "editorial",
    artistry: artistry("accepted", "accepted"),
    registerMode: "measure",
  });
  assert.deepEqual(result, { eligible: false, blockers: ["REGISTER_MODE_MEASURE"] });
});
