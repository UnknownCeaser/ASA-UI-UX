/**
 * Untrusted-HTML serving (Phase 4d — origin isolation).
 *
 * Design HTML is LLM/user-authored and runs arbitrary JS. Served same-origin as the app it could read
 * the app origin's cookies + issue credentialed requests (stored XSS; cross-tenant once auth + tenancy are
 * live). The load-bearing fix is to serve it from a SEPARATE origin (designs.<host>) so the browser's
 * same-origin policy walls its JS off from the app's session. This module carries the two server-side
 * pieces that make that origin split safe AND keep the refinement canvas working across it:
 *
 *  1. `applySandboxHeaders` — hardening headers on every untrusted-HTML response. These do NOT restrict
 *     the design's own scripts (designs need JS); they stop the design from being embedded by a hostile
 *     page, hijacking <base>, or auto-submitting forms — defence-in-depth behind the origin split.
 *  2. `injectTargetingBridge` — a tiny same-origin script injected into served design/page HTML. Once the
 *     iframe is cross-origin the parent can no longer read its DOM (that's the whole point), so the
 *     click-to-target logic moves INTO the frame and talks to the canvas over postMessage. The bridge is
 *     passive (it only reports read-only facts about its OWN DOM, which the owner already sees) and only
 *     responds to well-formed messages, so a malicious design can't turn it into a capability.
 */
import type { Response } from "express";
/**
 * Harden an untrusted-HTML response. `nosniff` pins the declared type; the CSP directives constrain the
 * design's ambient authority WITHOUT touching script-src (designs legitimately run JS):
 *   • frame-ancestors — only the app's own origins may embed the design (else 'self', dev same-origin).
 *   • base-uri 'none' / form-action 'none' — a design can't repoint relative URLs or post a form off-site.
 * CORP:cross-origin lets the app origin embed the designs-origin iframe once the two are split.
 */
export declare function applySandboxHeaders(res: Response): void;
/** V7 documents contain no author-authored code, so their ambient browser authority is much smaller. */
export declare function applyV7SandboxHeaders(res: Response): void;
/**
 * The canvas targeting bridge — a self-contained IIFE that runs INSIDE the served design. It owns the DOM
 * inspection that used to run in the parent (targeting.ts), and speaks a small postMessage protocol:
 *
 *   parent → frame:  { asa: 'canvas', type: 'pick', x, y }         hit-test at frame-local px
 *                    { asa: 'canvas', type: 'requestRect', selector } resolve a selector's rect
 *   frame → parent:  { asa: 'bridge', type: 'ready' }
 *                    { asa: 'bridge', type: 'target', target|null }  result of a pick
 *                    { asa: 'bridge', type: 'rect', selector, rect|null } result of requestRect
 *
 * The parent stamps the device onto the returned target (the frame doesn't know which artboard it is).
 * Coordinates are frame viewport px (same basis as elementFromPoint) — the parent already computes them.
 */
export declare const TARGETING_BRIDGE = "<script data-asa-bridge>(function(){\n  if (window.__asaBridge) return; window.__asaBridge = true;\n  var NOISY = /^(asa-|hover:|focus:|md:|lg:|sm:|xl:)|[\\[\\]\\/:%]|^\\d|^(flex|grid|block|hidden|relative|absolute|fixed|sticky|inset|top|left|right|bottom|z|w|h|p|m|px|py|mx|my|mt|mb|ml|mr|pt|pb|pl|pr|gap|text|font|bg|border|rounded|shadow|opacity|transition|items|justify|content|self|order|col|row|overflow|object|cursor|select|pointer|whitespace|break|leading|tracking|align|space)-/;\n  function stableClasses(el){ var l = Array.prototype.slice.call(el.classList||[]); return l.filter(function(c){ return c.length>=3 && c.length<=40 && !NOISY.test(c); }).slice(0,2); }\n  function isBoring(el){ return !el || el.tagName==='HTML' || el.tagName==='BODY'; }\n  function derive(el){\n    var asaNode = el.closest('[data-asa-node]');\n    if (asaNode) el = asaNode;\n    var sectionEl = el.closest('[data-asa-section]');\n    var sectionAttr = sectionEl ? sectionEl.getAttribute('data-asa-section') : null;\n    var section = (sectionAttr!=null && /^\\d+$/.test(sectionAttr)) ? Number(sectionAttr) : null;\n    var tag = el.tagName.toLowerCase();\n    var selector;\n    var asaNodeId = el.getAttribute('data-asa-node');\n    if (asaNodeId) { selector = '[data-asa-node=\"' + asaNodeId + '\"]'; }\n    else if (el.id) { selector = '#' + el.id; }\n    else {\n      var scope = (sectionEl && sectionEl!==el) ? '[data-asa-section=\"'+sectionAttr+'\"] ' : '';\n      var classes = stableClasses(el);\n      var self = tag + classes.map(function(c){ return '.'+c; }).join('');\n      var parent = el.parentElement;\n      if (parent) {\n        var sameTag = Array.prototype.slice.call(parent.children).filter(function(c){ return c.tagName===el.tagName; });\n        if (sameTag.length>1) self += ':nth-of-type(' + (sameTag.indexOf(el)+1) + ')';\n      }\n      selector = (scope + self).trim();\n    }\n    var raw = (el.textContent||'').replace(/\\s+/g,' ').trim();\n    var text = raw ? (raw.length>80 ? raw.slice(0,79)+'\\u2026' : raw) : null;\n    return { section: section, tag: tag, selector: selector, text: text };\n  }\n  function post(msg){ msg.asa='bridge'; try { parent.postMessage(msg, '*'); } catch(e){} }\n  window.addEventListener('message', function(ev){\n    var d = ev.data; if (!d || d.asa!=='canvas') return;\n    try {\n      if (d.type==='pick') {\n        var el = document.elementFromPoint(d.x, d.y);\n        while (el && isBoring(el)) el = el.parentElement;\n        post({ type:'target', target: (el && !isBoring(el)) ? derive(el) : null });\n      } else if (d.type==='requestRect') {\n        var node = d.selector ? document.querySelector(d.selector) : null;\n        if (node) { var r = node.getBoundingClientRect(); post({ type:'rect', selector:d.selector, rect:{ x:r.x, y:r.y, w:r.width, h:r.height } }); }\n        else post({ type:'rect', selector:d.selector, rect:null });\n      }\n    } catch(e){ post({ type:'error', message:String(e && e.message || e) }); }\n  });\n  post({ type:'ready' });\n})();</script>";
/**
 * Inject the targeting bridge into a design/page HTML document, once, just before </body> (fallback:
 * append). Idempotent — a doc already carrying the bridge (e.g. re-served after a refine) is returned
 * unchanged, so it can never be double-injected.
 */
export declare function injectTargetingBridge(html: string): string;
//# sourceMappingURL=untrusted-html.d.ts.map