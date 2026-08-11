/**
 * Reveal failsafe (ASA V5) — the net that stops a fully-authored page from shipping as a blank void.
 *
 * The dominant generation failure we see is NOT an empty page: the composer authors every section, then
 * gates them behind a hand-rolled scroll-reveal (a `.reveal`-style class at `opacity:0` + an
 * IntersectionObserver that adds a `visible` class). When that JS throws (e.g. a canvas animation calling
 * a noise library with the wrong API — `noise.noise is not a function`) or the observer is simply
 * misconfigured and never fires, EVERY gated section stays at opacity:0 and the page renders as a header,
 * a footer, and a tall black nothing. Content present, invisible.
 *
 * This is a robustness problem, not a prompt problem — one hand-written script must never be able to blank
 * a complete page. So we inject, at finalize time (independent of anything the model wrote), a tiny
 * self-contained failsafe that:
 *   1. Runs its OWN clean IntersectionObserver over reveal-intent elements → they reveal on scroll exactly
 *      as intended, even if the page's own observer errored (this alone un-blanks the silent-failure case).
 *   2. On ANY uncaught page error / rejection, immediately reveals everything (the hard-error case).
 *   3. As an absolute catch-all, reveals anything still hidden a few seconds in (a never-fired observer,
 *      a reduced-motion viewer, a no-IntersectionObserver browser).
 * It reveals by stamping `data-asa-seen`, which a `!important` rule forces visible — overriding whatever
 * opacity:0 the page set, by whatever mechanism. The whole thing is wrapped so the failsafe itself can
 * never throw. It targets reveal-INTENT selectors only (reveal / fade-in / slide-in / appear / data-aos …),
 * never generic modals/dropdowns, so it can't pop hidden UI open.
 */
/**
 * Inject the reveal failsafe (style + script) right before </body>. Idempotent — a page that already
 * carries the marker is returned unchanged. If there is no </body> the html is returned untouched (a
 * non-document fragment has nothing to protect).
 */
export declare function injectRevealFailsafe(html: string): string;
//# sourceMappingURL=reveal-failsafe.d.ts.map