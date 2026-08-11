"""
Materialize the blinded review tree from the packet's assignments.

The packet writes assignments into canary-manifest.json; the reviewers need them on disk, one
directory per blind id, with filenames that carry no item identity. Same shape r7b used, so the
adjudication script reads both boards identically.
"""
import json, os, shutil, sys

PACKET = sys.argv[1] if len(sys.argv) > 1 else "output/v7-r8"

manifest = json.load(open(os.path.join(PACKET, "canary-manifest.json")))
items = {item["itemId"]: item for item in manifest["items"]}

blinded = os.path.join(PACKET, "blinded")
if os.path.exists(blinded):
    shutil.rmtree(blinded)

mapping = []
for assignment in manifest["assignments"]:
    reviewer = assignment["reviewerId"]
    index = []
    for entry in assignment["items"]:
        item = items[entry["itemId"]]
        cell = os.path.join(blinded, reviewer, entry["blindId"])
        os.makedirs(cell, exist_ok=True)
        views = []
        for evidence in item["reviewEvidence"]:
            kind, _, name = evidence["id"].partition(":")
            # One file per evidence id; where a section has both widths, keep both, suffixed.
            for image in evidence["images"]:
                width = image.get("viewport", "wide")
                if kind == "viewport":
                    out = f"viewport_{name}.png"
                elif kind == "full-page":
                    out = f"full-page_{name}.png"
                else:
                    out = f"section_{name}_{width}.png"
                shutil.copyfile(os.path.join(PACKET, image["path"]), os.path.join(cell, out))
            views.append(evidence["id"])
        mapping.append({
            "reviewerId": reviewer,
            "blindId": entry["blindId"],
            "itemId": entry["itemId"],
            "registerId": entry["registerId"],
            "prompt": entry["prompt"],
            "visualDigest": item["visualDigest"],
            "requiredViews": views,
        })
        # The reviewer sees the brief and the pictures. Never the register, never the item id.
        index.append({"blindId": entry["blindId"], "brief": entry["prompt"], "views": views})
    os.makedirs(os.path.join(blinded, reviewer, "labels"), exist_ok=True)
    json.dump({"batchId": manifest["batchId"], "reviewerId": reviewer, "rubricVersion": 3, "items": index},
              open(os.path.join(blinded, reviewer, "index.json"), "w"), indent=1)

json.dump(mapping, open(os.path.join(PACKET, "mapping.json"), "w"), indent=1)
print(f"blinded tree: {len(mapping)} assignments across {len({m['reviewerId'] for m in mapping})} reviewers")
for reviewer in sorted({m["reviewerId"] for m in mapping}):
    ids = [m["blindId"] for m in mapping if m["reviewerId"] == reviewer]
    print(f"  {reviewer}: {len(ids)} items")
