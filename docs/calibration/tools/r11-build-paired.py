"""
Merge two arms into one paired review batch.

A paired board is the only design that can see an effect this size — r7b established that comparing
across separate batches cannot, because reviewer-level and brief-level variance swamp it. So both
arms go into ONE batch, the same reviewer scores both members of every pair, and the arm is not
guessable from position.

Only briefs present in BOTH arms are included. An unpaired cell would give one board an extra page
and break the symmetry the whole comparison rests on.

    python3 docs/calibration/tools/r11-build-paired.py <arm-a-packet> <arm-b-packet> <out-packet>

Blind ids are a digest of (batch, arm, itemId) — deterministic, so the tree can be rebuilt exactly,
and opaque, so nothing about the arm leaks through the id. Interleaving is by a digest of the item id
rather than arm order, so a reviewer cannot infer the arm from where a page sits in the list.
"""
import hashlib, json, os, shutil, sys

BATCH = "v7-r11-paired"


def blind_id(arm, item_id):
    return hashlib.sha256(f"{BATCH}|{arm}|{item_id}".encode()).hexdigest()[:16]


def load(packet):
    manifest = json.load(open(os.path.join(packet, "canary-manifest.json")))
    return {item["itemId"]: item for item in manifest["items"]}


def main():
    if len(sys.argv) < 4:
        raise SystemExit(__doc__)
    arm_a_path, arm_b_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
    arms = {"r10": (arm_a_path, load(arm_a_path)), "r11": (arm_b_path, load(arm_b_path))}

    paired = sorted(set(arms["r10"][1]) & set(arms["r11"][1]))
    unpaired = sorted((set(arms["r10"][1]) | set(arms["r11"][1])) - set(paired))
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
            # Names must carry NOTHING about the item — not the brief, not the arm, and above all not
            # the node ids. The first version of this used the evidence id, which is derived from the
            # node id, and the authored arm names its own nodes: `section-map_routes`,
            # `section-floorplan_level3`, `section-figure_lending`. That told a reviewer which board
            # they were looking at on 5 of 6 briefs, and named the very deliverable under test. Only
            # the viewport survives, because a reviewer has to know which width they are judging.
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
    json.dump(mapping, open(os.path.join(out, "mapping.json"), "w"), indent=2)
    json.dump({"batchId": BATCH, "paired": paired, "dropped": unpaired,
               "items": [{k: v for k, v in e.items() if k != "arm"} for e in entries]},
              open(os.path.join(out, "review-index.json"), "w"), indent=2)

    for reviewer in ("reviewer-a", "reviewer-b"):
        os.makedirs(os.path.join(out, "labels", reviewer), exist_ok=True)

    print(f"\nbatch {BATCH}: {len(entries)} items, 2 reviewers, tree at {out}")


if __name__ == "__main__":
    main()
