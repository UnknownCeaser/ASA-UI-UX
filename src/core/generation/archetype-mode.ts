/**
 * ASA V5 — Archetype prompt MODE.
 *
 * The v3-era prompt architecture treats the selected archetype as a PRISON: the page is "scored on how
 * faithfully you execute the archetype", permissions are mandates ("a permission granted and unused is a
 * failed archetype"), motion archetypes FORCE a cinemagraph hero, and a 10-criterion self-grading rubric
 * polices archetype-obedience. That rigidity was a response to weaker models that produced generic slop
 * and ignored art-direction without hard rails. It also means the user's own brief has to FIGHT the system
 * prompt to win — every override we bolted on (`<user_direction>` OUTRANKS, the score-11 pin, the required-
 * asset demotion) is scaffolding around that fight.
 *
 * "prior" mode inverts the stance: the archetype is a strong STARTING POINT the model is trusted to lead
 * with, blend, or set aside in service of the brief. The model is explicitly NOT graded on resembling the
 * archetype — it is graded on serving the brief, avoiding slop, staying coherent, and generating bespoke
 * art. This is the direction ASA is moving; "prison" is retained as the A/B baseline until "prior" is
 * validated against it, after which it can be deleted.
 *
 * The load-bearing architecture (deterministic token projections, the DTCG design system, coherence across
 * pages, the bench asset registry) is UNTOUCHED by the mode — that rigidity exists for the re-theme/edit
 * loop, not to compensate for a weak model, and both modes keep it.
 *
 * Default is "prison" (no behavior change) until the env flag / per-job override flips it.
 */

export type ArchetypeMode = "prior" | "prison";

/** Test/experiment override. When non-null it wins over the env var. */
let modeOverride: ArchetypeMode | null = null;

/**
 * The active archetype prompt mode. Deploy-wide default via `ASA_ARCHETYPE_MODE` (a call-time read so a
 * server restart with the env set flips it without a rebuild); "prison" unless explicitly set to "prior".
 * A per-call override (e.g. a future workbench toggle) can still be passed directly to the assembler.
 */
export function getArchetypeMode(): ArchetypeMode {
  if (modeOverride) return modeOverride;
  return process.env["ASA_ARCHETYPE_MODE"]?.toLowerCase() === "prior" ? "prior" : "prison";
}

/** Force the mode for a test or an in-process A/B harness; pass null to restore env-driven behavior. */
export function setArchetypeModeForTest(mode: ArchetypeMode | null): void {
  modeOverride = mode;
}
