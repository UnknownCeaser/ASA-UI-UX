# ASA MCP parity benchmark

The rollout board evaluates 24 held-out briefs: 12 marketing and 12 editorial, balanced across six visual families and three complexity levels. Every client is evaluated independently against frozen V5 and governed V7 controls by the same two reviewers.

## Evidence files

`arms.json` is an array of benchmark arms:

```json
{
  "briefId": "marketing-01",
  "arm": "codex-cli",
  "runId": "immutable-run-id",
  "viewports": {
    "narrow": "sha256:...",
    "medium": "sha256:...",
    "wide": "sha256:..."
  },
  "viewportArtifacts": {
    "narrow": "artifacts/parity/marketing-01/codex-narrow.png",
    "medium": "artifacts/parity/marketing-01/codex-medium.png",
    "wide": "artifacts/parity/marketing-01/codex-wide.png"
  },
  "p0Failures": []
}
```

`comparisons.json` contains two reviews for every brief/opponent pair. `presentation.leftDigest` and `rightDigest` must equal the canonical digest derived from the compared arm's three ordered viewport digests. Consequently, a SHA-shaped placeholder, swapped arm, or changed screenshot cannot be accepted as blinded evidence.

Assess a client with:

```sh
npm run mcp:assess-parity -- codex-cli arms.json comparisons.json codex-result.json
```

Run this command from the workspace root. It reads every root-relative viewport artifact, verifies its
actual SHA-256 digest, and rejects missing files, absolute/remote references, traversal, and symlink
escapes before compiling comparisons. Exit code 2 means complete evidence failed a preregistered threshold;
invalid or missing artifact bytes fail the command outright.

## Integrity rules

- Exactly one frozen-V5, governed-V7, and client arm exists for each brief.
- Run IDs are non-empty and unique.
- Every viewport digest is a SHA-256 digest.
- P0 categories and codes use the closed benchmark vocabulary.
- The panel contains exactly two stable, independent reviewer IDs.
- Both reviewers score all nine dimensions for every comparison.
- Left/right placement remains balanced and binds to the actual compared artifacts.
- Unknown briefs, arms, verdicts, opponents, and presentation positions fail closed.
- Duplicate results from one client count as one client for rollout eligibility.

## Promotion thresholds

Each client must beat governed V7 in at least 65% of 48 reviewer comparisons, meet or beat V5 in at least 50% of 48 comparisons, remain at or above 45% against V5 in both the 24 marketing and 24 editorial comparisons, and produce zero P0 failures. Expressive rollout requires two distinct clients to pass.
