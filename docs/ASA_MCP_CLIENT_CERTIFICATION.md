# ASA MCP client certification

ASA does not infer expressive support from a client brand, tool-capable sampling advertisement, or a synthetic capability flag. Each real
Claude Code, Codex CLI, or Gemini CLI version must run the same stdio and Streamable HTTP matrix and
produce an immutable evidence envelope before its exact MCP `clientInfo.name@clientInfo.version` can enter
`ASA_MCP_EXPRESSIVE_CLIENTS`.

## Safe host setup

Use session- or project-scoped configuration. Do not alter ASA or add a runtime client adapter:

- Claude Code supports a session-only server file through `--mcp-config` together with
  `--strict-mcp-config`. Point a stdio entry at `npm run mcp:stdio` from this repository. Use a second
  run pointed at the deployed `/mcp` URL for Streamable HTTP.
- Codex CLI supports the same stdio and HTTP server definitions through invocation-time `-c`
  overrides. Run with `--ephemeral` and `--ignore-user-config` so the certification does not depend on
  a developer's normal MCP inventory.
- Gemini CLI must use its equivalent invocation- or project-scoped MCP configuration. Record the
  exact CLI version and configuration in the evidence bundle.

Model-driven runs can consume provider quota. They are deliberately not part of `npm test` and must
be started by a release operator with appropriate credentials and a bounded spend policy.

## Required evidence

One JSON envelope is required per exact client version. Its abridged shape is shown below; this
two-check excerpt is documentation only and is not accepted as certification input:

```json
{
  "schemaVersion": 1,
  "protocolVersion": "2025-11-25",
  "client": "codex-cli",
  "clientVersion": "0.144.1",
  "serverVersion": "0.1.0",
  "startedAt": "2026-08-06T18:00:00.000Z",
  "completedAt": "2026-08-06T18:03:00.000Z",
  "checks": {
    "stdio": { "passed": true, "artifactRef": "...", "artifactDigest": "sha256:...", "recordedAt": "..." },
    "streamableHttp": { "passed": true, "artifactRef": "...", "artifactDigest": "sha256:...", "recordedAt": "..." }
  }
}
```

`checks` must contain exactly all eleven fields defined by `ASA_MCP_CONFORMANCE_CHECKS`: stdio,
Streamable HTTP, authentication, image results, visual sampling, resources, prompts, cancellation,
structured errors, draft isolation, and restart recovery. Each check points at a raw transcript or
test bundle using a workspace-root-relative local path and records its SHA-256 digest. The validator
reads those bytes and rejects absolute paths, URLs, missing files, symlink escapes, and digest
mismatches. Failed checks remain in the envelope with `passed: false`; they must not be omitted.

Validate and content-address one or more envelopes with:

```sh
npm run mcp:certify-evidence -- artifacts/mcp/codex-cli/run.json
```

Run the command from the workspace root because every `artifactRef` is resolved and confined there.

The command exits non-zero if governed certification fails. Expressive certification additionally
requires image results or compatible visual sampling. Preserve the returned run digest beside the
allowlist change and release record.

Certification proves protocol interoperability; it does not replace the eight-brief visual canary or
the 24-brief parity board.
