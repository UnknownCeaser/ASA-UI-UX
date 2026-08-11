# ASA MCP control freeze

Stage 0 preserves the V5 and governed-V7 quality controls without running a new embedded-agent canary. The historical study manifest remains unchanged. MCP-specific visual evidence is carried in a separate `mcp-control-captures.json` overlay and is accepted only when its HTML digest matches the frozen artifact.

## Reproduce local evidence

From the ASA package root:

```sh
npm run mcp:capture-controls
npm run mcp:recover-control-provenance
npm run mcp:freeze-controls
```

`mcp:capture-controls` renders every V5 control at 390×844, 768×900, and 1440×1000, plus a wide full-page capture. Chromium is fixed to UTC, `en-US`, light color scheme, device scale factor 1, and reduced motion; HTTP and HTTPS requests are blocked. The command refuses to replace an existing capture index unless `--replace` is explicitly supplied.

`mcp:freeze-controls` inventories every source byte and writes [the canonical freeze manifest](./evidence/asa-mcp-control-freeze.json). Exit code 2 means the packet was written but remains evidence-incomplete. It is not a tooling failure and must not be converted into a passing gate.

`mcp:recover-control-provenance` reads the original immutable `calibration_v5` runs. It accepts a run only when the study's declared run-manifest digest matches and the manifest's document, compiled-page, provenance, and HTML object digests all verify. Authored variants are counted by explicit property presence—the node-origin definition, including explicit restatement—while omitted variants are inherited. Escape frequency counts documents declaring an escape hatch.

## Archive immutable bytes

```sh
npm run mcp:archive-controls
```

The archive command uses ASA's configured object store (`ASA_STORAGE=local` or `ASA_STORAGE=r2`). Objects are written beneath:

```text
tenants/_asa/control-studies/{batchId}/{sourceTreeDigest}/
```

Each existing object must match its frozen digest. Source objects are written first and `freeze-manifest.json` is committed last. Repeating an archive is idempotent. The command still exits 2 when the archived manifest reports missing evidence.

## Current packet

- Batch: `asa-v7-calibration-v5-canary`
- Items: 12 frozen V5 controls and 5 governed-V7 controls
- Files: 126
- Bytes: 28,954,355
- Source tree: `sha256:1f09a7d322a397547917a53981fe00528f2cd0ce8926d9d0c5a16b8d4960b678`
- Freeze manifest: `sha256:2cf9c1b2b9fd83ce0f0494e92c157c9548a22ff5c92ab795d0145918d896a869`
- Authored/inherited nodes: 7/18 (`0.28 / 0.72`)
- Escape hatches: 0/5 documents (`0.0`)
- Freeze status: complete, with no blockers

The freezer accepts authorship evidence only when both ratios are finite, bounded to `[0,1]`, and sum to one. Escape evidence must be a finite bounded frequency/rate, or a non-negative escape count paired with a positive node count. Metric-shaped strings, inconsistent ratios, and denominator-free counts remain blockers.
