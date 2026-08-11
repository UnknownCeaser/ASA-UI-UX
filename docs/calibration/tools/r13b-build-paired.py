"""
Round 13b — merge the control and treatment packets into one paired review batch.

Same design as r11's pairing (one batch, same reviewer scores both members of every pair, arm
unguessable from position or filename), with two r13 changes: the arms are named for what they are
(`control` = ASA_V7_DELIVERABLES=off, `treatment` = shipped engine), and the unblinding key
(mapping.json) is written OUTSIDE the tree reviewers read — r11 left it at the tree root, which is
handing the answer sheet to the person being tested and trusting them not to look.

    python3 docs/calibration/tools/r13-build-paired.py <control-packet> <treatment-packet> <out-tree> <mapping-out>

Blind ids are a digest of (batch, arm, itemId): deterministic, so the tree can be rebuilt exactly,
and opaque, so nothing about the arm leaks. Evidence filenames carry ONLY the viewport (the r11
leak lesson: node-id-derived names told a reviewer which board they were on for 5 of 6 briefs).
"""
import hashlib, json, os, shutil, sys

BATCH = "v7-r13b-paired"


def blind_id(arm, item_id):
    return hashlib.sha256(f"{BATCH}|{arm}|{item_id}".encode()).hexdigest()[:16]


def load(packet):
    manifest = json.load(open(os.path.join(packet, "canary-manifest.json")))
    return {item["itemId"]: item for item in manifest["items"]}


def main():
    if len(sys.argv) < 5:
        raise SystemExit(__doc__)
    control_path, treatment_path, out, mapping_out = sys.argv[1:5]
    arms = {"control": (control_path, load(control_path)), "treatment": (treatment_path, load(treatment_path))}

    paired = sorted(set(arms["control"][1]) & set(arms["treatment"][1]))
    unpaired = sorted((set(arms["control"][1]) | set(arms["treatment"][1])) - set(paired))
    print(f"paired briefs: {len(paired)} -> {len(paired) * 2} items")
    for item_id in paired:
        print(f"   {item_id}")
    if unpaired:
        # Never silent: a dropped cell has to be visible, or the board quietly shrinks.
        print(f"dropped as unpaired: {', '.join(unpaired)}")

    if os.path.exists(out):
        shutil.rmtree(out)
    os.makedirs(out)

    entries = []
    for arm, (packet, items) in arms.items():
        for item_id in paired:
            item = items[item_id]
            bid = blind_id(arm, item_id)
            renamed = []
            detail = 0
            for evidence in item["reviewEvidence"]:
                kind = evidence["id"].partition(":")[0]
                images = []
                for image in evidence["images"]:
                    src = os.path.join(packet, image["path"])
                    ext = os.path.splitext(image["path"])[1]
                    viewport = image.get("viewport")
                    if kind == "viewport":
                        dst_name = f"page-{viewport}{ext}"
                        label = f"Full page — {viewport}"
                    else:
                        detail += 1
                        dst_name = f"detail-{detail:02d}{'-' + viewport if viewport else ''}{ext}"
                        label = f"Detail {detail:02d}" + (f" — {viewport}" if viewport else "")
                    os.makedirs(os.path.join(out, "blinded", bid), exist_ok=True)
                    shutil.copyfile(src, os.path.join(out, "blinded", bid, dst_name))
                    images.append({"path": dst_name, **({"viewport": viewport} if viewport else {})})
                renamed.append({"id": f"{kind}:{len(renamed) + 1}", "label": label, "kind": kind, "images": images})
            entries.append({
                "blindId": bid,
                "arm": arm,
                "itemId": item_id,
                "reviewEvidence": renamed,
                "verifierRubric": item.get("verifierRubric", []),
            })

    # Order by a digest of the blind id, so arm and brief are both unguessable from position.
    entries.sort(key=lambda e: hashlib.sha256(e["blindId"].encode()).hexdigest())

    mapping = [{"reviewerId": r, "blindId": e["blindId"], "itemId": e["itemId"], "arm": e["arm"]}
               for e in entries for r in ("reviewer-a", "reviewer-b")]
    json.dump(mapping, open(mapping_out, "w"), indent=2)
    # The reviewer-facing index carries no itemId and no arm — blind ids and evidence only.
    json.dump({"batchId": BATCH, "items": [{k: v for k, v in e.items() if k not in ("arm", "itemId")} for e in entries]},
              open(os.path.join(out, "review-index.json"), "w"), indent=2)
    # The archival index (with itemId, without arm) sits beside the mapping, not in the tree.
    json.dump({"batchId": BATCH, "paired": paired, "dropped": unpaired,
               "items": [{k: v for k, v in e.items() if k != "arm"} for e in entries]},
              open(os.path.join(os.path.dirname(mapping_out) or ".", "v7-r13b-review-archive.json"), "w"), indent=2)

    for reviewer in ("reviewer-a", "reviewer-b"):
        os.makedirs(os.path.join(out, "labels", reviewer), exist_ok=True)

    print(f"\nbatch {BATCH}: {len(entries)} items, 2 reviewers, tree at {out}; mapping at {mapping_out}")


if __name__ == "__main__":
    main()
