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
import { frontendOrigins } from "../config.js";

/**
 * Harden an untrusted-HTML response. `nosniff` pins the declared type; the CSP directives constrain the
 * design's ambient authority WITHOUT touching script-src (designs legitimately run JS):
 *   • frame-ancestors — only the app's own origins may embed the design (else 'self', dev same-origin).
 *   • base-uri 'none' / form-action 'none' — a design can't repoint relative URLs or post a form off-site.
 * CORP:cross-origin lets the app origin embed the designs-origin iframe once the two are split.
 */
export function applySandboxHeaders(res: Response): void {
  const origins = frontendOrigins();
  const frameAncestors = origins.length > 0 ? origins.join(" ") : "'self'";
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader(
    "Content-Security-Policy",
    `frame-ancestors ${frameAncestors}; base-uri 'none'; form-action 'none'`,
  );
}

/** V7 documents contain no author-authored code, so their ambient browser authority is much smaller. */
export function applyV7SandboxHeaders(res: Response): void {
  const origins = frontendOrigins();
  const frameAncestors = origins.length > 0 ? origins.join(" ") : "'self'";
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader(
    "Content-Security-Policy",
    `default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' data: https:; font-src 'self' data: https:; connect-src 'self'; object-src 'none'; frame-src 'none'; worker-src 'none'; frame-ancestors ${frameAncestors}; base-uri 'none'; form-action 'none'`,
  );
}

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
export const TARGETING_BRIDGE = `<script data-asa-bridge>(function(){
  if (window.__asaBridge) return; window.__asaBridge = true;
  var NOISY = /^(asa-|hover:|focus:|md:|lg:|sm:|xl:)|[\\[\\]\\/:%]|^\\d|^(flex|grid|block|hidden|relative|absolute|fixed|sticky|inset|top|left|right|bottom|z|w|h|p|m|px|py|mx|my|mt|mb|ml|mr|pt|pb|pl|pr|gap|text|font|bg|border|rounded|shadow|opacity|transition|items|justify|content|self|order|col|row|overflow|object|cursor|select|pointer|whitespace|break|leading|tracking|align|space)-/;
  function stableClasses(el){ var l = Array.prototype.slice.call(el.classList||[]); return l.filter(function(c){ return c.length>=3 && c.length<=40 && !NOISY.test(c); }).slice(0,2); }
  function isBoring(el){ return !el || el.tagName==='HTML' || el.tagName==='BODY'; }
  function derive(el){
    var asaNode = el.closest('[data-asa-node]');
    if (asaNode) el = asaNode;
    var sectionEl = el.closest('[data-asa-section]');
    var sectionAttr = sectionEl ? sectionEl.getAttribute('data-asa-section') : null;
    var section = (sectionAttr!=null && /^\\d+$/.test(sectionAttr)) ? Number(sectionAttr) : null;
    var tag = el.tagName.toLowerCase();
    var selector;
    var asaNodeId = el.getAttribute('data-asa-node');
    if (asaNodeId) { selector = '[data-asa-node="' + asaNodeId + '"]'; }
    else if (el.id) { selector = '#' + el.id; }
    else {
      var scope = (sectionEl && sectionEl!==el) ? '[data-asa-section="'+sectionAttr+'"] ' : '';
      var classes = stableClasses(el);
      var self = tag + classes.map(function(c){ return '.'+c; }).join('');
      var parent = el.parentElement;
      if (parent) {
        var sameTag = Array.prototype.slice.call(parent.children).filter(function(c){ return c.tagName===el.tagName; });
        if (sameTag.length>1) self += ':nth-of-type(' + (sameTag.indexOf(el)+1) + ')';
      }
      selector = (scope + self).trim();
    }
    var raw = (el.textContent||'').replace(/\\s+/g,' ').trim();
    var text = raw ? (raw.length>80 ? raw.slice(0,79)+'\\u2026' : raw) : null;
    return { section: section, tag: tag, selector: selector, text: text };
  }
  function post(msg){ msg.asa='bridge'; try { parent.postMessage(msg, '*'); } catch(e){} }
  window.addEventListener('message', function(ev){
    var d = ev.data; if (!d || d.asa!=='canvas') return;
    try {
      if (d.type==='pick') {
        var el = document.elementFromPoint(d.x, d.y);
        while (el && isBoring(el)) el = el.parentElement;
        post({ type:'target', target: (el && !isBoring(el)) ? derive(el) : null });
      } else if (d.type==='requestRect') {
        var node = d.selector ? document.querySelector(d.selector) : null;
        if (node) { var r = node.getBoundingClientRect(); post({ type:'rect', selector:d.selector, rect:{ x:r.x, y:r.y, w:r.width, h:r.height } }); }
        else post({ type:'rect', selector:d.selector, rect:null });
      }
    } catch(e){ post({ type:'error', message:String(e && e.message || e) }); }
  });
  post({ type:'ready' });
})();</script>`;

/**
 * Inject the targeting bridge into a design/page HTML document, once, just before </body> (fallback:
 * append). Idempotent — a doc already carrying the bridge (e.g. re-served after a refine) is returned
 * unchanged, so it can never be double-injected.
 */
export function injectTargetingBridge(html: string): string {
  if (html.includes("data-asa-bridge")) return html;
  const idx = html.lastIndexOf("</body>");
  if (idx === -1) return html + TARGETING_BRIDGE;
  return html.slice(0, idx) + TARGETING_BRIDGE + html.slice(idx);
}
