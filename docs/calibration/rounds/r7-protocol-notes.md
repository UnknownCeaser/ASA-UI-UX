# Round 7 — protocol notes (written during the run; the pre-registration itself is unrevised)

## One repair cycle was run, and where it stopped

**Repaired: unresolved anchors.** The first replay left 4 of 8 documents invalid. 12 of 13 rejections
were `V7_CONTENT_ANCHOR_UNRESOLVED` — every one of the eight authors invented semantic anchor ids
(`#tiers`, `#status`, `#scene`, `#log`, `#article`, `#feature`, `#investigation`, `#photo-sequence`)
where the engine only renders node ids plus the aliases `issue`, `stories`, `story-NN`, `system`,
`start`. Because `setPropsBatch` is transactional, one bad href rejected a whole 6–7 node batch and
those nodes silently kept seed copy, which then failed the final content-obligation check.

All eight cells were sent a bounded repair naming their own rejections and the complete valid id set
for their page, instructed to change hrefs only. This matches r6, which also ran revision cycles, and
it restores the state r6 shipped in: **8/8 compiled, 8/8 brief-covered**.

**NOT repaired: operation-budget exhaustion.** Two cells (`mercury-atelier-editorial`,
`parallax-atrium-editorial`) exhausted the 24-operation budget and lost late calls —
`setStage`, `setPlacement`, `setMarks`, `setArtistryIntent`, `setContentInventory`. `setPropsBatch`
charges one operation **per node update**, so a 6-node batch costs 6, and a ~22-call plan can exceed
24 operations.

This was deliberately left alone. **r6 hit the identical failure on the identical cell** —
`mercury-atelier-editorial` lost 3 `setPlacement` calls to the same budget — and shipped that way.
Repairing it in r7 would hand r7 an advantage r6 never had, on precisely the composition layer the
round is measuring. The two boards now carry comparable damage from comparable causes.

## Rejection rate, correctly counted

The replay report marks a call `status: "applied"` even when the tool returned a rejection; the
truth is in the outcome text. Counted properly:

| round | calls | rejected | rate |
|---|---|---|---|
| r6 | 133 | 4 | 3.0% |
| r7, first pass | 136 | 13 | 9.6% |
| r7, after the anchor repair | 136 | 7 | 5.1% |

An earlier reading of r6 as "0 rejected" was wrong. This is a real free deterministic signal with
headroom, and it is not saturated.

## Standing decision

The pre-registered gate is unchanged and was fixed before any of this existed:
**mean `archetypeFidelity` ≥ 4.50 over all 16 labels.**

## Two engine defects found DURING the round, and fixed

Both were surfaced by r7's own capture gates, both are the same class as the committed slate, and
both would otherwise have forced an author to work around an engine fault — which would have biased
the board more than fixing them does. Neither changes any design decision; both restore a promise
the engine had already made to the author.

**1. The compiler advertised an anchor the renderer never emitted.** `ArticleBody#article_main`
rendered with its id renamed to `article`, while `validateInternalAnchors` offered `article_main` in
its "Use one of:" list. An author took the compiler at its word, compile passed, and capture then
killed the cell: *link "Lead article" promises "#article_main" but no such section renders*. The
canonical anchor is now an alias span — exactly how FeatureGrid emits `system` and CTA emits `start`
— so the element keeps its own id and both targets resolve. The duplicate-anchor test now asserts
the real invariant: exactly one node in the document owns `id="article"`.

**2. A register's ink outlived the ground it was paired with.** chrome-foundry sets
`.asa-v7-cta { background:#ff8c3a; color:#140b04 }` — near-black chosen for the orange. Binding
background media to that section inserts an `inset:0` media layer above the ground while the ink
stays, so a near-black headline sat on a dark plate and the gate measured **1:1 over 98% of its
footprint**. The author was blameless: the asset's own measured description said a medium scrim was
sufficient, and binding a background is a supported operation. Sections that gain background media
now revert to the page foreground, since the scrimmed image is their ground. This is the same defect
as the emphasis mark tinting headings to accent on a CTA whose background IS the accent.

Both carry gates verified to fail without their fix. Suites after the fixes: tsc clean, 327 node,
823 browser, 96/96 sweep.
