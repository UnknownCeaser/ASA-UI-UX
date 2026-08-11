import { cloneElement, Fragment, h } from "preact";
import { renderToString } from "preact-render-to-string";
import { V7_INSET_MEASURE_CH } from "./contracts.js";
import { V7_DISPLAY_FIT, longestDisplayToken } from "./display-fit.js";
import { getV7AssetSlotPolicy } from "./asset-policy.js";
import { mediaCompatibilityError } from "./media-choreography.js";
import { V7_EXPANSION_FAMILY_CSS } from "./register-expression-expansion.js";
import { renderRegisterOnAccentCss } from "./register-palette.js";
import { planDiagramLabels } from "./diagram-layout.js";
import { V7_ICON_GLYPHS } from "./icon-glyphs.js";
import { renderDrawingBody, V7_DRAWING_VIEWBOX } from "./drawing.js";
import { renderNodeCompositionCss } from "./composition.js";
import { resolveStage } from "./stage.js";
import { composeNodeStyle } from "./choreography.js";
import { registerEnumerates } from "./registers.js";
function responsiveImageAttrs(asset, sizes) {
    if (!asset.image)
        return {};
    return {
        srcset: asset.image.sources.map((source) => `${source.src} ${source.width}w`).join(", "),
        sizes,
    };
}
function action(value) {
    return value;
}
/**
 * The longest unbreakable run in a value — what container-fit type sizing must hold on one line.
 * A metric or headline may wrap between words, so its constraint is its longest token, not its
 * full length. Shared with the compiler (display-fit.ts) so the word-cap CSS and the word-fit
 * diagnostic count the same token the same way.
 */
const longestTokenLength = longestDisplayToken;
function displayCopySize(value) {
    const text = String(value ?? "").trim();
    const words = text.split(/\s+/u).filter(Boolean).length;
    const longestWord = Math.max(0, ...[...text.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => match[0].length));
    if (longestWord >= 11)
        return "long";
    if (longestWord >= 9)
        return "medium";
    if (text.length <= 24 && words <= 4)
        return "short";
    if (text.length <= 60 && words <= 8)
        return "medium";
    return "long";
}
function classNames(...values) {
    return values.filter(Boolean).join(" ");
}
function nodeAttrs(node, extra = "") {
    return {
        class: classNames("asa-v7-component", `asa-v7-${node.component.toLowerCase()}`, `is-${node.variant}`, extra),
        // The document id is the DOM id: authors write internal links against the nodes they can see,
        // and round 10 proved the vocabulary must not be guessable-only — one author linked #node_id,
        // another the legacy #system/#start. Both resolve; the anchor gate holds either to account.
        id: node.id,
        "data-asa-node": node.id,
        "data-asa-component": node.component,
        "data-asa-variant": node.variant,
        ...(node.placement ? { "data-asa-placement": node.placement } : {}),
        ...(node.composition ? { "data-asa-composition": node.composition.mode ?? "augment" } : {}),
        // Declared-illustrative substance, inspectable in the DOM. Deliberately invisible: a comp's FPO
        // data is normal practice, and the declaration exists for tooling and review packets, not as a
        // watermark that would wreck the design being reviewed.
        ...(node.provenance ? { "data-asa-provenance": node.provenance } : {}),
        // One attribute per active mark axis. The stylesheet interprets them from tokens only, so a mark
        // means the same structural thing in every identity and each family may accent it further.
        ...(node.marks?.edge ? { "data-asa-edge": node.marks.edge } : {}),
        ...(node.marks?.surface ? { "data-asa-surface": node.marks.surface } : {}),
        ...(node.marks?.seam ? { "data-asa-seam": node.marks.seam } : {}),
        ...(node.marks?.emphasis ? { "data-asa-emphasis": node.marks.emphasis } : {}),
    };
}
/**
 * A label with no destination is not a link.
 *
 * "#" is what an author writes when the target is undecided, and the engine refused it as a dead end
 * — correctly for a reader, fatally for the session, because the refusal also discarded the copy in
 * the same transactional call. The first two live runs both died on it: an agent re-sent the same
 * navbar 29 times rather than abandon its placeholders.
 *
 * So an undecided link degrades instead of failing. It renders as text, which is honest — nothing is
 * announced to assistive tech as navigable, and no reader is offered a link that goes nowhere — and
 * the compiler warns so the author still knows to finish it. A NAMED target that does not exist stays
 * an error: that is a claim about a section, not an absence.
 */
function decided(href) {
    return typeof href === "string" && href.trim() !== "" && href.trim() !== "#";
}
/** An inline glyph riding beside text a component owns — Navbar links and FeatureGrid titles. The
 *  vocabulary is the same closed set as the Icon primitive, so the string is repo-audited; an
 *  unknown name renders nothing rather than a blank box. Always aria-hidden: the adjacent label is
 *  the meaning. */
function inlineIconGlyph(name) {
    if (typeof name !== "string")
        return null;
    const glyph = V7_ICON_GLYPHS[name];
    if (!glyph)
        return null;
    return h("span", { class: "asa-v7-icon is-inline", "aria-hidden": "true" }, h("svg", { class: "asa-v7-icon-canvas", viewBox: "0 0 24 24", dangerouslySetInnerHTML: { __html: glyph } }));
}
function linkOrText(href, attrs, children) {
    return decided(href)
        ? h("a", { ...attrs, href: String(href) }, children)
        : h("span", { ...attrs, "data-asa-undecided-link": "true" }, children);
}
function renderButton(props, variant, intent = "primary", size = "medium", node) {
    return linkOrText(props.href, {
        ...(node ? nodeAttrs(node) : {}),
        class: classNames(node ? nodeAttrs(node).class : "", "asa-v7-button", `is-${variant}`, `intent-${intent}`, `size-${size}`),
    }, props.label);
}
function slotChildren(node, assets, slot = "children", enumerated = false) {
    return (node.slots[slot] ?? []).map((child) => renderCompiledNodeVNode(child, assets, enumerated));
}
function renderDotLottieAsset(asset, poster, options) {
    const playback = asset.animation;
    const style = [
        asset.width && asset.height ? `aspect-ratio:${asset.width}/${asset.height}` : "",
        options.blendMode ? `mix-blend-mode:${options.blendMode}` : "",
        maskCss(options.mask),
    ].filter(Boolean).join(";");
    return h("span", {
        class: classNames(options.className, "asa-v7-lottie"),
        ...(options.decorative ? { "aria-hidden": "true" } : { role: "img", "aria-label": options.alt ?? "" }),
        "data-asa-lottie-src": asset.src,
        "data-asa-lottie-autoplay": String(playback.autoplay),
        "data-asa-lottie-loop": String(playback.loop),
        "data-asa-lottie-fit": options.fit ?? "cover",
        "data-asa-lottie-x": String((options.focalPoint?.x ?? 50) / 100),
        "data-asa-lottie-y": String((options.focalPoint?.y ?? 50) / 100),
        ...(playback.stateMachineId ? { "data-asa-lottie-state-machine": playback.stateMachineId } : {}),
        "data-asa-lottie-state": "poster",
        "data-asa-media-state": asset.lifecycle ?? "ready",
        style,
    }, [
        h("img", {
            class: "asa-v7-lottie-poster",
            src: poster.src,
            alt: "",
            "aria-hidden": "true",
            decoding: "async",
            loading: "eager",
            ...(poster.width ? { width: poster.width } : {}),
            ...(poster.height ? { height: poster.height } : {}),
        }),
        h("canvas", {
            class: "asa-v7-lottie-canvas",
            "aria-hidden": "true",
            ...(asset.width ? { width: asset.width } : {}),
            ...(asset.height ? { height: asset.height } : {}),
        }),
    ]);
}
/**
 * The proportion band a page section can hold. Inside it, a media frame takes the asset's own shape,
 * so neither a crop nor a letterbox is ever needed. Outside it — a hairline panorama, a column-tall
 * portrait — the frame keeps its own shape and the fit rule decides what happens to the overflow,
 * because adopting those proportions would deform the section instead.
 */
const V7_MEDIA_FRAME_RATIO = { min: 0.66, max: 2.4 };
/**
 * A frame that knows its asset's proportion cannot letterbox it. Round 6 named "letterboxed hero
 * plate" and, on another page, a badly cropped scene: the same defect from both directions, because
 * the frame's shape was fixed (an 18rem floor) and the asset's was not consulted at all.
 */
function mediaFrameRatio(asset) {
    if (!asset?.width || !asset.height)
        return undefined;
    const ratio = asset.width / asset.height;
    if (!Number.isFinite(ratio) || ratio < V7_MEDIA_FRAME_RATIO.min || ratio > V7_MEDIA_FRAME_RATIO.max)
        return undefined;
    return Math.round(ratio * 1000) / 1000;
}
function maskCss(mask) {
    if (!mask)
        return "";
    if (mask.kind === "inset")
        return `clip-path:inset(${mask.top * 100}% ${mask.right * 100}% ${mask.bottom * 100}% ${mask.left * 100}%)`;
    if (mask.kind === "ellipse")
        return `clip-path:ellipse(${mask.rx * 100}% ${mask.ry * 100}% at ${mask.cx * 100}% ${mask.cy * 100}%)`;
    return `clip-path:polygon(${mask.points.map((point) => `${point.x * 100}% ${point.y * 100}%`).join(",")})`;
}
/**
 * Fit belongs to the asset, not to the page. Something that carries its own bounds — a chart, a
 * diagram, a typographic plate — must be contained, because a crop destroys the information it was
 * made to show. A continuous field — a photograph, an illustration, a material plate — must be
 * covered, because letterboxing puts dead bars inside a framed slot. The register's foregroundFit
 * decides only for assets whose semantics are unknown; an explicit author fit outranks all of it.
 * This generalises the r2-era lumen carve-out that was the first case of the same rule.
 */
function assetIntrinsicFit(asset) {
    const semantics = asset.semantics;
    if (semantics) {
        return semantics.role === "diagram" || semantics.visualMode === "data" || semantics.visualMode === "typographic"
            ? "contain"
            : "cover";
    }
    const origin = asset.provenance?.origin;
    return origin === "lumen" || origin === "pexels" ? "cover" : undefined;
}
/** The asset a slot resolves to, so a caller can shape the frame around it before rendering it. */
function boundAssetOf(node, slot, assets) {
    const binding = node.bindings.assets?.[slot];
    if (!binding)
        return undefined;
    return assets.get(binding.assetId);
}
/** `aspect-ratio` plus the attribute the stylesheet keys on, or nothing when the asset has no usable
 * proportion — an absent attribute leaves every existing frame rule exactly as it was. */
function frameRatioAttrs(asset) {
    const ratio = mediaFrameRatio(asset);
    if (ratio === undefined)
        return {};
    return { "data-asa-media-ratio": String(ratio), style: `--asa-v7-media-ratio:${ratio}` };
}
function renderBoundAsset(node, slot, assets) {
    const binding = node.bindings.assets?.[slot];
    if (!binding)
        return null;
    const asset = assets.get(binding.assetId);
    if (!asset)
        return null;
    const dimensions = {
        ...(asset.width ? { width: asset.width } : {}),
        ...(asset.height ? { height: asset.height } : {}),
    };
    const treatment = { ...(asset.presentation ?? {}), ...(binding.presentation ?? {}) };
    const intrinsicFit = treatment?.fit ? undefined : assetIntrinsicFit(asset);
    const style = [
        treatment?.fit ? `object-fit:${treatment.fit}` : intrinsicFit ? `object-fit:${intrinsicFit}` : "",
        treatment?.focalPoint ? `object-position:${treatment.focalPoint.x}% ${treatment.focalPoint.y}%` : "",
        treatment?.blendMode ? `mix-blend-mode:${treatment.blendMode}` : "",
        maskCss(asset.mask),
    ].filter(Boolean).join(";");
    if (asset.kind === "animation" && asset.animation) {
        const poster = assets.get(asset.animation.posterAssetId);
        if (!poster)
            return null;
        return renderDotLottieAsset(asset, poster, {
            className: "asa-v7-bound-media",
            alt: binding.alt,
            fit: treatment?.fit,
            focalPoint: treatment?.focalPoint,
            blendMode: treatment?.blendMode,
            mask: asset.mask,
        });
    }
    if (asset.kind === "video") {
        return h("video", {
            class: "asa-v7-bound-media",
            controls: true,
            playsInline: true,
            preload: "metadata",
            "aria-label": binding.alt,
            style,
            "data-asa-media-state": asset.lifecycle ?? "ready",
            ...dimensions,
        }, h("source", { src: asset.src, ...(asset.mimeType ? { type: asset.mimeType } : {}) }));
    }
    return h("img", {
        class: "asa-v7-bound-media",
        src: asset.src,
        alt: binding.alt ?? "",
        loading: treatment?.loading ?? (node.component === "Hero" ? "eager" : "lazy"),
        decoding: "async",
        style,
        "data-asa-media-state": asset.lifecycle ?? "ready",
        ...responsiveImageAttrs(asset, node.component === "Image" ? "(max-width: 768px) 100vw, 70vw" : "(max-width: 768px) 100vw, 55vw"),
        ...dimensions,
    });
}
function renderBackgroundAsset(node, assets) {
    const binding = node.bindings.assets?.background;
    if (!binding)
        return null;
    const asset = assets.get(binding.assetId);
    if (!asset)
        return null;
    const presentation = { ...(asset.presentation ?? {}), ...(binding.presentation ?? {}) };
    const style = [
        `--asa-media-x:${presentation?.focalPoint?.x ?? 50}%`,
        `--asa-media-y:${presentation?.focalPoint?.y ?? 50}%`,
        `--asa-media-fit:${presentation?.fit ?? "var(--asa-register-media-background-fit,cover)"}`,
        `--asa-media-blend:${presentation?.blendMode ?? "var(--asa-register-media-background-blend,normal)"}`,
        maskCss(asset.mask),
    ].join(";");
    const poster = asset.animation ? assets.get(asset.animation.posterAssetId) : undefined;
    const media = asset.kind === "animation" && asset.animation && poster
        ? renderDotLottieAsset(asset, poster, {
            className: "asa-v7-background-animation",
            decorative: true,
            fit: presentation?.fit,
            focalPoint: presentation?.focalPoint,
            blendMode: presentation?.blendMode,
            mask: asset.mask,
        })
        : asset.kind === "video"
            ? h("video", { autoplay: true, muted: true, loop: true, playsInline: true, preload: "metadata", tabindex: "-1" }, h("source", { src: asset.src, ...(asset.mimeType ? { type: asset.mimeType } : {}) }))
            : h("img", {
                src: asset.src,
                alt: "",
                loading: presentation?.loading ?? "lazy",
                decoding: "async",
                ...responsiveImageAttrs(asset, "100vw"),
                ...(asset.width ? { width: asset.width } : {}),
                ...(asset.height ? { height: asset.height } : {}),
            });
    return h("div", {
        class: "asa-v7-background-media",
        "aria-hidden": "true",
        "data-asa-media-state": asset.lifecycle ?? "ready",
        "data-asa-scrim": presentation?.scrim ?? "medium",
        style,
    }, media);
}
/**
 * Confines a governed fragment's stylesheet to the element that renders it, so an approved
 * capability can never restyle the rest of the page. Brace-depth aware, so selectors nested inside
 * `@media`/`@supports`/`@container`/`@layer` are scoped too rather than silently escaping.
 */
export function scopeFragmentCss(css, scope) {
    const prefix = `[data-asa-capability-scope="${scope}"]`;
    const scopeBlock = (text) => {
        let result = "";
        let cursor = 0;
        while (cursor < text.length) {
            const open = text.indexOf("{", cursor);
            if (open < 0) {
                result += text.slice(cursor);
                break;
            }
            const selector = text.slice(cursor, open).trim();
            let depth = 1;
            let index = open + 1;
            while (index < text.length && depth > 0) {
                if (text[index] === "{")
                    depth += 1;
                else if (text[index] === "}")
                    depth -= 1;
                index += 1;
            }
            const body = text.slice(open + 1, depth === 0 ? index - 1 : index);
            if (selector.startsWith("@")) {
                result += /^@(?:media|supports|layer|container)\b/i.test(selector)
                    ? `${selector}{${scopeBlock(body)}}`
                    : `${selector}{${body}}`;
            }
            else if (selector) {
                const scoped = selector.split(",")
                    .map((part) => part.trim())
                    .filter(Boolean)
                    .map((part) => `${prefix} ${part}`)
                    .join(",");
                result += `${scoped}{${body}}`;
            }
            cursor = index;
        }
        return result;
    };
    return scopeBlock(css);
}
/**
 * Renders an approved capability fragment in place of its governed target node. This is the only
 * path in the renderer that emits markup it did not construct, and it is reachable only for a
 * fragment the compiler resolved, sanitized against an allowlist, and digest-verified.
 */
function renderEscapeFragmentVNode(fragment) {
    return h("div", {
        class: "asa-v7-component asa-v7-escape-fragment",
        "data-asa-node": fragment.targetNodeId,
        "data-asa-capability": `${fragment.capabilityId}@${fragment.capabilityVersion}`,
        "data-asa-capability-scope": fragment.scope,
        "data-asa-fragment-digest": fragment.digest,
        dangerouslySetInnerHTML: { __html: fragment.html },
    });
}
/**
 * `enumerated` is the register's own answer to "do my lists carry an index?" — see registerEnumerates.
 * It defaults to OFF: a positional number is decoration unless the register's information model makes
 * order meaningful, and defaulting it on is how every page in the corpus acquired 3-17 of them.
 */
