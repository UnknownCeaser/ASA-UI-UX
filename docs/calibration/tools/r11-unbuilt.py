"""
Round 11 adjudication — the specified-but-unbuilt detector, plus its own validation.

The rule r11 is pre-registered against is an absolute count of an observable event:

  PRIMARY  across the 4 on-axis cells, ZERO labels may cite a deliverable the brief named and the
           page did not build.

A zero from a detector that has never been shown to fire means nothing. So this script takes a
`--validate` packet as well as a `--measure` one: run it against r10's stored labels FIRST, where
the defect is known to be present in both reviewers' own words, and only believe an r11 zero after
that pass prints the known-positive sentences.

    python3 docs/calibration/tools/r11-unbuilt.py --validate docs/calibration/labels/v7-r10-paired
    python3 docs/calibration/tools/r11-unbuilt.py --measure output/v7-r11-paired

Every match is PRINTED IN FULL. The regex is my classification of the reviewer's prose, not theirs;
the counts are worth exactly as much as the sentences behind them.
"""
import json, glob, os, re, sys

# Phrasings taken from r10's OWN labels, not invented:
#   Reviewer B: "lack any concrete product visualization (no floor map, no route map, no live-status
#               display) despite those being the explicit deliverables"
#   Reviewer A: "no actual lending data anywhere despite that being a named requirement"
#               "interviews/profile only described, never delivered"
UNBUILT = re.compile(
    r"\bno (actual|concrete|real|specific) [a-z][a-z\- ]{0,40}\b(anywhere|at all|on the page|is (shown|rendered|present))?"
    r"|\bno (floor ?map|route ?map|live-?status|timetable|schedule|chart|graph|map|table|data)\b"
    r"|lacks? any concrete"
    r"|despite (those|that|it) being (the |an? )?(explicit|named|stated) (deliverable|requirement)"
    r"|only (described|mentioned|named|referenced),? (but )?never (delivered|shown|built|rendered)"
    r"|(described|mentioned|named|referenced) but never (delivered|shown|built|rendered)"
    r"|names? the deliverable (rather than|instead of) (showing|building)"
    r"|never (actually )?(shows?|renders?|delivers?) (the|any)"
    r"|promised .{0,30}but .{0,20}(absent|missing|never)",
    re.I)


def sentences(text):
    return [s.strip() for s in re.split(r"\s\|\s|(?<=[.])\s+", text or "") if s.strip()]


def load(packet):
    """Labels from either a live packet (blinded/*/labels/*.json + mapping.json) or a preserved
    labels/ tree, which has the same shape."""
    mapping_path = os.path.join(packet, "mapping.json")
    key = {}
    if os.path.exists(mapping_path):
        for m in json.load(open(mapping_path)):
            key[(m["reviewerId"], m["blindId"])] = m
    out = []
    patterns = [
        os.path.join(packet, "blinded", "*", "labels", "*.json"),
        os.path.join(packet, "labels", "*", "*.json"),
        os.path.join(packet, "*", "*.json"),
    ]
    for pattern in patterns:
        for path in sorted(glob.glob(pattern)):
            if os.path.basename(path) == "mapping.json":
                continue
            reviewer = path.split(os.sep)[-3] if "blinded" in path else path.split(os.sep)[-2]
            d = json.load(open(path))
            if "blindId" not in d:
                continue
            meta = key.get((reviewer, d["blindId"])) or {}
            out.append((reviewer, meta.get("itemId", d["blindId"]), d, meta.get("arm", "?")))
        if out:
            break
    return out


def scan(labels):
    hits = []
    for reviewer, item, d, arm in labels:
        for s in sentences(d.get("rationale", "")):
            if UNBUILT.search(s):
                hits.append((reviewer, item, s, arm))
    return hits


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "--validate"
    packet = sys.argv[2] if len(sys.argv) > 2 else "docs/calibration/labels/v7-r10-paired"
    labels = load(packet)
    hits = scan(labels)
    cited = {(r, i) for r, i, _, _ in hits}

    print(f"packet: {packet}")
    print(f"labels: {len(labels)}\n")
    print(f"=== specified-but-unbuilt: {len(cited)} of {len(labels)} labels ===")
    for r, i, s, arm in hits:
        print(f"   [{arm} / {r} / {i}] {s[:230]}")
    print()

    if mode == "--validate":
        # The instrument is only trusted once it has fired on labels where the defect is known to be
        # present. r10 is that ground truth: both reviewers named it independently and unprompted.
        ok = len(cited) >= 2
        print(f"VALIDATION: {'PASS' if ok else 'FAIL'} — detector fired on {len(cited)} r10 labels (need >= 2).")
        if not ok:
            print("A zero on r11 would be meaningless. Fix the patterns against r10's prose before measuring.")
        sys.exit(0 if ok else 1)

    print(f"PRIMARY: {'HOLDS' if not cited else 'DOES NOT HOLD'} — {len(cited)} labels cite an unbuilt deliverable (rule: 0).")
    sys.exit(0)


if __name__ == "__main__":
    main()
