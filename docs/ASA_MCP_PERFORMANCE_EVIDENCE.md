# ASA MCP performance evidence

Performance promotion uses measurements from production or a staging environment with production-equivalent topology. Synthetic unit timings are not rollout evidence.

Assess a captured evidence file with:

```sh
npm run mcp:assess-performance -- evidence.json result.json
```

The evidence records immutable server/client versions, a root-relative deployment-configuration artifact and digest, a root-relative raw timing trace and digest, warm and cold preview durations, single-candidate durations, and concurrent three-candidate samples. The assessor reads both referenced files, rejects remote, absolute, traversing, missing, symlink-escaped, or digest-mismatched evidence, and reports the verified byte count. Run it from the artifact root. At least 30 warm previews, 10 cold previews, 20 single candidates, and 10 candidate sets are required.

Byte verification proves the measured inputs are present and immutable. It does not by itself prove that the named environment has production-equivalent topology; deployment qualification must establish that separately.

Promotion targets are:

- warm preview p95 ≤ 3,000 ms;
- cold preview p95 ≤ 8,000 ms;
- concurrent three-candidate p95 ≤ 2.5× the single-candidate median.

Every candidate-set sample must explicitly state `candidateCount: 3` and `concurrent: true`. Client-reported usage is either a non-negative token/cost record or `null`. Missing cost is counted as unpriced; it is never converted to zero.