export function renderCompiledNodeVNode(node, assets = new Map(), enumerated = false) {
    const props = node.props;
    switch (node.component) {
        case "Stack":
            return h("div", { ...nodeAttrs(node), style: `--asa-v7-gap:var(--asa-space-${String(props.gap)});align-items:${String(props.align)}` }, slotChildren(node, assets, "children", enumerated));
        case "Grid":
            return h("div", { ...nodeAttrs(node), style: `--asa-v7-columns:${Number(props.columns)};--asa-v7-gap:var(--asa-space-${String(props.gap)})` }, slotChildren(node, assets, "children", enumerated));
        case "Field": {
            // Spans are emitted as explicit fr tracks. The compiler has already proven they are integers
            // that fit the identity's column field, so this cannot produce an unbuildable template.
            const spans = (Array.isArray(props.spans) ? props.spans : []).map((span) => Number(span));
            // Each column's share of the field, published per position so descendants can size type against
            // the column they actually occupy. Container queries would be the obvious mechanism and are not
            // usable here: container-type on a grid item collapses fr tracks, so the share travels as an
            // inherited number instead. The stylesheet resets it to 1 where the field stacks.
            const total = spans.reduce((sum, span) => sum + span, 0) || 1;
            const shares = spans.map((span, index) => `--asa-v7-col-share-${index + 1}:${(span / total).toFixed(4)}`);
            return h("div", {
                ...nodeAttrs(node),
                style: `--asa-v7-field-tracks:${spans.map((span) => `${span}fr`).join(" ")};--asa-v7-gap:var(--asa-space-${String(props.gap)});--asa-v7-field-align:${String(props.align)};${shares.join(";")}`,
            }, slotChildren(node, assets, "children", enumerated));
        }
        case "Heading": {
            const level = Number(props.level);
            const tag = `h${level}`;
            const text = String(props.text);
            return h(tag, {
                ...nodeAttrs(node),
                // Display type is sized against the container it lands in, and the only input CSS cannot derive
                // is how much text has to fit. See the container-fit rules in the stylesheet.
                style: `text-align:${String(props.align)};--asa-v7-text-chars:${Math.max(text.length, 1)};--asa-v7-word-chars:${longestTokenLength(text)}`,
            }, text);
        }
        case "Text":
            return h("p", { ...nodeAttrs(node), "data-tone": String(props.tone) }, String(props.text));
        case "Button":
            return renderButton({ label: String(props.label), href: String(props.href) }, node.variant, String(props.intent), String(props.size), node);
        case "Link":
            return linkOrText(props.href, nodeAttrs(node, `asa-v7-link asa-v7-link-${node.variant}`), String(props.label));
        case "Icon": {
            // The glyph string is a repo-audited constant from the closed vocabulary — the schema union
            // means an author only ever selects a NAME, so dangerouslySetInnerHTML renders nothing an
            // author wrote (integrity pinned in icon-glyphs.test.ts). Decorative by contract:
            // aria-hidden, meaning lives in the adjacent text. In-flow inline box only, never absolute —
            // the glyph gate counts every <svg> as an occluding surface, and an icon that drifts over
            // copy SHOULD be caught, not exempted.
            const glyph = V7_ICON_GLYPHS[String(props.glyph)] ?? "";
            return h("span", nodeAttrs(node), h("svg", {
                class: "asa-v7-icon-canvas",
                viewBox: "0 0 24 24",
                "aria-hidden": "true",
                dangerouslySetInnerHTML: { __html: glyph },
            }));
        }
        case "Image": {
            const media = renderBoundAsset(node, "media", assets);
            return h("figure", nodeAttrs(node), [
                h("div", { class: "asa-v7-image-frame", ...frameRatioAttrs(boundAssetOf(node, "media", assets)) }, media),
                props.caption || props.credit ? h("figcaption", {}, [
                    props.caption ? h("span", {}, String(props.caption)) : null,
                    props.credit ? h("small", {}, String(props.credit)) : null,
                ]) : null,
            ]);
        }
        case "MediaSection": {
            const media = renderBoundAsset(node, "media", assets);
            return h("figure", { ...nodeAttrs(node), "data-asa-media-state": media ? "bound" : "authored-fallback" }, [
                props.heading ? h("h2", {}, String(props.heading)) : null,
                h("div", { class: "asa-v7-media-frame", ...frameRatioAttrs(boundAssetOf(node, "media", assets)) }, media ?? h("div", { class: "asa-v7-media-placeholder asa-v7-media-fallback", "aria-hidden": "true" })),
                h("figcaption", {}, [
                    h("span", { class: "asa-v7-media-caption" }, String(props.caption)),
                    props.credit ? h("small", {}, String(props.credit)) : null,
                ]),
            ]);
        }
        case "DataLedger": {
            const columns = props.columns;
            const rows = props.rows;
            return h("section", nodeAttrs(node), [
                h("h2", {}, String(props.heading)),
                h("div", { class: "asa-v7-ledger-scroll", role: "region", "aria-label": String(props.heading), tabindex: "0" },
                // Explicit roles are load-bearing, not redundant: at narrow this table reflows to stacked
                // blocks via `display`, and changing display on a table element strips its implicit
                // semantics. Naming them keeps the thing a table for a screen reader at every width.
                h("table", { role: "table" }, [
                    props.caption ? h("caption", {}, String(props.caption)) : null,
                    h("thead", { role: "rowgroup" }, h("tr", { role: "row" }, columns.map((column) => h("th", { scope: "col", role: "columnheader" }, column)))),
                    h("tbody", { role: "rowgroup" }, rows.map((row, index) => h("tr", { role: "row", key: index }, row.map((cell, cellIndex) => h(cellIndex === 0 ? "th" : "td", cellIndex === 0
                        ? { scope: "row", role: "rowheader" }
                        // The column name travels with the cell so the stacked form can label it. Without
                        // this a reflowed row is a column of bare values with nothing saying what they are.
                        : { role: "cell", "data-asa-col": columns[cellIndex] ?? "" }, cell))))),
                ])),
            ]);
        }
        case "Plate": {
            // The drawing is emitted inside the standard wrapper, never in place of it: `asa-v7-plate`
            // and its variant class still reach the register stylesheet, which is the whole reason this
            // is additive. Paint resolves to `var(--asa-color-*)`, so the plate recolours per register
            // without a per-register rule ever being written for it.
            const drawing = {
                version: 1,
                alt: String(props.alt ?? ""),
                root: { kind: "group", children: (props.shapes ?? []) },
                ...(typeof props.seed === "number" ? { seed: props.seed } : {}),
            };
            return h("figure", nodeAttrs(node), h("svg", {
                class: "asa-v7-plate-canvas",
                viewBox: V7_DRAWING_VIEWBOX,
                preserveAspectRatio: "xMidYMid meet",
                role: "img",
                "aria-label": drawing.alt,
                focusable: "false",
                dangerouslySetInnerHTML: { __html: renderDrawingBody(drawing) },
            }));
        }
        case "Diagram": {
            // Deterministic SVG from authored coordinates: no layout solver, no randomness, so the same
            // document always draws the same plan and every label stays selectable text.
            const nodes = props.nodes;
            const edges = (props.edges ?? []);
            const regions = (props.regions ?? []);
            const legend = (props.legend ?? []);
            const at = new Map(nodes.map((point) => [point.id, point]));
            // Deterministic label placement, shared with the compiler's feasibility audit — see
            // diagram-layout.ts for the algorithm and its provenance (r11: sliding labels; r13: the
            // audit, after both on-axis treatment cells died at capture on overlaps the renderer could
            // express but the author could not see). Forced placements still render best-effort: a
            // renderer never crashes and never blanks a label, so a gate-reported or archival document
            // draws exactly as it always did.
            const labelPlan = planDiagramLabels(nodes, edges, regions);
            // Rendering depth, added after the human pass dinged the one surviving r13 diagram as
            // needing "a better visual": every quantity below is a pure function of authored props —
            // node radius from edge degree, arrowheads from kind, casing from variant — so determinism
            // holds and the label plan is untouched.
            const kind = String(props.kind);
            const degree = new Map();
            for (const edge of edges) {
                if (!at.has(edge.from) || !at.has(edge.to))
                    continue;
                degree.set(edge.from, (degree.get(edge.from) ?? 0) + 1);
                degree.set(edge.to, (degree.get(edge.to) ?? 0) + 1);
            }
            const radiusOf = (id) => Math.round((1.4 + 0.35 * Math.min(degree.get(id) ?? 0, 4)) * 100) / 100;
            const directed = kind === "route" || kind === "flow";
            const wayfinding = node.variant === "wayfinding";
            const arrowId = `${node.id}-arrow`;
            const hatchId = `${node.id}-hatch`;
            return h("figure", nodeAttrs(node), [
                h("h2", {}, String(props.heading)),
                h("svg", {
                    class: "asa-v7-diagram-canvas",
                    viewBox: "0 0 100 100",
                    preserveAspectRatio: "xMidYMid meet",
                    role: "img",
                    "aria-label": String(props.heading),
                }, [
                    // The places, in reading order, for assistive tech. `role="img"` deliberately hides the
                    // inner <text> nodes, so without this a screen reader gets the heading and nothing else.
                    // <desc> is the SVG-native answer and, unlike a visually-hidden <ul>, generates no layout
                    // box — the first version of this shipped a 1px clipped list whose <li> glyphs rendered
                    // outside their own ancestor, and the capture gate refused the page for it, correctly.
                    h("desc", {}, `${String(props.kind)} showing ${nodes.map((point) => point.label).join(", ")}.`),
                    h("defs", {}, [
                        directed ? h("marker", { id: arrowId, viewBox: "0 0 6 6", refX: "5", refY: "3", markerWidth: "5", markerHeight: "5", orient: "auto-start-reverse" }, h("path", { d: "M0 0L6 3L0 6z", fill: "currentColor" })) : null,
                        node.variant === "blueprint" ? h("pattern", { id: hatchId, width: "2.5", height: "2.5", patternTransform: "rotate(45)", patternUnits: "userSpaceOnUse" }, h("line", { x1: "0", y1: "0", x2: "0", y2: "2.5", stroke: "currentColor", "stroke-width": ".25", opacity: ".35" })) : null,
                    ]),
                    h("g", { class: "asa-v7-diagram-regions" }, regions.map((region) => h("g", { key: region.id }, [
                        h("rect", {
                            x: region.x, y: region.y, width: region.w, height: region.h, rx: "1",
                            ...(node.variant === "blueprint" ? { fill: `url(#${hatchId})` } : {}),
                        }),
                        h("text", { x: region.x + 1.5, y: region.y + 4, class: "asa-v7-diagram-region-label" }, region.label),
                    ]))),
                    // An edge naming a node that does not exist is dropped rather than drawn to the origin,
                    // where it would read as a real connection to the top-left corner of the plan.
                    h("g", { class: "asa-v7-diagram-edges" }, edges.flatMap((edge, index) => {
                        const from = at.get(edge.from);
                        const to = at.get(edge.to);
                        if (!from || !to)
                            return [];
                        const label = labelPlan.edgeLabels.get(index);
                        // Directed kinds shorten toward the target so the arrowhead lands on the node's rim
                        // instead of overshooting into it; undirected kinds keep the full span.
                        const span = Math.hypot(to.x - from.x, to.y - from.y) || 1;
                        const trim = directed ? (radiusOf(edge.to) + 1.2) / span : 0;
                        const x2 = directed ? to.x - (to.x - from.x) * trim : to.x;
                        const y2 = directed ? to.y - (to.y - from.y) * trim : to.y;
                        return [h("g", { key: index }, [
                                // Wayfinding edge casing: a wider under-stroke in the page ground beneath the accent
                                // stroke — the transit-map look, two lines per edge, both authored geometry.
                                wayfinding ? h("line", { class: "asa-v7-diagram-edge-casing", x1: from.x, y1: from.y, x2, y2 }) : null,
                                h("line", { x1: from.x, y1: from.y, x2, y2, ...(directed ? { "marker-end": `url(#${arrowId})` } : {}) }),
                                label
                                    ? h("text", { x: label.x, y: label.y, "text-anchor": label.anchor, class: "asa-v7-diagram-edge-label" }, edge.label)
                                    : null,
                            ])];
                    })),
                    h("g", { class: "asa-v7-diagram-nodes" }, nodes.map((point) => {
                        const label = labelPlan.nodeLabels.get(point.id);
                        const interchange = wayfinding && (degree.get(point.id) ?? 0) >= 2;
                        return h("g", { key: point.id }, [
                            // Degree carries meaning: a hub draws heavier than a leaf, and a wayfinding
                            // interchange renders as the transit ring-and-dot.
                            interchange
                                ? h("circle", { class: "asa-v7-diagram-node-ring", cx: point.x, cy: point.y, r: String(radiusOf(point.id) + 0.9) })
                                : null,
                            h("circle", { cx: point.x, cy: point.y, r: String(radiusOf(point.id)) }),
                            h("text", { x: label.x, y: label.y, "text-anchor": label.anchor, class: "asa-v7-diagram-node-label" }, point.label),
                        ]);
                    })),
                ]),
                legend.length > 0
                    ? h("ul", { class: "asa-v7-diagram-legend" }, legend.map((entry, index) => h("li", { key: index }, [
                        // A real swatch echoing the node styling, beside the authored marker text — the legend
                        // now shows the vocabulary it explains instead of a bare character.
                        h("svg", { class: "asa-v7-diagram-legend-swatch", viewBox: "0 0 12 12", "aria-hidden": "true" }, h("circle", { cx: "6", cy: "6", r: "3.2" })),
                        h("span", { class: "asa-v7-diagram-legend-marker", "aria-hidden": "true" }, entry.marker),
                        h("span", {}, entry.label),
                    ])))
                    : null,
                props.caption ? h("figcaption", {}, String(props.caption)) : null,
            ]);
        }
        case "StatBand": {
            const items = props.items;
            return h("section", nodeAttrs(node), [
                props.heading ? h("h2", {}, String(props.heading)) : null,
                h("dl", {}, items.map((item) => h("div", {}, [
                    h("dt", {}, item.label),
                    // A stat value is one unbreakable token, so it cannot wrap out of an overflow: the cell has to
                    // size the type instead. Character count is the one input the container-fit rule cannot derive.
                    h("dd", { style: `--asa-v7-text-chars:${Math.max(item.value.length, 1)}` }, item.value),
                ]))),
            ]);
        }
        case "DataFigure": {
            const series = props.series;
            return h("figure", { ...nodeAttrs(node), "aria-label": String(props.summary) }, [
                h("header", { class: "asa-v7-datafigure-header" }, [
                    h("p", { class: "asa-v7-datafigure-unit" }, String(props.unit)),
                    h("h2", {}, String(props.heading)),
                    h("p", { class: "asa-v7-datafigure-summary" }, String(props.summary)),
                ]),
                h("ol", { class: "asa-v7-datafigure-plot", "data-asa-overlap-policy": "governed" }, series.map((datum) => h("li", { style: `--asa-data-value:${datum.value}%` }, [
                    h("span", { class: "asa-v7-datafigure-label" }, datum.label),
                    h("span", { class: "asa-v7-datafigure-bar", "aria-hidden": "true" }),
                    h("strong", {}, datum.displayValue),
                    datum.annotation ? h("span", { class: "asa-v7-datafigure-annotation" }, datum.annotation) : null,
                ]))),
                h("figcaption", {}, [
                    h("span", { class: "asa-v7-datafigure-source" }, `Source: ${String(props.source)}`),
                    h("span", { class: "asa-v7-datafigure-method" }, `Method: ${String(props.methodology)}`),
                ]),
            ]);
        }
        case "SceneField": {
            const chapters = props.chapters;
            const seed = String(props.seed);
            // Captures and no-JS visitors see the CSS fallback art, and a seed that only the canvas reads
            // makes every page in a register share one backdrop (both blinded rounds called it copied art).
            // The seed therefore drives the fallback too, as pure custom properties the register art
            // composes under — macro placement varies while each register keeps its material.
            let sceneHash = 0x811c9dc5;
            for (let index = 0; index < seed.length; index += 1) {
                sceneHash ^= seed.charCodeAt(index);
                sceneHash = Math.imul(sceneHash, 0x01000193);
            }
            const sceneUnit = (shift) => ((sceneHash >>> shift) & 0xff) / 255;
            // Whole-figure shift/scale alone still reads as "the same drawing, nudged" (round v3 called
            // register pairs pixel-identical). The per-layer vars below let register art RECOMPOSE:
            // elements change station, size, and presence per seed. Translate percentages are of each
            // layer's own box, so the ranges are deliberately large.
            const sceneVars = [
                `--asa-scene-shift-x:${((sceneUnit(0) - .5) * 14).toFixed(1)}%`,
                `--asa-scene-shift-y:${((sceneUnit(8) - .5) * 10).toFixed(1)}%`,
                `--asa-scene-scale:${(1.08 + sceneUnit(16) * .26).toFixed(3)}`,
                `--asa-scene-a-dx:${((sceneUnit(1) - .5) * 110).toFixed(1)}%`,
                `--asa-scene-a-dy:${((sceneUnit(9) - .5) * 80).toFixed(1)}%`,
                `--asa-scene-a-grow:${(.8 + sceneUnit(17) * .6).toFixed(3)}`,
                `--asa-scene-b-dx:${((sceneUnit(2) - .5) * 110).toFixed(1)}%`,
                `--asa-scene-b-dy:${((sceneUnit(10) - .5) * 80).toFixed(1)}%`,
                `--asa-scene-b-grow:${(.8 + sceneUnit(18) * .6).toFixed(3)}`,
                `--asa-scene-c-dx:${((sceneUnit(3) - .5) * 70).toFixed(1)}%`,
                `--asa-scene-c-dy:${((sceneUnit(11) - .5) * 50).toFixed(1)}%`,
                `--asa-scene-c-grow:${(.85 + sceneUnit(19) * .5).toFixed(3)}`,
                `--asa-scene-c-vis:${sceneUnit(4) > .68 ? "none" : "block"}`,
            ].join(";");
            return h("figure", {
                ...nodeAttrs(node),
                style: sceneVars,
                "data-asa-scene-seed": seed,
                "data-asa-scene-variant": node.variant,
                "aria-labelledby": `${node.id}-heading`,
            }, [
                renderBackgroundAsset(node, assets),
                h("div", { class: "asa-v7-scene-visual", "aria-hidden": "true" }, [
                    h("canvas", { class: "asa-v7-scene-canvas", width: 960, height: 640, role: "presentation", tabindex: "-1" }),
                    h("div", { class: "asa-v7-scene-fallback" }, [
                        h("i", { class: "asa-v7-scene-layer asa-v7-scene-layer-a" }),
                        h("i", { class: "asa-v7-scene-layer asa-v7-scene-layer-b" }),
                        h("i", { class: "asa-v7-scene-layer asa-v7-scene-layer-c" }),
                    ]),
                ]),
                h("figcaption", { class: "asa-v7-scene-caption", "data-asa-overlap-policy": "governed" }, [
                    h("p", { class: "asa-v7-scene-kicker" }, props.eyebrow ? String(props.eyebrow) : "Scene"),
                    h("h2", { id: `${node.id}-heading` }, String(props.heading)),
                    h("p", { class: "asa-v7-scene-description" }, String(props.description)),
                    h("ol", { class: "asa-v7-scene-chapters" }, chapters.map((chapter) => h("li", {}, [
                        // An absent label is a register that does not index its lists; the row collapses to one
                        // track rather than leaving the label column standing empty.
                        chapter.label ? h("span", { "aria-hidden": "true" }, chapter.label) : null,
                        h("strong", {}, chapter.title),
                    ]))),
                    // No regenerate affordance, and no visible hint either: the scene is a fixed exhibit. Both
                    // blinded rounds read the rendered hint line as the system describing itself — the prop
                    // stays accepted for authoring compatibility, but it never becomes visitor copy. The seed
                    // stays machine-readable on the figure.
                    h("p", { class: "asa-v7-scene-status asa-v7-visually-hidden", "aria-live": "polite" }, "Scene ready."),
                ]),
            ]);
        }
        case "FlowField": {
            return h("figure", {
                ...nodeAttrs(node),
                "data-asa-flow-state": "released",
                "aria-labelledby": `${node.id}-heading`,
            }, [
                h("div", { class: "asa-v7-flow-stage" }, [
                    h("div", { class: "asa-v7-flow-shape", "aria-hidden": "true" }, [h("i", {}), h("i", {}), h("i", {})]),
                    h("p", { class: "asa-v7-flow-kicker" }, String(props.shapeLabel)),
                    h("h2", { id: `${node.id}-heading` }, String(props.heading)),
                    h("p", { class: "asa-v7-flow-copy" }, String(props.text)),
                    props.annotation ? h("blockquote", {}, String(props.annotation)) : null,
                ]),
                h("figcaption", { class: "asa-v7-flow-controls" }, [
                    h("button", { type: "button", "data-asa-flow-toggle": "true", "aria-describedby": `${node.id}-flow-hint` }, "Settle contour"),
                    props.interactionHint ? h("small", { id: `${node.id}-flow-hint` }, String(props.interactionHint)) : null,
                    h("span", { class: "asa-v7-flow-status asa-v7-visually-hidden", "aria-live": "polite" }, "Contour released; passage remains in reading order."),
                ]),
            ]);
        }
        case "SignalFrame": {
            return h("section", {
                ...nodeAttrs(node),
                "data-asa-signal-id": String(props.signalId),
                "data-asa-signal-state": "stable",
                "aria-labelledby": `${node.id}-heading`,
            }, [
                h("div", { class: "asa-v7-signal-ornament", "aria-hidden": "true", "data-asa-overlap-policy": "governed" }, [h("i", {}), h("i", {}), h("i", {}), h("i", {})]),
                h("header", { class: "asa-v7-signal-copy" }, [
                    h("p", { class: "asa-v7-signal-id" }, String(props.signalId)),
                    h("h2", { id: `${node.id}-heading` }, String(props.headline)),
                    h("p", { class: "asa-v7-signal-message" }, String(props.message)),
                ]),
                h("ul", { class: "asa-v7-signal-fragments" }, props.fragments.map((fragment) => h("li", {}, fragment))),
                h("div", { class: "asa-v7-signal-controls" }, [
                    h("button", { type: "button", "data-asa-signal-reset": "true", "aria-describedby": `${node.id}-signal-hint` }, "Reseat signal"),
                    props.interactionHint ? h("small", { id: `${node.id}-signal-hint` }, String(props.interactionHint)) : null,
                    h("span", { class: "asa-v7-signal-status asa-v7-visually-hidden", "aria-live": "polite" }, "Signal stable; message intact."),
                ]),
            ]);
        }
        case "DioramaStage": {
            const specimen = props.specimen;
            const depthLabels = props.depthLabels;
            return h("figure", {
                ...nodeAttrs(node),
                "data-asa-diorama-state": "calm",
                "data-asa-habitat-id": String(props.habitatId),
                "aria-labelledby": `${node.id}-heading`,
            }, [
                h("div", { class: "asa-v7-diorama-glass", "aria-hidden": "true", "data-asa-overlap-policy": "allow" }, [
                    h("i", { class: "asa-v7-diorama-caustic" }),
                    ...depthLabels.map((_, index) => h("i", { class: `asa-v7-diorama-plane asa-v7-diorama-plane-${index + 1}` })),
                    h("i", { class: "asa-v7-diorama-inhabitant" }),
                ]),
                h("figcaption", { class: "asa-v7-diorama-caption" }, [
                    h("p", { class: "asa-v7-diorama-id" }, String(props.habitatId)),
                    h("h2", { id: `${node.id}-heading` }, String(props.heading)),
                    h("p", { class: "asa-v7-diorama-description" }, String(props.description)),
                    h("p", { class: "asa-v7-diorama-specimen" }, [
                        h("strong", {}, specimen.commonName),
                        h("em", {}, specimen.scientificName),
                    ]),
                    h("ol", { class: "asa-v7-diorama-depths", "aria-label": "Habitat depth planes" }, depthLabels.map((label) => h("li", {}, label))),
                    h("div", { class: "asa-v7-diorama-controls" }, [
                        h("button", { type: "button", "data-asa-diorama-tap": "true", "aria-describedby": `${node.id}-diorama-hint` }, "Tap the glass"),
                        props.interactionHint ? h("small", { id: `${node.id}-diorama-hint` }, String(props.interactionHint)) : null,
                        h("span", { class: "asa-v7-diorama-status asa-v7-visually-hidden", "aria-live": "polite" }, "Habitat calm; specimen visible."),
                    ]),
                ]),
            ]);
        }
        case "InstrumentPanel": {
            const gauges = props.gauges;
            const mechanismLabels = props.mechanismLabels;
            return h("section", {
                ...nodeAttrs(node),
                "data-asa-instrument-state": "nominal",
                "data-asa-system-id": String(props.systemId),
                "aria-labelledby": `${node.id}-heading`,
            }, [
                h("header", { class: "asa-v7-instrument-header" }, [
                    h("p", { class: "asa-v7-instrument-id" }, String(props.systemId)),
                    h("h2", { id: `${node.id}-heading` }, String(props.heading)),
                    h("p", {}, String(props.description)),
                ]),
                h("dl", { class: "asa-v7-instrument-gauges" }, gauges.map((gauge) => h("div", { class: "asa-v7-instrument-gauge" }, [
                    h("dt", {}, gauge.label),
                    h("dd", {}, [
                        h("span", { class: "asa-v7-instrument-dial", style: `--asa-gauge-position:${gauge.position}`, "aria-hidden": "true" }, h("i", {})),
                        h("strong", {}, gauge.value),
                        h("span", {}, gauge.unit),
                    ]),
                ]))),
                h("ol", { class: "asa-v7-instrument-mechanism", "aria-label": "Connected mechanism" }, mechanismLabels.map((label) => h("li", {}, label))),
                h("div", { class: "asa-v7-instrument-controls" }, [
                    h("button", { type: "button", "data-asa-instrument-toggle": "true", "aria-describedby": `${node.id}-instrument-hint` }, "Engage governor"),
                    props.interactionHint ? h("small", { id: `${node.id}-instrument-hint` }, String(props.interactionHint)) : null,
                    h("span", { class: "asa-v7-instrument-status asa-v7-visually-hidden", "aria-live": "polite" }, "Instrument panel nominal."),
                ]),
            ]);
        }
        case "Gallery": {
            // Round 8: a two-panel strip at 1440px scrolled for no reason, hiding 86% of its second panel
            // behind an affordance-free edge — the blinded board read it as a clipped page, and a visitor
            // would too. A strip has to earn its scroll: few enough items to fit become a grid at wide
            // (the stylesheet keys on this attribute), and a genuine strip gets peek sizing so the cut
            // panel itself says there is more.
            const itemCount = node.slots?.items?.length ?? 0;
            return h("section", {
                ...nodeAttrs(node),
                "data-asa-gallery-fit": itemCount <= 3 ? "grid" : "scroll",
                style: `--asa-v7-gallery-count:${Math.max(itemCount, 1)}`,
            }, [props.heading ? h("h2", {}, String(props.heading)) : null, h("div", { class: "asa-v7-gallery-items" }, slotChildren(node, assets, "items", enumerated))]);
        }
        case "Ticker": {
            const items = props.items;
            return h("aside", { ...nodeAttrs(node), "aria-label": String(props.label) }, [
                h("ul", { class: "asa-v7-ticker-static" }, items.map((item) => h("li", {}, item))),
                h("div", { class: "asa-v7-ticker-track", "aria-hidden": "true" }, [...items, ...items].map((item) => h("span", {}, item))),
            ]);
        }
        case "TelemetryRail": {
            const readouts = props.readouts;
            return h("aside", { ...nodeAttrs(node), "aria-label": String(props.label) }, [
                h("h2", {}, String(props.label)),
                h("dl", {}, readouts.map((readout) => h("div", {}, [
                    h("dt", {}, readout.label),
                    // Same container-fit rule StatBand's value already uses. The shipped telemetry readouts
                    // were short numeric tokens ("031.4", "4,280"), so this never surfaced — but a live service
                    // board reads "Delays" and "Good service", and a word value with no character count to size
                    // against fragments mid-word at medium. Character count and longest token are the two
                    // inputs CSS cannot derive.
                    h("dd", {
                        style: `--asa-v7-text-chars:${Math.max(readout.value.length, 1)};--asa-v7-word-chars:${longestTokenLength(readout.value)}`,
                    }, [h("strong", {}, readout.value), readout.unit ? h("span", {}, readout.unit) : null]),
                ]))),
            ]);
        }
        case "Navbar": {
            const links = props.links;
            const cta = props.action ? action(props.action) : undefined;
            // Index numbering is the dense-index grammar, not a universal tic; the other variants speak
            // through structure (inline row, centered ornament) so navs stop reading identical across pages.
            const numbered = node.variant === "dense-index";
            return h("nav", { ...nodeAttrs(node), "aria-label": "Primary" }, [
                linkOrText(props.homeHref, { class: "asa-v7-link asa-v7-link-brand asa-v7-brand" }, String(props.brand)),
                h("ol", { class: "asa-v7-nav-links" }, links.map((link, index) => h("li", { key: link.href }, [
                    numbered ? h("span", { "aria-hidden": "true" }, String(index + 1).padStart(2, "0")) : null,
                    linkOrText(link.href, { class: "asa-v7-link asa-v7-link-nav" }, [
                        inlineIconGlyph(link.glyph),
                        link.label,
                    ]),
                ]))),
                cta ? renderButton(cta, "solid") : null,
            ]);
        }
        case "Hero": {
            const primary = action(props.primaryAction);
            const secondary = props.secondaryAction ? action(props.secondaryAction) : undefined;
            const metric = props.metric;
            const media = renderBoundAsset(node, "media", assets);
            // Variants stay CSS-only here: a DOM reorder for data-led broke every register whose hero CSS
            // assumes copy-first source order (brutalist's copy column collapsed), and registers resolve
            // variants as DEFAULTS the author never chose. Placement belongs to the grid, not the DOM.
            const metricAside = metric ? h("aside", { class: "asa-v7-metric", "aria-label": metric.label }, [
                h("strong", {
                    "data-asa-copy-size": displayCopySize(metric.value),
                    style: `--asa-v7-text-chars:${longestTokenLength(metric.value)}${/\s/u.test(String(metric.value).trim()) ? ";--asa-v7-metric-leading:1.05" : ""}`,
                }, metric.value),
                h("span", {}, metric.label),
            ]) : null;
            // Since the envelope purge, numberless briefs seed no hero metric — and a split grid whose
            // second column holds neither metric nor media is the "40% dead black at wide" both r2
            // reviewers failed. Media spans the full width BELOW the copy row, so a media-bearing hero
            // with no metric still leaves the copy row's right column empty (an r3 flag on parallax):
            // "no-metric" lets the copy span while the media keeps its full-bleed row.
            const heroPlan = metricAside ? undefined : media ? "no-metric" : "solo";
            return h("header", { ...nodeAttrs(node), ...(heroPlan ? { "data-asa-hero-plan": heroPlan } : {}) }, [
                renderBackgroundAsset(node, assets),
                h("div", { class: "asa-v7-hero-copy" }, [
                    props.eyebrow ? h("p", { class: "asa-v7-eyebrow" }, String(props.eyebrow)) : null,
                    h("h1", { "data-asa-copy-size": displayCopySize(props.headline), style: `--asa-v7-word-chars:${longestTokenLength(props.headline)}` }, String(props.headline)),
                    h("p", { class: "asa-v7-lede" }, String(props.body)),
                    h("div", { class: "asa-v7-actions" }, [
                        renderButton(primary, "solid"),
                        secondary ? renderButton(secondary, "text", "secondary") : null,
                    ]),
                ]),
                // Round 8: "10 years" classifies as short copy, so it kept the full 10vw clamp inside a
                // 174px metric column and "years" fragmented mid-word. The size class knows the text; the
                // container-fit cap in the stylesheet needs the longest token, which only render time knows.
                // A multi-token value can wrap even once capped, and the metric's single-line .8 leading
                // collides wrapped ink — so wrappable values carry their own safe leading. (See metricAside.)
                metricAside,
                media ? h("figure", { class: "asa-v7-hero-media", ...frameRatioAttrs(boundAssetOf(node, "media", assets)) }, media) : null,
            ]);
        }
        case "FeatureGrid": {
            const items = props.items;
            // Both round-9 reviewers named the 3+1 orphan card at wide; the stylesheet balances counts it
            // can only know from here.
            return h("section", { ...nodeAttrs(node), "data-asa-feature-count": String(items.length), "aria-labelledby": `${node.id}-heading` }, [
                h("span", { id: "system", "aria-hidden": "true", style: "position:absolute" }),
                props.heading ? h("h2", { id: `${node.id}-heading` }, String(props.heading)) : null,
                h("ol", { class: "asa-v7-feature-list", "data-asa-overlap-policy": "governed" }, items.map((item, index) => h("li", { key: `${item.title}-${index}` }, [
                    item.badge ? h("span", { class: "asa-v7-badge" }, item.badge) : null,
                    // Inline WITH the title, never icon-top: the icon-top triplet is a named template cliché
                    // (V6 ban + Impeccable battery), and this layout makes it inexpressible.
                    h("h3", {}, [inlineIconGlyph(item.glyph), item.title]),
                    h("p", {}, item.body),
                ]))),
            ]);
        }
        case "EditorialMasthead":
            return h("header", { ...nodeAttrs(node), id: "issue" }, [
                renderBackgroundAsset(node, assets),
                h("div", { class: "asa-v7-editorial-folio" }, [
                    h("strong", {}, String(props.publication)),
                    props.issue ? h("span", {}, String(props.issue)) : null,
                ]),
                props.category ? h("p", { class: "asa-v7-eyebrow" }, String(props.category)) : null,
                h("h1", { "data-asa-copy-size": displayCopySize(props.headline), style: `--asa-v7-word-chars:${longestTokenLength(props.headline)}` }, String(props.headline)),
                h("p", { class: "asa-v7-editorial-deck" }, String(props.deck)),
                h("p", { class: "asa-v7-editorial-byline" }, [
                    h("span", {}, String(props.byline)),
                    props.publishedAt ? h("time", {}, String(props.publishedAt)) : null,
                ]),
            ]);
        case "StoryIndex": {
            const items = props.items;
            return h("section", { ...nodeAttrs(node), id: "stories", "aria-labelledby": `${node.id}-heading` }, [
                h("div", { class: "asa-v7-story-index-intro", "data-asa-overlap-policy": "governed" }, [
                    h("h2", { id: `${node.id}-heading` }, String(props.heading)),
                    props.intro ? h("p", {}, String(props.intro)) : null,
                ]),
                h("ol", { class: "asa-v7-story-list", "data-asa-overlap-policy": "governed" }, items.map((item, index) => h("li", {
                    key: `${item.href}-${index}`,
                    id: `story-${String(index + 1).padStart(2, "0")}`,
                }, h("article", {}, [
                    h("div", { class: "asa-v7-story-meta" }, [
                        enumerated ? h("span", { "aria-hidden": "true" }, String(index + 1).padStart(2, "0")) : null,
                        item.category ? h("span", {}, item.category) : null,
                        item.date ? h("time", {}, item.date) : null,
                    ]),
                    h("h3", {}, linkOrText(item.href, { class: "asa-v7-link asa-v7-link-editorial" }, item.title)),
                    h("p", {}, item.summary),
                ])))),
            ]);
        }
        case "ArticleBody": {
            const sections = props.sections;
            // "article" is the canonical anchor seed navs link to. Renaming the element to claim it was a
            // lie to the author: the compiler advertises node ids as anchor targets, so it offered
            // "article_main" while the DOM only ever carried "article", and r7 lost a cell at capture to a
            // link the compiler had just approved. The alias is a span, exactly as FeatureGrid and CTA do
            // it — the element keeps its own id, and both targets resolve. Only ONE element may own the
            // alias, so an authored second ArticleBody (r4's foundry essays) simply does not emit it.
            return h("article", { ...nodeAttrs(node), "aria-labelledby": `${node.id}-heading` }, [
                node.id === "article_main" ? h("span", { id: "article", "aria-hidden": "true", style: "position:absolute" }) : null,
                h("header", { class: "asa-v7-article-header" }, [
                    props.kicker ? h("p", { class: "asa-v7-eyebrow" }, String(props.kicker)) : null,
                    h("h2", { id: `${node.id}-heading` }, String(props.heading)),
                    props.lede ? h("p", { class: "asa-v7-article-lede" }, String(props.lede)) : null,
                ]),
                h("div", { class: "asa-v7-article-sections", "data-asa-alignment-grid": "article-sections" }, sections.map((section, index) => h("section", {
                    key: `${section.heading}-${index}`,
                    "aria-labelledby": `${node.id}-section-${index}`,
                }, [
                    enumerated ? h("p", { class: "asa-v7-article-section-number", "aria-hidden": "true" }, String(index + 1).padStart(2, "0")) : null,
                    h("h3", { id: `${node.id}-section-${index}` }, section.heading),
                    h("div", { class: "asa-v7-article-prose", "data-asa-flow-body": "article-prose" }, section.paragraphs.map((paragraph, paragraphIndex) => h("p", { key: paragraphIndex }, paragraph))),
                    section.pullQuote ? h("blockquote", {}, section.pullQuote) : null,
                ]))),
                props.closingNote ? h("footer", { class: "asa-v7-article-note" }, String(props.closingNote)) : null,
            ]);
        }
        case "CTA": {
            const primary = action(props.primaryAction);
            return h("section", { ...nodeAttrs(node) }, [
                h("span", { id: "start", "aria-hidden": "true", style: "position:absolute" }),
                renderBackgroundAsset(node, assets),
                h("div", {}, [
                    h("h2", { style: `--asa-v7-word-chars:${longestTokenLength(props.headline)}` }, String(props.headline)),
                    props.body ? h("p", {}, String(props.body)) : null,
                ]),
                renderButton(primary, "solid"),
            ]);
        }
        case "Footer": {
            const columns = props.columns;
            return h("footer", nodeAttrs(node), [
                h("div", { class: "asa-v7-footer-brand" }, [
                    h("strong", {}, String(props.brand)),
                    props.statement ? h("p", {}, String(props.statement)) : null,
                ]),
                h("nav", { class: "asa-v7-footer-groups", "aria-label": "Footer" }, columns.map((column) => h("section", { key: column.heading }, [
                    h("h2", {}, column.heading),
                    h("ul", {}, column.links.map((link, index) => h("li", { key: `${link.href}-${index}` }, linkOrText(link.href, { class: "asa-v7-link asa-v7-link-footer" }, link.label)))),
                ]))),
                h("small", {}, String(props.legal)),
            ]);
        }
        default:
            return h(Fragment, {}, []);
    }
}
function assetMap(assets) {
    return new Map(assets.map((asset) => [asset.id, asset]));
}
function visitCompiledNodes(nodes, visit) {
    for (const node of nodes) {
        visit(node);
        for (const children of Object.values(node.slots))
            visitCompiledNodes(children, visit);
    }
}
const BENCH_CAPABILITIES = [
    "generate_illustration", "generate_cinemagraph", "generate_ascii_motion", "generate_ascii_art",
    "add_screen_fx", "add_lens", "add_mirror_hero", "add_interactive_character",
];
const LEGACY_CREATIVE_CAPABILITIES = ["illustration", "ascii-art", "motion-graphic"];
const MEDIA_LIFECYCLES = ["ready", "authored-fallback", "pending", "failed", "unresolved"];
const MEDIA_MODES = ["typographic", "geometric", "photographic", "illustrative", "data"];
const MEDIA_ROLES = ["hero", "evidence", "product", "portrait", "diagram", "atmosphere", "texture"];
export function validateRenderableAssets(page, assets) {
    const diagnostics = [];
    const ids = new Set();
    const embeddedBytes = assets.reduce((total, asset) => total + (typeof asset?.src === "string" && asset.src.startsWith("data:") ? asset.src.length : 0), 0);
    if (assets.length > 32)
        diagnostics.push({
            code: "V7_ARTIFACT_INVALID",
            severity: "error",
            owner: "renderer",
            message: "A v7 render manifest may contain at most 32 assets.",
        });
    if (embeddedBytes > 8_000_000)
        diagnostics.push({
            code: "V7_DOCUMENT_LIMIT_EXCEEDED",
            severity: "error",
            owner: "renderer",
            message: "Embedded v7 asset payload exceeds the 8 MB runtime budget.",
        });
    for (const asset of assets) {
        if (!asset || typeof asset !== "object" || typeof asset.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(asset.id)) {
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: "Renderable asset ids must be bounded URL-safe identifiers.",
            });
            continue;
        }
        if (ids.has(asset.id))
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset id "${asset.id}" is duplicated.`,
            });
        ids.add(asset.id);
        if (asset.lifecycle !== undefined && !MEDIA_LIFECYCLES.includes(asset.lifecycle))
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has an invalid lifecycle state.`,
            });
        if (!["image", "video", "illustration", "logo", "animation"].includes(asset.kind))
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has an unsupported kind.`,
            });
        if (asset.semantics && (!MEDIA_MODES.includes(asset.semantics.visualMode) ||
            !MEDIA_ROLES.includes(asset.semantics.role)))
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has invalid semantic media metadata.`,
            });
        const presentation = asset.presentation;
        if (presentation && ((presentation.fit !== undefined && presentation.fit !== "cover" && presentation.fit !== "contain") ||
            (presentation.loading !== undefined && presentation.loading !== "eager" && presentation.loading !== "lazy") ||
            (presentation.scrim !== undefined && !["none", "light", "medium", "strong"].includes(presentation.scrim)) ||
            (presentation.blendMode !== undefined && !["normal", "multiply", "screen", "overlay", "soft-light"].includes(presentation.blendMode)) ||
            (presentation.focalPoint !== undefined && (![presentation.focalPoint.x, presentation.focalPoint.y]
                .every((value) => Number.isFinite(value) && value >= 0 && value <= 100)))))
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has invalid revision-owned presentation metadata.`,
            });
        const mask = asset.mask;
        const normalized = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
        const maskValid = !mask || (mask.kind === "inset"
            ? [mask.top, mask.right, mask.bottom, mask.left].every(normalized) && mask.top + mask.bottom < 1 && mask.left + mask.right < 1
            : mask.kind === "ellipse"
                ? [mask.cx, mask.cy, mask.rx, mask.ry].every(normalized) && mask.rx > 0 && mask.ry > 0
                : mask.kind === "polygon" && mask.points.length >= 3 && mask.points.length <= 12 && mask.points.every((point) => normalized(point.x) && normalized(point.y)));
        if (!maskValid)
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has invalid revision-owned mask geometry.`,
            });
        const safeData = typeof asset.src === "string" &&
            /^data:(?:image\/(?:svg\+xml|png|jpeg|webp|gif|avif)|video\/(?:mp4|webm));base64,[A-Za-z0-9+/=]+$/.test(asset.src) &&
            asset.src.length <= 1_400_000;
        if (typeof asset.src !== "string" ||
            (!safeData && (!(asset.src.startsWith("/") && !asset.src.startsWith("//")) && !asset.src.startsWith("https://")))) {
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has an unsafe source URL.`,
            });
        }
        const animationInvalid = asset.kind === "animation" && (asset.mimeType !== "application/zip+dotlottie" ||
            !asset.src.match(/^\/(?!\/)[^?#]*\.lottie(?:[?#].*)?$/i) ||
            !asset.width || !asset.height ||
            asset.animation?.format !== "dotlottie" ||
            asset.animation.reducedMotion !== "poster" ||
            typeof asset.animation.autoplay !== "boolean" ||
            typeof asset.animation.loop !== "boolean" ||
            !/^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(asset.animation.posterAssetId) ||
            (asset.animation.stateMachineId !== undefined && !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(asset.animation.stateMachineId)));
        if (animationInvalid || (asset.kind !== "animation" && asset.animation !== undefined))
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has invalid animation metadata.`,
            });
        const responsiveSources = asset.image?.sources ?? [];
        const imageInvalid = asset.image !== undefined && (asset.kind !== "image" ||
            asset.image.format !== "webp" ||
            responsiveSources.length < 1 || responsiveSources.length > 4 ||
            responsiveSources.some((source, index) => source.mimeType !== "image/webp" ||
                !/^\/(?!\/)[^?#]*\.webp$/i.test(source.src) ||
                !Number.isInteger(source.width) || source.width < 1 || source.width > 1_920 ||
                !Number.isInteger(source.height) || source.height < 1 || source.height > 12_000 ||
                !/^sha256:[a-f0-9]{64}$/.test(source.digest) ||
                (index > 0 && source.width <= responsiveSources[index - 1].width)) ||
            asset.src !== responsiveSources.at(-1)?.src ||
            asset.width !== responsiveSources.at(-1)?.width ||
            asset.height !== responsiveSources.at(-1)?.height ||
            !["image/png", "image/jpeg", "image/webp"].includes(asset.image.original.mimeType) ||
            !Number.isInteger(asset.image.original.width) || asset.image.original.width < 1 || asset.image.original.width > 12_000 ||
            !Number.isInteger(asset.image.original.height) || asset.image.original.height < 1 || asset.image.original.height > 12_000);
        if (imageInvalid)
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has invalid responsive image metadata.`,
            });
        if ((asset.width !== undefined && (!Number.isInteger(asset.width) || asset.width < 1 || asset.width > 20_000)) ||
            (asset.height !== undefined && (!Number.isInteger(asset.height) || asset.height < 1 || asset.height > 20_000))) {
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has invalid intrinsic dimensions.`,
            });
        }
        const invalidProvenance = asset.provenance && (!/^sha256:[a-f0-9]{64}$/.test(asset.provenance.sourceDigest) ||
            (asset.provenance.origin === "v6-bench" && (!asset.provenance.legacySlot || asset.provenance.legacySlot.length > 128 ||
                !asset.provenance.tool || !["sanji", "picasso", "scopper", "ascii"].includes(asset.provenance.tool) ||
                (asset.provenance.legacyRenderedPath !== undefined &&
                    !(asset.provenance.legacyRenderedPath.startsWith("/vibes/") && !asset.provenance.legacyRenderedPath.startsWith("//"))))) ||
            ((asset.provenance.origin === "v7-local-creative" || asset.provenance.origin === "davinci-bench") &&
                ![...BENCH_CAPABILITIES, ...LEGACY_CREATIVE_CAPABILITIES].includes(asset.provenance.capability)) ||
            // Stock photography must keep its licensing trail: the upstream URL is the audit record.
            (asset.provenance.origin === "pexels" &&
                !(typeof asset.provenance.sourceUrl === "string" && asset.provenance.sourceUrl.startsWith("https://"))) ||
            !["v6-bench", "v7-local-creative", "davinci-bench", "v7-raster-ingest", "pexels", "lumen"].includes(asset.provenance.origin));
        if (invalidProvenance)
            diagnostics.push({
                code: "V7_ARTIFACT_INVALID",
                severity: "error",
                owner: "renderer",
                message: `Renderable asset "${asset.id}" has invalid projection provenance.`,
            });
    }
    const byId = assetMap(assets);
    for (const asset of assets) {
        if (asset.kind !== "animation" || !asset.animation)
            continue;
        const poster = byId.get(asset.animation.posterAssetId);
        const durablePoster = poster && (poster.src.startsWith("/") && !poster.src.startsWith("//") ||
            /^data:image\/(?:svg\+xml|png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/.test(poster.src));
        if (!poster || !durablePoster || !["image", "illustration"].includes(poster.kind) || ["pending", "failed", "unresolved"].includes(poster.lifecycle ?? "ready"))
            diagnostics.push({
                code: "V7_ASSET_UNAVAILABLE",
                severity: "error",
                owner: "renderer",
                message: `Animation asset "${asset.id}" requires an available image or illustration poster "${asset.animation.posterAssetId}".`,
            });
    }
    visitCompiledNodes(page.nodes, (node) => {
        for (const [slot, binding] of Object.entries(node.bindings.assets ?? {})) {
            const asset = byId.get(binding.assetId);
            if (!asset) {
                diagnostics.push({
                    code: "V7_ASSET_UNAVAILABLE",
                    severity: "error",
                    owner: "renderer",
                    nodeId: node.id,
                    message: `Asset "${binding.assetId}" bound to ${node.component}.${slot} is unavailable.`,
                });
                continue;
            }
            const contract = getV7AssetSlotPolicy(node.component, slot);
            if (!contract?.allowedKinds.includes(asset.kind))
                diagnostics.push({
                    code: "V7_ASSET_KIND_INVALID",
                    severity: "error",
                    owner: "renderer",
                    nodeId: node.id,
                    message: `${asset.kind} asset "${asset.id}" is not allowed in ${node.component}.${slot}.`,
                });
            const compatibility = asset.semantics && page.registerMedia
                ? mediaCompatibilityError(page.registerMedia, asset.semantics, slot)
                : undefined;
            if (compatibility)
                diagnostics.push({
                    code: compatibility.code,
                    severity: "error",
                    owner: "renderer",
                    nodeId: node.id,
                    message: `Asset "${asset.id}" is incompatible with ${page.style.registerId}: ${compatibility.message}`,
                });
            if (["pending", "failed", "unresolved"].includes(asset.lifecycle ?? "ready"))
                diagnostics.push({
                    code: "V7_ASSET_UNAVAILABLE",
                    severity: "error",
                    owner: "renderer",
                    nodeId: node.id,
                    message: `Asset "${asset.id}" bound to ${node.component}.${slot} is ${asset.lifecycle} and cannot be released.`,
                });
            if (slot === "background" && asset.kind === "image" && binding.presentation?.scrim === "none")
                diagnostics.push({
                    code: "V7_ASSET_UNAVAILABLE",
                    severity: "error",
                    owner: "renderer",
                    nodeId: node.id,
                    message: `Raster background "${asset.id}" requires a governed light, medium, or strong text scrim.`,
                });
        }
    });
    return diagnostics;
}
/** The inline pose a choreographed node holds when nothing is scrubbing it: the timeline's end. */
function restStyle(rest) {
    if (!rest)
        return "";
    const parts = [];
    if (rest.transform !== "none")
        parts.push(`transform:${rest.transform}`);
    if (rest.opacity !== "1.0000")
        parts.push(`opacity:${rest.opacity}`);
    return parts.join(";");
}
export function createPageVNode(page, assets = [], layout) {
    // One page-level identity decision, resolved once and threaded, rather than a renderer default.
    const enumerated = registerEnumerates(page.registerLayout);
    const resolvedLegacyLayout = page.legacyLayout ?? layout;
    const map = assetMap(assets);
    // Choreography is applied at REST — the end of every timeline — so a page with motion looks exactly
    // like the page without it until something scrolls. That is what keeps SSR, print, reduced motion,
    // no-JS, and every capture in agreement, and it is why a reveal can never leave a section blank.
    const choreoByNode = new Map();
    for (const step of page.choreography?.steps ?? []) {
        const list = choreoByNode.get(step.target) ?? [];
        list.push(step);
        choreoByNode.set(step.target, list);
    }
    // Stage facts belong to the page, not the node, so they are applied to the finished section vnode
    // rather than threaded through every component branch. The section keeps sole ownership of its own
    // attributes; the stage only adds which volume it is in and which plane it occupies.
    const stage = resolveStage(page.stage);
    const staged = (node, vnode) => {
        const steps = choreoByNode.get(node.id);
        const facts = stage.byNode.get(node.id);
        if (!facts && !steps)
            return vnode;
        const rest = steps ? composeNodeStyle(steps, "rest") : undefined;
        const choreoAttrs = steps ? {
            // The steps travel as data so the runtime scrubs exactly what the compiler validated, and so a
            // reader of the DOM can see what the page will do. Bounded by the compiler's own step cap.
            "data-asa-choreo": JSON.stringify(steps.map((step) => ({
                p: step.property,
                f: step.from,
                t: step.to,
                e: step.ease ?? "standard",
                ...("region" in step.trigger ? { r: step.trigger.region } : {}),
                ...(step.timeline === "traverse" ? { tl: "traverse" } : {}),
            }))),
        } : {};
        if (!facts) {
            return cloneElement(vnode, {
                ...choreoAttrs,
                style: [vnode.props.style, restStyle(rest)].filter(Boolean).join(";"),
            });
        }
        return cloneElement(vnode, {
            ...choreoAttrs,
            "data-asa-stage-region": facts.regionId,
            "data-asa-stage-depth": facts.depth,
            ...(facts.held ? { "data-asa-stage-held": "true" } : {}),
            // Plane index and count travel as numbers so the stylesheet can scale depth per plane without
            // a rule per position — the same shape Field's column shares use.
            style: [vnode.props.style, `--asa-v7-stage-plane:${facts.plane};--asa-v7-stage-planes:${facts.planes}`, restStyle(rest)]
                .filter(Boolean).join(";"),
        });
    };
    const children = [
        ...page.nodes.map((node) => page.escapeFragment?.targetNodeId === node.id
            ? renderEscapeFragmentVNode(page.escapeFragment)
            : staged(node, renderCompiledNodeVNode(node, map, enumerated))),
        h("div", { class: "asa-v7-register-ornament", "data-asa-register-ornament": page.style.registerId, "aria-hidden": "true" }),
    ];
    return h("div", {
        class: "asa-v7-page",
        "data-asa-document": page.documentId,
        "data-asa-archetype": page.identity.archetypeId,
        "data-asa-register": page.style.registerId,
        "data-asa-density": page.style.axes.density,
        "data-asa-ornament": page.style.axes.ornament,
        "data-asa-motion": page.style.axes.motion,
        "data-asa-media": page.style.axes.mediaMode,
        "data-asa-media-treatment": page.registerMedia?.treatment ?? "neutral",
        "data-asa-type-contrast": page.style.axes.typographyContrast,
        "data-asa-asymmetry": page.style.axes.asymmetry,
        ...(page.registerLayout ? {
            "data-asa-register-nav": page.registerLayout.navModel,
            "data-asa-register-topology": page.registerLayout.paneTopology,
        } : {}),
        style: page.registerMedia ? [
            `--asa-register-media-foreground-fit:${page.registerMedia.foregroundFit}`,
            `--asa-register-media-background-fit:${page.registerMedia.backgroundFit}`,
            `--asa-register-media-foreground-blend:${page.registerMedia.foregroundBlend}`,
            `--asa-register-media-background-blend:${page.registerMedia.backgroundBlend}`,
        ].join(";") : undefined,
        "data-asa-kind": page.kind,
        // The register's enumeration decision reaches CSS, because the article grid reserves a column for
        // the index and must give it back when there is none.
        ...(enumerated ? { "data-asa-enumerated": "true" } : {}),
        ...(resolvedLegacyLayout ? {
            "data-asa-layout-variant": resolvedLegacyLayout.variantId,
            "data-asa-nav-model": resolvedLegacyLayout.navModel,
            "data-asa-pane-topology": resolvedLegacyLayout.paneTopology,
        } : {}),
        lang: page.locale,
        dir: page.direction,
    }, children);
}
function dimension(token) {
    return `${token.value}${token.unit}`;
}
function fontStack(families) {
    const genericFamilies = new Set([
        "serif",
        "sans-serif",
        "monospace",
        "cursive",
        "fantasy",
        "system-ui",
        "ui-serif",
        "ui-sans-serif",
        "ui-monospace",
        "ui-rounded",
        "emoji",
        "math",
        "fangsong",
    ]);
    return families
        .map((family) => genericFamilies.has(family.toLowerCase())
        ? family.toLowerCase()
        : `"${family.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`)
        .join(",");
}
function rgb(hex) {
    const normalized = hex.replace(/^#/, "").slice(0, 6);
    if (!/^[0-9a-f]{6}$/i.test(normalized))
        return [0, 0, 0];
    return [0, 2, 4].map((offset) => Number.parseInt(normalized.slice(offset, offset + 2), 16));
}
function luminance(hex) {
    const channels = rgb(hex).map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a, b) {
    const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
}
/** Prefer the strongest identity role on accent; fall back to an absolute when neither clears 4.5:1. */
export function onAccentColor(accent, bg, fg) {
    const roles = [fg, bg].sort((a, b) => contrast(accent, b) - contrast(accent, a));
    if (contrast(accent, roles[0]) >= 4.5)
        return roles[0];
    return ["#000000", "#ffffff"].sort((a, b) => contrast(accent, b) - contrast(accent, a))[0];
}
/**
 * The CSS font-family value diagram labels render in — they inherit `--asa-font-body`.
 *
 * Exported so the compiler's label audit can bound label widths with the face the page will
 * actually draw, instead of the widest face any identity might use. One derivation, so the audit
 * and the stylesheet cannot disagree about what "the body family" means.
 */
export function v7BodyFontFamily(ds) {
    return fontStack(ds.tokens.typography.bodyFamily.family);
}
export function renderV7Css(ds) {
    const t = ds.tokens;
    const sheet = v7BaseCss(ds);
    // Last, so it wins at equal specificity: the ink that pairs with each register's OWN accent.
    // See renderRegisterOnAccentCss — the root value is computed from the identity's token accent,
    // which 38 register scopes replace without restating the ink that goes on it.
    return sheet + renderRegisterOnAccentCss({
        css: sheet,
        tokens: {
            bg: t.color.bg.hex, fg: t.color.fg.hex, accent: t.color.accent.hex,
            muted: t.color.muted.hex, surface: t.color.surface.hex,
        },
        archetypeId: ds.meta.archetypeId,
        onAccent: onAccentColor,
    });
}
function v7BaseCss(ds) {
    const t = ds.tokens;
    return `:root{
--asa-color-bg:${t.color.bg.hex};--asa-color-fg:${t.color.fg.hex};--asa-color-accent:${t.color.accent.hex};--asa-color-muted:${t.color.muted.hex};--asa-color-surface:${t.color.surface.hex};
--asa-color-on-accent:${onAccentColor(t.color.accent.hex, t.color.bg.hex, t.color.fg.hex)};
--asa-font-display:${fontStack(t.typography.displayFamily.family)};--asa-font-body:${fontStack(t.typography.bodyFamily.family)};--asa-font-mono:${fontStack(t.typography.monoFamily.family)};
--asa-space-xs:${dimension(t.space.xs)};--asa-space-sm:${dimension(t.space.sm)};--asa-space-md:${dimension(t.space.md)};--asa-space-lg:${dimension(t.space.lg)};--asa-space-xl:${dimension(t.space.xl)};--asa-space-2xl:${dimension(t.space["2xl"])};
--asa-radius-sm:${dimension(t.radius.sm)};--asa-radius-md:${dimension(t.radius.md)};--asa-radius-lg:${dimension(t.radius.lg)};--asa-grid-max:${dimension(t.grid.maxWidth)};--asa-grid-gutter:${dimension(t.grid.gutter)};
--asa-duration-fast:${dimension(t.motion.durationFast)};--asa-duration-base:${dimension(t.motion.durationBase)}
}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth}body{margin:0;background:var(--asa-color-bg);color:var(--asa-color-fg);font-family:var(--asa-font-body);font-size:1rem;line-height:1.5}a{color:inherit;text-underline-offset:.2em;text-decoration-skip-ink:auto}a:focus-visible{outline:3px solid var(--asa-color-accent);outline-offset:3px}.asa-v7-page{min-height:100vh;overflow:clip}.asa-v7-component{max-width:var(--asa-grid-max);margin-inline:auto;padding-inline:var(--asa-grid-gutter)}
.asa-v7-stack{display:flex;flex-direction:column;gap:var(--asa-v7-gap)}.asa-v7-stack.is-horizontal{flex-direction:row;flex-wrap:wrap}.asa-v7-grid{display:grid;grid-template-columns:repeat(var(--asa-v7-columns),minmax(0,1fr));gap:var(--asa-v7-gap)}
.asa-v7-field{display:grid;grid-template-columns:var(--asa-v7-field-tracks);gap:var(--asa-v7-gap);align-items:var(--asa-v7-field-align,stretch);background:transparent}
.asa-v7-field>*{min-width:0}
.asa-v7-field.is-ruled{column-gap:calc(var(--asa-v7-gap) * 2)}
.asa-v7-field.is-ruled>*+*{border-inline-start:1px solid color-mix(in srgb,currentColor 32%,transparent);padding-inline-start:var(--asa-v7-gap)}
.asa-v7-field.is-stepped>*+*{margin-block-start:var(--asa-space-lg)}
.asa-v7-page>[data-asa-placement=full-bleed]{width:100%;max-width:none;margin-inline:0}
.asa-v7-page>[data-asa-placement=inset]{width:min(100%,${V7_INSET_MEASURE_CH}ch);margin-inline:auto}
/* Both offsets must set BOTH margins. The base component rule declares margin-inline:auto, so overriding
   only one side left the other auto and the section simply centred at 86% — offset-start and offset-end
   rendered identically, and neither offset anything. Two authors found it independently by reading the
   stylesheet and stopped using the axis; a round-4 reviewer saw the symptom as "container widths chosen
   per-section rather than governed by one grid". */
.asa-v7-page>[data-asa-placement=offset-start]{width:min(100%,86%);margin-inline-start:0;margin-inline-end:auto}
.asa-v7-page>[data-asa-placement=offset-end]{width:min(100%,86%);margin-inline-start:auto;margin-inline-end:0}

/* Stage geometry — layer 1, real at rest and script-free.
   Rewritten against published depth guidance after a blinded board reported both failure modes this
   layer can have: content obscured, and "arbitrary mismatched widths leaving unexplained voids".

   THE READABLE MEASURE IS FROZEN. The first version signalled depth by insetting each successive
   plane (layered) and shrinking it under perspective (deep). Relative size is a weak depth cue in the
   near field, and unequal widths read as misalignment long before they read as recession
   (Cutting & Vishton 1995). Every plane in a run now shares one content measure; depth is carried by
   the two cues that actually work here.
   1. OCCLUSION — the strongest cue and purely ordinal: adjacent planes overlap at the seam, so each
      plane's surface visibly covers the one behind it.
   2. A QUANTIZED SURFACE LADDER — three discrete steps, not a per-plane continuum. Shadow-based
      elevation fails on dark themes (IBM Carbon), so the step is a background tone (Material 3's
      tonal elevation), with shadow used only to keep overlapping planes from blending.
   No 3D transform survives here, which is deliberate: perspective and preserve-3d are silently
   flattened by overflow, filter, or any opacity below 1, so a 3D stage would have been destroyed by
   the very opacity scrubbing layer 4 exists to do — and transforms create stacking contexts that make
   plane ordering unpredictable (MDN). Colour and overlap have neither problem. */
.asa-v7-page:has([data-asa-stage-region]){--asa-v7-stage-overlap:clamp(1rem,2vw,2.25rem);--asa-v7-stage-lift:1.5rem}
/* A page that holds a plane must reserve the pinned height for anchor and focus scrolling, or a
   focused control can land underneath it — WCAG 2.2 SC 2.4.11, failure F110 exactly. */
.asa-v7-page:has([data-asa-stage-held]){scroll-padding-top:var(--asa-v7-stage-hold-reserve,6rem)}
[data-asa-stage-region]{position:relative;background:var(--asa-v7-stage-surface,transparent)}
/* Three steps, cycled by plane index — an elevation ladder, not a continuum. */
[data-asa-stage-region]{--asa-v7-stage-surface:var(--asa-color-bg)}
[data-asa-stage-depth=layered],[data-asa-stage-depth=deep]{padding-block:var(--asa-space-xl)}
[data-asa-stage-depth=layered]:nth-of-type(3n+2),[data-asa-stage-depth=deep]:nth-of-type(3n+2){--asa-v7-stage-surface:color-mix(in srgb,var(--asa-color-fg) 4%,var(--asa-color-bg))}
[data-asa-stage-depth=layered]:nth-of-type(3n),[data-asa-stage-depth=deep]:nth-of-type(3n){--asa-v7-stage-surface:var(--asa-color-surface)}
/* Occlusion: every plane after the first laps over the one behind it. The overlap is on the box, never
   on the content — each plane keeps its own block padding, so nothing is covered but background. */
[data-asa-stage-depth=layered]:not(:first-of-type),[data-asa-stage-depth=deep]:not(:first-of-type){margin-block-start:calc(-1 * var(--asa-v7-stage-overlap))}
[data-asa-stage-depth=deep]:not(:first-of-type){box-shadow:0 calc(var(--asa-v7-stage-lift) * -.5) calc(var(--asa-v7-stage-lift) * 2) calc(var(--asa-v7-stage-lift) * -1) color-mix(in srgb,var(--asa-color-fg) 42%,transparent)}
[data-asa-stage-depth=layered]:not(:first-of-type){border-block-start:1px solid color-mix(in srgb,var(--asa-color-fg) 22%,transparent)}
/* A held plane is a BACKDROP, so it sits BEHIND everything that passes it. The first version gave it
   the region's highest z-index while pinning it at top:0, so every following section slid underneath
   and vanished — reviewers reported content simply obscured. It is also never clipped: clipping a
   held section hides its own content, the same defect from the other side. */
[data-asa-stage-held]{position:sticky;top:0;z-index:0}
[data-asa-stage-region]:not([data-asa-stage-held]){z-index:calc(var(--asa-v7-stage-plane,1) + 1)}
/* Staging is abandoned outright below the width and height where a staged volume has room to exist,
   and under reduced motion, where a pinned plane is a motion effect the visitor declined. */
@media(max-width:1023px),(max-height:699px){[data-asa-stage-held]{position:static}[data-asa-stage-depth=layered]:not(:first-of-type),[data-asa-stage-depth=deep]:not(:first-of-type){margin-block-start:0}}
@media(max-width:760px){[data-asa-stage-depth=layered],[data-asa-stage-depth=deep]{padding-block:var(--asa-space-lg)}}
@media(prefers-reduced-motion:reduce){[data-asa-stage-held]{position:static}}
/* Marks — layer 3, token-only base meanings. Every rule here reads from identity tokens, so a mark
   is the same structural statement in all 24 families; register-expression-expansion accents them.
   --asa-v7-mark-ink is the box's own ink after a surface swap, so emphasis and edge can tint against
   the surface they actually sit on rather than the page's. */
[data-asa-edge]{--asa-v7-mark-ink:currentColor}
[data-asa-edge=hairline]{border:1px solid color-mix(in srgb,var(--asa-v7-mark-ink) 34%,transparent)}
[data-asa-edge=ruled]{border-block:1px solid color-mix(in srgb,var(--asa-v7-mark-ink) 58%,transparent)}
[data-asa-edge=heavy]{border:.35rem solid var(--asa-v7-mark-ink)}
[data-asa-edge=bracket]{position:relative}
[data-asa-edge=bracket]::before,[data-asa-edge=bracket]::after{content:"";position:absolute;width:1.6rem;height:1.6rem;pointer-events:none;border:1px solid color-mix(in srgb,var(--asa-v7-mark-ink) 62%,transparent)}
[data-asa-edge=bracket]::before{top:0;left:0;border-right:0;border-bottom:0}
[data-asa-edge=bracket]::after{right:0;bottom:0;border-left:0;border-top:0}
/* Surfaces set their own backdrop AND their own ink, so text inside stays legible by construction —
   the composed-surface half of backdrop-contrast measures the result rather than trusting it. */
[data-asa-surface]{padding:var(--asa-space-lg);color:var(--asa-v7-mark-ink)}
[data-asa-surface=raised]{--asa-v7-mark-ink:var(--asa-color-fg);background:var(--asa-color-surface);box-shadow:0 1rem 2.4rem -1.4rem color-mix(in srgb,var(--asa-color-fg) 45%,transparent)}
[data-asa-surface=sunken]{--asa-v7-mark-ink:var(--asa-color-fg);background:color-mix(in srgb,var(--asa-color-fg) 7%,var(--asa-color-bg));box-shadow:inset 0 .6rem 1.6rem -.9rem color-mix(in srgb,var(--asa-color-fg) 50%,transparent)}
[data-asa-surface=inverted]{--asa-v7-mark-ink:var(--asa-color-bg);background:var(--asa-color-fg);color:var(--asa-color-bg)}
[data-asa-surface=veiled]{--asa-v7-mark-ink:var(--asa-color-fg);background:color-mix(in srgb,var(--asa-color-bg) 72%,transparent);backdrop-filter:blur(.5rem)}
/* A seam is the joint to the NEXT section, so it is drawn on this box's trailing edge. */
[data-asa-seam=rule]{border-block-end:1px solid color-mix(in srgb,currentColor 45%,transparent);padding-block-end:var(--asa-space-lg)}
[data-asa-seam=void]{margin-block-end:var(--asa-space-2xl)}
[data-asa-seam=lap]{position:relative;z-index:1;margin-block-end:calc(-1 * var(--asa-space-xl))}
/* Emphasis is WEIGHT, never colour. Surface owns the box's colour pair, and an emphasis that also
   set colour meant two marks owning one property: a "strong" CTA tinted its heading to the accent
   inside a register whose CTA background IS the accent, and the composed-surface gate measured the
   result at 1:1. One axis, one property — the same rule that keeps placement and Field from fighting.
   Families may still accent emphasis, but only additively (a rule, a shadow, tracking), never by
   replacing the ink the surface established. */
[data-asa-emphasis=quiet]{opacity:.78}
[data-asa-emphasis=quiet] :is(h1,h2,h3){font-weight:400;letter-spacing:0}
[data-asa-emphasis=strong] :is(h1,h2,h3){font-weight:800;letter-spacing:-.02em}
[data-asa-emphasis=strong] :is(.asa-v7-eyebrow,.asa-v7-badge){font-weight:800;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:.35em}
@media(max-width:760px){[data-asa-surface]{padding:var(--asa-space-md)}[data-asa-edge=heavy]{border-width:.2rem}[data-asa-seam=lap]{margin-block-end:0}[data-asa-edge=bracket]::before,[data-asa-edge=bracket]::after{width:1rem;height:1rem}}
.asa-v7-field .asa-v7-scenefield{grid-template-columns:minmax(0,1fr);min-height:28rem}
.asa-v7-field .asa-v7-scene-caption{border-inline-start:0;border-block-start:1px solid currentColor}
.asa-v7-field .asa-v7-hero{min-height:auto;padding-block:var(--asa-space-xl)}
.asa-v7-field .asa-v7-dataledger{margin-block:0}
@media(max-width:980px){.asa-v7-page>[data-asa-placement=offset-start],.asa-v7-page>[data-asa-placement=offset-end]{width:100%;margin-inline:0}.asa-v7-field{grid-template-columns:1fr}.asa-v7-field.is-ruled>*+*{border-inline-start:0;border-block-start:1px solid color-mix(in srgb,currentColor 32%,transparent);padding-inline-start:0;padding-block-start:var(--asa-v7-gap)}.asa-v7-field.is-stepped>*+*{margin-block-start:0}}.asa-v7-grid.is-asymmetric>:first-child{grid-column:span 2}
.asa-v7-page{overflow-wrap:anywhere}.asa-v7-heading,.asa-v7-hero h1,.asa-v7-featuregrid h2,.asa-v7-cta h2{font-family:var(--asa-font-display);line-height:1.04;letter-spacing:-.035em}/* Display leading has TWO ink failure modes, and only one is fixable with padding. A descender
   escaping the element's own box is absorbed by block-end room (the round-4 bare-Heading fix below).
   But below ~1.04 each line box is shorter than the font's ink, so in a WRAPPED heading line one's
   descenders land on line two's caps — inside one element, where no padding exists. The collision is
   prompt-dependent (it needs a descender at the wrap point), which let .98 survive every fixed-prompt
   smoke and then fail the first live prompt: "Put Halyard to work." at narrow put "Halyard"'s y onto
   "work." and glyph-bounds refused the seed. 1.04 is dimensional-chrome's own display value, proven
   across ten blinded boards of multi-line display type; families that want more already override.
   Two of four round-4 authors hit the box-escape mode the moment Field let them place a bare Heading —
   "readings" and "shape," overflowed by ~2px and glyph-bounds-v2 refused both pages. Block-end room
   handles that one — display headings take their own leading from the
   container-fit rule below, which round 7 showed they need once they can wrap in a narrow column. */
.asa-v7-heading{padding-block-end:.12em}
/* Display scale needs proportionally more block-end room than body-scale headings: the same .98 line
   height puts a descender further outside the box as the font grows, and .12em stopped clearing it at
   the display clamp. */
.asa-v7-heading.is-display{font-size:clamp(3rem,9vw,8.5rem);padding-block-end:.2em}.asa-v7-heading.is-section{font-size:clamp(2rem,5vw,4.5rem)}
/* Container-fit display type.
   Every display size in this sheet is a viewport clamp, which is correct only while a display heading
   spans the page. Once Field and free composition let one land in a narrow column, 9vw keeps sizing to
   a viewport the heading no longer occupies: round 7 put a 48-character statement at 64px into a 286px
   column, wrapped it to six ~4-character lines, and the .78 leading of extreme type contrast drove a
   descender through the line beneath it. Sizing against the container instead of the viewport fixes the
   cause; the cap below never raises a size, so short headings keep their designed clamp exactly.

   --asa-v7-line-budget is how many lines a display heading may wrap to before the cap bites. Solving
   chars-per-line = width / (font-size * advance) for that budget gives the divisor below. The advance
   constants start from measured ink — across all 24 archetype display faces the widest lowercase
   advance is .600em and the widest digit .603em — and are then rounded up. Lowercase carries the
   larger allowance because headings wrap on whole words, so a line never fills its measure: the
   budget held at .60 in arithmetic and produced five lines of real ragged text.
   The page-scoped selector is deliberate — .asa-v7-heading.is-display alone loses the cascade to
   [data-asa-type-contrast=extreme] h1, which is why the first attempt at this fix changed nothing. */
.asa-v7-page{--asa-v7-lower-advance:${V7_DISPLAY_FIT.lowerAdvance};--asa-v7-digit-advance:${V7_DISPLAY_FIT.digitAdvance};--asa-v7-word-advance:${V7_DISPLAY_FIT.wordAdvance};--asa-v7-line-budget:${V7_DISPLAY_FIT.lineBudget};--asa-v7-measure:${V7_DISPLAY_FIT.measureVw}vw;--asa-v7-metric-measure:16vw}
/* The word cap: the font size at which the longest unbroken word exactly fills its measure. Wrapping
   cannot help a single word, so every headline font-size below is min()'d against this — the same
   arithmetic assessDisplayWordFit warns with at compile, interpolated from one constant set.
   The measure model is viewport × word-share, nothing else. cqi was tried twice and is structurally
   unsafe here: container-type collapses content-sized hero copy — soft-organic's tea-house hero fell
   to a 0.7em sliver (grid), art-deco's centered flex copy collapsed to microtype that PASSES glyph
   gates — and the set of content-sized copy boxes is register-defined and open. word-share carries
   the hero's own column split above the stack breakpoint plus per-family copy-box narrowing,
   calibrated from measured sweep ink. The real fragment mechanism was never the font: max-width:Nch
   scales with the font, so a 16-char word could not fit a 14ch box at ANY size — which is why every
   ch-capped headline max-width below grows to the longest word. */
.asa-v7-page .asa-v7-hero h1,.asa-v7-page .asa-v7-editorialmasthead h1,.asa-v7-page .asa-v7-cta h2{--asa-v7-word-cap:calc(var(--asa-v7-measure) * var(--asa-v7-word-share,1) / (var(--asa-v7-word-chars,6) * var(--asa-v7-word-advance)))}
/* Above the stack breakpoint the base hero grid gives the copy column ~1.6fr of 2.3fr. */
@media(min-width:761px){.asa-v7-page .asa-v7-hero h1{--asa-v7-word-share:.64}}
/* The masthead h1 spans columns 2/12 of its section grid. */
.asa-v7-page .asa-v7-editorialmasthead h1{--asa-v7-word-share:.83}
/* Families that set display type in uppercase: capitals run wider than the lowercase advance the cap
   assumes, so the word cap for these scopes uses the measured capital advance instead. */
.asa-v7-page[data-asa-archetype=art-deco-luxe],.asa-v7-page[data-asa-archetype=bauhaus-constructivist],.asa-v7-page[data-asa-archetype=brutalist-maximalist],.asa-v7-page[data-asa-archetype=cyberpunk-hud],.asa-v7-page[data-asa-archetype=living-poster],.asa-v7-page[data-asa-archetype=technical-blueprint],.asa-v7-page[data-asa-archetype=terminal-interactive],.asa-v7-page[data-asa-archetype=webgl-experience],.asa-v7-page[data-asa-register=punk-zine],.asa-v7-page[data-asa-register=riso-zine],.asa-v7-page[data-asa-register=streamline-moderne],.asa-v7-page[data-asa-register=tabloid-1977],.asa-v7-page[data-asa-register=yellow-press]{--asa-v7-word-advance:.84}
/* Per-family measure narrowing, calibrated from measured sweep ink: these families pad, column, or
   box their copy well inside the viewport model, so their shares carry the difference. */
.asa-v7-page[data-asa-archetype=webgl-experience] .asa-v7-hero h1{--asa-v7-word-share:.3}
.asa-v7-page[data-asa-archetype=technical-blueprint] .asa-v7-hero h1{--asa-v7-word-share:.65}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero h1{--asa-v7-word-share:.75}
.asa-v7-page[data-asa-archetype=fantasy-mythic] .asa-v7-hero h1{--asa-v7-word-share:.6}
.asa-v7-page[data-asa-archetype=neubrutalism-pop] .asa-v7-hero h1{--asa-v7-word-share:.45}
.asa-v7-page[data-asa-archetype=bauhaus-constructivist] .asa-v7-hero h1{--asa-v7-word-share:.58}
.asa-v7-page[data-asa-archetype=terminal-interactive] .asa-v7-hero h1{--asa-v7-word-share:.6}
.asa-v7-page[data-asa-archetype=editorial-kinetic] .asa-v7-hero h1{--asa-v7-word-share:.62}
.asa-v7-page[data-asa-archetype=living-poster] .asa-v7-hero h1{--asa-v7-word-share:.72}
@media(min-width:1101px){.asa-v7-page[data-asa-archetype=terminal-interactive] .asa-v7-hero h1,.asa-v7-page[data-asa-archetype=diorama-aquarium] .asa-v7-hero h1{--asa-v7-word-share:.22}.asa-v7-page[data-asa-archetype=generative-procedural] .asa-v7-hero h1,.asa-v7-page[data-asa-archetype=liquid-text] .asa-v7-hero h1,.asa-v7-page[data-asa-archetype=fantasy-mythic] .asa-v7-hero h1,.asa-v7-page[data-asa-archetype=y2k-vaporwave] .asa-v7-hero h1{--asa-v7-word-share:.45}.asa-v7-page[data-asa-archetype=editorial-kinetic] .asa-v7-hero h1{--asa-v7-word-share:.28}
/* corporate-punk content-sizes its data-led hero tracks, so the copy box tracks the METRIC's text,
   not the viewport — the family .45 overstates it (measured 476/1440 with a short metric label). */
.asa-v7-page[data-asa-register=corporate-punk] .asa-v7-hero h1{--asa-v7-word-share:.32}}
/* Feature titles are section scale: a word longer than the card breaks with a hyphen rather than
   escaping the card — the newspaper answer, acceptable at this size in a way it is not for display. */
.asa-v7-feature-list h3{overflow-wrap:anywhere;hyphens:auto}
.asa-v7-field>*:nth-child(1){--asa-v7-col-share:var(--asa-v7-col-share-1,1)}.asa-v7-field>*:nth-child(2){--asa-v7-col-share:var(--asa-v7-col-share-2,1)}.asa-v7-field>*:nth-child(3){--asa-v7-col-share:var(--asa-v7-col-share-3,1)}.asa-v7-field>*:nth-child(4){--asa-v7-col-share:var(--asa-v7-col-share-4,1)}.asa-v7-field>*:nth-child(5){--asa-v7-col-share:var(--asa-v7-col-share-5,1)}.asa-v7-field>*:nth-child(6){--asa-v7-col-share:var(--asa-v7-col-share-6,1)}
.asa-v7-page .asa-v7-heading.is-display{font-size:min(clamp(${V7_DISPLAY_FIT.floorPx / 16}rem,9vw,8.5rem),calc(var(--asa-v7-measure) * var(--asa-v7-col-share,1) * var(--asa-v7-line-budget) / (var(--asa-v7-text-chars,20) * var(--asa-v7-lower-advance))),calc(var(--asa-v7-measure) * var(--asa-v7-col-share,1) / (var(--asa-v7-word-chars,6) * var(--asa-v7-word-advance))));line-height:1.02}
/* Where the field stacks, every child owns the full measure again. This must sit after the per-position
   rules and carry the same specificity, or the share stays at its two-column value and the type is sized
   for a column that is no longer there. */
@media(max-width:980px){.asa-v7-field>*:nth-child(n){--asa-v7-col-share:1}}.asa-v7-heading.is-label{font:700 .78rem/1.1 var(--asa-font-mono);letter-spacing:.12em;text-transform:uppercase}.asa-v7-text{max-width:72ch}.asa-v7-text.is-lede{font-size:clamp(1.15rem,2.2vw,1.65rem)}.asa-v7-text.is-caption{font-size:.82rem;font-family:var(--asa-font-mono)}.asa-v7-text[data-tone=muted]{color:var(--asa-color-muted)}.asa-v7-text[data-tone=accent]{color:var(--asa-color-accent)}
/* A button is an atom sized by its label, not a text block that yields to its neighbours. As a flex
   item it defaulted to shrinking to min-content — the longest word — so a two-word CTA label broke
   across two lines beside a headline that had room to give instead (r6, and four times across the
   arc). flex-shrink:0 makes the copy yield first; max-width:100% keeps the atom inside its container,
   so a label long enough to fill the whole row still wraps rather than escaping horizontally. */
.asa-v7-button{display:inline-flex;flex-shrink:0;max-width:100%;min-height:44px;align-items:center;justify-content:center;padding:.7rem 1.05rem;border:1px solid var(--asa-color-accent);border-radius:var(--asa-radius-sm);font-weight:700;text-decoration:none;transition:transform var(--asa-duration-fast),background var(--asa-duration-fast),color var(--asa-duration-fast)}.asa-v7-button:hover{transform:translateY(-2px)}.asa-v7-button:active{transform:translateY(0)}.asa-v7-button.is-solid{background:var(--asa-color-accent);color:var(--asa-color-on-accent)}.asa-v7-button.is-outline{background:transparent;color:var(--asa-color-fg)}.asa-v7-button.is-text{border-color:transparent;text-decoration:underline}.asa-v7-button.size-small{min-height:36px;padding:.45rem .75rem}.asa-v7-button.size-large{min-height:52px;padding:.9rem 1.35rem}
.asa-v7-navbar{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:var(--asa-space-lg);padding-block:var(--asa-space-md);border-bottom:1px solid color-mix(in srgb,var(--asa-color-fg) 28%,transparent)}.asa-v7-brand{font-family:var(--asa-font-display);font-weight:700;text-decoration:none}.asa-v7-nav-links{display:flex;justify-content:center;gap:var(--asa-space-lg);padding:0;margin:0;list-style:none}.asa-v7-nav-links li{display:flex;gap:.4rem}.asa-v7-nav-links span{font:700 .68rem/1 var(--asa-font-mono);color:var(--asa-color-muted)}
.asa-v7-navbar[data-asa-variant=dense-index] .asa-v7-nav-links{justify-content:flex-start;gap:0}.asa-v7-navbar[data-asa-variant=dense-index] .asa-v7-nav-links li{align-items:baseline;padding-inline:var(--asa-space-md);border-inline-start:1px solid color-mix(in srgb,var(--asa-color-fg) 28%,transparent)}.asa-v7-navbar[data-asa-variant=dense-index] .asa-v7-nav-links li:last-child{border-inline-end:1px solid color-mix(in srgb,var(--asa-color-fg) 28%,transparent)}.asa-v7-navbar[data-asa-variant=dense-index] .asa-v7-link-nav{font-family:var(--asa-font-mono);font-size:.82rem;letter-spacing:.06em;text-transform:uppercase}
.asa-v7-navbar[data-asa-variant=centered-ornament]{grid-template-columns:1fr auto 1fr;border-bottom-width:2px}.asa-v7-navbar[data-asa-variant=centered-ornament] .asa-v7-brand{grid-column:2;grid-row:1;letter-spacing:.14em;text-transform:uppercase}.asa-v7-navbar[data-asa-variant=centered-ornament] .asa-v7-nav-links{grid-column:1;grid-row:1;justify-content:flex-start}.asa-v7-navbar[data-asa-variant=centered-ornament]>.asa-v7-button{grid-column:3;grid-row:1;justify-self:end}
.asa-v7-hero{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(14rem,.7fr);gap:var(--asa-space-xl);align-items:end;padding-block:clamp(4rem,12vw,10rem);min-height:75vh}.asa-v7-hero[data-asa-hero-plan=solo]{grid-template-columns:minmax(0,1fr);align-items:center;align-content:center}.asa-v7-hero[data-asa-hero-plan=solo]>.asa-v7-hero-copy{max-width:64rem}.asa-v7-hero[data-asa-hero-plan=no-metric]>.asa-v7-hero-copy{grid-column:1/-1;max-width:64rem}.asa-v7-hero h1{max-width:max(14ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));margin:.2em 0;font-size:min(clamp(3.4rem,9vw,9rem),var(--asa-v7-word-cap,99rem))}.asa-v7-eyebrow,.asa-v7-badge{font:700 .74rem/1.2 var(--asa-font-mono);letter-spacing:.1em;text-transform:uppercase}.asa-v7-lede{max-width:62ch;font-size:clamp(1.05rem,2vw,1.45rem)}.asa-v7-actions{display:flex;gap:var(--asa-space-sm);flex-wrap:wrap;margin-top:var(--asa-space-lg)}.asa-v7-metric{display:grid;gap:var(--asa-space-sm);padding:var(--asa-space-lg);border:1px solid var(--asa-color-fg);background:var(--asa-color-surface)}/* line-height .8 puts descender ink below the line box, and the grid gap below is measured from the
   box rather than the ink — so a value like "p99" sat 1.4px from its own label against a 4px floor. Same
   defect as .asa-v7-heading, same fix: block-end room, not a taller line. */
.asa-v7-metric strong{font:700 clamp(4rem,10vw,9rem)/.8 var(--asa-font-display);padding-block-end:.1em}.asa-v7-metric span{font-family:var(--asa-font-mono)}.asa-v7-hero-media{grid-column:1/-1;margin:0}.asa-v7-bound-media{display:block;width:100%;height:auto;max-height:70vh;object-fit:cover;border:1px solid var(--asa-color-fg)}
.asa-v7-lottie{position:relative;overflow:hidden;background:var(--asa-color-surface)}.asa-v7-lottie-poster,.asa-v7-lottie-canvas{position:absolute;inset:0;display:block;width:100%;height:100%}.asa-v7-lottie-poster{object-fit:inherit;object-position:inherit;opacity:1}.asa-v7-lottie-canvas{opacity:0}.asa-v7-lottie[data-asa-lottie-state=ready]>.asa-v7-lottie-poster{opacity:0}.asa-v7-lottie[data-asa-lottie-state=ready]>.asa-v7-lottie-canvas{opacity:1}.asa-v7-lottie[data-asa-lottie-state=failed]>.asa-v7-lottie-canvas,.asa-v7-lottie[data-asa-lottie-state=reduced]>.asa-v7-lottie-canvas{display:none}
.asa-v7-featuregrid{padding-block:var(--asa-space-2xl)}.asa-v7-featuregrid>h2{max-width:15ch;font-size:clamp(2.4rem,5vw,5rem)}.asa-v7-feature-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:0;margin:var(--asa-space-xl) 0 0;list-style:none}
/* Four features in a three-column grid strand the fourth alone on its own row — flagged by both
   blinded reviewers in round 9, on multiple pages, and recurring since round 4. A four-count grid
   is a 2x2; registers that restyle the grid still win the cascade on their own terms. */
@media(min-width:761px){.asa-v7-featuregrid[data-asa-feature-count="4"] .asa-v7-feature-list{grid-template-columns:repeat(2,minmax(0,1fr))}}.asa-v7-feature-list li{padding:var(--asa-space-lg);border:1px solid color-mix(in srgb,var(--asa-color-fg) 35%,transparent);background:var(--asa-color-surface)}.asa-v7-feature-list h3{font:700 1.35rem/1.1 var(--asa-font-display)}
/* Hero variants — split is the base grammar. data-led deliberately does NOT re-grid: registers own
   hero templates at higher specificity, and a base placement that survives under a register's
   template hijacks its columns (swiss-gone-feral put the metric in the 2fr track and clipped the
   copy). data-led reads through scale hierarchy instead — the metric bolds, the headline demotes —
   which composes under every template. poster and symmetric re-template only where the register
   does not. */
@media(min-width:761px){.asa-v7-hero[data-asa-variant=symmetric]{grid-template-columns:repeat(2,minmax(0,1fr));align-items:center}}
.asa-v7-hero[data-asa-variant=data-led]{align-items:center}
.asa-v7-hero[data-asa-variant=data-led] .asa-v7-metric{border-width:3px}
.asa-v7-hero[data-asa-variant=data-led] h1{font-size:min(clamp(2.6rem,6vw,5.5rem),var(--asa-v7-word-cap,99rem))}
.asa-v7-hero[data-asa-variant=poster]{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.asa-v7-hero[data-asa-variant=poster] .asa-v7-hero-copy{display:flex;flex-direction:column;align-items:center}
.asa-v7-hero[data-asa-variant=poster] h1{max-width:max(16ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em))}
.asa-v7-hero[data-asa-variant=poster] .asa-v7-lede{margin-inline:auto}
.asa-v7-hero[data-asa-variant=poster] .asa-v7-actions{justify-content:center}
.asa-v7-hero[data-asa-variant=poster] .asa-v7-metric{display:flex;gap:.6rem;align-items:baseline;justify-content:center;border:0;background:transparent;padding:var(--asa-space-sm) 0}
.asa-v7-hero[data-asa-variant=poster] .asa-v7-metric strong{font-size:clamp(1.5rem,3vw,2.5rem)}
.asa-v7-hero[data-asa-variant=symmetric] .asa-v7-hero-copy{align-self:center}
.asa-v7-hero[data-asa-variant=symmetric] .asa-v7-metric{align-self:center;justify-self:center;border:0;border-block:1px solid var(--asa-color-fg);background:transparent;text-align:center}
/* FeatureGrid variants — cards is the base surface grid; these are the other grammars. */
.asa-v7-page .asa-v7-featuregrid[data-asa-variant=ruled-list] .asa-v7-feature-list{display:block;margin-top:var(--asa-space-lg);border-top:1px solid color-mix(in srgb,var(--asa-color-fg) 55%,transparent)}
.asa-v7-featuregrid[data-asa-variant=ruled-list] .asa-v7-feature-list li{display:grid;grid-template-columns:3.5rem minmax(0,2fr) minmax(0,3fr);gap:var(--asa-space-md);align-items:baseline;padding:var(--asa-space-md) 0;border:0;border-bottom:1px solid color-mix(in srgb,var(--asa-color-fg) 35%,transparent);border-radius:0;background:transparent;box-shadow:none;margin:0}
.asa-v7-featuregrid[data-asa-variant=ruled-list] .asa-v7-feature-list h3,.asa-v7-featuregrid[data-asa-variant=ruled-list] .asa-v7-feature-list p{margin:0}
@media(max-width:760px){.asa-v7-page .asa-v7-featuregrid[data-asa-variant=ruled-list] .asa-v7-feature-list li{grid-template-columns:3.5rem minmax(0,1fr)}.asa-v7-page .asa-v7-featuregrid[data-asa-variant=ruled-list] .asa-v7-feature-list p{grid-column:2}}
.asa-v7-page .asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list{grid-template-columns:repeat(6,minmax(0,1fr))}
.asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list li{grid-column:span 2;border-width:2px}
.asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list li:first-child{grid-column:span 4;display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto auto;gap:var(--asa-space-sm) var(--asa-space-lg);align-items:start}
.asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list li:first-child .asa-v7-badge{grid-column:1;grid-row:1/span 2;font-size:clamp(2.5rem,6vw,5rem);line-height:.9}
/* Explicit rows, not auto-placement: with h3 and p both column-pinned and row-auto, the first
   r13b board measured the p's first line landing ON the h3 at 768px (glyph-glyph overlap,
   variant-specific, badge-independent). Pinning the rows removes the ambiguity outright. */
.asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list li:first-child h3{grid-column:2;grid-row:1}
.asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list li:first-child p{grid-column:2;grid-row:2}
@media(max-width:760px){.asa-v7-page .asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list{grid-template-columns:1fr}.asa-v7-page .asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list li,.asa-v7-page .asa-v7-featuregrid[data-asa-variant=geometric] .asa-v7-feature-list li:first-child{grid-column:auto}}
.asa-v7-featuregrid[data-asa-variant=ornamental]>h2{margin-inline:auto;text-align:center}
.asa-v7-featuregrid[data-asa-variant=ornamental] .asa-v7-feature-list li{position:relative;text-align:center;padding:var(--asa-space-xl) var(--asa-space-lg)}
.asa-v7-featuregrid[data-asa-variant=ornamental] .asa-v7-feature-list li::before{content:"";position:absolute;inset:.5rem;border:1px solid color-mix(in srgb,var(--asa-color-accent) 45%,transparent);border-radius:inherit;pointer-events:none}
.asa-v7-featuregrid[data-asa-variant=ornamental] .asa-v7-badge{color:var(--asa-color-accent)}
.asa-v7-editorialmasthead{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));align-content:center;column-gap:var(--asa-space-md);min-height:72vh;padding-block:var(--asa-space-2xl);border-bottom:1px solid var(--asa-color-fg)}/* The folio pairs a publication with an issue line and had no narrow form: at 390px an authored
   "Harbour Quarterly" beside "Edition 01 - The Harbor Issue" exceeds the measure, and a flex row
   that cannot wrap pushes the issue clean off the right edge (caught by the glyph-clip gate on a
   real board). Wrapping is the whole fix: the pair stacks instead of escaping. */
.asa-v7-editorial-folio{grid-column:1/-1;display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--asa-space-xs) var(--asa-space-md);padding-block:var(--asa-space-sm);border-block:1px solid var(--asa-color-fg);font:700 .76rem/1 var(--asa-font-mono);letter-spacing:.08em;text-transform:uppercase}.asa-v7-editorialmasthead>.asa-v7-eyebrow{grid-column:1/4;margin-top:var(--asa-space-xl)}.asa-v7-editorialmasthead h1{grid-column:2/12;margin:.18em 0;font:700 min(clamp(3.8rem,10vw,9.5rem),var(--asa-v7-word-cap,99rem))/.86 var(--asa-font-display);letter-spacing:-.055em}.asa-v7-editorial-deck{grid-column:7/-1;max-width:48ch;font-size:clamp(1.1rem,2.1vw,1.6rem)}.asa-v7-editorial-byline{grid-column:2/7;display:flex;gap:var(--asa-space-sm);align-items:center;font:700 .78rem/1.3 var(--asa-font-mono);text-transform:uppercase}.asa-v7-editorial-byline time::before{content:"/ ";color:var(--asa-color-muted)}
.asa-v7-storyindex{padding-block:var(--asa-space-2xl)}.asa-v7-story-index-intro{display:grid;grid-template-columns:1fr 1fr;gap:var(--asa-space-xl);align-items:end}.asa-v7-story-index-intro h2{max-width:12ch;margin:.1em 0;font:700 clamp(2.7rem,6vw,6rem)/.92 var(--asa-font-display);letter-spacing:-.04em}.asa-v7-story-index-intro p{max-width:55ch}.asa-v7-story-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:0;margin:var(--asa-space-xl) 0 0;border-top:1px solid var(--asa-color-fg);list-style:none}.asa-v7-story-list>li{padding:var(--asa-space-lg);border-right:1px solid var(--asa-color-fg);border-bottom:1px solid var(--asa-color-fg)}.asa-v7-story-list>li:nth-child(2n){border-right:0}.asa-v7-story-meta{display:flex;justify-content:space-between;gap:var(--asa-space-sm);color:var(--asa-color-muted);font:700 .7rem/1.2 var(--asa-font-mono);letter-spacing:.06em;text-transform:uppercase}.asa-v7-story-list h3{margin:.8em 0 .35em;font:700 clamp(1.45rem,3vw,2.5rem)/1 var(--asa-font-display)}.asa-v7-story-list h3 a{text-decoration-thickness:1px}.asa-v7-story-list p{max-width:54ch}
.asa-v7-cta{display:flex;align-items:center;justify-content:space-between;gap:var(--asa-space-xl);margin-block:var(--asa-space-2xl);padding-block:var(--asa-space-xl);border-block:1px solid var(--asa-color-fg)}.asa-v7-cta h2{max-width:max(16ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));font-size:min(clamp(2.4rem,6vw,5.5rem),var(--asa-v7-word-cap,99rem));margin:.1em 0}.asa-v7-cta p{max-width:55ch}.asa-v7-footer{display:grid;grid-template-columns:1.2fr 2fr;gap:var(--asa-space-xl);padding-block:var(--asa-space-xl);border-top:1px solid var(--asa-color-fg)}.asa-v7-footer-brand strong{font:700 clamp(2rem,5vw,4.5rem)/1 var(--asa-font-display)}.asa-v7-footer-groups{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:var(--asa-space-lg)}.asa-v7-footer-groups h2{font:700 .78rem/1 var(--asa-font-mono);text-transform:uppercase}.asa-v7-footer-groups ul{padding:0;list-style:none}.asa-v7-footer small{grid-column:1/-1;font-family:var(--asa-font-mono)}
.asa-v7-link{cursor:pointer;text-decoration-line:underline;text-decoration-color:color-mix(in srgb,currentColor 42%,transparent);text-decoration-thickness:.08em;transition:text-decoration-color var(--asa-duration-fast),text-decoration-thickness var(--asa-duration-fast),background-color var(--asa-duration-fast),transform var(--asa-duration-fast)}.asa-v7-link:visited{color:inherit}.asa-v7-link:hover{text-decoration-color:var(--asa-color-accent);text-decoration-thickness:.15em}.asa-v7-link:active{transform:translateY(1px)}.asa-v7-link-brand,.asa-v7-link-nav{text-decoration-line:none}.asa-v7-link-brand{display:inline-flex;align-items:center;min-height:44px}.asa-v7-link-brand:hover{text-decoration-line:underline}.asa-v7-link-nav,.asa-v7-link-footer{display:inline-flex;min-height:44px;align-items:center}.asa-v7-link-nav{border-bottom:2px solid transparent;font-weight:700}.asa-v7-link-nav:hover{border-bottom-color:var(--asa-color-accent)}.asa-v7-link-footer::after{content:"↗";margin-inline-start:.45em;color:var(--asa-color-muted);font:700 .72em/1 var(--asa-font-mono);transition:transform var(--asa-duration-fast),color var(--asa-duration-fast)}.asa-v7-link-footer:hover::after{color:currentColor;transform:translate(.15em,-.15em)}.asa-v7-link-editorial{text-decoration-thickness:.07em;text-decoration-color:var(--asa-color-muted)}.asa-v7-link-editorial:hover{text-decoration-thickness:.18em}
.asa-v7-link-navigation{display:inline-flex;min-height:44px;align-items:center;font-weight:700;text-decoration-line:none;border-bottom:2px solid transparent}.asa-v7-link-navigation:hover{border-bottom-color:var(--asa-color-accent)}
.asa-v7-link-utility{font:500 .8rem/1.4 var(--asa-font-mono);letter-spacing:.04em;text-decoration-style:dotted;text-decoration-color:color-mix(in srgb,currentColor 55%,transparent)}.asa-v7-link-utility:hover{text-decoration-style:solid}
[data-asa-archetype=brutalist-maximalist]{--asa-radius-sm:0px;--asa-radius-md:0px;--asa-radius-lg:0px}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-component{max-width:none}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-navbar{border:2px solid var(--asa-color-fg);padding-block:0}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-navbar>*{padding:var(--asa-space-sm);border-inline-end:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero{min-height:auto;border-bottom:2px solid var(--asa-color-fg);padding-block:var(--asa-space-xl)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero h1{max-width:max(18ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));letter-spacing:-.06em}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list{gap:0}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list li{margin:-1px 0 0 -1px}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-button{border-width:2px;text-transform:uppercase;font-family:var(--asa-font-mono)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-editorialmasthead{min-height:auto;border:2px solid var(--asa-color-fg);padding-block:var(--asa-space-xl)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-editorialmasthead h1{grid-column:1/-1;font-size:min(clamp(4.2rem,13vw,12rem),var(--asa-v7-word-cap,99rem));letter-spacing:-.075em;text-transform:uppercase}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-editorial-deck{grid-column:8/-1;border:2px solid var(--asa-color-fg);padding:var(--asa-space-sm);background:var(--asa-color-accent);color:var(--asa-color-on-accent)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-story-list{grid-template-columns:1fr}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-story-list>li{border:2px solid var(--asa-color-fg);margin-top:-2px}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-story-list article{display:grid;grid-template-columns:9rem 1fr 1fr;gap:var(--asa-space-md);align-items:start}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-story-list h3{margin:0;text-transform:uppercase}
.asa-v7-page[data-asa-archetype=art-deco-luxe]{position:relative;text-align:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-component{position:relative;z-index:1}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-navbar{grid-template-columns:1fr auto 1fr;border-block:3px double var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-brand{grid-column:2;letter-spacing:.16em;text-transform:uppercase}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-nav-links{grid-column:1;grid-row:1}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-navbar>.asa-v7-button{grid-column:3;grid-row:1;justify-self:end}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero{display:flex;min-height:82vh;align-items:center;justify-content:center;overflow:hidden;border-inline:3px double var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero::before{content:"";position:absolute;z-index:-1;width:min(78vw,58rem);aspect-ratio:1;border:1px solid var(--asa-color-accent);transform:rotate(45deg);background:repeating-conic-gradient(from 0deg,color-mix(in srgb,var(--asa-color-accent) 16%,transparent) 0 2deg,transparent 2deg 15deg)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero::after{content:"◆";position:absolute;top:var(--asa-space-lg);left:50%;color:var(--asa-color-accent);font-size:1.2rem;transform:translateX(-50%)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy{max-width:54rem;padding:clamp(2rem,6vw,5rem);background:color-mix(in srgb,var(--asa-color-bg) 92%,transparent);clip-path:polygon(8% 0,92% 0,100% 15%,100% 85%,92% 100%,8% 100%,0 85%,0 15%)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-lede{margin-inline:auto}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1{letter-spacing:.035em;text-transform:uppercase}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-actions{justify-content:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-metric{display:none}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-featuregrid>h2{margin-inline:auto}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list{display:grid;grid-template-columns:1fr;gap:0;border-block:3px double var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list li{display:grid;grid-template-columns:minmax(0,1fr) 5rem minmax(0,1fr);align-items:center;min-height:10rem;padding:var(--asa-space-lg) 0;border:0;border-bottom:1px solid color-mix(in srgb,var(--asa-color-accent) 55%,transparent);background:transparent}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list li:last-child{border-bottom:0}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list h3{grid-column:1;text-align:end;text-transform:uppercase;letter-spacing:.08em}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list .asa-v7-badge{grid-column:2;grid-row:1;color:var(--asa-color-accent);font-size:1rem}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list p{grid-column:3;grid-row:1;max-width:36ch;text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list li:nth-child(even) h3{grid-column:3;text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list li:nth-child(even) p{grid-column:1;text-align:end}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-cta{justify-content:center;flex-direction:column;border:3px double var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorialmasthead{display:flex;flex-direction:column;align-items:center;justify-content:center;border-inline:1px solid var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorialmasthead::before{content:"◆  ◇  ◆";position:relative;z-index:1;color:var(--asa-color-accent);font-size:1.35rem;letter-spacing:.55em}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorialmasthead::after{content:"";position:absolute;z-index:0;top:var(--asa-space-xl);bottom:var(--asa-space-xl);left:50%;border-left:1px solid color-mix(in srgb,var(--asa-color-accent) 42%,transparent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorialmasthead>*{position:relative;z-index:1}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorial-folio{width:100%;border-color:var(--asa-color-accent);background:var(--asa-color-bg)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorialmasthead h1{max-width:max(11ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em))}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorial-deck{max-width:48ch;margin-inline:auto}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list{gap:var(--asa-space-md);border:0}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li{position:relative;border:1px solid var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li::before{content:"";position:absolute;inset:.45rem;border:1px solid color-mix(in srgb,var(--asa-color-accent) 38%,transparent);pointer-events:none}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-footer{border-block:3px double var(--asa-color-accent);text-align:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-footer-groups{justify-content:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-footer small{grid-column:1/-1}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-navbar{grid-template-columns:repeat(12,minmax(0,1fr));border-bottom:0}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-brand{grid-column:1/4}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-nav-links{grid-column:5/10;justify-content:flex-start}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-navbar>.asa-v7-button{grid-column:10/-1;justify-self:end}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero{position:relative;grid-template-columns:repeat(12,minmax(0,1fr));border-top:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero::before{content:"";position:absolute;top:0;bottom:0;left:calc(var(--asa-grid-gutter) + (100% - 2 * var(--asa-grid-gutter)) / 12 * 4);width:clamp(.3rem,.7vw,.75rem);background:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{grid-column:1/9}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero h1{max-width:max(10ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em))}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-metric{grid-column:10/-1;align-self:start;border:0;border-top:1px solid var(--asa-color-fg);background:transparent}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list{display:block;border-top:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li{display:grid;grid-template-columns:1fr 4fr 7fr;gap:var(--asa-space-md);align-items:baseline;padding:var(--asa-space-md) 0;border:0;border-bottom:1px solid var(--asa-color-fg);background:transparent}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list h3,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list p{margin:0}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list .asa-v7-badge{color:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-cta{border-block:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-footer{grid-template-columns:4fr 6fr 2fr}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-footer small{text-align:end}
.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list{display:block;border:2px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list li{display:grid;grid-template-columns:1fr 4fr 7fr;gap:var(--asa-space-sm);padding:0;border:0;border-bottom:2px solid var(--asa-color-fg);background:transparent}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list li:last-child{border-bottom:0}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list li>*{margin:0;padding:var(--asa-space-sm);border-inline-end:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list li>*:last-child{border-inline-end:0}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list h3{text-transform:uppercase}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-footer{max-width:none;border-top:2px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-footer>*{padding:var(--asa-space-sm);border:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero{border-inline:2px solid var(--asa-color-fg);background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 5rem,color-mix(in srgb,var(--asa-color-fg) 18%,transparent) 5rem,color-mix(in srgb,var(--asa-color-fg) 18%,transparent) calc(5rem + 1px))}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero-copy{padding:var(--asa-space-md);border:2px solid var(--asa-color-fg);background:var(--asa-color-bg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-featuregrid{padding-block:0}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-featuregrid>h2{max-width:none;margin:0;padding:var(--asa-space-md);border:2px solid var(--asa-color-fg);border-bottom:0;font-family:var(--asa-font-mono);font-size:clamp(1.8rem,4vw,4rem);letter-spacing:-.04em;text-transform:uppercase}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list{margin-top:0}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-cta{display:grid;grid-template-columns:minmax(0,2fr) minmax(14rem,1fr);margin-block:0;padding:var(--asa-space-md);border:2px solid var(--asa-color-fg);border-top:0;background:var(--asa-color-accent);color:var(--asa-color-on-accent)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-cta .asa-v7-button{border-color:currentColor;background:transparent;color:inherit}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-footer{padding-block:0}
@media(max-width:760px){.asa-v7-navbar{grid-template-columns:1fr auto}.asa-v7-nav-links{grid-column:1/-1;grid-row:2;justify-content:flex-start;overflow-x:auto}.asa-v7-hero{grid-template-columns:1fr;min-height:auto;padding-block:var(--asa-space-xl)}.asa-v7-feature-list{grid-template-columns:1fr}.asa-v7-editorialmasthead{display:flex;min-height:auto;flex-direction:column;align-items:flex-start;padding-block:var(--asa-space-xl)}.asa-v7-editorialmasthead h1{font-size:min(clamp(3.2rem,17vw,6.2rem),var(--asa-v7-word-cap,99rem))}.asa-v7-editorial-deck{max-width:42ch}.asa-v7-editorial-byline{flex-wrap:wrap}.asa-v7-story-index-intro,.asa-v7-story-list{grid-template-columns:1fr}.asa-v7-story-list>li{border-right:0}.asa-v7-page[data-asa-kind=editorial][data-asa-archetype=brutalist-maximalist] .asa-v7-navbar{display:flex;flex-wrap:wrap}.asa-v7-page[data-asa-kind=editorial][data-asa-archetype=brutalist-maximalist] .asa-v7-navbar>*{border-inline-end:0;border-bottom:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-kind=editorial][data-asa-archetype=brutalist-maximalist] .asa-v7-brand{width:100%}.asa-v7-page[data-asa-kind=editorial][data-asa-archetype=brutalist-maximalist] .asa-v7-nav-links{width:100%;justify-content:flex-start}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-story-list article{grid-template-columns:1fr}.asa-v7-cta{align-items:flex-start;flex-direction:column}.asa-v7-footer{grid-template-columns:1fr}.asa-v7-grid{grid-template-columns:1fr}.asa-v7-grid.is-asymmetric>:first-child{grid-column:auto}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-navbar{display:flex;flex-wrap:wrap}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-brand{width:100%}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-nav-links{order:3;width:100%}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero{display:grid;grid-template-columns:2.5rem minmax(0,1fr)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero::before{left:var(--asa-grid-gutter);width:.45rem}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{grid-column:2}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-metric{grid-column:2}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li{grid-template-columns:2.5rem minmax(0,1fr)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list p{grid-column:2}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list li{grid-template-columns:3rem minmax(0,1fr)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list p{grid-column:1/-1;border-top:1px solid var(--asa-color-fg);border-inline-end:0}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-navbar{display:flex;flex-wrap:wrap;justify-content:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-nav-links{order:3;width:100%;justify-content:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy{padding:var(--asa-space-xl) var(--asa-space-md)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list li{grid-template-columns:3rem minmax(0,1fr);text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list .asa-v7-badge{grid-column:1;grid-row:1/3}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list h3,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list li:nth-child(even) h3{grid-column:2;grid-row:1;text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list p,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-feature-list li:nth-child(even) p{grid-column:2;grid-row:2;text-align:start}}
.asa-v7-articlebody{padding-block:var(--asa-space-2xl);border-top:1px solid var(--asa-color-fg);text-align:start}.asa-v7-article-header{display:grid;grid-template-columns:1fr 2fr;gap:var(--asa-space-lg);align-items:end;margin-bottom:var(--asa-space-2xl)}.asa-v7-article-header>.asa-v7-eyebrow{grid-column:1}.asa-v7-article-header h2{grid-column:2;max-width:14ch;margin:.1em 0;font:700 clamp(2.8rem,6vw,6.5rem)/1.14 var(--asa-font-display);letter-spacing:-.045em}.asa-v7-article-lede{grid-column:2;max-width:52ch;font-size:clamp(1.2rem,2.2vw,1.7rem)}.asa-v7-article-sections{display:grid;gap:var(--asa-space-xl)}.asa-v7-article-sections>section{display:grid;grid-template-columns:minmax(4rem,1fr) minmax(0,2fr) minmax(0,5fr);gap:var(--asa-space-lg);padding-top:var(--asa-space-lg);border-top:1px solid color-mix(in srgb,var(--asa-color-fg) 35%,transparent)}
/* A register that does not index its sections renders no number, so the column reserved for it must
   go — otherwise the heading falls into a 4rem track and the prose into the heading's. The alignment
   inspector caught exactly that across eleven registers the moment numbering stopped being universal. */
.asa-v7-page:not([data-asa-enumerated]) .asa-v7-article-sections>section{grid-template-columns:minmax(0,2fr) minmax(0,5fr)}.asa-v7-article-section-number{font:700 .75rem/1 var(--asa-font-mono)}.asa-v7-article-sections h3{margin:0;font:700 clamp(1.35rem,2.4vw,2.2rem)/1.12 var(--asa-font-display)}.asa-v7-article-prose{max-width:68ch}.asa-v7-article-prose p:first-child{margin-top:0}.asa-v7-article-sections blockquote{grid-column:2/-1;max-width:34ch;margin:var(--asa-space-lg) 0;font:700 clamp(1.7rem,3.4vw,3.2rem)/1.14 var(--asa-font-display)}.asa-v7-article-note{max-width:68ch;margin:var(--asa-space-xl) 0 0 auto;padding-top:var(--asa-space-md);border-top:1px solid var(--asa-color-fg);font:700 .76rem/1.4 var(--asa-font-mono)}
/* Core-variant interpretation, slice 2 (CTA, EditorialMasthead, StoryIndex, ArticleBody, Footer).
   Same doctrine as Hero/FeatureGrid: CSS-only, additive, register-defers (family expansion CSS loads
   after this sheet, so a register's own template wins ties). Structural re-grids live inside
   min-width media so the narrow base flow applies untouched — no promotion, no lockstep debt. */
.asa-v7-cta[data-asa-variant=boxed]{flex-direction:column;align-items:flex-start;justify-content:center;gap:var(--asa-space-md);max-width:46rem;margin-inline:auto;padding:var(--asa-space-xl);border:1px solid var(--asa-color-fg);border-radius:var(--asa-radius-lg);background:var(--asa-color-accent);color:var(--asa-color-on-accent)}
.asa-v7-cta[data-asa-variant=boxed] .asa-v7-button{border-color:currentColor;background:var(--asa-color-bg);color:var(--asa-color-fg)}
.asa-v7-cta[data-asa-variant=editorial]{flex-direction:column;align-items:flex-start;gap:var(--asa-space-md);border-top:3px solid var(--asa-color-fg);border-bottom:1px solid var(--asa-color-fg);padding-block:var(--asa-space-lg) var(--asa-space-xl)}
.asa-v7-cta[data-asa-variant=editorial] h2{font-size:min(clamp(1.9rem,3.6vw,3rem),var(--asa-v7-word-cap,99rem));letter-spacing:-.02em}
.asa-v7-cta[data-asa-variant=editorial] p{max-width:60ch}
.asa-v7-editorialmasthead[data-asa-variant=proof-cover]{min-height:auto;align-content:start;row-gap:var(--asa-space-sm)}
.asa-v7-editorialmasthead[data-asa-variant=proof-cover]>.asa-v7-eyebrow{margin-top:var(--asa-space-md);font-family:var(--asa-font-mono);letter-spacing:.08em;text-transform:uppercase}
.asa-v7-editorialmasthead[data-asa-variant=proof-cover] h1{grid-column:1/-1;line-height:.92;letter-spacing:-.045em}
@media(min-width:761px){.asa-v7-editorialmasthead[data-asa-variant=proof-cover] h1{font-size:min(clamp(3rem,8vw,7.5rem),var(--asa-v7-word-cap,99rem))}.asa-v7-editorialmasthead[data-asa-variant=proof-cover] .asa-v7-editorial-deck{grid-column:1/8;max-width:56ch}.asa-v7-editorialmasthead[data-asa-variant=proof-cover] .asa-v7-editorial-byline{grid-column:8/-1;justify-content:flex-end}}
.asa-v7-editorialmasthead[data-asa-variant=proof-cover] :is(.asa-v7-editorial-deck,.asa-v7-editorial-byline){padding-top:var(--asa-space-sm);border-top:1px solid var(--asa-color-fg)}
.asa-v7-editorialmasthead[data-asa-variant=ceremonial-cover]{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--asa-space-md);text-align:center}
.asa-v7-editorialmasthead[data-asa-variant=ceremonial-cover] .asa-v7-editorial-folio{width:100%;justify-content:center;gap:var(--asa-space-lg)}
.asa-v7-editorialmasthead[data-asa-variant=ceremonial-cover]>.asa-v7-eyebrow{margin-top:var(--asa-space-lg);letter-spacing:.35em;text-transform:uppercase}
.asa-v7-editorialmasthead[data-asa-variant=ceremonial-cover] h1{max-width:max(14ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));margin-inline:auto}
@media(min-width:761px){.asa-v7-editorialmasthead[data-asa-variant=ceremonial-cover] h1{font-size:min(clamp(3.2rem,8.5vw,8rem),var(--asa-v7-word-cap,99rem))}}
.asa-v7-editorialmasthead[data-asa-variant=ceremonial-cover] .asa-v7-editorial-deck{max-width:52ch;margin-inline:auto}
.asa-v7-editorialmasthead[data-asa-variant=ceremonial-cover] .asa-v7-editorial-byline{justify-content:center}
.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-list{grid-template-columns:1fr;border-top:2px solid var(--asa-color-fg)}
.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-list>li{border-right:0;padding:var(--asa-space-md) 0}
@media(min-width:761px){.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-list article{display:grid;grid-template-columns:minmax(3.5rem,auto) minmax(0,1fr);column-gap:var(--asa-space-md);align-items:start}.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-meta{grid-row:1/3;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:.2rem}.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-list :is(h3,p){grid-column:2;min-width:0}}
.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-meta span[aria-hidden]{color:var(--asa-color-fg);font-size:1.05rem}
.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-list h3{margin:0;font-size:clamp(1.3rem,2.4vw,2rem);line-height:1.12}
.asa-v7-storyindex[data-asa-variant=proof-ledger] .asa-v7-story-list p{margin:.25em 0 0;max-width:60ch}
.asa-v7-storyindex[data-asa-variant=framed-index] .asa-v7-story-index-intro{grid-template-columns:1fr;justify-items:center;text-align:center}
.asa-v7-storyindex[data-asa-variant=framed-index] .asa-v7-story-index-intro :is(h2,p){margin-inline:auto}
.asa-v7-storyindex[data-asa-variant=framed-index] .asa-v7-story-list{max-width:56rem;margin-inline:auto;border-top:0;gap:var(--asa-space-md)}
.asa-v7-storyindex[data-asa-variant=framed-index] .asa-v7-story-list>li{border:1px solid var(--asa-color-fg);text-align:center}
.asa-v7-storyindex[data-asa-variant=framed-index] .asa-v7-story-meta{justify-content:center;gap:var(--asa-space-md)}
.asa-v7-storyindex[data-asa-variant=framed-index] .asa-v7-story-list p{margin-inline:auto}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-header{grid-template-columns:1fr}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-header :is(h2,.asa-v7-article-lede){grid-column:1}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-header h2{max-width:none;font-size:clamp(2.2rem,4.5vw,4.2rem);line-height:1.04}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-lede{padding-top:var(--asa-space-sm);border-top:1px solid var(--asa-color-fg)}
@media(min-width:761px){.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-sections{grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--asa-space-lg) var(--asa-space-xl)}}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-sections>section{display:block;padding-top:var(--asa-space-sm);border-top:2px solid var(--asa-color-fg)}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-section-number{margin:0 0 .4em}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-sections h3{margin:0 0 .5em;font-size:clamp(1.15rem,1.8vw,1.6rem);min-height:2.3em}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-prose{max-width:none;font-size:.95em;line-height:1.55}
.asa-v7-articlebody[data-asa-variant=proof-columns] .asa-v7-article-sections blockquote{max-width:none;margin:var(--asa-space-md) 0;padding-block:var(--asa-space-sm);border-block:2px solid var(--asa-color-fg);font-size:clamp(1.4rem,2.6vw,2.4rem)}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-header{display:flex;flex-direction:column;align-items:center;text-align:center}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-header :is(h2,.asa-v7-article-lede){margin-inline:auto}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-sections>section{display:block;max-width:64ch;margin-inline:auto;border-top:0}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-section-number{margin:0 0 .6em;text-align:center;letter-spacing:.18em}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-sections h3{margin:0 0 .6em;text-align:center}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-prose{margin-inline:auto}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-sections blockquote{margin:var(--asa-space-lg) auto;padding-block:var(--asa-space-md);border-block:1px solid var(--asa-color-fg);text-align:center;font-style:italic}
.asa-v7-articlebody[data-asa-variant=ceremonial-prose] .asa-v7-article-note{margin-inline:auto;text-align:center}
.asa-v7-footer[data-asa-variant=dense-index]{gap:0;padding-block:0;border-top:2px solid var(--asa-color-fg)}
.asa-v7-footer[data-asa-variant=dense-index] .asa-v7-footer-brand{padding:var(--asa-space-md);border-bottom:1px solid color-mix(in srgb,var(--asa-color-fg) 28%,transparent)}
@media(min-width:761px){.asa-v7-footer[data-asa-variant=dense-index] .asa-v7-footer-brand{border-bottom:0;border-inline-end:1px solid color-mix(in srgb,var(--asa-color-fg) 28%,transparent)}.asa-v7-footer[data-asa-variant=dense-index] .asa-v7-footer-groups>section{border-inline-start:1px solid color-mix(in srgb,var(--asa-color-fg) 28%,transparent)}}
.asa-v7-footer[data-asa-variant=dense-index] .asa-v7-footer-brand strong{font-size:clamp(1.6rem,3vw,2.6rem)}
.asa-v7-footer[data-asa-variant=dense-index] .asa-v7-footer-groups{gap:0}
.asa-v7-footer[data-asa-variant=dense-index] .asa-v7-footer-groups>section{padding:var(--asa-space-md)}
.asa-v7-footer[data-asa-variant=dense-index] .asa-v7-link-footer{font-family:var(--asa-font-mono);font-size:.82rem;letter-spacing:.05em;text-transform:uppercase}
.asa-v7-footer[data-asa-variant=dense-index] small{padding:var(--asa-space-sm) var(--asa-space-md);border-top:1px solid var(--asa-color-fg)}
.asa-v7-footer[data-asa-variant=centered]{display:flex;flex-direction:column;align-items:center;gap:var(--asa-space-lg);text-align:center}
.asa-v7-footer[data-asa-variant=centered] .asa-v7-footer-groups{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--asa-space-xl)}
.asa-v7-footer[data-asa-variant=centered] .asa-v7-footer-brand strong{font-size:clamp(1.8rem,4vw,3.2rem)}
.asa-v7-footer[data-asa-variant=centered] small{border-top:1px solid color-mix(in srgb,var(--asa-color-fg) 45%,transparent);padding-top:var(--asa-space-sm)}
.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-articlebody{border:2px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-article-header{padding:var(--asa-space-md);border-bottom:2px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-article-sections{gap:0}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-article-sections>section{grid-template-columns:6rem minmax(10rem,1fr) minmax(0,2fr);padding:var(--asa-space-md);border-top:2px solid var(--asa-color-fg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-article-sections blockquote{padding:var(--asa-space-md);background:var(--asa-color-accent);color:var(--asa-color-on-accent);text-transform:uppercase}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-article-note{margin:0;padding:var(--asa-space-md);border-top:2px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-articlebody{border-inline:1px solid var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-article-header{display:flex;flex-direction:column;align-items:center;text-align:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-article-header h2,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-article-lede{margin-inline:auto}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-article-sections>section{display:block;max-width:68ch;margin-inline:auto;border-color:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-article-section-number{color:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-article-sections blockquote{margin-inline:auto;color:var(--asa-color-accent);text-align:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-article-note{margin-inline:auto;border-color:var(--asa-color-accent)}
@media(max-width:760px){.asa-v7-hero h1{font-size:min(clamp(2.6rem,11vw,4rem),var(--asa-v7-word-cap,99rem));overflow-wrap:break-word}/* A display Heading in a narrow column wraps to many lines, and at line-height .98 their ink collides —
   the gate reports it as one heading overlapping itself. Hero h1 already gets a narrow clamp; a
   standalone display Heading needs the same treatment plus a line box that clears its own descenders. */
.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero h1{font-size:min(clamp(3rem,13vw,5rem),var(--asa-v7-word-cap,99rem))}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1{font-size:min(clamp(2.1rem,9vw,3.25rem),var(--asa-v7-word-cap,99rem));letter-spacing:.01em}.asa-v7-article-header,.asa-v7-article-sections>section,.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-article-sections>section{display:block}.asa-v7-article-section-number{margin-top:0}.asa-v7-article-sections blockquote{margin-inline:0}}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-index-intro{position:relative;display:flex;flex-direction:column;align-items:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-index-intro::after{content:"◆";margin-top:var(--asa-space-md);color:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list{display:block;max-width:70rem;margin-inline:auto;border-block:3px double var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li{padding:0;border:0;border-bottom:1px solid color-mix(in srgb,var(--asa-color-accent) 55%,transparent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li:last-child{border-bottom:0}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li::before{display:none}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list article{display:grid;grid-template-columns:minmax(0,1fr) 5rem minmax(0,1fr);align-items:center;min-height:12rem}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-meta{grid-column:2;grid-row:1;display:grid;justify-content:center;gap:.4rem;color:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list h3{grid-column:1;grid-row:1;margin:0;text-align:end;text-transform:uppercase;letter-spacing:.05em}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list article>p{grid-column:3;grid-row:1;max-width:36ch;margin:0;text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li:nth-child(even) h3{grid-column:3;text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li:nth-child(even) article>p{grid-column:1;justify-self:end;text-align:end}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero:has(>.asa-v7-hero-media){display:grid;grid-template-columns:minmax(0,1fr);justify-items:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero:has(>.asa-v7-hero-media)>.asa-v7-hero-copy,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero:has(>.asa-v7-hero-media)>.asa-v7-metric,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero:has(>.asa-v7-hero-media)>.asa-v7-hero-media{grid-column:1;width:100%}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero:has(>.asa-v7-hero-media)>.asa-v7-hero-copy{z-index:1;margin-inline:auto}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero:has(>.asa-v7-hero-media)>.asa-v7-hero-copy>h1{max-width:100%;overflow-wrap:anywhere}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero:has(>.asa-v7-hero-media)>.asa-v7-hero-media{max-width:var(--asa-grid-max)}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list article{grid-template-columns:3rem minmax(0,1fr);min-height:10rem;text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-meta{grid-column:1;grid-row:1/3}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list h3,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li:nth-child(even) h3{grid-column:2;grid-row:1;text-align:start}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list article>p,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list>li:nth-child(even) article>p{grid-column:2;grid-row:2;justify-self:start;text-align:start}}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));column-gap:var(--asa-space-md)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-eyebrow,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>h1{grid-column:1/-1}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-actions{grid-column:5/-1}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-featuregrid{position:relative}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-featuregrid::before{content:"";position:absolute;z-index:0;top:0;bottom:0;left:calc(var(--asa-grid-gutter) + (100% - 2 * var(--asa-grid-gutter)) / 12 * 4);width:clamp(.3rem,.7vw,.75rem);background:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-featuregrid>*{position:relative;z-index:1}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li{grid-template-columns:1fr 3fr 8fr}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list .asa-v7-badge{color:color-mix(in srgb,var(--asa-color-accent) 82%,var(--asa-color-fg))}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-button.is-solid{border:3px double var(--asa-color-accent);background:var(--asa-color-bg);color:var(--asa-color-fg);letter-spacing:.04em}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero::after{content:"";top:var(--asa-space-lg);bottom:var(--asa-space-lg);left:50%;border-left:1px solid var(--asa-color-accent);transform:none}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy{display:grid;grid-template-columns:minmax(0,1fr) 4rem minmax(0,1fr);align-items:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy::after{content:"◆";position:absolute;top:var(--asa-space-sm);left:50%;color:var(--asa-color-accent);transform:translateX(-50%)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy>.asa-v7-eyebrow{grid-column:1/-1;grid-row:1}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy>h1{grid-column:1/-1;grid-row:2}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy>.asa-v7-lede{grid-column:1;grid-row:3;max-width:34ch;margin:0;text-align:end}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy>.asa-v7-actions{grid-column:3;grid-row:3;justify-content:flex-start;margin:0}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-featuregrid::before{content:"";position:absolute;z-index:0;top:0;bottom:0;left:50%;border-left:1px solid color-mix(in srgb,var(--asa-color-accent) 62%,transparent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-featuregrid>*{position:relative;z-index:1}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1{max-width:max(16ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));font-size:min(clamp(3.25rem,7vw,7.5rem),var(--asa-v7-word-cap,99rem));overflow-wrap:normal;word-break:normal;hyphens:none}
/* Poiret One's line BOX is ~1.27em — the base 1.04 display leading overlaps wrapped lines by
   exactly the gate's tolerance, and a short brand h1 (larger type than word-capped long headlines)
   tips it over. Line-box height, not ink, is what the display-line gate sees. */
.asa-v7-page[data-asa-archetype=art-deco-luxe] :is(.asa-v7-hero h1,.asa-v7-editorialmasthead h1){line-height:1.09}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1{font-size:min(clamp(2.1rem,9vw,3.25rem),var(--asa-v7-word-cap,99rem));letter-spacing:.01em}}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero{display:block}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero::before,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-featuregrid::before{left:50%;width:.4rem}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--asa-space-md)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-actions{grid-column:2}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li{grid-template-columns:2rem minmax(0,calc(50% - 2rem)) minmax(0,1fr);gap:0}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li>*{padding-inline:.65rem}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li>p{grid-column:3}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy{display:flex;flex-direction:column}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy>.asa-v7-lede{max-width:32ch;margin-inline:auto;text-align:center}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy>.asa-v7-actions{justify-content:center;margin-top:var(--asa-space-lg)}}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-actions{padding-inline-start:var(--asa-space-md)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));border-top:0}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li:nth-child(3n+1){grid-column:1/10}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li:nth-child(3n+2){grid-column:4/-1}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li:nth-child(3n){grid-column:2/11}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1{font-size:min(clamp(3rem,5.8vw,6.5rem),var(--asa-v7-word-cap,99rem))}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list{display:block}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1{font-size:min(clamp(1.75rem,7.5vw,2.75rem),var(--asa-v7-word-cap,99rem))}}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-metric{display:flex;aspect-ratio:1;flex-direction:column;justify-content:space-between;border:1px solid var(--asa-color-fg);background:var(--asa-color-fg);color:var(--asa-color-bg)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-metric strong{color:var(--asa-color-accent)}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-metric{width:50%;min-height:10rem;margin-inline-start:50%;aspect-ratio:auto}}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero{display:grid;gap:0;padding-block:0;border:2px solid var(--asa-color-fg);border-top:0;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 3.45rem,color-mix(in srgb,var(--asa-color-fg) 26%,transparent) 3.45rem,color-mix(in srgb,var(--asa-color-fg) 26%,transparent) calc(3.45rem + 1px))}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero-copy{padding:var(--asa-space-sm);border:0;border-bottom:2px solid var(--asa-color-fg);background:var(--asa-color-bg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-hero h1{margin:.1em 0;font-size:min(clamp(2.2rem,10vw,3rem),var(--asa-v7-word-cap,99rem));line-height:.86}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-lede{margin-block:var(--asa-space-xs);font-size:1rem;line-height:1.35}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--asa-space-xs);margin-top:var(--asa-space-xs)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-actions .asa-v7-button{padding:.5rem;font-size:.78rem;line-height:1.15}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-metric{grid-template-columns:5rem minmax(0,1fr);align-items:end;gap:var(--asa-space-md);margin:var(--asa-space-sm) 0;padding:var(--asa-space-xs) var(--asa-space-sm);border:2px solid var(--asa-color-fg);background:var(--asa-color-surface)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-metric strong{font-size:clamp(3.25rem,16vw,4.5rem)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-metric span{padding-bottom:.35rem}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-featuregrid>h2{padding:var(--asa-space-sm);font-size:clamp(1.45rem,7vw,2rem)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list li{grid-template-columns:3rem minmax(0,1fr)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list h3{font-size:1.05rem}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-feature-list p{font-size:.9rem;line-height:1.3}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-cta{display:grid;grid-template-columns:1fr;padding:var(--asa-space-sm)}}
.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-link{font-family:var(--asa-font-mono);font-weight:700;text-transform:uppercase}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-link-nav,.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-link-footer{padding:.35rem .5rem;border:1px solid currentColor;text-decoration:none}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-link:hover{background:var(--asa-color-fg);color:var(--asa-color-bg)}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-link-footer::after{color:currentColor;content:"/+"}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-link-nav,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-link-footer{font:700 .78rem/1 var(--asa-font-mono);letter-spacing:.045em;text-transform:uppercase}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-link-nav{justify-content:flex-start}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-link-editorial{background-image:linear-gradient(var(--asa-color-accent),var(--asa-color-accent));background-position:0 100%;background-repeat:no-repeat;background-size:2.5rem .12em;text-decoration:none;transition:color var(--asa-duration-fast),background-size var(--asa-duration-fast)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-link-editorial:hover{background-size:100% .12em}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-link{letter-spacing:.06em;text-decoration-color:var(--asa-color-accent);text-decoration-style:double}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-link-nav{border-bottom:3px double transparent;text-transform:uppercase}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-link-nav:hover{border-bottom-color:var(--asa-color-accent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-link-editorial:hover{text-shadow:0 0 1.5rem color-mix(in srgb,var(--asa-color-accent) 55%,transparent)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-link-footer::after{content:"◇";color:var(--asa-color-accent)}
.asa-v7-mediasection{display:grid;gap:var(--asa-space-md);padding-block:var(--asa-register-section-space,var(--asa-space-xl))}.asa-v7-mediasection.is-split{grid-template-columns:2fr 1fr;align-items:end}
/* A split media section divides its own cell again. Inside a gallery the cell is already a fraction
   of the page, and round 9 showed the result: the caption track collapsed to about one character per
   line at wide. Galleries stack their panels' internals; split is a full-width treatment. */
.asa-v7-gallery-items .asa-v7-mediasection.is-split{display:block}.asa-v7-mediasection.is-split>.asa-v7-media-frame{grid-row:1/3}.asa-v7-mediasection.is-full-bleed{margin-inline:calc(-1 * var(--asa-grid-gutter));}.asa-v7-media-frame{min-height:18rem;background:color-mix(in srgb,var(--asa-color-fg) 8%,var(--asa-color-bg));overflow:hidden}.asa-v7-bound-media{display:block;width:100%;height:100%;object-fit:var(--asa-register-media-foreground-fit,cover);mix-blend-mode:var(--asa-register-media-foreground-blend,normal)}.asa-v7-media-placeholder{width:100%;height:100%;min-height:18rem;background:repeating-linear-gradient(135deg,transparent 0 1rem,color-mix(in srgb,var(--asa-color-accent) 25%,transparent) 1rem calc(1rem + 1px))}.asa-v7-mediasection figcaption{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--asa-space-xs) var(--asa-space-md);font:700 .75rem/1.4 var(--asa-font-mono)}
/* Round 10: a sentence-length credit (flex:none, mono, unshrinkable) took 307px of a 318px row and
   starved the caption to a 0-width sliver — 174 lines of one character. The Image figcaption solved
   this long ago with wrap; MediaSection's never inherited it. When both cannot share the row, the
   credit takes its own line and the caption keeps a real measure. */.asa-v7-media-caption{min-width:0;overflow-wrap:break-word}.asa-v7-mediasection figcaption small{flex:none}
.asa-v7-page[data-asa-media-treatment=geometric] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:saturate(.72) contrast(1.12)}
.asa-v7-page[data-asa-media-treatment=halftone] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:grayscale(1) contrast(1.32)}
.asa-v7-page[data-asa-media-treatment=duotone] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:grayscale(1) sepia(.68) saturate(1.55) contrast(1.18)}
.asa-v7-page[data-asa-media-treatment=dither] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:contrast(1.45) saturate(.65);image-rendering:pixelated}
.asa-v7-page[data-asa-media-treatment=cinematic] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:saturate(.82) contrast(1.18) brightness(.9)}
.asa-v7-page[data-asa-media-treatment=blueprint] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:grayscale(1) sepia(1) hue-rotate(155deg) saturate(1.8) contrast(1.2)}
.asa-v7-page[data-asa-media-treatment=botanical] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:saturate(1.08) contrast(.96)}
.asa-v7-page[data-asa-media-treatment=ornamental] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:sepia(.22) saturate(.88) contrast(1.12)}
.asa-v7-page[data-asa-media-treatment=signal] :is(.asa-v7-bound-media,.asa-v7-background-media img){filter:saturate(1.35) contrast(1.28) hue-rotate(-4deg)}
.asa-v7-image{padding-block:var(--asa-space-lg)}.asa-v7-page>.asa-v7-image{grid-column:1/-1;width:auto;justify-self:stretch}.asa-v7-image-frame{overflow:hidden;min-height:8rem;background:var(--asa-color-surface)}.asa-v7-image.is-full-bleed{max-width:none;padding-inline:0}.asa-v7-image.is-full-bleed figcaption{padding-inline:var(--asa-grid-gutter)}.asa-v7-image.is-portrait{max-width:min(42rem,100%)}.asa-v7-image.is-portrait .asa-v7-image-frame{aspect-ratio:3/4}.asa-v7-image.is-thumbnail{max-width:24rem}.asa-v7-image .asa-v7-bound-media{max-height:none}.asa-v7-image figcaption{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--asa-space-xs) var(--asa-space-md);padding-top:var(--asa-space-xs);font:700 .75rem/1.4 var(--asa-font-mono)}.asa-v7-image figcaption>*{max-width:100%;overflow-wrap:anywhere}
.asa-v7-hero:has(>.asa-v7-background-media),.asa-v7-editorialmasthead:has(>.asa-v7-background-media),.asa-v7-cta:has(>.asa-v7-background-media),.asa-v7-scenefield:has(>.asa-v7-background-media){position:relative;isolation:isolate;overflow:hidden}.asa-v7-background-media{position:absolute;z-index:0;inset:0;padding:0;pointer-events:none;background:var(--asa-color-surface)}.asa-v7-background-media img,.asa-v7-background-media video{display:block;width:100%;height:100%;object-fit:var(--asa-media-fit);object-position:var(--asa-media-x) var(--asa-media-y);mix-blend-mode:var(--asa-media-blend)}.asa-v7-background-media::after{content:"";position:absolute;inset:0;background:var(--asa-color-bg);opacity:.36}.asa-v7-background-media[data-asa-scrim=none]::after{opacity:0}.asa-v7-background-media[data-asa-scrim=light]::after{opacity:.18}.asa-v7-background-media[data-asa-scrim=strong]::after{opacity:.74}.asa-v7-hero>.asa-v7-background-media~*,.asa-v7-editorialmasthead>.asa-v7-background-media~*,.asa-v7-cta>.asa-v7-background-media~*,.asa-v7-scenefield>.asa-v7-background-media~*{position:relative;z-index:1}
.asa-v7-background-animation{display:block;width:100%;height:100%;aspect-ratio:auto!important}
/* A frame that carries its asset's proportion. The height floors above (18rem on a media frame, 8rem
   on an image frame) exist for the unbound placeholder; against a real asset shorter than the floor
   they opened a band of frame background under the picture, which reads as a letterbox — r6 named it
   on a hero plate. With the asset's own ratio the frame is exactly the picture's shape, so neither
   fit crops or bars anything, and dropping the floor is safe because the ratio already gives height.
   Emitted only inside the ratio band, and any variant that states a shape of its own (is-portrait)
   outranks it on specificity — a declared shape is a composition decision, not a defect.
   width:100% is load-bearing: self-alignment "normal" behaves as START, not stretch, once a box has
   an aspect ratio, so without it a stretched grid frame takes its width FROM its row height and
   overflows the column (caught by the narrow bound-media gate the moment the ratio landed). */
[data-asa-media-ratio]{aspect-ratio:var(--asa-v7-media-ratio);width:min(100%,calc(70vh * var(--asa-v7-media-ratio)));min-height:0}
/* The 70vh cap bounds the frame, but it must bound the WIDTH, not the height. Capping height while
   width:100% holds silently discards the aspect-ratio the line above just declared: r7c measured six
   frames pinned at exactly 700px on a 1000px viewport, each rendering at ratio ~1.97-2.01 while its
   own attribute said 1.778, and object-fit then paid the difference — 69px, 70px and 160px pillarbox
   gutters, which is precisely what both r7b reviewers reported. Bounding width instead keeps the box
   at the picture's shape at every size, so the cap costs a narrower frame rather than dead bars, and
   "contain" and "cover" become indistinguishable again — which was the whole point of the ratio.
   The picture still fills whatever the frame resolves to. */
[data-asa-media-ratio]>.asa-v7-bound-media{height:100%;max-height:100%}
/* Diagram: token-only, so a plan inherits its register's line weight and palette rather than shipping
   a second visual language. Labels carry a floor size in absolute units because the canvas scales by
   viewBox — without it a floor plan's rooms become unreadable at 390px, which is the one width every
   capture checks. */
/* Plate — the authored drawing. Its variants say how the drawing SITS; what it looks like comes from
   the geometry and from token paint, which is why no register rule is needed for it to recolour. */
.asa-v7-plate{margin:0;padding-block:var(--asa-register-section-space,var(--asa-space-xl))}
.asa-v7-plate-canvas{display:block;width:100%;height:auto;overflow:visible}
.asa-v7-plate.is-inset .asa-v7-plate-canvas{max-width:var(--asa-measure,64ch);margin-inline:auto}
.asa-v7-plate.is-panel{padding:var(--asa-space-lg);background:var(--asa-color-surface);border-radius:var(--asa-radius-md,0)}
.asa-v7-plate.is-field{padding-block:0}
.asa-v7-plate.is-field .asa-v7-plate-canvas{width:100%;max-height:none}
.asa-v7-diagram{padding-block:var(--asa-register-section-space,var(--asa-space-xl))}
.asa-v7-diagram-canvas{display:block;width:100%;height:auto;max-height:70vh;overflow:visible}
.asa-v7-diagram-canvas text{fill:currentColor;font-family:var(--asa-font-body);font-size:3px;dominant-baseline:middle}
/* No text-anchor for node and edge labels: the renderer sets it PER LABEL, and a CSS declaration
   beats an SVG presentation attribute. This rule used to pin them to middle, so a label the planner
   placed to the right of its node — anchor "start" at x+2.2 — rendered centred on that x instead,
   half its width to the left of the box the planner had reserved. That is what killed r13c's
   mercury route map: "Saltmere" was planned as start at 24.2 and rendered centred there, putting
   its left edge at 81.3px against "Coast Line"'s right at 87.7px, which is the overlap rect capture
   reported to the decimal. The audit was right about the geometry; the page was not drawing it.
   Region labels keep theirs — the renderer gives them a fixed offset and no attribute. */
.asa-v7-diagram-region-label{text-anchor:start;opacity:.72}
.asa-v7-diagram-edge-label{font-size:2.4px;opacity:.72}
.asa-v7-diagram-regions rect{fill:color-mix(in srgb,currentColor 6%,transparent);stroke:currentColor;stroke-width:.3;opacity:.55}
.asa-v7-diagram-edge-casing{stroke:var(--asa-color-bg)!important;stroke-width:1.6!important;stroke-linecap:round}
.asa-v7-diagram-node-ring{fill:var(--asa-color-bg);stroke:currentColor;stroke-width:.45}
.asa-v7-diagram-legend-swatch{width:.85em;height:.85em;flex:none}
.asa-v7-diagram-legend-swatch circle{fill:currentColor}
.asa-v7-diagram.is-schematic .asa-v7-diagram-canvas,.asa-v7-diagram.is-blueprint .asa-v7-diagram-canvas{background-image:repeating-linear-gradient(0deg,color-mix(in srgb,currentColor 5%,transparent) 0 1px,transparent 1px 10%),repeating-linear-gradient(90deg,color-mix(in srgb,currentColor 5%,transparent) 0 1px,transparent 1px 10%)}
.asa-v7-diagram-edges line{stroke:currentColor;stroke-width:.35;vector-effect:non-scaling-stroke}
.asa-v7-diagram-nodes circle{fill:currentColor}
.asa-v7-diagram-legend{display:flex;flex-wrap:wrap;gap:var(--asa-space-sm);list-style:none;padding:0;margin-block-start:var(--asa-space-sm)}
.asa-v7-diagram-legend li{display:flex;align-items:center;gap:var(--asa-space-2xs,.25rem)}
.asa-v7-diagram.is-blueprint .asa-v7-diagram-canvas{background:color-mix(in srgb,currentColor 8%,transparent)}
.asa-v7-diagram.is-blueprint .asa-v7-diagram-edges line{stroke-dasharray:2 1}
.asa-v7-diagram.is-wayfinding .asa-v7-diagram-edges line{stroke-width:.9;stroke-linecap:round}
.asa-v7-diagram.is-wayfinding .asa-v7-diagram-nodes circle{r:2}
.asa-v7-diagram.is-isometric .asa-v7-diagram-canvas{transform:matrix(1,.28,-1,.28,0,0) scale(.7);transform-origin:center}
.asa-v7-diagram.is-isometric .asa-v7-diagram-canvas text{transform:matrix(1,-.28,1,.28,0,0)}
/* Icon — a governed glyph in the register's own ink. In-flow inline box ONLY: the glyph gate
   counts every svg as an occluding surface, and an icon that drifts over copy should be caught,
   not exempted. Stroke discipline is register-conditioned through two custom properties the
   family CSS may set; currentColor does the palette work, exactly as the diagram canvas does. */
.asa-v7-icon{display:inline-flex;align-items:center;vertical-align:-0.125em}
.asa-v7-icon-canvas{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:var(--asa-icon-stroke,2);stroke-linecap:var(--asa-icon-cap,round);stroke-linejoin:round}
.asa-v7-icon.is-marker .asa-v7-icon-canvas{width:1.75em;height:1.75em}
.asa-v7-icon.is-plate{padding:.45em;background:var(--asa-color-surface);border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--asa-radius-md,0.5rem)}
.asa-v7-icon.is-plate .asa-v7-icon-canvas{width:2.5em;height:2.5em}
/* Family stroke discipline — set only where a family genuinely departs from the 2px/round default;
   everything else inherits. Registers condition further through currentColor for free, and a
   register earns its own icon rule only when its dossier demands one (budget: family level only —
   96 per-register icon blocks is how a 351KB sheet becomes a 500KB sheet). */
.asa-v7-page[data-asa-archetype=swiss-modernist],.asa-v7-page[data-asa-archetype=bauhaus-constructivist],.asa-v7-page[data-asa-archetype=data-editorial],.asa-v7-page[data-asa-archetype=newsprint-broadsheet]{--asa-icon-stroke:1.75}
.asa-v7-page[data-asa-archetype=cyberpunk-hud],.asa-v7-page[data-asa-archetype=terminal-interactive],.asa-v7-page[data-asa-archetype=glitch-broken]{--asa-icon-stroke:1.5;--asa-icon-cap:butt}
.asa-v7-page[data-asa-archetype=technical-blueprint],.asa-v7-page[data-asa-archetype=dimensional-chrome]{--asa-icon-stroke:1.5}
.asa-v7-page[data-asa-archetype=soft-organic],.asa-v7-page[data-asa-archetype=solarpunk],.asa-v7-page[data-asa-archetype=fantasy-mythic]{--asa-icon-stroke:2.4}
.asa-v7-page[data-asa-archetype=brutalist-maximalist],.asa-v7-page[data-asa-archetype=neubrutalism-pop]{--asa-icon-stroke:2.75;--asa-icon-cap:square}
.asa-v7-dataledger{padding-block:var(--asa-register-section-space,var(--asa-space-xl))}.asa-v7-ledger-scroll{container-type:inline-size;overflow-x:auto}.asa-v7-dataledger table{width:100%;border-collapse:collapse}.asa-v7-dataledger th,.asa-v7-dataledger td{padding:var(--asa-space-sm);border-bottom:1px solid currentColor;text-align:start}
/* A caption is the table's own label, so it reads on the section's axis — never on its own. The UA
   stylesheet centers it (Chrome resolves "text-align:-webkit-center"), which put a centered caption
   directly above a left-aligned heading on every ledger; two r6 reviewers named it independently and
   one register had already hand-patched itself out of it. "inherit" is the structural form of the
   rule: centered sections keep a centered caption, and nothing else has to opt out. */
.asa-v7-dataledger caption{position:sticky;left:0;max-width:100cqi;text-align:inherit;padding-bottom:var(--asa-space-sm)}.asa-v7-dataledger.is-terminal table{font-family:var(--asa-font-mono);border:2px solid currentColor}.asa-v7-dataledger.is-terminal th,.asa-v7-dataledger.is-terminal td{border:1px solid currentColor}.asa-v7-dataledger.is-pricing td:last-child{font-weight:800;color:var(--asa-color-accent)}
.asa-v7-dataledger.is-timetable thead th{border-bottom:3px double currentColor;font-size:.72em;letter-spacing:.14em;text-transform:uppercase}
/* A table wider than the phone it is read on.
   The scroll container was chosen when ledgers were two columns; a real deliverable is four or more,
   and at 390px that means cells rendering outside their own component — which the capture gate
   refuses, correctly, because a reader cannot see them either. Below the breakpoint each row becomes
   a labelled block: nothing overflows, no word breaks, and every value keeps the column name that
   gives it meaning. Semantics survive the display change because the elements carry explicit roles.
   display:none on the head rather than a visually-hidden box, since a clipped box would put glyphs
   outside their ancestor — the same defect one layer down. */
@media(max-width:640px){
.asa-v7-dataledger .asa-v7-ledger-scroll{overflow-x:visible}
.asa-v7-dataledger table,.asa-v7-dataledger tbody,.asa-v7-dataledger tr,.asa-v7-dataledger td,.asa-v7-dataledger tbody th{display:block;width:auto}
.asa-v7-dataledger thead{display:none}
.asa-v7-dataledger tbody tr{padding-block:var(--asa-space-sm);border-bottom:1px solid currentColor}
.asa-v7-dataledger tbody tr>*{border-bottom:0}
.asa-v7-dataledger tbody th{font-weight:800;padding-bottom:var(--asa-space-2xs,.25rem)}
.asa-v7-dataledger td[data-asa-col]::before{content:attr(data-asa-col) " ";display:block;font:700 .62rem/1.3 var(--asa-font-mono);letter-spacing:.08em;text-transform:uppercase;opacity:.7}
.asa-v7-dataledger td{padding-block:var(--asa-space-2xs,.25rem)}
/* The caption has to leave the table's formatting context too. Sticky positioning and a 100cqi cap
   are what keep it inside the component while the table scrolls — but once the table is display:block
   those same two properties shrink-wrap it to min-content, and r11's reviewers found the result on 8
   of 8 ledgers: "renders the schedule intro one word per line ... while the table rows beneath it use
   full width". Nothing scrolls at this width, so neither property has a job here. */
.asa-v7-dataledger caption{position:static;display:block;max-width:none}
}
.asa-v7-dataledger.is-timetable tbody th{font-family:var(--asa-font-mono);font-size:1.15em;letter-spacing:.08em;text-transform:uppercase}
.asa-v7-dataledger.is-timetable tbody :is(th,td){padding-block:.7em;border-bottom:1px solid color-mix(in srgb,currentColor 45%,transparent)}
.asa-v7-dataledger.is-timetable td:last-child{font-family:var(--asa-font-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--asa-color-accent)}
.asa-v7-statband dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));margin:0}.asa-v7-statband dl>div{container-type:inline-size;padding:var(--asa-space-md);border:1px solid currentColor}.asa-v7-statband dt{font:700 .72rem/1.2 var(--asa-font-mono);text-transform:uppercase}.asa-v7-statband dd{margin:0;font:800 clamp(2.5rem,7vw,7rem)/.9 var(--asa-font-display);font-size:min(clamp(2.5rem,7vw,7rem),calc(100cqi / (var(--asa-v7-text-chars,4) * var(--asa-v7-digit-advance))))}.asa-v7-statband.is-stacked dl{display:block}.asa-v7-statband.is-stacked dl>div{display:flex;justify-content:space-between}.asa-v7-statband.is-monumental dl>div:first-child{grid-column:1/-1}.asa-v7-statband.is-monumental dl>div:first-child dd{font-size:min(clamp(5rem,15vw,15rem),calc(100cqi / (var(--asa-v7-text-chars,4) * var(--asa-v7-digit-advance))))}
.asa-v7-datafigure{padding-block:var(--asa-register-section-space,var(--asa-space-xl));margin-block:0}.asa-v7-datafigure-header{display:grid;grid-template-columns:minmax(5rem,2fr) minmax(0,7fr) minmax(12rem,3fr);gap:var(--asa-space-md);align-items:end;padding-bottom:var(--asa-space-md);border-bottom:2px solid currentColor}.asa-v7-datafigure-header h2,.asa-v7-datafigure-header p{margin:0}.asa-v7-datafigure-unit{font:700 .7rem/1.2 var(--asa-font-mono);letter-spacing:.08em;text-transform:uppercase}.asa-v7-datafigure-summary{max-width:34rem;color:var(--asa-color-muted)}.asa-v7-datafigure-plot{display:grid;grid-template-columns:repeat(auto-fit,minmax(6rem,1fr));gap:var(--asa-space-sm);align-items:end;min-height:20rem;margin:0;padding:var(--asa-space-lg) 0 0;list-style:none}.asa-v7-datafigure-plot li{display:grid;grid-template-rows:auto minmax(2rem,var(--asa-data-value)) auto auto;align-self:stretch;min-width:0}.asa-v7-datafigure-label{font:700 .68rem/1.2 var(--asa-font-mono);text-transform:uppercase}.asa-v7-datafigure-bar{align-self:end;width:100%;height:var(--asa-data-value);min-height:.25rem;background:var(--asa-color-accent)}.asa-v7-datafigure-plot strong{padding-top:var(--asa-space-xs);font:800 1rem/1.1 var(--asa-font-mono);font-variant-numeric:tabular-nums}.asa-v7-datafigure-annotation{margin-top:var(--asa-space-xs);padding-inline-start:var(--asa-space-xs);border-inline-start:2px solid var(--asa-color-accent);font-size:.78rem;overflow-wrap:break-word;word-break:normal}.asa-v7-datafigure figcaption{display:grid;grid-template-columns:1fr 2fr;gap:var(--asa-space-md);padding-top:var(--asa-space-sm);border-top:1px solid currentColor;color:var(--asa-color-muted);font:.68rem/1.4 var(--asa-font-mono)}.asa-v7-datafigure.is-small-multiples .asa-v7-datafigure-plot{grid-template-columns:repeat(2,minmax(0,1fr));min-height:0}.asa-v7-datafigure.is-small-multiples .asa-v7-datafigure-plot li{grid-template-columns:5rem minmax(0,1fr) auto;grid-template-rows:auto;align-items:center;gap:var(--asa-space-sm);padding-block:var(--asa-space-sm);border-bottom:1px solid currentColor}.asa-v7-datafigure.is-small-multiples .asa-v7-datafigure-bar{height:.65rem;width:var(--asa-data-value)}.asa-v7-datafigure.is-scrolly .asa-v7-datafigure-plot{grid-template-columns:1fr;min-height:0;max-width:52rem;margin-inline:auto}.asa-v7-datafigure.is-scrolly .asa-v7-datafigure-plot li{grid-template-areas:"label bar value" ". annotation annotation";grid-template-columns:4.5rem minmax(0,1fr) auto;grid-template-rows:auto auto;align-items:center;gap:var(--asa-space-sm) var(--asa-space-md);min-height:8rem;border-bottom:1px solid currentColor}.asa-v7-datafigure.is-scrolly .asa-v7-datafigure-label{grid-area:label}.asa-v7-datafigure.is-scrolly .asa-v7-datafigure-bar{grid-area:bar;height:.5rem;width:var(--asa-data-value)}.asa-v7-datafigure.is-scrolly .asa-v7-datafigure-plot strong{grid-area:value}.asa-v7-datafigure.is-scrolly .asa-v7-datafigure-annotation{grid-area:annotation;justify-self:start;max-width:22rem;margin-top:0}.asa-v7-datafigure.is-annual-report .asa-v7-datafigure-plot{min-height:14rem}.asa-v7-datafigure.is-annual-report .asa-v7-datafigure-bar{background:color-mix(in srgb,var(--asa-color-accent) 74%,var(--asa-color-fg))}
[data-asa-undecided-link]{cursor:default;text-decoration:none}
.asa-v7-visually-hidden{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important}.asa-v7-scenefield{position:relative;display:grid;grid-template-columns:minmax(0,8fr) minmax(18rem,4fr);min-height:38rem;margin-block:0;padding:0;overflow:hidden;background:var(--asa-color-surface);color:var(--asa-color-fg);isolation:isolate}.asa-v7-scene-visual{position:relative;min-height:38rem;overflow:hidden;background:var(--asa-color-bg)}.asa-v7-scene-canvas,.asa-v7-scene-fallback{position:absolute;inset:0;width:100%;height:100%}.asa-v7-scene-canvas{z-index:2;display:block;object-fit:cover;opacity:0;transition:opacity var(--asa-duration-base)}.asa-v7-scenefield[data-asa-scene-ready=true] .asa-v7-scene-canvas{opacity:1}.asa-v7-scenefield[data-asa-scene-ready=true] .asa-v7-scene-fallback{opacity:.12}.asa-v7-scene-fallback{z-index:1;background:linear-gradient(180deg,#03040a 0 58%,#0b1730 100%);transition:opacity var(--asa-duration-base);transform:translate(var(--asa-scene-shift-x,0%),var(--asa-scene-shift-y,0%)) scale(var(--asa-scene-scale,1))}.asa-v7-scene-layer{position:absolute;display:block;border:1px solid var(--asa-color-accent)}.asa-v7-scene-layer-a{inset:14% 20% 38% 16%;transform:perspective(28rem) rotateX(58deg) rotateZ(-8deg)}.asa-v7-scene-layer-b{inset:32% 12% 12% 48%;border-width:2px;transform:perspective(24rem) rotateY(-46deg)}.asa-v7-scene-layer-c{inset:8% 62% 62% 8%;background:color-mix(in srgb,var(--asa-color-accent) 35%,transparent);box-shadow:0 0 4rem color-mix(in srgb,var(--asa-color-accent) 45%,transparent)}.asa-v7-scene-caption{position:relative;z-index:3;display:flex;flex-direction:column;padding:var(--asa-space-lg);border-inline-start:1px solid currentColor;background:var(--asa-color-surface)}.asa-v7-scene-kicker{margin:0 0 auto;font:800 .68rem/1 var(--asa-font-mono);letter-spacing:.12em;text-transform:uppercase}.asa-v7-scene-caption h2{margin:var(--asa-space-xl) 0 var(--asa-space-sm);font:700 clamp(2.2rem,4vw,5rem)/.9 var(--asa-font-display)}.asa-v7-scene-description{max-width:34rem;color:var(--asa-color-muted)}.asa-v7-scene-chapters{margin:var(--asa-space-lg) 0;padding:0;list-style:none;border-top:1px solid currentColor}.asa-v7-scene-chapters li{display:grid;grid-template-columns:minmax(2.5rem,auto) minmax(0,1fr);gap:var(--asa-space-sm);padding-block:var(--asa-space-sm);border-bottom:1px solid currentColor}.asa-v7-scene-chapters li:not(:has(span)){grid-template-columns:minmax(0,1fr)}
/* minmax(2.5rem,auto), not a fixed 2.5rem: the seed labels chapters "01"/"02" and the track was
   sized for digits, but round 10's author labeled them "Material" / "Direct" — words whose ink
   overflowed a fixed track into the title column. Numeric labels keep the 2.5rem rhythm; word
   labels take the width they need and the title column absorbs the difference. */.asa-v7-scene-chapters span,.asa-v7-scene-controls{font:700 .7rem/1.35 var(--asa-font-mono)}.asa-v7-scene-controls small{display:block;margin-top:var(--asa-space-sm);color:var(--asa-color-muted)}
.asa-v7-scenefield[data-asa-scene-variant=depth-planes] .asa-v7-scene-canvas{transform:perspective(60rem) rotateX(var(--asa-scene-tilt-y,0deg)) rotateY(var(--asa-scene-tilt-x,0deg));transition:transform var(--asa-duration-base);will-change:transform}
@media(prefers-reduced-motion:reduce){.asa-v7-scenefield .asa-v7-scene-canvas{transform:none!important;transition:none!important}}
.asa-v7-gallery-items{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--asa-space-md)}.asa-v7-gallery.is-strip .asa-v7-gallery-items{display:flex;overflow-x:auto;scroll-snap-type:x proximity}.asa-v7-gallery.is-strip .asa-v7-mediasection{min-width:min(75vw,44rem);scroll-snap-align:start}
/* A strip has to earn its scroll. Round 8's board read a two-panel strip at 1440px as a broken page:
   the cut panel showed a 71% peek and STILL failed review, because what the edge sliced was caption
   text mid-sentence — a peek is not a sufficient affordance when the cut content is words, so the
   scroller carries an edge fade (the mask above), which reads as continuation even across text. Few
   enough items to fit stop scrolling entirely at wide: the renderer marks item count, and 2–3 panels
   become a grid. Mask correctness is by construction, not luck — Gallery requires ≥2 children, so a
   flex strip always overflows below 761px, and fit=grid removes the mask where the grid removes the
   overflow. scroll-affordance-v1 in the capture smoke enforces peek + fade for every multi-item
   horizontal scroller, so a register cannot regress this quietly. */
@media(min-width:761px){.asa-v7-gallery.is-strip[data-asa-gallery-fit=grid] .asa-v7-gallery-items{display:grid;grid-template-columns:repeat(var(--asa-v7-gallery-count,2),minmax(0,1fr));overflow-x:visible}.asa-v7-gallery.is-strip[data-asa-gallery-fit=grid] .asa-v7-mediasection{min-width:0}.asa-v7-gallery.is-strip[data-asa-gallery-fit=scroll] .asa-v7-mediasection{flex:0 0 min(34rem,42%);min-width:0}.asa-v7-gallery.is-strip[data-asa-gallery-fit=scroll] .asa-v7-gallery-items{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent)}}
@media(max-width:760px){.asa-v7-gallery.is-strip .asa-v7-gallery-items{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent)}}.asa-v7-gallery.is-collage .asa-v7-mediasection:nth-child(even){transform:translateY(var(--asa-space-xl))}
.asa-v7-ticker{position:relative;overflow:hidden;border-block:1px solid currentColor;font:800 .78rem/1 var(--asa-font-mono);text-transform:uppercase}.asa-v7-ticker-static{display:flex;flex-wrap:wrap;gap:var(--asa-space-lg);margin:0;padding:var(--asa-space-sm);list-style:none}.asa-v7-ticker-track{display:none;min-width:max-content;gap:var(--asa-space-xl);padding:var(--asa-space-sm);animation:asa-v7-ticker 24s linear infinite}.asa-v7-ticker.is-marquee .asa-v7-ticker-static{display:none}.asa-v7-ticker.is-marquee .asa-v7-ticker-track{display:flex}.asa-v7-ticker-track span::after{content:" / ";color:var(--asa-color-accent)}@keyframes asa-v7-ticker{to{transform:translateX(-50%)}}
.asa-v7-ticker.is-edition{border-block:3px double currentColor;font:600 .82rem/1 var(--asa-font-display);letter-spacing:.18em}
.asa-v7-ticker.is-edition .asa-v7-ticker-static{justify-content:center;column-gap:var(--asa-space-xl)}
.asa-v7-ticker.is-edition .asa-v7-ticker-static li:not(:first-child)::before{content:"· ";color:var(--asa-color-accent)}
.asa-v7-telemetryrail{padding-block:var(--asa-space-sm);border-block:1px solid currentColor}.asa-v7-telemetryrail h2{margin:0 0 var(--asa-space-xs);font:800 .68rem/1.2 var(--asa-font-mono);letter-spacing:.12em;text-transform:uppercase}.asa-v7-telemetryrail dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(8.5rem,1fr));gap:1px;margin:0}.asa-v7-telemetryrail dl>div{container-type:inline-size;min-width:0;padding:var(--asa-space-sm);background:var(--asa-color-bg);outline:1px solid currentColor}.asa-v7-telemetryrail dt{font:700 .65rem/1.2 var(--asa-font-mono);letter-spacing:.08em;text-transform:uppercase}.asa-v7-telemetryrail dd{display:flex;flex-wrap:wrap;min-width:0;align-items:baseline;gap:.4rem;margin:.35rem 0 0}.asa-v7-telemetryrail dd strong{min-width:0;font:800 clamp(1.2rem,3vw,2rem)/1 var(--asa-font-mono);font-size:min(clamp(1.2rem,3vw,2rem),calc(100cqi / (var(--asa-v7-word-chars,6) * var(--asa-v7-lower-advance))))}.asa-v7-telemetryrail dd span{font:700 .65rem/1 var(--asa-font-mono);text-transform:uppercase}
@media(max-width:760px){.asa-v7-mediasection.is-split{display:block}.asa-v7-gallery-items{display:block}.asa-v7-gallery.is-collage .asa-v7-mediasection:nth-child(n){transform:none}.asa-v7-datafigure-header,.asa-v7-datafigure figcaption{grid-template-columns:1fr}.asa-v7-datafigure-plot{grid-template-columns:1fr;min-height:0}.asa-v7-datafigure-plot li{grid-template-columns:4.5rem minmax(0,1fr) auto;grid-template-rows:auto;align-items:center;gap:var(--asa-space-sm);min-height:4rem}.asa-v7-datafigure-bar{height:.65rem;width:var(--asa-data-value)}.asa-v7-datafigure.is-small-multiples .asa-v7-datafigure-plot{grid-template-columns:1fr}}
.asa-v7-scene-caption h2{line-height:1.02}
.asa-v7-flowfield{position:relative;margin-block:0;padding:clamp(2rem,5vw,5rem) var(--asa-grid-gutter);overflow:hidden;background:var(--asa-color-surface);color:var(--asa-color-fg)}.asa-v7-flow-stage{max-width:70rem;margin-inline:auto;display:flow-root}.asa-v7-flow-shape{float:inline-start;width:clamp(10rem,28vw,24rem);aspect-ratio:1;margin:0 clamp(1.5rem,4vw,4rem) var(--asa-space-lg) 0;shape-outside:circle(48%);clip-path:circle(48%);background:var(--asa-color-accent);transition:clip-path var(--asa-duration-slow),transform var(--asa-duration-slow)}.asa-v7-flow-shape i{position:absolute;inset:18%;border:1px solid var(--asa-color-on-accent);border-radius:50%}.asa-v7-flow-shape i:nth-child(2){inset:32%}.asa-v7-flow-shape i:nth-child(3){inset:45%}.asa-v7-flow-kicker{margin:0 0 var(--asa-space-md);font:700 .72rem/1.2 var(--asa-font-mono);letter-spacing:.14em;text-transform:uppercase}.asa-v7-flowfield h2{margin:0 0 var(--asa-space-lg);font:700 clamp(2.6rem,7vw,7rem)/.96 var(--asa-font-display);letter-spacing:-.04em}.asa-v7-flow-copy{margin:0;font:400 clamp(1.1rem,2vw,1.55rem)/1.62 var(--asa-font-body);text-align:justify;hyphens:auto}.asa-v7-flowfield blockquote{margin:var(--asa-space-xl) 0 0;font:italic 700 clamp(1.25rem,2.5vw,2rem)/1.2 var(--asa-font-display)}.asa-v7-flow-controls{clear:both;display:flex;align-items:center;gap:var(--asa-space-md);max-width:70rem;margin:var(--asa-space-xl) auto 0;padding-top:var(--asa-space-md);border-top:1px solid currentColor;font:700 .72rem/1.4 var(--asa-font-mono)}.asa-v7-flow-controls button,.asa-v7-signal-controls button{min-height:44px;padding:.7rem 1rem;border:1px solid currentColor;border-radius:0;background:transparent;color:inherit;font:inherit;cursor:pointer}.asa-v7-flowfield[data-asa-flow-state=settled] .asa-v7-flow-shape{clip-path:polygon(15% 0,100% 10%,82% 100%,0 84%);shape-outside:polygon(15% 0,100% 10%,82% 100%,0 84%);transform:rotate(-2deg)}
.asa-v7-signalframe{position:relative;display:grid;grid-template-columns:minmax(0,7fr) minmax(16rem,3fr);gap:var(--asa-space-lg);min-height:34rem;margin-block:0;padding:clamp(2rem,5vw,5rem) var(--asa-grid-gutter);overflow:hidden;background:var(--asa-color-bg);color:var(--asa-color-fg);isolation:isolate}.asa-v7-signal-copy{position:relative;z-index:2;align-self:center}.asa-v7-signal-id{font:700 .72rem/1 var(--asa-font-mono);letter-spacing:.14em}.asa-v7-signalframe h2{max-width:10ch;margin:var(--asa-space-lg) 0;font:900 clamp(3rem,8vw,8rem)/.88 var(--asa-font-display);letter-spacing:-.06em;text-transform:uppercase;text-shadow:-3px 0 #ff0044,3px 0 #00ffaa}.asa-v7-signal-message{max-width:50ch;font-size:clamp(1.05rem,1.8vw,1.4rem)}.asa-v7-signal-fragments{position:relative;z-index:2;align-self:stretch;display:flex;flex-direction:column;justify-content:space-between;margin:0;padding:var(--asa-space-md);list-style:none;border:1px solid currentColor;font:700 .75rem/1.3 var(--asa-font-mono)}.asa-v7-signal-fragments li{padding-block:var(--asa-space-sm);border-bottom:1px solid currentColor}.asa-v7-signal-controls{position:relative;z-index:2;grid-column:1/-1;display:flex;align-items:center;gap:var(--asa-space-md);font:700 .72rem/1.4 var(--asa-font-mono)}.asa-v7-signal-ornament{position:absolute;z-index:1;inset:0;overflow:hidden;pointer-events:none}.asa-v7-signal-ornament i{position:absolute;right:-4%;left:-4%;height:8%;background:color-mix(in srgb,var(--asa-color-accent) 28%,transparent);transform:translateX(-3%)}.asa-v7-signal-ornament i:nth-child(1){top:12%}.asa-v7-signal-ornament i:nth-child(2){top:38%;height:2%;transform:translateX(5%)}.asa-v7-signal-ornament i:nth-child(3){top:62%;height:14%;transform:translateX(-6%)}.asa-v7-signal-ornament i:nth-child(4){top:88%;height:1px}.asa-v7-signalframe[data-asa-signal-state=fractured] .asa-v7-signal-ornament i:nth-child(odd){transform:translateX(7%)}
.asa-v7-dioramastage{position:relative;display:grid;grid-template-columns:minmax(0,8fr) minmax(18rem,4fr);min-height:40rem;margin-block:0;overflow:hidden;border:1px solid currentColor;background:var(--asa-color-bg);color:var(--asa-color-fg);isolation:isolate}.asa-v7-diorama-glass{position:relative;min-height:40rem;overflow:hidden;background:linear-gradient(180deg,color-mix(in srgb,var(--asa-color-accent) 12%,var(--asa-color-bg)),var(--asa-color-bg));perspective:60rem}.asa-v7-diorama-glass::after{content:"";position:absolute;inset:0;border:clamp(.4rem,1vw,1rem) solid color-mix(in srgb,var(--asa-color-fg) 28%,transparent);box-shadow:inset 0 0 4rem color-mix(in srgb,var(--asa-color-accent) 22%,transparent);pointer-events:none}.asa-v7-diorama-caustic{position:absolute;inset:-20%;background:repeating-radial-gradient(ellipse at 40% 10%,transparent 0 7%,color-mix(in srgb,var(--asa-color-accent) 16%,transparent) 8% 9%,transparent 10% 18%);transform:rotate(-8deg);transition:transform var(--asa-duration-slow)}.asa-v7-diorama-plane{position:absolute;display:block;border-top:1px solid color-mix(in srgb,var(--asa-color-accent) 60%,transparent);transform-origin:50% 100%;transition:transform var(--asa-duration-slow)}.asa-v7-diorama-plane-1{inset:58% -8% -18%;background:color-mix(in srgb,var(--asa-color-accent) 42%,var(--asa-color-bg));clip-path:polygon(0 38%,18% 8%,35% 35%,58% 4%,72% 32%,100% 9%,100% 100%,0 100%)}.asa-v7-diorama-plane-2{inset:38% -5% 8%;background:color-mix(in srgb,var(--asa-color-accent) 24%,transparent);clip-path:polygon(0 48%,22% 18%,45% 52%,64% 14%,100% 44%,100% 100%,0 100%)}.asa-v7-diorama-plane-3{inset:18% 0 28%;background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--asa-color-accent) 12%,transparent));clip-path:polygon(0 62%,25% 40%,48% 66%,77% 31%,100% 58%,100% 100%,0 100%)}.asa-v7-diorama-plane-4{inset:8% 8% 45%;border:1px solid color-mix(in srgb,var(--asa-color-accent) 38%,transparent);border-radius:50%}.asa-v7-diorama-inhabitant{position:absolute;z-index:5;top:38%;left:48%;width:clamp(4rem,9vw,9rem);aspect-ratio:1.7;border-radius:58% 42% 50% 50%;background:var(--asa-color-accent);box-shadow:0 0 3rem color-mix(in srgb,var(--asa-color-accent) 70%,transparent);transition:transform var(--asa-duration-slow)}.asa-v7-diorama-inhabitant::after{content:"";position:absolute;left:-32%;top:22%;width:45%;height:55%;background:inherit;clip-path:polygon(100% 50%,0 0,0 100%)}.asa-v7-dioramastage[data-asa-diorama-state=startled] .asa-v7-diorama-inhabitant{transform:translate3d(32%,-10%,0) rotate(-4deg)}.asa-v7-dioramastage[data-asa-diorama-state=startled] .asa-v7-diorama-caustic{transform:translateX(4%) rotate(-5deg)}.asa-v7-diorama-caption{z-index:6;display:flex;flex-direction:column;padding:clamp(1.5rem,4vw,4rem);border-inline-start:1px solid currentColor;background:var(--asa-color-surface)}.asa-v7-diorama-id,.asa-v7-instrument-id{margin:0 0 auto;font:800 .7rem/1 var(--asa-font-mono);letter-spacing:.14em;text-transform:uppercase}.asa-v7-diorama-caption h2,.asa-v7-instrument-header h2{margin:var(--asa-space-xl) 0 var(--asa-space-sm);font:700 clamp(2.4rem,5vw,5.6rem)/.92 var(--asa-font-display);letter-spacing:-.04em}.asa-v7-diorama-description{max-width:38ch;color:var(--asa-color-muted)}.asa-v7-diorama-specimen{display:flex;flex-direction:column;gap:.25rem;margin:var(--asa-space-lg) 0;padding-block:var(--asa-space-sm);border-block:1px solid currentColor}.asa-v7-diorama-specimen em{font-family:var(--asa-font-body);color:var(--asa-color-muted)}.asa-v7-diorama-depths{display:grid;gap:.35rem;margin:0 0 var(--asa-space-lg);padding:0;list-style-position:inside;font:700 .7rem/1.3 var(--asa-font-mono);text-transform:uppercase}.asa-v7-diorama-controls,.asa-v7-instrument-controls{display:flex;flex-wrap:wrap;align-items:center;gap:var(--asa-space-sm);font:700 .7rem/1.3 var(--asa-font-mono)}.asa-v7-diorama-controls button,.asa-v7-instrument-controls button{min-height:44px;padding:.75rem 1rem;border:1px solid currentColor;border-radius:0;background:var(--asa-color-accent);color:var(--asa-color-on-accent);font:inherit;cursor:pointer}
.asa-v7-instrumentpanel{position:relative;display:grid;grid-template-columns:minmax(16rem,3fr) minmax(0,7fr);gap:var(--asa-space-lg);padding:clamp(1.5rem,4vw,4rem);overflow:hidden;border:clamp(.35rem,.8vw,.75rem) double currentColor;background:var(--asa-color-surface);color:var(--asa-color-fg);isolation:isolate}.asa-v7-instrumentpanel::before{content:"";position:absolute;z-index:-1;inset:.6rem;border:1px solid color-mix(in srgb,var(--asa-color-fg) 35%,transparent);background:repeating-linear-gradient(135deg,transparent 0 18px,color-mix(in srgb,var(--asa-color-accent) 7%,transparent) 18px 19px)}.asa-v7-instrument-header{align-self:center}.asa-v7-instrument-header h2{margin-top:var(--asa-space-lg)}.asa-v7-instrument-header>p:last-child{max-width:38ch;color:var(--asa-color-muted)}.asa-v7-instrument-gauges{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--asa-space-md);margin:0}.asa-v7-instrument-gauge{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:var(--asa-space-sm);min-width:0;padding:var(--asa-space-md);border:2px solid currentColor;border-radius:50% 50% 12% 12%/28% 28% 8% 8%;background:var(--asa-color-bg);box-shadow:inset 0 0 0 .35rem color-mix(in srgb,var(--asa-color-accent) 15%,transparent)}.asa-v7-instrument-gauge dt{grid-column:1/-1;font:800 .7rem/1.2 var(--asa-font-mono);letter-spacing:.08em;text-transform:uppercase}.asa-v7-instrument-gauge dd{grid-column:1/-1;display:grid;grid-template-columns:minmax(7rem,1fr) auto auto;align-items:end;gap:.4rem;margin:0}.asa-v7-instrument-gauge dd>strong{font:800 clamp(1.5rem,3vw,3rem)/.9 var(--asa-font-display)}.asa-v7-instrument-dial{position:relative;display:block;grid-row:1;grid-column:1/-1;min-height:7rem;border:1px solid currentColor;border-radius:8rem 8rem 0 0;background:repeating-conic-gradient(from 225deg,color-mix(in srgb,var(--asa-color-fg) 42%,transparent) 0 1deg,transparent 1deg 12deg);overflow:hidden}.asa-v7-instrument-dial::after{content:"";position:absolute;bottom:-.3rem;left:50%;width:1rem;aspect-ratio:1;border-radius:50%;background:var(--asa-color-accent);transform:translateX(-50%)}.asa-v7-instrument-dial i{position:absolute;bottom:.15rem;left:50%;width:42%;height:2px;background:var(--asa-color-accent);transform-origin:left center;transform:rotate(calc(-135deg + (var(--asa-gauge-position) * 2.7deg)));transition:transform var(--asa-duration-slow)}.asa-v7-instrumentpanel[data-asa-instrument-state=engaged] .asa-v7-instrument-dial i{transform:rotate(calc(-125deg + (var(--asa-gauge-position) * 2.7deg)))}.asa-v7-instrument-mechanism{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:1px;margin:0;list-style-position:inside;font:800 .7rem/1.3 var(--asa-font-mono);text-transform:uppercase}.asa-v7-instrument-mechanism li{padding:var(--asa-space-sm);background:var(--asa-color-bg);box-shadow:0 0 0 1px currentColor}.asa-v7-instrument-controls{grid-column:1/-1;padding-top:var(--asa-space-sm);border-top:1px solid currentColor}
@media(max-width:760px){.asa-v7-flow-shape{float:none;width:min(72vw,20rem);margin:0 auto var(--asa-space-xl);shape-outside:none}.asa-v7-flow-copy{text-align:start;hyphens:none}.asa-v7-flow-controls,.asa-v7-signal-controls{align-items:flex-start;flex-direction:column}.asa-v7-signalframe{display:block;min-height:0}.asa-v7-signalframe h2{max-width:100%;font-size:clamp(2.8rem,15vw,5rem)}.asa-v7-signal-fragments{margin-top:var(--asa-space-xl);gap:var(--asa-space-sm)}.asa-v7-signal-controls{margin-top:var(--asa-space-lg)}.asa-v7-dioramastage{display:block;min-height:0}.asa-v7-diorama-glass{min-height:27rem}.asa-v7-diorama-caption{border-inline-start:0;border-top:1px solid currentColor}.asa-v7-diorama-caption h2,.asa-v7-instrument-header h2{font-size:clamp(2.2rem,12vw,4rem)}.asa-v7-instrumentpanel{display:block}.asa-v7-instrument-gauges{grid-template-columns:1fr;margin-top:var(--asa-space-lg)}.asa-v7-instrument-mechanism,.asa-v7-instrument-controls{margin-top:var(--asa-space-lg)}}
@media(prefers-reduced-motion:reduce){.asa-v7-diorama-caustic,.asa-v7-diorama-plane,.asa-v7-diorama-inhabitant,.asa-v7-instrument-dial i{transition:none!important}.asa-v7-dioramastage[data-asa-diorama-state=startled] .asa-v7-diorama-inhabitant{transform:none}.asa-v7-instrumentpanel[data-asa-instrument-state=engaged] .asa-v7-instrument-dial i{transform:rotate(calc(-135deg + (var(--asa-gauge-position) * 2.7deg)))}}
/* Register projection: composition first, axes second. */
.asa-v7-page[data-asa-density=airy]{--asa-register-section-space:clamp(5rem,10vw,11rem)}.asa-v7-page[data-asa-density=balanced]{--asa-register-section-space:clamp(3rem,7vw,7rem)}.asa-v7-page[data-asa-density=dense]{--asa-register-section-space:clamp(1rem,3vw,3rem)}
/* .78 leading is poster-tight and safe for ONE line only: at extreme sizes even short copy wraps
   ("A tea house." at 11vw needs 82vw of measure), and two .78 lines ink over each other by a third
   of the box. 1.04 is the tightest leading whose wrapped lines clear the ink for the tallest of
   these display faces (collage-motion's box runs 1.26em). */
.asa-v7-page[data-asa-type-contrast=extreme] h1{font-size:min(clamp(4rem,11vw,12rem),var(--asa-v7-word-cap,99rem));line-height:1.04}.asa-v7-page[data-asa-type-contrast=restrained] h1{font-size:clamp(3rem,6vw,6rem);line-height:.94}
.asa-v7-page[data-asa-asymmetry=pronounced]>.asa-v7-component:nth-child(even){transform:translateX(clamp(-1rem,-2vw,-3rem))}.asa-v7-page[data-asa-asymmetry=controlled]>.asa-v7-component:nth-child(3n){margin-inline-start:clamp(1rem,5vw,6rem)}
.asa-v7-page[data-asa-archetype=swiss-modernist]{--asa-color-accent:#d50000}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-navbar{border-bottom:0}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero{display:block;max-width:82rem;padding-inline-start:25%}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero::before{left:calc(25% - .5rem);width:.5rem}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-metric,.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero-media{display:none}
.asa-v7-page[data-asa-register=zurich-constructive]{background-image:radial-gradient(circle at 82% 14%,transparent 0 8rem,var(--asa-color-accent) 8rem 8.8rem,transparent 8.8rem)}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero{grid-template-columns:7fr 5fr;min-height:76vh}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-feature-list{transform:rotate(-1deg);--asa-element-overlap-policy:allow}
.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-component{padding-block:var(--asa-space-md);border-bottom:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero{grid-template-columns:8fr 4fr}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list li{grid-template-columns:4rem 4fr 7fr;min-height:5rem}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero{grid-template-columns:repeat(12,1fr)}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy{grid-column:1/10}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric,.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-media{grid-column:10/-1}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-link:hover{color:var(--asa-color-accent)}
.asa-v7-page[data-asa-register=terminal]{font-family:var(--asa-font-mono);background:#050805;color:#8cff55}.asa-v7-page[data-asa-register=terminal] .asa-v7-component{border-color:currentColor}.asa-v7-page[data-asa-register=terminal] .asa-v7-hero{grid-template-columns:1fr}.asa-v7-page[data-asa-register=terminal] .asa-v7-hero h1{font-family:var(--asa-font-mono);font-size:min(clamp(2.5rem,7vw,7rem),var(--asa-v7-word-cap,99rem))}
.asa-v7-page[data-asa-register=newsprint]{background:#f4f0e6;color:#17130f}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy,.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-sections{columns:2;column-gap:var(--asa-space-lg)}.asa-v7-page[data-asa-register=newsprint] h1,.asa-v7-page[data-asa-register=newsprint] h2,.asa-v7-page[data-asa-register=newsprint] h3{font-family:Georgia,serif}
.asa-v7-page[data-asa-register=net-art]{font-family:"Times New Roman",serif}.asa-v7-page[data-asa-register=net-art] .asa-v7-link{color:#00e;text-decoration:underline}.asa-v7-page[data-asa-register=net-art] .asa-v7-hero{display:block}.asa-v7-page[data-asa-register=net-art]>.asa-v7-component:nth-child(odd){margin-inline:0 12%}.asa-v7-page[data-asa-register=net-art]>.asa-v7-component:nth-child(even){margin-inline:14% 0}
.asa-v7-page[data-asa-register=swiss-gone-feral]{background-image:linear-gradient(90deg,color-mix(in srgb,var(--asa-color-fg) 18%,transparent) 1px,transparent 1px);background-size:8.333% 100%}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-hero{grid-template-columns:minmax(0,2fr) minmax(14rem,1fr)}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-hero h1{font-size:min(clamp(4rem,8vw,9rem),var(--asa-v7-word-cap,99rem));overflow-wrap:normal;word-break:normal}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-metric{min-width:0}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-metric strong{display:block;min-width:0;max-width:100%;font-size:clamp(3rem,6vw,5.5rem);line-height:.82;letter-spacing:-.08em;white-space:nowrap}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-metric span{min-width:0;overflow-wrap:anywhere}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-feature-list li:nth-child(even){transform:translateX(8%)}
.asa-v7-page[data-asa-register=gatsby-maximal]{background-image:repeating-conic-gradient(from 0deg at 50% 12rem,color-mix(in srgb,var(--asa-color-accent) 22%,transparent) 0 .5deg,transparent .5deg 8deg)}.asa-v7-page[data-asa-register=gatsby-maximal]>.asa-v7-component{border-inline:3px double var(--asa-color-accent)}
.asa-v7-page[data-asa-register=streamline-moderne]>.asa-v7-component{border-block:1px solid var(--asa-color-accent)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero{display:flex;align-items:center;min-height:55vh}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero-copy{flex:1}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-feature-list{display:flex;overflow-x:auto;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent)}
.asa-v7-page[data-asa-register=engraved-stationery]{background:#f6edd8;color:#241b12}.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-component{max-width:58rem;margin-inline:auto;text-align:center}.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero{display:block}.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-feature-list{display:block}
.asa-v7-page[data-asa-register=metropolis-noir]{background:linear-gradient(90deg,#080807,#191610 50%,#080807);color:#f4e7c2}.asa-v7-page[data-asa-register=metropolis-noir]>.asa-v7-component{max-width:72rem;margin-inline:auto;border-inline:1px solid var(--asa-color-accent)}.asa-v7-page[data-asa-register=metropolis-noir]>.asa-v7-component:nth-child(2){max-width:88rem}.asa-v7-page[data-asa-register=metropolis-noir]>.asa-v7-component:nth-child(3){max-width:64rem}
@media(max-width:760px){.asa-v7-page[data-asa-asymmetry]>.asa-v7-component:nth-child(n){margin-inline:0;transform:none}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy,.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-sections{columns:1}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-feature-list{display:block;-webkit-mask-image:none;mask-image:none}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero{padding-inline-start:var(--asa-space-md)}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-hero{grid-template-columns:1fr}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-hero h1{font-size:min(clamp(2.2rem,10vw,3rem),var(--asa-v7-word-cap,99rem))}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-metric{grid-template-columns:minmax(11rem,1.25fr) minmax(0,1fr);width:auto;min-height:0;margin:var(--asa-space-xs) var(--asa-space-sm) var(--asa-space-sm)}.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-metric strong{font-size:clamp(3rem,13vw,3.75rem)}}
/* V7 human-canary safety layer: semantics stay readable before register expression is applied. */
.asa-v7-page{overflow-wrap:normal;word-break:normal}.asa-v7-hero-copy{position:relative;z-index:1}.asa-v7-hero h1,.asa-v7-editorialmasthead h1,.asa-v7-featuregrid h2,.asa-v7-cta h2{overflow-wrap:break-word;word-break:normal;line-height:1.04}.asa-v7-nav-links li{flex:none;white-space:nowrap}.asa-v7-nav-links a,.asa-v7-nav-links span,.asa-v7-editorial-folio>*{overflow-wrap:normal;word-break:normal}.asa-v7-editorial-folio>*{white-space:nowrap}.asa-v7-editorialmasthead h1{max-width:max(14ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));font-size:min(clamp(3.5rem,9vw,8rem),var(--asa-v7-word-cap,99rem));line-height:1.04;letter-spacing:-.045em}.asa-v7-ticker li,.asa-v7-ticker span{overflow-wrap:normal;word-break:normal}
.asa-v7-metric strong{display:block;min-width:0;max-width:100%;overflow-wrap:break-word;word-break:normal}.asa-v7-metric strong[data-asa-copy-size=medium]{font-size:clamp(2.25rem,6vw,5rem);line-height:.9}.asa-v7-metric strong[data-asa-copy-size=long]{font-size:clamp(1.5rem,4.5vw,3.5rem);line-height:.95}
/* Container-fit cap for metric values — the same round-8 disease as display headings, in its fifth
   component: every metric clamp is viewport-sized, but at medium the metric sits in a register-owned
   hero column (~174px in dimensional-chrome), and a "short"-classified value like "10 years" at 10vw
   fragments "years" mid-word. Container queries are unusable here — the metric is a grid item in
   pure-fr hero tracks, which container-type collapses — so the cap assumes the smallest column share
   a register hero gives its metric — the metric-measure variable, set from the narrowest observed
   CONTENT box (126px at 768, dimensional-chrome poster with offset-start: 16.4vw), because the box
   the type must fit is inside the metric's own padding — and holds the value's longest token to one
   line. Scoped to min-width:761px: below that, metrics restack to full
   width and the max-width:760px rules own their sizing. Register-scoped metric overrides (e.g.
   swiss-gone-feral's nowrap treatment) still win the cascade on purpose — they were tuned whole. */
@media(min-width:761px){.asa-v7-metric strong{--asa-v7-metric-cap:calc(var(--asa-v7-metric-measure) / (var(--asa-v7-text-chars,3) * var(--asa-v7-lower-advance)));font-size:min(clamp(4rem,10vw,9rem),var(--asa-v7-metric-cap));line-height:var(--asa-v7-metric-leading,.8)}.asa-v7-metric strong[data-asa-copy-size=medium]{font-size:min(clamp(2.25rem,6vw,5rem),var(--asa-v7-metric-cap));line-height:var(--asa-v7-metric-leading,.9)}.asa-v7-metric strong[data-asa-copy-size=long]{font-size:min(clamp(1.5rem,4.5vw,3.5rem),var(--asa-v7-metric-cap));line-height:var(--asa-v7-metric-leading,.95)}}
.asa-v7-page .asa-v7-hero h1[data-asa-copy-size=medium],.asa-v7-page .asa-v7-editorialmasthead h1[data-asa-copy-size=medium]{font-size:min(clamp(3rem,7vw,7rem),var(--asa-v7-word-cap,99rem));line-height:1.06}.asa-v7-page .asa-v7-hero h1[data-asa-copy-size=long],.asa-v7-page .asa-v7-editorialmasthead h1[data-asa-copy-size=long]{font-size:min(clamp(2.6rem,6vw,5.75rem),var(--asa-v7-word-cap,99rem));line-height:1.08}
.asa-v7-page[data-asa-asymmetry=pronounced]>.asa-v7-component:nth-child(even){transform:none;padding-inline-start:calc(var(--asa-grid-gutter) + clamp(.5rem,2vw,2rem))}.asa-v7-page[data-asa-asymmetry=controlled]>.asa-v7-component:nth-child(3n){margin-inline-start:auto;padding-inline-start:calc(var(--asa-grid-gutter) + clamp(.25rem,1vw,1rem))}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero::before{left:var(--asa-grid-gutter);z-index:0}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{grid-column:2/10;padding-inline-start:var(--asa-space-sm)}
.asa-v7-page[data-asa-register=terminal]{--asa-color-bg:#050805;--asa-color-fg:#c7ff9f;--asa-color-accent:#ff38a8;--asa-color-muted:#91bd85;--asa-color-surface:#0d190e;--asa-color-on-accent:#050805;background:var(--asa-color-bg);color:var(--asa-color-fg)}
.asa-v7-page[data-asa-register=terminal] .asa-v7-editorialmasthead h1{font-family:var(--asa-font-mono);font-weight:800;letter-spacing:-.04em}
.asa-v7-page[data-asa-register=newsprint]{--asa-color-bg:#f4f0e6;--asa-color-fg:#17130f;--asa-color-accent:#cf250f;--asa-color-muted:#625b50;--asa-color-surface:#fffaf0;--asa-color-on-accent:#fff;background:var(--asa-color-bg);color:var(--asa-color-fg)}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy{columns:auto}.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-sections{columns:2;column-gap:var(--asa-space-lg)}
.asa-v7-page[data-asa-register=net-art]{--asa-color-bg:#fff200;--asa-color-fg:#151083;--asa-color-accent:#e6008d;--asa-color-muted:#3730a0;--asa-color-surface:#b9ff28;--asa-color-on-accent:#080513;background:var(--asa-color-bg);color:var(--asa-color-fg)}
.asa-v7-page[data-asa-register=swiss-gone-feral]{--asa-color-bg:#fff200;--asa-color-fg:#171087;--asa-color-accent:#e6008d;--asa-color-muted:#3730a0;--asa-color-surface:#b9ff28;--asa-color-on-accent:#080513;background-color:var(--asa-color-bg);color:var(--asa-color-fg)}
.asa-v7-page[data-asa-register=engraved-stationery]{--asa-color-bg:#f6edd8;--asa-color-fg:#241b12;--asa-color-accent:#8a6118;--asa-color-muted:#6d5a3e;--asa-color-surface:#fff9eb;--asa-color-on-accent:#fff;background:var(--asa-color-bg);color:var(--asa-color-fg)}.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero-copy{background:var(--asa-color-bg);color:var(--asa-color-fg)}
.asa-v7-page[data-asa-register=gatsby-maximal],.asa-v7-page[data-asa-register=streamline-moderne],.asa-v7-page[data-asa-register=metropolis-noir]{--asa-color-bg:#0b0a08;--asa-color-fg:#f7e8c0;--asa-color-accent:#c79b42;--asa-color-muted:#c1ad83;--asa-color-surface:#17130d;--asa-color-on-accent:#090806;background-color:var(--asa-color-bg);color:var(--asa-color-fg)}
@media(max-width:980px){.asa-v7-navbar,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-navbar,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-navbar{display:flex;flex-wrap:wrap;gap:var(--asa-space-sm)}.asa-v7-navbar>.asa-v7-brand{flex:1 1 12rem;width:auto}.asa-v7-navbar>.asa-v7-nav-links{order:3;display:flex;flex:1 0 100%;width:100%;justify-content:flex-start;gap:var(--asa-space-md);overflow-x:auto}.asa-v7-navbar>.asa-v7-button{margin-inline-start:auto}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero::before{left:var(--asa-grid-gutter)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{padding-inline-start:var(--asa-space-lg)}.asa-v7-page[data-asa-register=zurich-constructive]{background-image:radial-gradient(circle at calc(100% - 2.5rem) 8rem,transparent 0 3.75rem,var(--asa-color-accent) 3.75rem 4.2rem,transparent 4.2rem)}}
@media(max-width:760px){.asa-v7-editorialmasthead h1{font-size:min(clamp(2.5rem,13vw,4.5rem),var(--asa-v7-word-cap,99rem));line-height:.98}.asa-v7-page[data-asa-archetype=brutalist-maximalist] .asa-v7-editorialmasthead h1{font-size:min(clamp(2.7rem,13vw,4.75rem),var(--asa-v7-word-cap,99rem));line-height:.94;letter-spacing:-.045em}.asa-v7-page .asa-v7-hero h1[data-asa-copy-size=medium],.asa-v7-page .asa-v7-editorialmasthead h1[data-asa-copy-size=medium]{font-size:min(clamp(2.25rem,11vw,3rem),var(--asa-v7-word-cap,99rem));line-height:1.08}.asa-v7-page .asa-v7-hero h1[data-asa-copy-size=long],.asa-v7-page .asa-v7-editorialmasthead h1[data-asa-copy-size=long]{font-size:min(clamp(2rem,9.5vw,2.65rem),var(--asa-v7-word-cap,99rem));line-height:1.08}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero::before{left:var(--asa-grid-gutter)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{padding-inline-start:var(--asa-space-lg)}.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-sections{columns:1}.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero-copy{clip-path:none}}
/* V2 human-canary repair: register identity owns composition, not just surface tokens. */
.asa-v7-register-ornament{display:none;position:absolute;pointer-events:none;z-index:0}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero{display:grid;grid-template-columns:3fr 9fr;min-height:58vh;padding-block:clamp(2.5rem,7vw,7rem);padding-inline-start:var(--asa-grid-gutter)}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero-copy{grid-column:2;padding-inline-start:var(--asa-space-md)}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero::before{left:25%;width:.55rem}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid,.asa-v7-page[data-asa-register=basel-severe] .asa-v7-storyindex{display:grid;grid-template-columns:3fr 9fr;column-gap:var(--asa-space-lg)}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid>h2,.asa-v7-page[data-asa-register=basel-severe] .asa-v7-story-index-intro{grid-column:1}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-feature-list,.asa-v7-page[data-asa-register=basel-severe] .asa-v7-story-list{grid-column:2;margin-top:0}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-editorialmasthead{min-height:58vh;align-content:end}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-editorialmasthead h1{grid-column:4/-1}
.asa-v7-page[data-asa-register=zurich-constructive]{background-image:none}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero{grid-template-columns:7fr 5fr;min-height:62vh}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero-copy{grid-column:1/8;padding-inline-start:0}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero::before{left:auto;right:calc(12% - .4rem);width:.55rem}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-mediasection{grid-template-columns:7fr 5fr;align-items:stretch}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-media-frame{grid-row:1/4;min-height:clamp(25rem,55vw,46rem);background:radial-gradient(circle at 58% 44%,transparent 0 18%,var(--asa-color-accent) 18% 21%,transparent 21% 31%,var(--asa-color-fg) 31% 32%,transparent 32%),linear-gradient(32deg,transparent 0 48%,var(--asa-color-accent) 48% 52%,transparent 52%)}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-media-placeholder{background:conic-gradient(from 90deg at 58% 44%,transparent 0 12%,color-mix(in srgb,var(--asa-color-accent) 28%,transparent) 12% 25%,transparent 25% 100%)}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-editorialmasthead{min-height:58vh}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-editorialmasthead h1{grid-column:1/9}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-editorial-deck{grid-column:9/-1}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorialmasthead{min-height:48vh;padding-block:var(--asa-space-xl)}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero-copy{grid-column:1/9;padding-inline-start:0}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorialmasthead h1{grid-column:1/9;font-size:min(clamp(3rem,7vw,7rem),var(--asa-v7-word-cap,99rem))}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorial-deck{grid-column:9/-1}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-story-index-intro{grid-template-columns:3fr 9fr;align-items:start}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-story-list{grid-template-columns:repeat(3,minmax(0,1fr));font-size:.9rem}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger{font-size:.82rem;text-transform:none}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger h2{font:700 .76rem/1 var(--asa-font-mono);letter-spacing:.08em;text-transform:uppercase}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero{min-height:68vh;background:var(--asa-color-surface);border-top:.65rem solid var(--asa-color-accent)}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy{grid-column:1/9;padding:var(--asa-space-lg)}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric{grid-column:10/-1;align-self:center;border:1px solid var(--asa-color-fg);background:var(--asa-color-bg)}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--asa-space-sm);border:0}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li{display:block;padding:var(--asa-space-lg);border:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead{min-height:64vh;background:linear-gradient(90deg,var(--asa-color-surface) 0 67%,transparent 67%)}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead h1{grid-column:1/10}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorial-deck{grid-column:8/-1;padding:var(--asa-space-md);background:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=net-art]{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));font-family:"Times New Roman",serif;background:var(--asa-color-bg);isolation:isolate}.asa-v7-page[data-asa-register=net-art]>.asa-v7-component{grid-column:1/-1;width:100%;max-width:none;margin:0;padding-inline:clamp(.75rem,2vw,2rem);transform:none}.asa-v7-page[data-asa-register=net-art]>.asa-v7-navbar{grid-row:1}.asa-v7-page[data-asa-register=net-art]>.asa-v7-ticker{grid-row:2}.asa-v7-page[data-asa-register=net-art]>.asa-v7-hero,.asa-v7-page[data-asa-register=net-art]>.asa-v7-editorialmasthead{grid-column:1/9;grid-row:3;align-self:stretch;min-height:44rem;border:3px ridge currentColor}.asa-v7-page[data-asa-register=net-art]>.asa-v7-gallery{grid-column:9/-1;grid-row:3;padding-block:var(--asa-space-sm);border:3px ridge currentColor;border-inline-start:0}.asa-v7-page[data-asa-register=net-art]>.asa-v7-featuregrid,.asa-v7-page[data-asa-register=net-art]>.asa-v7-storyindex{grid-row:4}.asa-v7-page[data-asa-register=net-art]>.asa-v7-cta,.asa-v7-page[data-asa-register=net-art]>.asa-v7-articlebody{grid-row:5}.asa-v7-page[data-asa-register=net-art]>.asa-v7-footer{grid-row:6}.asa-v7-page[data-asa-register=net-art] .asa-v7-hero{display:grid;grid-template-columns:1fr}.asa-v7-page[data-asa-register=net-art] .asa-v7-hero-copy{padding:var(--asa-space-md);background:var(--asa-color-surface)}.asa-v7-page[data-asa-register=net-art] .asa-v7-hero h1,.asa-v7-page[data-asa-register=net-art] .asa-v7-editorialmasthead h1{max-width:max(12ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));font-family:Arial,sans-serif;letter-spacing:-.035em}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery-items{display:block}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery .asa-v7-mediasection{display:block;padding:var(--asa-space-sm);border-bottom:3px ridge currentColor;transform:none}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery .asa-v7-media-frame,.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery .asa-v7-media-placeholder{min-height:12rem}.asa-v7-page[data-asa-register=net-art] .asa-v7-feature-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border:3px ridge currentColor}.asa-v7-page[data-asa-register=net-art] .asa-v7-feature-list li{display:block;padding:var(--asa-space-md);border:1px dashed currentColor}.asa-v7-page[data-asa-register=net-art] .asa-v7-editorialmasthead{display:flex;align-items:flex-start;text-align:left}.asa-v7-page[data-asa-register=net-art] .asa-v7-editorial-folio{width:100%;flex:none}.asa-v7-page[data-asa-register=net-art] .asa-v7-story-list article{grid-template-columns:7rem 1fr 1fr}
.asa-v7-page[data-asa-register=streamline-moderne]{text-align:left;background-image:repeating-linear-gradient(to bottom,transparent 0 8rem,color-mix(in srgb,var(--asa-color-accent) 14%,transparent) 8rem calc(8rem + 1px))}.asa-v7-page[data-asa-register=streamline-moderne]>.asa-v7-component{max-width:none;border-inline:0}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));min-height:58vh;border-block:1px solid var(--asa-color-accent)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero::before{inset:0 0 0 auto;width:31%;height:auto;aspect-ratio:auto;transform:none;border:0;background:repeating-linear-gradient(to bottom,transparent 0 1.3rem,var(--asa-color-accent) 1.3rem calc(1.3rem + 2px))}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero-copy{grid-column:2/9;padding:var(--asa-space-lg);background:var(--asa-color-bg)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero h1{margin-inline:0;font-style:italic;letter-spacing:.02em}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-feature-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible;-webkit-mask-image:none;mask-image:none}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-feature-list li{display:block;padding:var(--asa-space-lg);border-inline:1px solid var(--asa-color-accent)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));align-content:center;align-items:end;text-align:left;border-inline:0;background:linear-gradient(90deg,transparent 0 72%,color-mix(in srgb,var(--asa-color-accent) 16%,transparent) 72%)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead::after{display:none}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorial-folio{grid-column:1/-1}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead>.asa-v7-eyebrow{grid-column:1/5}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead h1{grid-column:1/9;margin-inline:0}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorial-deck,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorial-byline{grid-column:9/-1;text-align:left}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-story-list{grid-template-columns:repeat(3,minmax(0,1fr))}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-gallery-items{display:flex;gap:0;overflow-x:auto;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 3.5rem),transparent)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-gallery .asa-v7-mediasection{min-width:min(42rem,70vw);border-inline:1px solid var(--asa-color-accent)}
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-editorialmasthead::after{display:none}
.asa-v7-page[data-asa-register=metropolis-noir]{text-align:center;background:linear-gradient(90deg,#080807 0 14%,#15120d 14% 29%,#080807 29% 36%,#191610 36% 64%,#080807 64% 71%,#15120d 71% 86%,#080807 86%)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero::before{inset:auto 2% 0;width:96%;height:72%;aspect-ratio:auto;transform:none;border:0;background:linear-gradient(to top,color-mix(in srgb,var(--asa-color-accent) 18%,transparent),transparent 72%),linear-gradient(90deg,transparent 0 10%,color-mix(in srgb,var(--asa-color-accent) 20%,transparent) 10% 23%,transparent 23% 39%,color-mix(in srgb,var(--asa-color-accent) 14%,transparent) 39% 61%,transparent 61% 77%,color-mix(in srgb,var(--asa-color-accent) 20%,transparent) 77% 90%,transparent 90%)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero-copy{position:relative;max-width:48rem;background:var(--asa-color-bg);border:1px solid var(--asa-color-accent);clip-path:polygon(8% 0,92% 0,92% 10%,97% 10%,97% 24%,100% 24%,100% 100%,0 100%,0 24%,3% 24%,3% 10%,8% 10%)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead{display:grid;grid-template-columns:1fr 2fr 1fr;align-content:center;border-inline:0;background:linear-gradient(90deg,color-mix(in srgb,var(--asa-color-accent) 12%,transparent) 0 23%,transparent 23% 77%,color-mix(in srgb,var(--asa-color-accent) 12%,transparent) 77%)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead::after{display:none}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-folio{grid-column:1/-1}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead>.asa-v7-eyebrow,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead h1,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-deck,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-byline{grid-column:2;margin-inline:auto;background:var(--asa-color-bg);padding-inline:var(--asa-space-sm)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-story-list{grid-template-columns:repeat(3,minmax(0,1fr));align-items:start}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-story-list>li:nth-child(2){margin-top:var(--asa-space-xl)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-story-list>li:nth-child(3){margin-top:calc(2 * var(--asa-space-xl))}
.asa-v7-page[data-asa-register=gatsby-maximal] .asa-v7-editorialmasthead h1,.asa-v7-page[data-asa-register=gatsby-maximal] .asa-v7-editorial-deck,.asa-v7-page[data-asa-register=gatsby-maximal] .asa-v7-editorial-byline{background:var(--asa-color-bg);padding-inline:var(--asa-space-sm)}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy{clip-path:none}
@media(max-width:980px){.asa-v7-page[data-asa-register=net-art]{display:block}.asa-v7-page[data-asa-register=net-art]>.asa-v7-component{width:auto;margin:0;min-height:0;border-inline:0}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery-items{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.asa-v7-page[data-asa-register=net-art] .asa-v7-feature-list,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-feature-list,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-story-list,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-story-list{grid-template-columns:1fr}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead{display:block}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead>*{margin-block:var(--asa-space-md)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead{grid-template-columns:1fr}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead>*{grid-column:1}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-story-list>li:nth-child(n){margin-top:0}}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero-copy{width:100%;padding-inline:var(--asa-space-sm)}.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-hero h1,.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-editorialmasthead h1{max-width:100%;font-size:min(clamp(2rem,10vw,3.1rem),var(--asa-v7-word-cap,99rem));line-height:1.08;letter-spacing:.012em}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero-copy{clip-path:none}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero,.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid,.asa-v7-page[data-asa-register=basel-severe] .asa-v7-storyindex{display:block}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero-copy{padding-inline-start:var(--asa-space-md)}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-mediasection{display:block}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-media-frame{min-height:22rem}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list{grid-template-columns:1fr}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery-items{display:block}}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-component:nth-child(n){margin-inline:0;transform:none}.asa-v7-page[data-asa-register=net-art] .asa-v7-editorialmasthead{flex-direction:column}.asa-v7-page[data-asa-register=net-art] .asa-v7-editorialmasthead>*{width:100%;flex:none}
@media(max-width:980px){.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero{display:block}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero-copy{width:100%;padding-inline:var(--asa-space-sm)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero::before{display:none}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead>*{width:100%}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-folio,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead>.asa-v7-eyebrow,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead h1,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-deck,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-byline{grid-column:1}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-folio>*{flex:none}}
/* V4 final human-canary repair: eliminate the last collisions and make the near-threshold registers unmistakable. */
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-feature-list li{grid-template-columns:3rem minmax(10rem,4fr) minmax(0,7fr);column-gap:var(--asa-space-lg)}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero::after{content:"B—01";position:absolute;top:var(--asa-space-lg);left:var(--asa-grid-gutter);font:800 .7rem/1 var(--asa-font-mono);letter-spacing:.14em;writing-mode:vertical-rl}
.asa-v7-page[data-asa-register=corporate-international]{background-image:linear-gradient(90deg,color-mix(in srgb,var(--asa-color-fg) 5%,transparent) 1px,transparent 1px);background-size:8.333% 100%}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-navbar{border-block:1px solid var(--asa-color-fg);background:var(--asa-color-fg);color:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-navbar .asa-v7-nav-links span{color:color-mix(in srgb,var(--asa-color-bg) 72%,var(--asa-color-fg))}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero::before{left:calc(var(--asa-grid-gutter) + .25rem);width:.35rem}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero-copy{padding-inline-start:calc(var(--asa-space-lg) + .5rem)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger{background:var(--asa-color-bg);border:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger thead{background:var(--asa-color-fg);color:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger caption{text-align:left;font:700 .72rem/1.2 var(--asa-font-mono);text-transform:uppercase}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric{overflow:hidden;border:0;background:var(--asa-color-accent);color:#fff;box-shadow:var(--asa-space-sm) var(--asa-space-sm) 0 var(--asa-color-fg)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric strong{color:#fff}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-statband dl{gap:var(--asa-space-sm)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-statband dl>div{border:0;border-top:.5rem solid var(--asa-color-accent);background:var(--asa-color-surface)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li:nth-child(2){transform:translateY(var(--asa-space-lg))}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li:nth-child(3){transform:translateY(calc(2 * var(--asa-space-lg)))}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric{position:relative;overflow:hidden;isolation:isolate;min-height:22rem;background:var(--asa-color-fg);color:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric::before{content:"";position:absolute;z-index:-1;width:14rem;aspect-ratio:1;right:-3rem;top:-3rem;border:1.25rem solid var(--asa-color-accent);border-radius:50%}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric::after{content:"";position:absolute;z-index:-1;inset:-20% 45% -20% auto;width:.65rem;background:var(--asa-color-accent);transform:rotate(34deg)}
.asa-v7-page[data-asa-register=streamline-moderne]{--asa-color-bg:#0b1b22;--asa-color-fg:#eef5f2;--asa-color-accent:#77c9c5;--asa-color-muted:#a5c1c0;--asa-color-surface:#122b34;--asa-color-on-accent:#061316;background:var(--asa-color-bg);color:var(--asa-color-fg);background-image:none}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-navbar{border-block:3px double var(--asa-color-accent);background:linear-gradient(90deg,transparent 0 62%,color-mix(in srgb,var(--asa-color-accent) 13%,transparent) 62%)}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero{min-height:60vh;background-image:none}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero::before{right:3%;width:24%;background:repeating-linear-gradient(to bottom,transparent 0 1.1rem,var(--asa-color-accent) 1.1rem calc(1.1rem + 2px))}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero::after{content:"";position:absolute;right:5%;top:24%;width:18%;height:52%;border:3px double var(--asa-color-accent);border-radius:50%}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero h1,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead h1{font-family:"Arial Narrow","Helvetica Neue",sans-serif;font-style:normal;font-weight:500;letter-spacing:.055em;text-transform:uppercase}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead{min-height:62vh;background:linear-gradient(90deg,transparent 0 72%,color-mix(in srgb,var(--asa-color-accent) 12%,transparent) 72%)}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead h1{grid-column:1/8;max-width:max(12ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em))}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorial-deck,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorial-byline{grid-column:8/-1;padding-inline:var(--asa-space-lg)}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-gallery{border-block:3px double var(--asa-color-accent)}
.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero-copy{width:min(56rem,calc(100% - 2 * var(--asa-grid-gutter)));max-width:56rem;box-shadow:0 -1.5rem 0 -1px var(--asa-color-bg),0 -1.5rem 0 0 var(--asa-color-accent),0 -3rem 0 -1px var(--asa-color-bg),0 -3rem 0 0 color-mix(in srgb,var(--asa-color-accent) 55%,transparent)}
.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero h1{max-width:100%;font-size:min(clamp(3rem,6vw,6rem),var(--asa-v7-word-cap,99rem));line-height:1.08;letter-spacing:.02em}
@media(max-width:900px){.asa-v7-page[data-asa-register=basel-severe] .asa-v7-feature-list li{grid-template-columns:2.5rem minmax(0,1fr);gap:var(--asa-space-xs) var(--asa-space-md)}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-feature-list .asa-v7-badge{grid-column:1;grid-row:1}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-feature-list h3{grid-column:2;grid-row:1}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-feature-list p{grid-column:2;grid-row:2;margin-top:0}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li:nth-child(n){transform:none}}
@media(max-width:760px){.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero::before{left:var(--asa-space-sm)}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero-copy{padding-inline-start:calc(var(--asa-space-lg) + .5rem)}.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero::after{display:none}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero::before{left:auto;right:var(--asa-space-xs)}.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric{min-height:12rem}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-story-index-intro,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-story-list{grid-template-columns:1fr}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-story-index-intro{gap:var(--asa-space-md)}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero::after{display:none}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero h1,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead h1{max-width:100%;letter-spacing:.03em}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero-copy{width:100%;box-shadow:none}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero h1{font-size:min(clamp(2rem,9vw,2.75rem),var(--asa-v7-word-cap,99rem));letter-spacing:.01em}}
@media(max-width:760px){.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li{display:grid;grid-template-columns:2.5rem minmax(0,1fr);gap:var(--asa-space-xs) var(--asa-space-md)}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list .asa-v7-badge{grid-column:1;grid-row:1}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list h3{grid-column:2;grid-row:1}.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list p{grid-column:2;grid-row:2;margin-top:0}}
@media(max-width:980px){.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero h1,.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead h1{max-width:100%;letter-spacing:.03em}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero h1{line-height:1.08}}
@media(max-width:760px){.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero h1{line-height:1.08}}
/* V4.1 judged-signature repair: reinforce the restrained registers without changing document topology. */
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero,.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead{position:relative;isolation:isolate;overflow:hidden;border-top:.65rem solid var(--asa-color-accent)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero::after,.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead::after{content:"R/07";position:absolute;z-index:2;top:var(--asa-space-lg);right:var(--asa-grid-gutter);display:grid;width:3.5rem;aspect-ratio:1;place-items:center;border-bottom:.55rem solid var(--asa-color-accent);background:var(--asa-color-fg);color:var(--asa-color-bg);box-shadow:.45rem .45rem 0 var(--asa-color-accent);font:800 .7rem/1 var(--asa-font-mono);letter-spacing:.08em}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead::after{top:7rem}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorial-deck{position:relative;z-index:1;border:1px solid var(--asa-color-fg);background:var(--asa-color-accent);color:#fff;box-shadow:var(--asa-space-sm) var(--asa-space-sm) 0 var(--asa-color-fg)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorialmasthead{position:relative;padding-inline-end:calc(var(--asa-grid-gutter) + 3.25rem)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero::after,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorialmasthead::after{content:"A—04 / GRID 12";position:absolute;z-index:2;top:50%;right:var(--asa-grid-gutter);padding:.7rem .55rem;border-top:.5rem solid var(--asa-color-accent);background:var(--asa-color-fg);color:var(--asa-color-bg);font:800 .62rem/1 var(--asa-font-mono);letter-spacing:.09em;writing-mode:vertical-rl;transform:translateY(-50%)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger{margin-bottom:.55rem;box-shadow:.55rem .55rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger caption::before{content:"A—04 / ";color:var(--asa-color-accent)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-dataledger tbody td:first-child{width:5rem;background:var(--asa-color-accent);color:#fff;font-weight:800}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-story-meta{padding-top:.45rem;border-top:.45rem solid var(--asa-color-accent);color:var(--asa-color-fg)}
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero::before{inset:2.25rem auto auto 50%;z-index:2;width:7.5rem;aspect-ratio:1;border:3px double var(--asa-color-accent);border-radius:50%;background:repeating-radial-gradient(circle,transparent 0 .48rem,color-mix(in srgb,var(--asa-color-accent) 42%,transparent) .5rem .54rem),repeating-conic-gradient(from 22.5deg,color-mix(in srgb,var(--asa-color-accent) 32%,transparent) 0 3deg,transparent 3deg 15deg);transform:translateX(-50%)}
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero::after{content:"E / S";inset:5.65rem auto auto 50%;z-index:3;border:0;color:var(--asa-color-accent);font:800 .68rem/1 var(--asa-font-mono);letter-spacing:.12em;transform:translateX(-50%)}
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero-copy{padding-top:clamp(9rem,14vw,12rem);box-shadow:inset 0 0 0 1px var(--asa-color-bg),inset 0 0 0 3px var(--asa-color-accent),inset 0 0 0 .7rem var(--asa-color-bg),inset 0 0 0 calc(.7rem + 1px) color-mix(in srgb,var(--asa-color-accent) 55%,transparent)}
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-editorialmasthead::before{content:"E / S";display:grid;position:relative;z-index:2;width:5.5rem;aspect-ratio:1;place-items:center;border:3px double var(--asa-color-accent);border-radius:50%;background:repeating-conic-gradient(from 22.5deg,color-mix(in srgb,var(--asa-color-accent) 25%,transparent) 0 3deg,transparent 3deg 15deg);font:800 .66rem/1 var(--asa-font-mono);letter-spacing:.12em}
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-editorialmasthead{box-shadow:inset 0 0 0 1px var(--asa-color-bg),inset 0 0 0 3px var(--asa-color-accent),inset 0 0 0 .7rem var(--asa-color-bg),inset 0 0 0 calc(.7rem + 1px) color-mix(in srgb,var(--asa-color-accent) 55%,transparent)}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero-copy{position:relative;padding-top:5.5rem}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero-copy::before{content:"S—M / 36";position:absolute;top:var(--asa-space-lg);left:var(--asa-space-lg);display:block;width:max-content;margin:0;padding:.4rem 2.75rem;border-block:3px double var(--asa-color-accent);background:linear-gradient(90deg,transparent,color-mix(in srgb,var(--asa-color-accent) 22%,transparent),transparent);font:800 .66rem/1 var(--asa-font-mono);letter-spacing:.16em}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead{position:relative;overflow:hidden}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead::before{content:"";position:absolute;z-index:2;top:15%;bottom:15%;left:54%;width:5%;border:3px double var(--asa-color-accent);border-left:0;border-radius:0 50% 50% 0;pointer-events:none}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorial-deck{border-block:3px double var(--asa-color-accent);padding-block:var(--asa-space-md)}
.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-hero-copy::after{content:"M—27";top:var(--asa-space-md);left:50%;border:0;color:var(--asa-color-accent);font:800 .66rem/1 var(--asa-font-mono);letter-spacing:.16em;transform:translateX(-50%)}
.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead{position:relative;isolation:isolate;overflow:hidden}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead::before{content:"";position:absolute;z-index:0;inset:13% 25%;border:1px solid var(--asa-color-accent);background:color-mix(in srgb,var(--asa-color-bg) 94%,transparent);box-shadow:0 -1.25rem 0 -1px var(--asa-color-bg),0 -1.25rem 0 0 var(--asa-color-accent),0 -2.5rem 0 -1px var(--asa-color-bg),0 -2.5rem 0 0 color-mix(in srgb,var(--asa-color-accent) 58%,transparent)}
.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead>.asa-v7-eyebrow,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead h1,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-deck,.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-byline{background:transparent}
.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorial-deck{border-block:1px solid var(--asa-color-accent);padding-block:var(--asa-space-sm)}
@media(max-width:980px){.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-editorialmasthead::before{display:none}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead::before{inset:10% var(--asa-space-md);box-shadow:0 -1rem 0 -1px var(--asa-color-bg),0 -1rem 0 0 var(--asa-color-accent)}}
@media(max-width:760px){.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero::after{top:var(--asa-space-sm);right:var(--asa-space-sm);width:2.75rem}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead::after{top:5.5rem;right:var(--asa-space-sm);width:2.75rem}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorialmasthead{padding-inline-end:var(--asa-grid-gutter);padding-bottom:calc(var(--asa-space-xl) + 2.25rem)}.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero::after,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorialmasthead::after{top:auto;right:var(--asa-grid-gutter);bottom:var(--asa-space-sm);writing-mode:horizontal-tb;transform:none}.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero::before{top:1.5rem;width:5.5rem}.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero::after{top:4rem}.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero-copy{padding-top:7.5rem}.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-hero-copy::before{left:50%;transform:translateX(-50%)}.asa-v7-page[data-asa-register=metropolis-noir] .asa-v7-editorialmasthead::before{inset:7% var(--asa-space-xs)}}
/* V4.3 calibrated-canary repair: replace familiar hero/card shapes with register-owned spatial grammar. */
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-storyindex{grid-template-columns:2fr 10fr;border-top:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro{display:block;padding-top:var(--asa-space-lg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro h2{max-height:14rem;margin-inline:auto;font-size:clamp(2.25rem,4vw,4rem);letter-spacing:-.06em;writing-mode:vertical-rl;transform:rotate(180deg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro p{font:700 .68rem/1.4 var(--asa-font-mono);text-transform:uppercase}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list{grid-template-columns:1fr;border-top:0;border-left:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list>li{padding-block:var(--asa-space-md);border-right:0}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list article{display:grid;grid-template-columns:4.5rem minmax(12rem,4fr) minmax(0,7fr);gap:var(--asa-space-lg);align-items:start}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-meta{grid-column:1;display:grid}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list h3{grid-column:2;margin:0}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list article>p{grid-column:3;margin-top:.2rem}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero,.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead{background-color:var(--asa-color-surface);background-image:linear-gradient(90deg,color-mix(in srgb,var(--asa-color-fg) 10%,transparent) 1px,transparent 1px),linear-gradient(0deg,color-mix(in srgb,var(--asa-color-fg) 8%,transparent) 1px,transparent 1px);background-size:8.333% 100%,100% 5.5rem}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));align-content:center;padding-inline-end:0}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy>.asa-v7-eyebrow{grid-column:1/4}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy>h1{grid-column:1/-1}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy>.asa-v7-actions{grid-column:4/-1;padding-inline-start:0}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric{grid-column:9/12;align-self:end;margin-bottom:calc(-1 * var(--asa-space-lg));transform:translateX(-1rem);clip-path:polygon(0 0,100% 0,100% 82%,82% 82%,82% 100%,0 100%)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead::before{content:"";position:absolute;z-index:0;inset:18% auto 8% 58%;width:.55rem;background:var(--asa-color-accent);box-shadow:2.25rem 0 0 color-mix(in srgb,var(--asa-color-accent) 28%,transparent)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead h1{position:relative;z-index:1;grid-column:1/9;align-self:end}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorial-deck{grid-column:8/-1;align-self:end;clip-path:polygon(0 0,100% 0,100% 82%,92% 82%,92% 100%,0 100%)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-gallery-items{grid-template-columns:5fr 7fr;align-items:start}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-gallery-items>.asa-v7-mediasection:nth-child(2){transform:translateY(var(--asa-space-xl))}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero,.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead{position:relative;background-image:linear-gradient(90deg,transparent 0 24.9%,color-mix(in srgb,var(--asa-color-fg) 16%,transparent) 25%,transparent 25.1% 74.9%,color-mix(in srgb,var(--asa-color-fg) 16%,transparent) 75%,transparent 75.1%);border-block:6px double var(--asa-color-fg)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero{grid-template-columns:8fr 4fr;padding-top:calc(var(--asa-space-xl) + 2rem)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero::after{content:"FIELD WIRE / VOL. 07 / NO. 36";position:absolute;inset:var(--asa-space-sm) var(--asa-grid-gutter) auto;padding-block:.45rem;border-block:1px solid var(--asa-color-fg);font:800 .68rem/1 var(--asa-font-mono);letter-spacing:.12em}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));border-right:1px solid var(--asa-color-fg);padding:var(--asa-space-md)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy>.asa-v7-eyebrow,.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy>h1{grid-column:1/-1}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy>.asa-v7-lede{grid-column:5/-1}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy>.asa-v7-actions{grid-column:1/5;padding-inline-start:0}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-metric{align-self:stretch;justify-content:end;margin:var(--asa-space-lg);background:var(--asa-color-fg);color:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead{grid-template-columns:repeat(12,minmax(0,1fr));padding-top:calc(var(--asa-space-2xl) + 2rem)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead::before{content:"FIELD JOURNAL / EDITION 01";position:absolute;bottom:var(--asa-space-md);left:var(--asa-grid-gutter);padding:.55rem .4rem;border-block:.5rem solid var(--asa-color-accent);font:800 .65rem/1 var(--asa-font-mono);letter-spacing:.1em;writing-mode:vertical-rl}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead h1{grid-column:2/10;align-self:end}.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorial-deck{grid-column:10/-1;align-self:end;border:0;border-left:.75rem solid var(--asa-color-accent);background:transparent;color:var(--asa-color-fg)}.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorial-byline{grid-column:2/7}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list{grid-template-columns:2fr 1fr 1fr}.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list article{display:block}.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list>li:nth-child(n){border-right:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list>li:last-child{border-right:0}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial]{--asa-color-bg:#10262d;--asa-color-fg:#f8eedc;--asa-color-accent:#d8b571;--asa-color-muted:#cbbd9f;--asa-color-surface:#17343c;--asa-color-on-accent:#10262d}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead{min-height:70vh;align-items:center;background:linear-gradient(90deg,transparent 0 8%,color-mix(in srgb,var(--asa-color-accent) 18%,transparent) 8% 8.2%,transparent 8.2% 72%,color-mix(in srgb,var(--asa-color-accent) 15%,transparent) 72%),repeating-linear-gradient(to bottom,transparent 0 4.75rem,color-mix(in srgb,var(--asa-color-accent) 24%,transparent) 4.75rem calc(4.75rem + 1px))}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead::after{content:"";display:block;position:absolute;z-index:0;top:18%;right:3%;bottom:14%;width:27%;border:3px double var(--asa-color-accent);border-right:0;border-radius:50% 0 0 50%;background:repeating-conic-gradient(from 90deg at 100% 50%,transparent 0 7deg,color-mix(in srgb,var(--asa-color-accent) 25%,transparent) 7deg 8deg)}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead>*{position:relative;z-index:1}.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead>.asa-v7-eyebrow{grid-column:1/4;padding-bottom:var(--asa-space-sm);border-bottom:3px double var(--asa-color-accent)}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead>.asa-v7-eyebrow::after{content:" / S—M 1936";color:var(--asa-color-accent)}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead h1{grid-column:1/8;max-width:max(11ch,calc(var(--asa-v7-word-chars,6)*var(--asa-v7-word-advance)*1.06em));font-weight:700;line-height:1.04;letter-spacing:.075em}.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorial-deck,.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorial-byline{grid-column:8/12;background:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=metropolis-noir][data-asa-kind=editorial] .asa-v7-editorialmasthead::before{box-shadow:inset 0 0 0 1px var(--asa-color-accent),inset 0 0 0 .65rem var(--asa-color-bg),inset 0 0 0 calc(.65rem + 1px) color-mix(in srgb,var(--asa-color-accent) 55%,transparent)}
@media(max-width:980px){.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric{margin-bottom:0;transform:none}.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list{grid-template-columns:1fr}.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead::after{right:-12%;width:48%;opacity:.55}.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead h1{line-height:1.04;letter-spacing:.03em}.asa-v7-page[data-asa-register=metropolis-noir][data-asa-kind=editorial] .asa-v7-editorialmasthead::before{box-shadow:inset 0 0 0 1px var(--asa-color-accent)}}
@media(max-width:760px){.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro h2{max-height:none;margin-inline:0;writing-mode:horizontal-tb;transform:none}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list{border-left:0}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list article{display:block}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy{grid-template-columns:repeat(2,minmax(0,1fr))}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-hero-copy>.asa-v7-actions{grid-column:2}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorialmasthead::before{display:none}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-editorial-deck{clip-path:none}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-gallery-items>.asa-v7-mediasection:nth-child(2){transform:none}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero{display:block}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy{display:block;border-right:0}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero::after{inset:var(--asa-space-xs) var(--asa-space-sm) auto}.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead::before{display:none}.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead::after{right:-25%;width:65%;opacity:.35}.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-editorialmasthead h1{line-height:1.04;letter-spacing:.03em}}
@media(max-width:760px){.asa-v7-page[data-asa-register=newsprint] .asa-v7-metric{grid-template-columns:minmax(0,1fr);margin-inline:var(--asa-space-sm)}}
/* V4.4 stable-evidence repair: fix Basel geometry and keep Newsprint inside Brutalist Maximalism. */
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid::before{left:calc(25% - .275rem)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy{position:relative;border:3px solid var(--asa-color-fg);box-shadow:.75rem .75rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy::after{content:"PROOF / 01 / LIVE FIELD RECORD";position:absolute;top:var(--asa-space-md);right:-.75rem;padding:.55rem .4rem;background:var(--asa-color-accent);color:var(--asa-color-on-accent);font:800 .62rem/1 var(--asa-font-mono);letter-spacing:.1em;writing-mode:vertical-rl}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-metric{border:3px solid var(--asa-color-fg);box-shadow:-.75rem .75rem 0 var(--asa-color-accent);transform:rotate(.35deg)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorial-folio{background:var(--asa-color-fg);color:var(--asa-color-bg);padding-inline:var(--asa-space-sm)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead::after{content:"01 / FIELD PROOF / PUBLIC RECORD";position:absolute;z-index:2;right:0;bottom:1.75rem;padding:.65rem 1.25rem;background:var(--asa-color-accent);color:var(--asa-color-on-accent);font:800 .65rem/1 var(--asa-font-mono);letter-spacing:.1em;transform:rotate(-1deg)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorial-deck{background:var(--asa-color-fg);color:var(--asa-color-bg);box-shadow:.65rem .65rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list{gap:0;border:3px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list>li{border-width:2px}.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list>li:first-child{background:var(--asa-color-fg);color:var(--asa-color-bg)}.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list>li:nth-child(2){background:var(--asa-color-accent);color:var(--asa-color-on-accent)}.asa-v7-page[data-asa-register=newsprint] .asa-v7-story-list>li:nth-child(2) .asa-v7-story-meta{color:currentColor}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-header{display:grid;grid-template-columns:3fr 9fr;gap:var(--asa-space-lg);padding:var(--asa-space-md);border:3px solid var(--asa-color-fg);background:var(--asa-color-fg);color:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-header h1,.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-lede{grid-column:2}.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-header>.asa-v7-eyebrow{grid-column:1;grid-row:1/4;color:var(--asa-color-accent);writing-mode:vertical-rl}
@media(max-width:980px){.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro h2{max-height:none;margin-inline:0;writing-mode:horizontal-tb;transform:none}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-storyindex{display:block}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list{border-left:0}.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead::after{right:var(--asa-space-sm);bottom:var(--asa-space-sm)}}
@media(max-width:760px){.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid::before{left:50%}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy{box-shadow:none}.asa-v7-page[data-asa-register=newsprint] .asa-v7-hero-copy::after,.asa-v7-page[data-asa-register=newsprint] .asa-v7-editorialmasthead::after{display:none}.asa-v7-page[data-asa-register=newsprint] .asa-v7-metric{box-shadow:none;transform:none}.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-header{display:block}.asa-v7-page[data-asa-register=newsprint] .asa-v7-article-header>.asa-v7-eyebrow{writing-mode:horizontal-tb}}
/* V4.5 final genericity repair: give the remaining registers composition, not just styling. */
.asa-v7-page[data-asa-register=terminal]{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));background-image:repeating-linear-gradient(0deg,transparent 0 3px,color-mix(in srgb,var(--asa-color-fg) 3%,transparent) 3px 4px)}
.asa-v7-page[data-asa-register=terminal]>.asa-v7-component{width:auto;max-width:none;margin:0}
.asa-v7-page[data-asa-register=terminal]>.asa-v7-navbar{grid-column:1/-1;grid-row:1}.asa-v7-page[data-asa-register=terminal]>.asa-v7-ticker{grid-column:1/-1;grid-row:2}
.asa-v7-page[data-asa-register=terminal][data-asa-kind=marketing]>.asa-v7-dataledger{grid-column:1/5;grid-row:3}.asa-v7-page[data-asa-register=terminal][data-asa-kind=marketing]>.asa-v7-hero{grid-column:5/-1;grid-row:3}.asa-v7-page[data-asa-register=terminal][data-asa-kind=marketing]>.asa-v7-featuregrid{grid-column:1/-1;grid-row:4}.asa-v7-page[data-asa-register=terminal][data-asa-kind=marketing]>.asa-v7-cta{grid-column:1/-1;grid-row:5}.asa-v7-page[data-asa-register=terminal][data-asa-kind=marketing]>.asa-v7-footer{grid-column:1/-1;grid-row:6}
.asa-v7-page[data-asa-register=terminal][data-asa-kind=editorial]>.asa-v7-editorialmasthead{grid-column:1/9;grid-row:3}.asa-v7-page[data-asa-register=terminal][data-asa-kind=editorial]>.asa-v7-dataledger{grid-column:9/-1;grid-row:3}.asa-v7-page[data-asa-register=terminal][data-asa-kind=editorial]>.asa-v7-storyindex{grid-column:1/-1;grid-row:4}.asa-v7-page[data-asa-register=terminal][data-asa-kind=editorial]>.asa-v7-articlebody{grid-column:1/-1;grid-row:5}.asa-v7-page[data-asa-register=terminal][data-asa-kind=editorial]>.asa-v7-footer{grid-column:1/-1;grid-row:6}
.asa-v7-page[data-asa-register=terminal] .asa-v7-hero,.asa-v7-page[data-asa-register=terminal] .asa-v7-editorialmasthead{position:relative;overflow:hidden;align-content:end;padding-top:calc(var(--asa-space-2xl) + 2rem);background:linear-gradient(90deg,transparent 0 4rem,color-mix(in srgb,var(--asa-color-fg) 9%,transparent) 4rem calc(4rem + 1px),transparent calc(4rem + 1px))}
.asa-v7-page[data-asa-register=terminal] .asa-v7-hero::before,.asa-v7-page[data-asa-register=terminal] .asa-v7-editorialmasthead::before{content:"root@trace-north:~/field$ ./inspect --live";position:absolute;z-index:2;top:0;right:0;left:0;padding:.65rem var(--asa-space-sm);border-bottom:2px solid currentColor;background:var(--asa-color-fg);color:var(--asa-color-bg);font:800 .68rem/1 var(--asa-font-mono);letter-spacing:.07em}
.asa-v7-page[data-asa-register=terminal] .asa-v7-hero::after,.asa-v7-page[data-asa-register=terminal] .asa-v7-editorialmasthead::after{content:"█ ONLINE / PID 007 / MEM 64K";position:absolute;right:var(--asa-space-sm);bottom:var(--asa-space-sm);color:var(--asa-color-accent);font:800 .68rem/1 var(--asa-font-mono);letter-spacing:.08em}
.asa-v7-page[data-asa-register=terminal] .asa-v7-dataledger{align-self:stretch;padding:var(--asa-space-sm);border:2px solid currentColor;background:var(--asa-color-surface)}.asa-v7-page[data-asa-register=terminal] .asa-v7-dataledger h2::before{content:"[SYS.03] ";color:var(--asa-color-accent)}
.asa-v7-page[data-asa-register=terminal] .asa-v7-dataledger th,.asa-v7-page[data-asa-register=terminal] .asa-v7-dataledger td{vertical-align:top}.asa-v7-page[data-asa-register=terminal] .asa-v7-dataledger tbody tr:nth-child(even){background:color-mix(in srgb,var(--asa-color-fg) 7%,transparent)}

.asa-v7-page[data-asa-register=net-art]{background-color:var(--asa-color-bg);background-image:linear-gradient(45deg,color-mix(in srgb,var(--asa-color-accent) 13%,transparent) 25%,transparent 25% 75%,color-mix(in srgb,var(--asa-color-accent) 13%,transparent) 75%),linear-gradient(45deg,color-mix(in srgb,var(--asa-color-accent) 13%,transparent) 25%,transparent 25% 75%,color-mix(in srgb,var(--asa-color-accent) 13%,transparent) 75%);background-position:0 0,10px 10px;background-size:20px 20px}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-hero.asa-v7-component,.asa-v7-page[data-asa-register=net-art]>.asa-v7-editorialmasthead.asa-v7-component{position:relative;z-index:1;grid-column:2/10;min-height:42rem;padding-top:4.5rem;border:5px outset currentColor;box-shadow:1.25rem 1.25rem 0 var(--asa-color-accent);transform:rotate(-.45deg)}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-gallery.asa-v7-component{z-index:3;grid-column:8/-1;margin-top:5rem;border:5px outset currentColor;border-inline-start:5px outset currentColor;background:var(--asa-color-bg);box-shadow:-1rem 1rem 0 var(--asa-color-fg);transform:rotate(.65deg)}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-hero::before,.asa-v7-page[data-asa-register=net-art]>.asa-v7-editorialmasthead::before{content:"NETSCAPE://FIELD/INDEX.HTML";position:absolute;z-index:4;top:0;right:0;left:0;padding:.65rem 5rem .65rem .75rem;border-bottom:4px ridge currentColor;background:#b9b9b9;color:#000;font:700 .72rem/1 "Courier New",monospace;text-align:left}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-hero::after,.asa-v7-page[data-asa-register=net-art]>.asa-v7-editorialmasthead::after{content:"_  □  ×";position:absolute;z-index:5;top:.4rem;right:.55rem;padding:.2rem .35rem;border:2px outset #fff;background:#d8d8d8;color:#000;font:800 .75rem/1 Arial,sans-serif}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-gallery::before{content:"VIEW_SOURCE.GIF";display:block;margin:calc(-1 * var(--asa-space-sm)) calc(-1 * clamp(.75rem,2vw,2rem)) var(--asa-space-sm);padding:.55rem .75rem;border-bottom:4px ridge currentColor;background:#b9b9b9;color:#000;font:700 .68rem/1 "Courier New",monospace}
.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery .asa-v7-media-placeholder{position:relative;isolation:isolate;overflow:hidden;border:3px inset #fff;background:radial-gradient(circle at 18% 28%,var(--asa-color-accent) 0 .55rem,transparent .6rem),radial-gradient(circle at 72% 36%,var(--asa-color-fg) 0 .7rem,transparent .75rem),radial-gradient(circle at 42% 76%,var(--asa-color-accent) 0 .8rem,transparent .85rem),repeating-radial-gradient(circle at 50% 50%,color-mix(in srgb,var(--asa-color-fg) 32%,transparent) 0 1px,transparent 1px 5px),var(--asa-color-bg)}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery .asa-v7-mediasection:nth-child(2) .asa-v7-media-placeholder{background:linear-gradient(90deg,transparent 0 47%,var(--asa-color-accent) 47% 53%,transparent 53%),linear-gradient(24deg,transparent 0 47%,var(--asa-color-fg) 47% 51%,transparent 51%),repeating-conic-gradient(from 45deg,var(--asa-color-bg) 0 25%,var(--asa-color-surface) 0 50%) 0/1.2rem 1.2rem}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery .asa-v7-media-placeholder::before{content:"";position:absolute;inset:14% 12%;border:4px dashed var(--asa-color-fg);clip-path:polygon(0 35%,32% 0,58% 48%,100% 12%,82% 100%,42% 72%)}.asa-v7-page[data-asa-register=net-art] .asa-v7-gallery .asa-v7-media-placeholder::after{content:"";position:absolute;right:10%;bottom:12%;width:32%;aspect-ratio:1;border:6px double var(--asa-color-accent);border-radius:50%;background:color-mix(in srgb,var(--asa-color-bg) 70%,transparent)}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-featuregrid,.asa-v7-page[data-asa-register=net-art]>.asa-v7-storyindex{z-index:2;grid-column:1/10;width:auto;margin-top:-2rem;background:var(--asa-color-surface);box-shadow:.75rem .75rem 0 var(--asa-color-accent);transform:rotate(.25deg)}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-cta,.asa-v7-page[data-asa-register=net-art]>.asa-v7-articlebody{z-index:1;grid-column:4/-1;width:auto;margin-top:var(--asa-space-lg);background:var(--asa-color-bg);color:var(--asa-color-fg)}

.asa-v7-page[data-asa-register=corporate-international]{display:grid;grid-template-columns:repeat(12,minmax(0,1fr))}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-component{width:auto;max-width:none;margin:0}
.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-navbar{grid-column:1/-1;grid-row:1}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=marketing]>.asa-v7-dataledger{grid-column:1/5;grid-row:2}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=marketing]>.asa-v7-hero{grid-column:5/-1;grid-row:2}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=marketing]>.asa-v7-featuregrid{grid-column:1/-1;grid-row:3}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=marketing]>.asa-v7-cta{grid-column:1/-1;grid-row:4}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=marketing]>.asa-v7-footer{grid-column:1/-1;grid-row:5}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial]>.asa-v7-editorialmasthead{grid-column:1/9;grid-row:2}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial]>.asa-v7-dataledger{grid-column:9/-1;grid-row:2}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial]>.asa-v7-storyindex{grid-column:1/-1;grid-row:3}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial]>.asa-v7-articlebody{grid-column:1/-1;grid-row:4}.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial]>.asa-v7-footer{grid-column:1/-1;grid-row:5}
.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger{position:relative;align-self:stretch;padding-top:4.5rem;border:0;border-right:1px solid var(--asa-color-fg);box-shadow:none}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger::before{content:"A—04\A SYSTEM INDEX";white-space:pre;position:absolute;top:0;right:0;left:0;padding:var(--asa-space-sm);border-bottom:1px solid var(--asa-color-fg);background:var(--asa-color-accent);color:#fff;font:800 .7rem/1.25 var(--asa-font-mono);letter-spacing:.1em}
.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger table,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger thead,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger tbody,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger tr,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger th,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger td{display:block}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger thead{display:none}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger tr{display:grid;grid-template-columns:3rem 1fr;border-bottom:1px solid var(--asa-color-fg)}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger tr>*:last-child{grid-column:2;color:var(--asa-color-muted);font:700 .68rem/1.3 var(--asa-font-mono);text-transform:uppercase}
.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-hero,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-editorialmasthead{min-height:40rem;border-bottom:1px solid var(--asa-color-fg)}

.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead{position:relative;isolation:isolate;overflow:hidden;min-height:68vh;background:linear-gradient(90deg,transparent 0 58%,color-mix(in srgb,var(--asa-color-accent) 8%,transparent) 58%)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead::before{content:"";position:absolute;z-index:-1;top:10%;right:3%;bottom:8%;left:57%;background:radial-gradient(circle at 58% 43%,var(--asa-color-accent) 0 18%,transparent 18% 28%,var(--asa-color-fg) 28% 30%,transparent 30%),linear-gradient(34deg,transparent 0 43%,var(--asa-color-fg) 43% 48%,transparent 48% 54%,var(--asa-color-accent) 54% 60%,transparent 60%)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead::after{content:"Z / 02 / KONSTRUKTION";position:absolute;z-index:2;right:2%;bottom:8%;padding:.7rem 1rem;background:var(--asa-color-fg);color:var(--asa-color-bg);font:800 .65rem/1 var(--asa-font-mono);letter-spacing:.12em;writing-mode:vertical-rl}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead h1{position:relative;z-index:1;grid-column:1/9}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorial-deck{position:relative;z-index:1;grid-column:6/10;padding:var(--asa-space-md);background:var(--asa-color-fg);color:var(--asa-color-bg)}

.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero{isolation:isolate;min-height:74vh;overflow:hidden;background-size:8.333% 100%,100% 5.5rem}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero::before{content:"";position:absolute;z-index:0;inset:13% 0 9% 77%;width:auto;background:var(--asa-color-fg);clip-path:polygon(13% 0,100% 0,100% 100%,0 100%,0 18%)}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy{z-index:1;grid-column:2/11;align-self:center}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy::before{content:"LIVE MODULE / 12 × 08 / RESPONSIVE FIELD";position:absolute;top:-2.25rem;left:0;padding:.55rem .75rem;background:var(--asa-color-fg);color:var(--asa-color-bg);font:800 .65rem/1 var(--asa-font-mono);letter-spacing:.1em}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy>h1{grid-column:1/7;position:relative;z-index:1}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy>.asa-v7-actions{grid-column:5/8;position:relative;z-index:2;padding:var(--asa-space-sm);background:var(--asa-color-bg)}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-metric{position:absolute;z-index:3;grid-column:1/-1;top:52%;right:0;bottom:auto;width:min(17rem,21vw);margin:0;transform:rotate(-1.25deg);box-shadow:var(--asa-space-sm) var(--asa-space-sm) 0 var(--asa-color-bg),calc(2 * var(--asa-space-sm)) calc(2 * var(--asa-space-sm)) 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing]>.asa-v7-statband{position:relative;z-index:2;margin-top:calc(-1 * var(--asa-space-xl));background:var(--asa-color-bg)}

@media(max-width:980px){.asa-v7-page[data-asa-register=terminal],.asa-v7-page[data-asa-register=corporate-international]{display:block}.asa-v7-page[data-asa-register=terminal]>.asa-v7-component,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-component{width:auto}.asa-v7-page[data-asa-register=terminal] .asa-v7-hero,.asa-v7-page[data-asa-register=terminal] .asa-v7-editorialmasthead{min-height:34rem}.asa-v7-page[data-asa-register=net-art]>.asa-v7-hero.asa-v7-component,.asa-v7-page[data-asa-register=net-art]>.asa-v7-editorialmasthead.asa-v7-component,.asa-v7-page[data-asa-register=net-art]>.asa-v7-gallery.asa-v7-component,.asa-v7-page[data-asa-register=net-art]>.asa-v7-featuregrid,.asa-v7-page[data-asa-register=net-art]>.asa-v7-storyindex{margin-top:0;box-shadow:none;transform:none}.asa-v7-page[data-asa-register=net-art]>.asa-v7-hero,.asa-v7-page[data-asa-register=net-art]>.asa-v7-editorialmasthead{padding-top:4.5rem}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero::before{display:none}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-metric{position:relative;top:auto;right:auto;bottom:auto;width:auto;grid-column:9/-1;transform:none}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing]>.asa-v7-statband{margin-top:0}}
@media(max-width:760px){.asa-v7-page[data-asa-register=terminal] .asa-v7-hero,.asa-v7-page[data-asa-register=terminal] .asa-v7-editorialmasthead{min-height:0;padding-top:5.5rem}.asa-v7-page[data-asa-register=terminal] .asa-v7-hero::after,.asa-v7-page[data-asa-register=terminal] .asa-v7-editorialmasthead::after{display:none}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger{border-right:0}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger table{display:table}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger thead{display:table-header-group}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger tbody{display:table-row-group}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger tr{display:table-row}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger th,.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger td{display:table-cell}.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-dataledger tr>*:last-child{color:inherit;font:inherit;text-transform:none}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead::before{top:42%;right:-12%;bottom:5%;left:36%;opacity:.5}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead::after{display:none}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorial-deck{padding:var(--asa-space-sm)}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero::before{display:none}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy{display:block;padding-top:var(--asa-space-2xl)}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-hero-copy>.asa-v7-actions{padding:0;background:transparent}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=marketing] .asa-v7-metric{position:relative;width:auto;margin:var(--asa-space-md) 0}}
/* Register-calibration geometry hardening: keep every judged copy run visibly inspectable. */
.asa-v7-ticker-static>li{flex:0 0 auto;max-width:100%}
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-hero h1{width:100%;max-width:100%;font-size:min(clamp(2.4rem,4.5vw,4.5rem),var(--asa-v7-word-cap,99rem));line-height:1.12;letter-spacing:.02em}
@media(max-width:980px){.asa-v7-navbar>.asa-v7-nav-links{flex-wrap:wrap;overflow:visible}.asa-v7-navbar>.asa-v7-nav-links li{flex:0 0 auto;max-width:100%}}
@media(max-width:760px){.asa-v7-navbar>.asa-v7-nav-links{gap:var(--asa-space-xs) var(--asa-space-md)}.asa-v7-page .asa-v7-hero h1,.asa-v7-page .asa-v7-editorialmasthead h1,.asa-v7-page .asa-v7-hero h1[data-asa-copy-size],.asa-v7-page .asa-v7-editorialmasthead h1[data-asa-copy-size]{line-height:1.14}}
@media(max-width:760px){.asa-v7-metric strong[data-asa-copy-size=medium],.asa-v7-metric strong[data-asa-copy-size=long]{font-size:clamp(1.25rem,8vw,2.25rem);line-height:1;white-space:normal}}
/* Canonical Swiss is also the Phase 3 sibling projection. Components retained from another
   register must receive a governed full-row fallback instead of auto-placing into one grid track. */
.asa-v7-page[data-asa-register=corporate-international]>.asa-v7-component{grid-column:1/-1}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-hero h1,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-editorialmasthead h1{line-height:1.14}
/* V5 failed-batch regression repair: preserve the committed Swiss register signature at every viewport. */
.asa-v7-page[data-asa-register=basel-severe]{position:relative}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-featuregrid>h2{box-sizing:border-box;min-width:0;max-width:100%;padding-inline-end:var(--asa-space-xl);font-size:clamp(2rem,3.5vw,3.5rem);overflow-wrap:break-word}
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar{display:grid;grid-template-columns:3fr 6fr 3fr;border-top:.55rem solid var(--asa-color-accent)}
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar>.asa-v7-brand{grid-column:1;padding-inline-start:var(--asa-space-xs)}
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar>.asa-v7-nav-links{grid-column:2;justify-content:flex-start;border-left:1px solid var(--asa-color-fg);padding-inline-start:var(--asa-space-md)}
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar>.asa-v7-button{grid-column:3;justify-self:end}
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-register-ornament{display:block;inset:0 auto 0 25%;border-left:1px solid color-mix(in srgb,var(--asa-color-fg) 30%,transparent)}

@media(min-width:761px){
.asa-v7-page[data-asa-register=zurich-constructive]{display:grid;grid-template-columns:repeat(12,minmax(0,1fr))}
.asa-v7-page[data-asa-register=zurich-constructive]>.asa-v7-component{grid-column:1/-1;width:auto;max-width:none;margin:0}
.asa-v7-page[data-asa-register=zurich-constructive]>.asa-v7-navbar{grid-row:1}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=marketing]>.asa-v7-hero{z-index:1;grid-column:1/10;grid-row:2;padding-right:12%}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=marketing]>.asa-v7-mediasection{z-index:2;grid-column:8/-1;grid-row:2;align-self:center;margin-top:18%;margin-bottom:-12%;padding-left:0;background:var(--asa-color-bg);box-shadow:-.55rem .55rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=marketing]>.asa-v7-featuregrid{grid-row:3;padding-top:calc(var(--asa-space-2xl) + var(--asa-space-xl))}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=marketing]>.asa-v7-cta{grid-row:4}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=marketing]>.asa-v7-footer{grid-row:5}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-editorialmasthead{z-index:1;grid-column:1/10;grid-row:2;padding-right:10%}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection{z-index:2;grid-column:8/-1;grid-row:2;align-self:end;margin-bottom:-15%;padding-left:0;background:var(--asa-color-bg);box-shadow:-.55rem .55rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-storyindex{grid-row:3;padding-top:calc(var(--asa-space-2xl) + var(--asa-space-xl))}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-articlebody{grid-row:4}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-footer{grid-row:5}
}

@media(max-width:980px){
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar{display:grid;grid-template-columns:4.5rem minmax(0,1fr) auto}
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar>.asa-v7-brand{grid-column:1}.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar>.asa-v7-button{grid-column:3;margin:0}
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-navbar>.asa-v7-nav-links{grid-column:2/-1;order:initial;width:auto;border-top:1px solid var(--asa-color-fg);overflow:visible}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-featuregrid{display:grid;grid-template-columns:4.5rem minmax(0,1fr);column-gap:var(--asa-space-md)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-featuregrid>h2{grid-column:1;max-height:none;margin:0 auto;padding-inline-end:0;font-size:clamp(1.25rem,3.5vw,2rem);white-space:nowrap;writing-mode:vertical-rl;transform:rotate(180deg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-feature-list{grid-column:2;margin-top:0;border-left:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-featuregrid::before{left:calc(var(--asa-grid-gutter) + 4.5rem)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-storyindex{display:grid;grid-template-columns:4.5rem minmax(0,1fr);column-gap:var(--asa-space-md)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro{grid-column:1;padding-top:var(--asa-space-md);border-right:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro h2{max-height:15rem;margin-inline:auto;font-size:clamp(2rem,5vw,3.5rem);writing-mode:vertical-rl;transform:rotate(180deg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro p{display:none}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list{grid-column:2;border-left:0}
}

@media(max-width:760px){
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-register-ornament{left:4.5rem}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero{display:grid;grid-template-columns:4.5rem minmax(0,1fr);padding-inline:var(--asa-space-sm);min-height:0}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero-copy{grid-column:2;padding-inline-start:var(--asa-space-md);border-left:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero::before{left:calc(var(--asa-space-sm) + 4.25rem);width:.35rem}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-hero::after{display:block;top:var(--asa-space-lg);left:calc(var(--asa-space-sm) + 1rem)}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid{display:grid;grid-template-columns:4.5rem minmax(0,1fr);column-gap:var(--asa-space-md)}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid>h2{grid-column:1;max-height:16rem;margin:0 auto;font-size:clamp(2rem,9vw,3rem);writing-mode:vertical-rl;transform:rotate(180deg)}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-feature-list{grid-column:2;display:grid;margin-top:0;border-left:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=basel-severe] .asa-v7-featuregrid::before{left:calc(var(--asa-grid-gutter) + 4.5rem)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-storyindex{display:grid;grid-template-columns:4.5rem minmax(0,1fr)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-index-intro h2{max-height:15rem;margin-inline:auto;writing-mode:vertical-rl;transform:rotate(180deg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list article{display:grid;grid-template-columns:3.5rem minmax(0,1fr);gap:var(--asa-space-xs) var(--asa-space-sm)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-meta{grid-column:1;grid-row:1/3}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list h3{grid-column:2}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-story-list article>p{grid-column:2;margin-top:0}

.asa-v7-page[data-asa-register=zurich-constructive]>.asa-v7-navbar{display:grid;grid-template-columns:4rem minmax(0,1fr) auto;border-bottom:.55rem solid var(--asa-color-accent)}
.asa-v7-page[data-asa-register=zurich-constructive]>.asa-v7-navbar>.asa-v7-brand{grid-column:1}.asa-v7-page[data-asa-register=zurich-constructive]>.asa-v7-navbar>.asa-v7-button{grid-column:3;margin:0}.asa-v7-page[data-asa-register=zurich-constructive]>.asa-v7-navbar>.asa-v7-nav-links{grid-column:2/-1;order:initial;width:auto;overflow:visible}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero{display:grid;grid-template-columns:4rem minmax(0,1fr);padding-inline:var(--asa-space-sm);overflow:visible}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero::before{right:auto;left:calc(var(--asa-space-sm) + 3.75rem);width:.35rem}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-hero-copy{grid-column:2;padding-inline-start:var(--asa-space-sm)}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric{grid-column:1/-1;width:calc(100% - 4rem);min-height:12rem;margin:-1rem 0 0 4rem;transform:translateX(-.5rem);box-shadow:-.5rem .5rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric strong{line-height:1;padding-block:.06em}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-mediasection{display:grid;grid-template-columns:3.5rem minmax(0,1fr);margin-top:-1.5rem;padding-top:0}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-mediasection>.asa-v7-heading,.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-mediasection>figcaption{grid-column:2}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-media-frame{grid-column:1/-1;min-height:22rem;box-shadow:.5rem .5rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead{min-height:38rem;padding-bottom:9rem}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead::before{top:37%;right:-8%;bottom:4%;left:28%;opacity:.72}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorialmasthead::after{display:block;right:var(--asa-space-sm);bottom:3%;writing-mode:horizontal-tb}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorial-deck{grid-column:2/10;transform:translateY(2rem)}
}
/* Whole-page regression: Zurich's decorative overflow mask must not shave the metric glyph cap. */
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric{padding-top:calc(var(--asa-space-lg) + .5rem)}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-metric strong{line-height:1}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric{padding-top:calc(var(--asa-space-lg) + .5rem)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-metric strong{line-height:1}
/* Top-level full bleed already owns the viewport; negative gutters clipped its outer pixels. */
.asa-v7-page>.asa-v7-mediasection.is-full-bleed{width:100%;max-width:none;margin-inline:0}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-gallery.asa-v7-component{width:auto;max-width:100%}
@media(min-width:981px){.asa-v7-page[data-asa-register=net-art]>.asa-v7-gallery.asa-v7-component{transform:translateX(-.5rem) rotate(.65deg)}}
@media(max-width:980px){.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-feature-list li:nth-child(even){transform:none}}
@media(min-width:981px){.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-feature-list li:nth-child(even){width:92%}}
/* Whole-page human-review repairs: keep register ornament expressive without crossing visitor copy. */
@media(max-width:760px){
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-footer{grid-template-columns:1fr;gap:var(--asa-space-lg)}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-footer small{text-align:start}
.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-story-list article{display:grid;grid-template-columns:5rem minmax(0,1fr);gap:var(--asa-space-sm)}
.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-story-meta{grid-column:1;grid-row:1/3}.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-story-list h3{grid-column:2;grid-row:1}.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-story-list article>p{grid-column:2;grid-row:2;margin-top:0}
.asa-v7-page[data-asa-register=engraved-stationery][data-asa-kind=editorial] .asa-v7-story-list article{column-gap:var(--asa-space-md)}
}
@media(max-width:980px){.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-gallery-items{display:grid;grid-template-columns:1fr;overflow:visible;-webkit-mask-image:none;mask-image:none}.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-gallery .asa-v7-mediasection{min-width:0}}
@media(min-width:761px){.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-story-list article{grid-template-columns:minmax(0,1fr) 8rem minmax(0,1fr);column-gap:var(--asa-space-md)}}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-featuregrid::before,.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-featuregrid::before,.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-featuregrid::before{left:0;width:.5rem}
.asa-v7-page[data-asa-register=swiss-gone-feral] .asa-v7-feature-list li:nth-child(even){width:auto;margin-left:0;transform:none;background:color-mix(in srgb,var(--asa-color-accent) 9%,transparent)}
/* The poster masthead deliberately clips its geometry, never its editorial copy. Grid items default to
   an auto minimum width; without this exception the deck's min-content box can cross the clipped edge. */
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorial-deck{box-sizing:border-box;min-width:0;max-width:100%;overflow-wrap:normal;word-break:normal}
/* Whole-page rubric-v3 repair: narrow layouts retain register grammar without using copy as ornament. */
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-register-ornament{display:none}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-story-list h3,.asa-v7-page[data-asa-register=engraved-stationery][data-asa-kind=editorial] .asa-v7-story-list h3{line-height:1.18}
.asa-v7-page[data-asa-register=streamline-moderne][data-asa-kind=editorial] .asa-v7-story-list h3 a,.asa-v7-page[data-asa-register=engraved-stationery][data-asa-kind=editorial] .asa-v7-story-list h3 a{text-decoration-thickness:1px;text-underline-offset:.12em;text-decoration-skip-ink:auto}
@media(max-width:760px){
.asa-v7-page[data-asa-register=basel-severe]>.asa-v7-register-ornament{display:none}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy{grid-template-columns:1fr}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-lede,.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-hero-copy>.asa-v7-actions{grid-column:1;padding-inline-start:0}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li:nth-child(n){grid-column:1/-1;grid-template-columns:2.5rem minmax(0,1fr);width:auto;min-height:0}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li:nth-child(n)>.asa-v7-badge{grid-column:1;grid-row:1}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li:nth-child(n)>h3{grid-column:2;grid-row:1}
.asa-v7-page[data-asa-archetype=swiss-modernist] .asa-v7-feature-list li:nth-child(n)>p{grid-column:2;grid-row:2}
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-feature-list{transform:none}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-mediasection{display:grid;grid-template-columns:1fr;margin-top:0;row-gap:var(--asa-space-sm)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-mediasection>h2{grid-column:1;grid-row:1;margin:0;text-align:left}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-mediasection>.asa-v7-media-frame{grid-column:1;grid-row:2}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-mediasection>figcaption{grid-column:1;grid-row:3;text-align:left}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial] .asa-v7-editorial-byline{z-index:2;width:max-content;max-width:100%;padding:.35rem .45rem;background:var(--asa-color-bg)}
}
/* At the 768px review viewport the poster-field overlay is only five page tracks wide. Its desktop
   7/5 internal split can give the media heading less than one word of measure, so recompose the
   contents vertically while retaining the top-level overlap and accent shadow. */
@media(min-width:761px) and (max-width:980px){
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection{display:grid;grid-template-columns:1fr;row-gap:var(--asa-space-sm);padding-right:var(--asa-grid-gutter)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>h2{grid-column:1;grid-row:1;margin:0;max-width:100%;overflow-wrap:break-word}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>.asa-v7-media-frame{grid-column:1;grid-row:2;min-height:18rem}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>figcaption{grid-column:1;grid-row:3}
}
@media(max-width:760px){
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-metric{width:auto;margin-inline:0;grid-template-columns:minmax(0,1fr)}
.asa-v7-page[data-asa-register=terminal] .asa-v7-metric,.asa-v7-page[data-asa-register=net-art] .asa-v7-metric{grid-template-columns:minmax(0,1fr)}
}
.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-editorialmasthead h1{width:100%;max-width:100%;font-size:min(clamp(3.5rem,7vw,7rem),var(--asa-v7-word-cap,99rem));line-height:1.08}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-editorialmasthead h1[data-asa-copy-size=long]{font-size:min(clamp(2.6rem,6vw,5.75rem),var(--asa-v7-word-cap,99rem))}
@media(max-width:980px){.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-editorialmasthead h1{font-size:min(clamp(2rem,9.5vw,4.5rem),var(--asa-v7-word-cap,99rem));line-height:1.08}}
/* First-pass human-board repair: ordinary copy and navigation always win over register ornament. */
@media(min-width:981px){
.asa-v7-page[data-asa-register=net-art]>.asa-v7-hero.asa-v7-component,.asa-v7-page[data-asa-register=net-art]>.asa-v7-editorialmasthead.asa-v7-component{grid-column:1/9;margin-inline:1.5rem}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-gallery.asa-v7-component{grid-column:9/-1;margin-inline:1.5rem;transform:translateX(.75rem) rotate(.35deg)}
.asa-v7-page[data-asa-register=net-art]>.asa-v7-featuregrid>h2{max-width:calc(100% - 8rem);font-size:clamp(1.8rem,3.1vw,3rem)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-featuregrid{display:grid;grid-template-columns:minmax(11rem,3fr) minmax(0,9fr);column-gap:var(--asa-space-xl)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-featuregrid>h2{grid-column:1;align-self:start;min-width:0;max-width:100%;margin-top:var(--asa-space-xl);padding:var(--asa-space-md);border-top:.75rem solid var(--asa-color-accent);font:800 clamp(1.1rem,1.7vw,1.65rem)/1.08 var(--asa-font-mono);letter-spacing:.04em;overflow-wrap:normal;word-break:normal;text-align:left;text-transform:uppercase}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list{grid-column:2;margin-top:var(--asa-space-xl)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list li{grid-template-columns:4rem minmax(13rem,4fr) minmax(0,7fr);column-gap:var(--asa-space-lg)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list li:not(:has(.asa-v7-badge)){grid-template-columns:minmax(0,4fr) minmax(0,7fr)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list li>h3,.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list li>p{min-width:0;overflow-wrap:anywhere}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=marketing]>.asa-v7-hero{padding-right:18%}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection{display:grid;grid-template-columns:1fr;row-gap:var(--asa-space-sm);padding-right:var(--asa-grid-gutter)}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>h2,.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>.asa-v7-media-frame,.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>figcaption{grid-column:1}
.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>h2{grid-row:1}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>.asa-v7-media-frame{grid-row:2;min-height:22rem}.asa-v7-page[data-asa-register=zurich-constructive][data-asa-kind=editorial]>.asa-v7-mediasection>figcaption{grid-row:3}
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar{grid-template-columns:minmax(0,1fr) minmax(13rem,auto) minmax(0,1fr);column-gap:var(--asa-space-xl)}
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar>.asa-v7-nav-links{padding-inline-end:var(--asa-space-md)}
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar>.asa-v7-brand{padding-inline:var(--asa-space-md)}
.asa-v7-page[data-asa-register=gatsby-maximal] .asa-v7-feature-list li{grid-template-columns:minmax(0,1fr) 7rem minmax(0,1fr);column-gap:var(--asa-space-sm);padding-inline:var(--asa-space-md)}
}
.asa-v7-page[data-asa-register=gatsby-maximal] .asa-v7-media-placeholder{position:relative;isolation:isolate;overflow:hidden;border:clamp(.65rem,1.3vw,1.1rem) double var(--asa-color-accent);background:repeating-conic-gradient(from 0deg at 50% 108%,color-mix(in srgb,var(--asa-color-accent) 72%,transparent) 0 3deg,transparent 3deg 11deg),radial-gradient(ellipse at 50% 110%,var(--asa-color-accent) 0 18%,transparent 18.5%),var(--asa-color-surface)}.asa-v7-page[data-asa-register=gatsby-maximal] .asa-v7-media-placeholder::before{content:"";position:absolute;inset:10%;border:3px solid var(--asa-color-accent);clip-path:polygon(50% 0,62% 28%,100% 38%,72% 56%,82% 100%,50% 72%,18% 100%,28% 56%,0 38%,38% 28%)}.asa-v7-page[data-asa-register=gatsby-maximal] .asa-v7-media-placeholder::after{content:"";position:absolute;top:28%;left:50%;width:24%;aspect-ratio:1;border:8px double var(--asa-color-fg);background:var(--asa-color-bg);transform:translateX(-50%) rotate(45deg)}
.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-story-list article{grid-template-columns:9rem minmax(0,1fr)}
.asa-v7-page[data-asa-register=net-art][data-asa-kind=editorial] .asa-v7-story-meta{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:.4rem;white-space:nowrap}
.asa-v7-page[data-asa-register=streamline-moderne] .asa-v7-featuregrid::before{display:none}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));align-items:start}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li:nth-child(1){grid-column:1/7}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li:nth-child(2){grid-column:4/10}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li:nth-child(3){grid-column:7/-1}
@media(min-width:981px){
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-featuregrid{display:grid;grid-template-columns:5.5rem minmax(0,1fr);column-gap:var(--asa-space-lg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-featuregrid>h2{grid-column:1;max-height:18rem;margin:0 auto;padding:0;font-size:clamp(1.5rem,2.2vw,2.5rem);white-space:nowrap;overflow-wrap:normal;writing-mode:vertical-rl;transform:rotate(180deg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-feature-list{grid-column:2;margin-top:0;border-left:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing] .asa-v7-featuregrid::before{left:calc(var(--asa-grid-gutter) + 5.5rem)}
}
@media(max-width:980px){
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar{gap:var(--asa-space-sm) var(--asa-space-lg)}
.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list{grid-template-columns:1fr}.asa-v7-page[data-asa-register=contemporary-revival] .asa-v7-feature-list li:nth-child(n){grid-column:1;transform:none}
}
@media(max-width:760px){
.asa-v7-page[data-asa-register=engraved-stationery] .asa-v7-featuregrid::before{display:none}
.asa-v7-page[data-asa-register=metropolis-noir][data-asa-kind=editorial] .asa-v7-story-list article{display:block}.asa-v7-page[data-asa-register=metropolis-noir][data-asa-kind=editorial] .asa-v7-story-meta{display:flex;flex-wrap:wrap;justify-content:flex-start;gap:.35rem .75rem;margin-bottom:var(--asa-space-sm);white-space:normal}
}
/* Repair-v2: close the remaining disputed mechanics and raise Swiss family separation without
   changing topology, copy, assets, or the governed register contract. */
.asa-v7-page[data-asa-register=zurich-constructive] .asa-v7-bound-media{object-fit:contain}
.asa-v7-page[data-asa-register=gatsby-maximal][data-asa-kind=editorial] .asa-v7-story-list h3{padding-bottom:.18em;border-bottom:1px solid var(--asa-color-accent);line-height:1.18}
.asa-v7-page[data-asa-register=gatsby-maximal][data-asa-kind=editorial] .asa-v7-story-list h3 a{text-decoration:none}
@media(min-width:981px){
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar{grid-template-columns:auto auto minmax(2rem,1fr) auto;column-gap:var(--asa-space-xl)}
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar>.asa-v7-nav-links{grid-column:1;justify-self:start;padding-inline-end:0}
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar>.asa-v7-brand{grid-column:2;padding-inline:0}
.asa-v7-page[data-asa-register=engraved-stationery]>.asa-v7-navbar>.asa-v7-button{grid-column:4}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing]>.asa-v7-cta{position:relative;display:grid;grid-template-columns:2fr 7fr 3fr;gap:var(--asa-space-lg);padding-left:calc(var(--asa-grid-gutter) + 5.5rem);text-align:left}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing]>.asa-v7-cta::before{content:"B—03";position:absolute;inset:0 auto 0 var(--asa-grid-gutter);display:grid;width:5.5rem;place-items:center;border-right:1px solid var(--asa-color-fg);color:var(--asa-color-accent);font:800 .72rem/1 var(--asa-font-mono);letter-spacing:.12em;writing-mode:vertical-rl;transform:rotate(180deg)}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing]>.asa-v7-cta>div{grid-column:1/3}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=marketing]>.asa-v7-cta>.asa-v7-button{grid-column:3;align-self:start;justify-self:end}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-article-sections>section{grid-template-columns:minmax(5rem,2fr) minmax(11rem,3fr) minmax(0,7fr);width:auto}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-article-sections>section:nth-child(2){margin-left:8.333%}.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-article-sections>section:nth-child(3){margin-left:16.666%}
.asa-v7-page[data-asa-register=basel-severe][data-asa-kind=editorial] .asa-v7-article-section-number{margin:0;color:var(--asa-color-accent);font:800 clamp(3.5rem,6vw,6rem)/.78 var(--asa-font-display);letter-spacing:-.08em}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial]>.asa-v7-storyindex{position:relative;padding-top:calc(var(--asa-space-2xl) + 2.75rem)}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial]>.asa-v7-storyindex::before{content:"A—05A  CONTENT INVENTORY  /  03 RECORDS";position:absolute;top:0;right:0;left:0;padding:.7rem var(--asa-grid-gutter);background:var(--asa-color-accent);color:#fff;font:800 .7rem/1 var(--asa-font-mono);letter-spacing:.12em}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-story-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-story-list>li{padding:0;border-right:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-story-list article{display:grid;grid-template-rows:auto auto 1fr;min-height:18rem}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-story-meta,.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-story-list h3,.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-story-list article>p{padding:var(--asa-space-md)}
.asa-v7-page[data-asa-register=corporate-international][data-asa-kind=editorial] .asa-v7-story-list h3{margin:0;border-bottom:1px solid var(--asa-color-fg)}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=editorial] .asa-v7-story-list{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));border-top:0}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=editorial] .asa-v7-story-list>li{grid-column:1/7;border:1px solid var(--asa-color-fg);background:var(--asa-color-surface);box-shadow:.45rem .45rem 0 var(--asa-color-accent)}
.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=editorial] .asa-v7-story-list>li:nth-child(2){grid-column:4/10}.asa-v7-page[data-asa-register=contemporary-revival][data-asa-kind=editorial] .asa-v7-story-list>li:nth-child(3){grid-column:7/-1}
}
@media(max-width:760px){
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-list article{grid-template-columns:5rem minmax(0,1fr);column-gap:var(--asa-space-sm)}
.asa-v7-page[data-asa-archetype=art-deco-luxe] .asa-v7-story-meta{min-width:0;padding-inline-end:.35rem;white-space:normal;overflow-wrap:normal}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list li:has(.asa-v7-badge){grid-template-columns:6.5rem minmax(0,1fr);column-gap:var(--asa-space-sm)}
.asa-v7-page[data-asa-register=corporate-international] .asa-v7-feature-list .asa-v7-badge{min-width:0;font-size:.65rem;white-space:normal;overflow-wrap:normal}
}
/* Accepted repair-v2 baseline cleanup: retain the reviewed composition while closing the three isolated,
   non-consensus defects recorded by the final full-page human board. */
.asa-v7-page[data-asa-register=swiss-gone-feral][data-asa-kind=editorial] .asa-v7-story-meta{flex-wrap:wrap;justify-content:flex-start;gap:.3rem .75rem}
.asa-v7-link-footer{display:inline-grid;grid-template-columns:minmax(0,1fr) auto;column-gap:.45em;align-items:center;width:fit-content;max-width:100%;vertical-align:top}
/* Centered, not end-aligned: bottom-anchoring the affordance glyph rendered it as a stray
   subscript under every footer link (round v3, reviewer-a, multiple items). */
.asa-v7-link-footer::after{align-self:center;margin-inline-start:0;white-space:nowrap}
@media(min-width:981px){
.asa-v7-page[data-asa-register=gatsby-maximal]>.asa-v7-navbar{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);column-gap:clamp(2rem,4vw,4rem)}
.asa-v7-page[data-asa-register=gatsby-maximal]>.asa-v7-navbar>.asa-v7-nav-links{justify-self:start;padding-inline-end:var(--asa-space-md)}
}
${V7_EXPANSION_FAMILY_CSS}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.asa-v7-button,.asa-v7-link,.asa-v7-link::after{transition:none}.asa-v7-ticker-track{display:none!important;animation:none}.asa-v7-ticker-static{display:flex!important}.asa-v7-background-media video{display:none!important}.asa-v7-lottie-canvas{display:none!important}.asa-v7-lottie-poster{opacity:1!important}}
`;
}
export function renderCompiledPage(page, ds, assets = []) {
    if (page.identity.archetypeId !== ds.meta.archetypeId) {
        throw new Error(`Compiled page archetype ${page.identity.archetypeId} does not match DesignSystem ${ds.meta.archetypeId}.`);
    }
    const assetDiagnostics = validateRenderableAssets(page, assets);
    if (assetDiagnostics.length > 0)
        throw new Error(assetDiagnostics.map((item) => `${item.code}: ${item.message}`).join("; "));
    const baseCss = page.escapeFragment
        ? `${renderV7Css(ds)}${scopeFragmentCss(page.escapeFragment.css, page.escapeFragment.scope)}`
        : renderV7Css(ds);
    const css = `${baseCss}${renderNodeCompositionCss(page.nodes)}`;
    const body = renderToString(createPageVNode(page, assets, ds.layout));
    const title = renderToString(h("title", {}, page.title));
    const html = `<!doctype html><html lang="${page.locale}" dir="${page.direction}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${title}<style>${css}</style></head><body>${body}</body></html>`;
    return { html, body, css };
}
//# sourceMappingURL=renderer-preact.js.map
