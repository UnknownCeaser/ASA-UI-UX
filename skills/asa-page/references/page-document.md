# PageDocument contract (schemaVersion 3)

The source of truth is `$ASA_DIR/src/core/v7/contracts.ts`; component props come from `page.sh catalog <Component>`.

```jsonc
{
  "schemaVersion": 3,
  "id": "page_steampunk",
  "kind": "marketing",                 // seeds exist for "marketing" and "editorial"
  "identity": { "archetypeId": "steampunk", "designSystemId": "steampunk", "version": 1 },
  "route": "/",
  "title": "Brassworks",
  "locale": "en",                      // optional BCP-47
  "direction": "ltr",                  // optional, "ltr" | "rtl"
  "style": {
    "registerId": "salon-opulent",     // one of the archetype's registers
    "registerVersion": 1,
    "selectionSource": "auto",
    "axes": {                          // each must sit inside the register's allowedAxes
      "density": "airy|balanced|dense",
      "ornament": "none|restrained|expressive|maximal",
      "motion": "still|subtle|expressive",
      "mediaMode": "typographic|geometric|photographic|illustrative|data",
      "typographyContrast": "restrained|contrasted|extreme",
      "asymmetry": "none|controlled|pronounced"
    }
  },
  "artistry": {
    "thesis": "One sentence: what this page must make legible.",
    "tensionPair": ["disciplined", "disruptive"],
    "signatureMoveId": "salon-opulent-marketing-signature",
    "evidenceNodeIds": ["nav_main", "hero_main"]   // existing node ids that carry the signature
  },
  "nodes": [
    {
      "id": "hero_main",               // unique; also the rendered anchor id
      "component": "Hero",
      "componentVersion": 1,
      "variant": "split",              // optional; one of the component's variants
      "placement": "flow",             // top-level only: flow | full-bleed | inset | offset-start | offset-end
      "props": { "headline": "…", "body": "…", "primaryAction": { "label": "…", "href": "#start" } },
      "bindings": { "assets": { "media": { "assetId": "hero-art", "alt": "…" } } },
      "slots": { "children": [ /* nested PageNodes, for components that declare slots */ ] }
    }
  ]
}
```

## Editing guidance

- Start from `seed`; it already satisfies the register's composition and signature. Change copy,
  variants, order and media before adding or removing components.
- `placement` is deliberately closed and unitless. `inset` narrows to a 68ch reading measure, so the
  compiler refuses it on sections with display copy (`V7_PLACEMENT_DISPLAY_TOO_NARROW`).
- Slot children are placed by their parent; `placement` on a child is an error.
- `style.axes` changes how the register expresses itself. `page.sh registers <archetypeId>` shows
  `allowedAxes` and `defaults` for each register.

## Diagnostic codes

| Group | Codes | Usual fix |
|---|---|---|
| Schema | `V7_SCHEMA_INVALID`, `V7_SCHEMA_UNSUPPORTED_VERSION`, `V7_DOCUMENT_LIMIT_EXCEEDED`, `V7_DOCUMENT_UNSAFE_VALUE` | Match the shape above; no script/URL schemes in strings. |
| Identity and style | `V7_ARCHETYPE_UNKNOWN`, `V7_REGISTER_UNKNOWN`, `V7_REGISTER_ARCHETYPE_MISMATCH`, `V7_STYLE_AXIS_INVALID` | Use ids from `asa-identity list` / `page.sh registers`. |
| Components | `V7_COMPONENT_UNKNOWN`, `V7_COMPONENT_VERSION_UNSUPPORTED`, `V7_COMPONENT_PROPS_INVALID`, `V7_COMPONENT_VARIANT_INVALID`, `V7_COMPONENT_ARCHETYPE_INCOMPATIBLE`, `V7_NODE_DUPLICATE_ID` | Read `page.sh catalog <Component>`. |
| Slots | `V7_SLOT_UNKNOWN`, `V7_SLOT_CARDINALITY`, `V7_SLOT_CHILD_INVALID` | Respect each slot's `min`/`max`/`allowedComponents`. |
| Assets | `V7_ASSET_SLOT_UNKNOWN`, `V7_ASSET_SLOT_REQUIRED`, `V7_ASSET_UNAVAILABLE`, `V7_ASSET_KIND_INVALID`, `V7_ASSET_MODE_INVALID`, `V7_ASSET_ROLE_INVALID` | Bind only declared asset slots; pass every bound id with `--asset`. |
| Fields and placement | `V7_FIELD_SPANS_INVALID`, `V7_FIELD_SPAN_ILLEGIBLE`, `V7_FIELD_TOPOLOGY_INCOMPATIBLE`, `V7_PLACEMENT_*` | Simplify spans; keep placement on top-level nodes. |
| Content | `V7_DISPLAY_TEXT_INFEASIBLE`, `V7_CONTENT_DISPLAY_UNSAFE`, `V7_CONTENT_DUPLICATE_DISPLAY`, `V7_CONTENT_HARNESS_LEAK`, `V7_CONTENT_ORCHESTRATION_LEAK` | Shorter, non-repeated display copy written for the reader. |
| Artistry | `V7_ARTISTRY_INTENT_INVALID`, `V7_DISTINCTIVENESS_GATE_FAILED`, `V7_ARTISTRY_ESCAPE_UNAPPROVED`, `V7_ARTISTRY_ESCAPE_FRAGMENT_REFUSED` | Keep evidence nodes that carry the register's signature; do not use the escape hatch. |
| Rendering | `V7_ARTIFACT_INVALID`, `V7_ARTIFACT_INCOMPLETE` | Usually a malformed asset file. |

Capture failures (`"stage":"capture"`) name the viewport and the problem in plain language, such as a
dead link, clipped display copy, overflow or contrast. Fix the document and render again.
