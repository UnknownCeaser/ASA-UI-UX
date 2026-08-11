/**
 * r13 human calibration pass — serves the paired blinded tree on localhost.
 *
 * Reads:  output/v7-r13-paired/            (review-index.json + blinded/<bid>/*.png)
 *         output/v7-r13-review-archive.json (blindId -> itemId, SERVER-SIDE ONLY, never sent)
 *         docs/calibration/briefs/r8-briefs.json (itemId -> brief text; both arms share a brief,
 *                                                 so showing it cannot unblind the arm)
 * Writes: output/v7-r13-paired/labels/reviewer-human/<blindId>.json
 *
 *     node docs/calibration/tools/r13-human-review-server.mjs [--port=4319]
 *
 * The label shape mirrors the model reviewers' (r11 conventions), so r13's analysis and the
 * unbuilt detector read human labels with zero adaptation.
 */
import { createServer } from "node:http";
import { mkdirSync, readFileSync, readdirSync, existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const port = Number((process.argv.find((a) => a.startsWith("--port=")) ?? "--port=4319").slice(7));
const ROOT = resolve("output/v7-r13-paired");
const index = JSON.parse(readFileSync(join(ROOT, "review-index.json"), "utf8"));
const archive = JSON.parse(readFileSync(resolve("output/v7-r13-review-archive.json"), "utf8"));
const briefs = JSON.parse(readFileSync(resolve("docs/calibration/briefs/r8-briefs.json"), "utf8"));
const briefByBlind = new Map(archive.items.map((item) => [item.blindId, briefs[item.itemId] ?? ""]));
const LABEL_DIR = join(ROOT, "labels", "reviewer-human");
mkdirSync(LABEL_DIR, { recursive: true });

const SCORES = ["archetypeFidelity", "signatureLegibility", "genericity", "hierarchyUsability", "responsiveCoherence", "confidence"];
const DEFECTS = ["broken-layout", "broken-or-missing-asset", "copy-quality", "generic-composition", "weak-hierarchy"];

function labels() {
  const out = {};
  for (const file of readdirSync(LABEL_DIR)) {
    if (file.endsWith(".json")) out[file.slice(0, -5)] = JSON.parse(readFileSync(join(LABEL_DIR, file), "utf8"));
  }
  return out;
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>r13 human pass — 10 blinded items</title><style>
:root{font-family:system-ui,sans-serif;color:#141414;background:#f1efe8}*{box-sizing:border-box}body{margin:0}
.shell{display:grid;grid-template-columns:minmax(0,1fr) 400px;min-height:100vh}
.visual{padding:14px;position:sticky;top:0;height:100vh;display:flex;flex-direction:column}
.bar{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding-bottom:8px}
.bar button{border:1px solid #111;background:#fff;padding:7px 9px;font-weight:700;cursor:pointer;font-size:12px}
.bar .active{background:#111;color:#fff}.progress{margin-left:auto;font:600 12px monospace}
.stage{flex:1;background:#fff;border:1px solid #999;overflow:auto}.stage img{display:block;max-width:100%;height:auto;margin:auto}
.panel{padding:24px;background:#fff;border-left:1px solid #bbb;overflow:auto;height:100vh;position:sticky;top:0}
.kicker{font:700 12px monospace;text-transform:uppercase;letter-spacing:.08em}
.prompt{font-size:13px;line-height:1.5;color:#444;background:#f6f4ee;padding:10px;border-left:3px solid #111}
.field{border-top:1px solid #ddd;padding:13px 0}.field>label{display:block;font-weight:700;margin-bottom:6px;font-size:13px}
.anchor{display:block;margin:.2rem 0 .5rem;color:#666;font:500 11px/1.45 monospace}
.scale{display:flex;gap:4px}.scale label{font-weight:500;border:1px solid #bbb;padding:6px;min-width:34px;text-align:center;cursor:pointer;font-size:13px}
.scale input{margin:0 4px 0 0}.defects label{display:block;font-weight:500;margin:6px 0;font-size:13px}
.submit{width:100%;border:1px solid #111;background:#111;color:#fff;padding:10px;font-weight:700;cursor:pointer;margin-top:14px}
.status{min-height:22px;margin-top:8px;color:#186a3b;font-size:13px}
textarea{width:100%;font:inherit;font-size:13px;padding:8px}
.itemnav{display:flex;gap:4px;flex-wrap:wrap;margin:6px 0 10px}.itemnav button{border:1px solid #999;background:#fff;padding:5px 7px;font:600 11px monospace;cursor:pointer}
.itemnav .done{background:#dff3e5;border-color:#135b2d}.itemnav .current{outline:2px solid #111}
@media(max-width:960px){.shell{display:block}.visual{position:relative;height:70vh}.panel{height:auto;position:relative}}
</style></head><body><main class="shell">
<section class="visual"><div class="bar" id="tabs"></div><div class="stage" id="stage"></div></section>
<form class="panel" id="form">
<div class="kicker">r13 blinded human pass</div>
<div class="itemnav" id="itemnav"></div>
<div class="kicker" id="blind"></div>
<p class="prompt" id="brief"></p>
<div class="field"><label>Release-worthy?</label><span class="anchor">Yes = you would ship this page as presented. No = a serious defect requires repair first.</span>
<div class="scale"><label><input required type="radio" name="release" value="yes"> Yes</label><label><input required type="radio" name="release" value="no"> No</label></div></div>
<div id="scores"></div>
<div class="field defects"><label>Serious defects</label><div id="defects"></div></div>
<div class="field"><label for="rationale">Rationale</label><span class="anchor">Name what you saw, in your own words — which sections, which viewport. Sentences here are what the detectors and the adjudication read.</span>
<textarea id="rationale" maxlength="4000" rows="6"></textarea></div>
<button class="submit" type="submit">Save and continue</button><div class="status" id="status"></div>
</form></main><script>
const SCORE_META=[["archetypeFidelity","Archetype fidelity","1 mismatch · 3 recognizable family · 5 unmistakable family"],
["signatureLegibility","Signature legibility","1 absent · 3 present but subtle · 5 unmistakable register move"],
["genericity","Generic/template likeness","1 bespoke · 2 system-led but distinctive · 3 familiar composition · 4 mostly template · 5 interchangeable"],
["hierarchyUsability","Hierarchy and usability","1 unusable · 3 workable · 5 exceptionally clear"],
["responsiveCoherence","Responsive coherence","1 collapses at some width · 3 survives · 5 intentionally recomposes"],
["confidence","Confidence","1 uncertain · 3 moderate · 5 highly certain"]];
const DEFECTS=${JSON.stringify(DEFECTS)};
const scores=document.querySelector("#scores");
for(const [name,label,anchor] of SCORE_META){const w=document.createElement("div");w.className="field";
w.innerHTML="<label>"+label+" (1–5)</label><span class=anchor>"+anchor+"</span><div class=scale>"+[1,2,3,4,5].map(n=>"<label><input required type=radio name="+name+" value="+n+"> "+n+"</label>").join("")+"</div>";scores.append(w)}
const defects=document.querySelector("#defects");
for(const d of DEFECTS){const l=document.createElement("label");l.innerHTML="<input type=checkbox name=defect value="+d+"> "+d;defects.append(l)}
let data,current=0,viewed=new Set();
async function load(){data=await (await fetch("/data.json")).json();render()}
function item(){return data.items[current]}
function render(){
  const nav=document.querySelector("#itemnav");nav.innerHTML="";
  data.items.forEach((it,i)=>{const b=document.createElement("button");b.type="button";b.textContent=(i+1);
    b.className=(data.labels[it.blindId]?"done ":"")+(i===current?"current":"");b.onclick=()=>{current=i;viewed=new Set();render()};nav.append(b)});
  document.querySelector("#blind").textContent="item "+(current+1)+" of "+data.items.length+" · "+item().blindId+(data.labels[item().blindId]?" · LABELED":"");
  document.querySelector("#brief").textContent=item().brief;
  const tabs=document.querySelector("#tabs");tabs.innerHTML="";
  const files=item().files;
  files.forEach((f,i)=>{const b=document.createElement("button");b.type="button";b.textContent=f.replace(".png","");
    b.onclick=()=>show(f,b);if(i===0)show(f,b);tabs.append(b)});
  const p=document.createElement("span");p.className="progress";p.id="progress";p.textContent=Object.keys(data.labels).length+"/"+data.items.length+" labeled";tabs.append(p);
  document.querySelector("#form").reset();document.querySelector("#status").textContent="";
  const prior=data.labels[item().blindId];
  if(prior){document.querySelector("#rationale").value=prior.rationale??"";
    (prior.defects??[]).forEach(d=>{const c=document.querySelector("input[name=defect][value="+CSS.escape(d)+"]");if(c)c.checked=true});
    const rel=document.querySelector("input[name=release][value="+(prior.releaseWorthy?"yes":"no")+"]");if(rel)rel.checked=true;
    for(const [k] of SCORE_META){const r=document.querySelector("input[name="+k+"][value='"+prior[k]+"']");if(r)r.checked=true}}
}
function show(file,btn){document.querySelectorAll("#tabs button").forEach(b=>b.classList.remove("active"));if(btn)btn.classList.add("active");
  viewed.add(file);const img=document.createElement("img");img.src="/blinded/"+item().blindId+"/"+encodeURIComponent(file);img.alt=file;
  const stage=document.querySelector("#stage");stage.textContent="";stage.append(img)}
document.querySelector("#form").addEventListener("submit",async(e)=>{
  e.preventDefault();
  const unseen=item().files.filter(f=>!viewed.has(f));
  if(unseen.length){document.querySelector("#status").textContent="Open every view first — unseen: "+unseen.join(", ");document.querySelector("#status").style.color="#b00";return}
  const fd=new FormData(e.target);
  const label={blindId:item().blindId,releaseWorthy:fd.get("release")==="yes"};
  for(const [k] of SCORE_META)label[k]=Number(fd.get(k));
  label.defects=fd.getAll("defect");label.rationale=document.querySelector("#rationale").value.trim();
  label.evidenceCoverage={viewports:["narrow","medium","wide"],details:item().files.filter(f=>f.startsWith("detail")).length};
  const res=await fetch("/label",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(label)});
  if(!res.ok){document.querySelector("#status").textContent="Save failed";document.querySelector("#status").style.color="#b00";return}
  data.labels[label.blindId]=label;
  const next=data.items.findIndex((it,i)=>i>current&&!data.labels[it.blindId]);
  const first=data.items.findIndex(it=>!data.labels[it.blindId]);
  current=next>=0?next:(first>=0?first:current);viewed=new Set();render();
  document.querySelector("#status").style.color="#186a3b";
  document.querySelector("#status").textContent=Object.keys(data.labels).length>=data.items.length?"All "+data.items.length+" labeled — done. Tell the session; do not open the mapping yourself until told.":"Saved.";
});
load();
</script></body></html>`;

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(PAGE);
    }
    if (url.pathname === "/data.json") {
      const items = index.items.map((item) => ({
        blindId: item.blindId,
        brief: briefByBlind.get(item.blindId) ?? "",
        files: readdirSync(join(ROOT, "blinded", item.blindId)).filter((f) => f.endsWith(".png"))
          .sort((a, b) => (a.startsWith("page") === b.startsWith("page") ? a.localeCompare(b) : a.startsWith("page") ? -1 : 1)),
      }));
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ items, labels: labels() }));
    }
    const evidence = url.pathname.match(/^\/blinded\/([a-f0-9]{16})\/([A-Za-z0-9._-]+\.png)$/);
    if (evidence) {
      const path = join(ROOT, "blinded", evidence[1], evidence[2]);
      if (!existsSync(path)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" });
      return res.end(readFileSync(path));
    }
    if (url.pathname === "/label" && req.method === "POST") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const label = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!/^[a-f0-9]{16}$/.test(label.blindId) || !index.items.some((item) => item.blindId === label.blindId)) throw new Error("Unknown blindId.");
      if (typeof label.releaseWorthy !== "boolean") throw new Error("releaseWorthy must be boolean.");
      for (const key of SCORES) if (!Number.isInteger(label[key]) || label[key] < 1 || label[key] > 5) throw new Error(`${key} must be 1-5.`);
      if (!Array.isArray(label.defects) || label.defects.some((d) => !DEFECTS.includes(d))) throw new Error("Unknown defect tag.");
      await writeFile(join(LABEL_DIR, `${label.blindId}.json`), `${JSON.stringify(label, null, 2)}\n`, "utf8");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end('{"ok":true}');
    }
    res.writeHead(404);
    res.end();
  } catch (error) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: String(error instanceof Error ? error.message : error) }));
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`r13 human pass: http://localhost:${port} — ${index.items.length} items, labels -> ${LABEL_DIR}`);
});
