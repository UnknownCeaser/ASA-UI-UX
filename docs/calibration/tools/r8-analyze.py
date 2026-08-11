"""
Round 8 adjudication — written before any label exists, so it cannot be tuned to the result.

The two pre-registered rules are absolute counts of an observable event:

  PRIMARY   zero of 16 labels may cite an image colour foreign to the page,
            and zero may cite a bound image letterboxed inside its frame.
  SECONDARY `broken-or-missing-asset` must fall from 13/16 to <= 8/16.

Citation detection is a regex over the reviewer's own prose, which is my classification and not
theirs, so every match is PRINTED IN FULL. The counts are only trustworthy if the quoted sentences
actually say what the rule claims — read them before believing the verdict.
"""
import json, glob, os, re, sys, statistics

PACKET = sys.argv[1] if len(sys.argv) > 1 else "output/v7-r8"

# A colour on the picture that the page uses nowhere else. Phrasings taken from r7b's own labels
# ("appears nowhere else in the navy-and-cyan palette", "the lime cast clashes with", "a colour
# family the page uses nowhere else") rather than invented.
FOREIGN_COLOUR = re.compile(
    r"(appears?|exists?|used)\s+(in\s+)?no(where)?\s+(other|else)"
    r"|nowhere else in the|no other element|absent from the rest of the palette"
    r"|colour family the page uses nowhere|clash(es|ing)? (hard )?with the .{0,24}palette"
    r"|cast (clashes|contradicts)|contradicts the .{0,24}palette",
    re.I)

# Bars inside a frame: pillarbox, letterbox, matte, gutter.
LETTERBOX = re.compile(
    r"pillarbox|letterbox|black bars?|black gutter|inset inside a visible black"
    r"|black matte|mis-?fitted inside|does not fill its (own )?frame|gutter inside",
    re.I)

def sentences(text):
    return [s.strip() for s in re.split(r"\s\|\s|(?<=[.])\s+", text or "") if s.strip()]

mapping = json.load(open(os.path.join(PACKET, "mapping.json")))
key = {(m["reviewerId"], m["blindId"]): m for m in mapping}

labels = []
for path in sorted(glob.glob(os.path.join(PACKET, "blinded", "*", "labels", "*.json"))):
    reviewer = path.split(os.sep)[-3]
    d = json.load(open(path))
    meta = key.get((reviewer, d["blindId"]))
    if not meta:
        print(f"!! no mapping for {reviewer}/{d['blindId']}")
        continue
    labels.append((reviewer, meta["itemId"], d))

print(f"labels: {len(labels)}\n")

foreign_hits, letterbox_hits = [], []
for reviewer, item, d in labels:
    for s in sentences(d.get("rationale", "")):
        if FOREIGN_COLOUR.search(s):
            foreign_hits.append((reviewer, item, s))
        if LETTERBOX.search(s):
            letterbox_hits.append((reviewer, item, s))

def report(title, hits):
    cited = {(r, i) for r, i, _ in hits}
    print(f"=== {title}: {len(cited)} of {len(labels)} labels ===")
    for r, i, s in hits:
        print(f"   [{r} / {i}] {s[:240]}")
    print()
    return len(cited)

n_foreign = report("PRIMARY A — image colour foreign to the page", foreign_hits)
n_letterbox = report("PRIMARY B — bound image letterboxed in its frame", letterbox_hits)

defects = {}
for _, _, d in labels:
    for tag in d.get("defects", []):
        defects[tag] = defects.get(tag, 0) + 1
n_asset = defects.get("broken-or-missing-asset", 0)

print("=== defect profile ===")
for tag, count in sorted(defects.items(), key=lambda kv: -kv[1]):
    print(f"   {count:3}  {tag}")

print("\n=== rubric (recorded, NOT gated) ===")
for field in ("archetypeFidelity", "signatureLegibility", "genericity", "hierarchyUsability", "responsiveCoherence", "confidence"):
    values = [d[field] for _, _, d in labels if field in d]
    if values:
        print(f"   {field:22} mean {statistics.mean(values):.2f}   {sorted(values)}")
release = [bool(d.get("releaseWorthy")) for _, _, d in labels]
print(f"   {'releaseWorthy':22} {sum(release)}/{len(release)}")

by_item = {}
for reviewer, item, d in labels:
    by_item.setdefault(item, []).append(bool(d.get("releaseWorthy")))
agree = sum(1 for v in by_item.values() if len(v) == 2 and v[0] == v[1])
print(f"   {'reviewer agreement':22} {agree}/{len(by_item)} items")

print("\n" + "=" * 72)
primary = (n_foreign == 0 and n_letterbox == 0)
secondary = (n_asset <= 8)
print(f"PRIMARY   zero foreign-colour and zero letterbox citations : "
      f"{n_foreign} + {n_letterbox}  ->  {'HOLDS' if primary else 'REFUTED'}")
print(f"SECONDARY broken-or-missing-asset <= 8/16                  : "
      f"{n_asset}/{len(labels)}  ->  {'MET' if secondary else 'NOT MET'}")
print("=" * 72)
print("\nRead the quoted sentences above before accepting either verdict.")
