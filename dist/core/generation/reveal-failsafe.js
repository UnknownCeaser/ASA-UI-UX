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
const MARKER = "asa-reveal-failsafe";
/** SCROLL-REVEAL selectors — elements a scroll observer fades in as they enter view. The failsafe runs its
 *  OWN observer over these (so they still animate on scroll) AND rescues them on error/timeout. Reveal-INTENT
 *  only — deliberately NOT bare `fade`/`animate` (Bootstrap `.fade` modals, Tailwind `animate-*` utilities)
 *  so the failsafe never forces genuinely-hidden UI (modals, menus, tab panels) open. */
const REVEAL_SELECTOR = [
    '[class*="reveal" i]',
    '[class*="fade-in" i]',
    '[class*="fade-up" i]',
    '[class*="fadein" i]',
    '[class*="animate-in" i]',
    '[class*="slide-in" i]',
    '[class*="scroll-in" i]',
    '[class*="appear" i]',
    "[data-reveal]",
    "[data-animate]",
    "[data-aos]",
    "[data-scroll]",
].join(",");
/** ENTRANCE-transition selectors — a ONE-SHOT load animation (ASA's `asa-warp-in` freeze-warp) that starts
 *  an element (often the whole <main>) at opacity:0 and settles it via a script. These are RESCUE-ONLY: the
 *  failsafe reveals them on a page error or after the settle timeout, but does NOT observe them with the
 *  scroll observer — observing would fire immediately (they sit at the top) and cut the entrance animation on
 *  a WORKING page. So a healthy warp still plays; a warp whose script throws (→ a blank page) is rescued. */
const ENTRANCE_SELECTOR = ['[class*="warp" i]', '[class*="entrance" i]'].join(",");
/** `data-asa-seen` forces the revealed state, overriding the page's opacity:0 by any mechanism. A CSS
 *  transition on the element (the common `.reveal{transition:opacity}`) still animates 0→1; a page with no
 *  transition just snaps visible. transform/filter are reset so a translate/blur-in reveal lands correctly. */
const FAILSAFE_CSS = `[data-asa-seen]{opacity:1!important;transform:none!important;filter:none!important;visibility:visible!important}`;
// Self-contained IIFE. Terse on purpose (ships in every page); every DOM touch is guarded so the failsafe
// can never itself throw. SEL/ENT are injected from the selectors above so the two stay in lock-step.
const FAILSAFE_JS = (sel, ent) => `(function(){try{` +
    `var SEL=${JSON.stringify(sel)},ENT=${JSON.stringify(ent)};` +
    `var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;` +
    `function q(s){try{return[].slice.call(document.querySelectorAll(s))}catch(e){return[]}}` +
    `function see(el){try{el.setAttribute('data-asa-seen','')}catch(e){}}` +
    // Rescue reveals AND entrance transitions (warp) — used by the error handler and the timeout catch-all.
    `function seeAll(){q(SEL).forEach(see);q(ENT).forEach(see)}` +
    // Hard failsafe: any uncaught page error / rejection reveals everything at once — a broken reveal OR
    // entrance script (the noise.noise / warp-in cases) can crash, but it can no longer take the page down.
    `addEventListener('error',seeAll,true);addEventListener('unhandledrejection',seeAll);` +
    `function start(){try{var els=q(SEL),ent=q(ENT);if(!els.length&&!ent.length)return;` +
    `if(reduce||!('IntersectionObserver'in window)){seeAll();return}` +
    // Our OWN clean observer reveals SCROLL elements on scroll (preserves their animation), independent of
    // the page's — so a page observer that never fires can't keep content hidden. Entrance (warp) elements
    // are NOT observed here: they sit at the top and would reveal instantly, cutting the entrance animation
    // on a healthy page — they're rescued only by the error handler + the timeout below.
    `if(els.length){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){see(e.target);io.unobserve(e.target)}})},{rootMargin:'0px 0px -4% 0px',threshold:0.01});` +
    `els.forEach(function(el){io.observe(el)})}` +
    // Absolute catch-all: whatever is still hidden a few seconds in (a straggler reveal, an entrance whose
    // script never settled) is force-revealed. A healthy warp has long since settled itself by now, so this
    // is a no-op there; buys the guarantee that the page is NEVER a blank void.
    `setTimeout(seeAll,4500)` +
    `}catch(e){seeAll()}}` +
    `if(document.readyState==='loading')addEventListener('DOMContentLoaded',start);else start();` +
    `}catch(e){try{document.documentElement.setAttribute('data-asa-failsafe-error','')}catch(_){}}})();`;
/**
 * Inject the reveal failsafe (style + script) right before </body>. Idempotent — a page that already
 * carries the marker is returned unchanged. If there is no </body> the html is returned untouched (a
 * non-document fragment has nothing to protect).
 */
export function injectRevealFailsafe(html) {
    if (html.includes(MARKER))
        return html;
    const block = `\n<style id="${MARKER}">${FAILSAFE_CSS}</style>\n` +
        `<script id="${MARKER}-js">${FAILSAFE_JS(REVEAL_SELECTOR, ENTRANCE_SELECTOR)}</script>\n`;
    const idx = html.toLowerCase().lastIndexOf("</body>");
    if (idx === -1)
        return html;
    return html.slice(0, idx) + block + html.slice(idx);
}
//# sourceMappingURL=reveal-failsafe.js.map