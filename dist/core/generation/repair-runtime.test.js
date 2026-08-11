import { test } from "node:test";
import assert from "node:assert/strict";
import { repairNakedRuntime } from "./repair-runtime.js";
import { auditSlop } from "./slop-lint.js";
const RUNTIME = `(function(){function __asaInit(){
var __asaIO=window.__asaIO||(window.__asaIO=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('asa-in');__asaIO.unobserve(e.target);}});},{rootMargin:'0px 0px -8% 0px',threshold:0.12}));
document.querySelectorAll('.asa-scroll-reveal').forEach(function(el){__asaIO.observe(el);});
}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',__asaInit);else __asaInit();})();`;
test("the observed corruption (opener eaten, closer orphaned) is healed — naked JS removed, page intact", () => {
    // The exact shape found in real corrupted outputs: JS text directly after </main>, orphaned closer.
    const broken = `<html><body><main><p>Real content stays.</p></main> var __asaIO=window.__asaIO||(x);__asaInit();})();</script>\n</body></html>`;
    const { html, repaired } = repairNakedRuntime(broken);
    assert.equal(repaired, 1);
    assert.ok(!html.includes("__asaIO"), "naked runtime text removed");
    assert.ok(!html.includes("</script>"), "orphaned closer removed");
    assert.match(html, /Real content stays\./, "page content untouched");
    assert.match(html, /<\/main>\s*\n?<\/body>/, "structure preserved");
});
test("a HEALTHY page with the runtime properly wrapped is byte-identical (no false positives)", () => {
    const healthy = `<html><body><main>hi</main><script>${RUNTIME}</script></body></html>`;
    const { html, repaired } = repairNakedRuntime(healthy);
    assert.equal(repaired, 0);
    assert.equal(html, healthy);
});
test("an orphaned closer after NON-runtime text is left alone (conservative)", () => {
    const odd = `<html><body><p>a stray closer follows but this is prose</p></script></body></html>`;
    const { repaired } = repairNakedRuntime(odd);
    assert.equal(repaired, 0, "unknown orphans are the lint's job, not the knife's");
});
test("agent-comment-then-naked-runtime variant (second observed shape) is healed too", () => {
    const broken = `<html><body><main>x</main><!-- LOADING CURTAIN SCRIPT -->  var __asaIO=window.__asaIO||(y);__asaInit();})();</script><script>var legit=1;</script></body></html>`;
    const { html, repaired } = repairNakedRuntime(broken);
    assert.equal(repaired, 1);
    assert.ok(!html.includes("__asaIO"), "naked segment removed");
    assert.match(html, /<script>var legit=1;<\/script>/, "the following healthy script survives");
    assert.match(html, /LOADING CURTAIN SCRIPT/, "the comment itself survives (only the JS text goes)");
});
test("slop lint flags surviving naked runtime as P0; clean and healthy pages don't trip it", () => {
    const naked = `<html><body><main></main>var __asaIO=new IntersectionObserver(function(){});</body></html>`;
    const findings = auditSlop(naked);
    assert.ok(findings.some((f) => f.code === "naked-runtime-js" && f.severity === "P0"));
    const healthy = `<html><body><script>${RUNTIME}</script></body></html>`;
    assert.ok(!auditSlop(healthy).some((f) => f.code === "naked-runtime-js"), "wrapped runtime is fine");
});
//# sourceMappingURL=repair-runtime.test.js.map