import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import {
  isV7HumanLabel,
  type V7HumanLabel,
} from "../src/core/v7/calibration-study.js";
import { loadV7ReviewPacket } from "../src/core/v7/review-packet.js";
import { hasCompleteV7HumanEvidenceCoverage } from "../src/core/v7/review-evidence.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function safeId(value: string, label: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value)) throw new Error(`Unsafe ${label}.`);
  return value;
}

function json(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}

async function body(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.byteLength;
    if (bytes > 64_000) throw new Error("Request body is too large.");
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function contentType(path: string): string {
  if (extname(path) === ".html") return "text/html; charset=utf-8";
  if (extname(path) === ".png") return "image/png";
  return "application/octet-stream";
}

const REVIEW_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ASA blinded calibration review</title>
<style>
:root{font-family:Inter,system-ui,sans-serif;color:#141414;background:#f1efe8}*{box-sizing:border-box}body{margin:0}[hidden]{display:none!important}.shell{display:grid;grid-template-columns:minmax(0,1fr) 390px;min-height:100vh}.visual{padding:18px;position:sticky;top:0;height:100vh}.bar{min-height:46px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}.bar button,.submit{border:1px solid #111;background:#fff;padding:8px 10px;font-weight:700;cursor:pointer}.bar .active{background:#111;color:#fff}.stage{height:calc(100vh - 106px);background:#fff;border:1px solid #999;overflow:auto}.stage iframe{width:100%;height:100%;border:0}.stage img{display:block;max-width:100%;height:auto;margin:auto}.evidence-pair{display:grid;grid-template-columns:minmax(0,390px) minmax(0,1fr);align-items:start;gap:12px;padding:12px;background:#ddd}.evidence-shot{min-width:0;background:#fff}.evidence-shot b{display:block;padding:7px 9px;font:700 11px monospace;text-transform:uppercase}.panel{padding:28px;background:#fff;border-left:1px solid #bbb;overflow:auto}.kicker{font:700 12px/1.2 monospace;text-transform:uppercase;letter-spacing:.08em}.prompt{font-size:14px;line-height:1.45;color:#444}.field{border-top:1px solid #ddd;padding:16px 0}.field>label{display:block;font-weight:700;margin-bottom:8px}.anchor{display:block;margin:.35rem 0 .7rem;color:#555;font:500 12px/1.4 monospace}.coverage{display:grid;gap:5px;margin-top:8px}.coverage div{padding:6px 8px;background:#f2f2f2;font:600 12px monospace}.coverage .seen{background:#dff3e5;color:#135b2d}.scale{display:flex;gap:5px}.scale label{font-weight:500;border:1px solid #bbb;padding:7px;min-width:36px;text-align:center;cursor:pointer}.defects label{display:block;font-weight:500;margin:7px 0}.submit{width:100%;background:#111;color:#fff;margin-top:18px}.status{min-height:24px;margin-top:10px;color:#186a3b}.progress{margin-left:auto;font:600 12px monospace}.calibration-shell{min-height:100vh;padding:clamp(2rem,7vw,7rem);background:#111;color:#fff}.calibration-card{max-width:56rem;margin:auto;padding:clamp(1.5rem,4vw,3rem);border:1px solid #777;background:#181818}.calibration-card h1{font-size:clamp(2rem,5vw,4rem);line-height:.95}.rubric-anchors{display:grid;gap:.6rem;padding:1rem 1rem 1rem 2rem;background:#242424}.calibration-card fieldset{margin:1.25rem 0;padding:1rem;border:1px solid #666}.calibration-card legend{padding:.25rem .5rem;font-weight:800}.calibration-card .scale label{border-color:#888}.calibration-card .submit{background:#fff;color:#111}.calibration-card .status{color:#ffd166}.calibration-visual{position:relative;overflow:hidden;min-height:10rem;margin:.5rem 0 1rem;border:1px solid #777;background:#f5f3eb;color:#111}.calibration-visual span{position:absolute;display:block}.is-bespoke .v1{inset:12% 54% 15% 7%;border:.55rem solid #111;border-right:0}.is-bespoke .v2{inset:22% 8% 7% 38%;background:#e00000;clip-path:polygon(0 0,100% 0,100% 73%,78% 73%,78% 100%,0 100%)}.is-bespoke .v3{top:9%;bottom:9%;left:48%;width:2px;background:#111;transform:rotate(17deg)}.is-system{background-image:linear-gradient(90deg,#ccc 1px,transparent 1px),linear-gradient(#ccc 1px,transparent 1px);background-size:12.5% 100%,100% 2.5rem}.is-system .v1{inset:14% 42% 18% 8%;border-left:.6rem solid #e00000;background:#fff}.is-system .v2{inset:42% 10% 8% 57%;background:#111;box-shadow:.55rem .55rem 0 #e00000}.is-system .v3{top:12%;right:8%;width:3rem;aspect-ratio:1;background:#e00000}.is-familiar .v1{inset:8% 8% auto;height:12%;border-bottom:2px solid #555}.is-familiar .v2{inset:28% 8% 42%;border-radius:.35rem;background:#ddd}.is-familiar .v3{inset:auto 8% 8%;height:27%;background:linear-gradient(90deg,#ddd 0 31%,transparent 31% 34%,#ddd 34% 65%,transparent 65% 68%,#ddd 68%)}@media(max-width:900px){.shell{display:block}.visual{position:relative;height:70vh}.panel{border-left:0}.evidence-pair{grid-template-columns:1fr}}
</style></head><body><section class="calibration-shell" id="calibration"><div class="calibration-card"><div class="kicker">ASA human rubric v3</div><h1>Calibrate genericity before reviewing.</h1><p>Genericity is inverse distinctiveness. It does not measure polish, usability, or archetype fidelity.</p><ol class="rubric-anchors"><li><strong>1 — Bespoke:</strong> authored composition; not interchangeable with another product or register.</li><li><strong>2 — System-led but distinctive:</strong> governed components remain visible, with a clear register-specific composition and signature.</li><li><strong>3 — Familiar composition:</strong> competent and styled, but the underlying arrangement is commonly reusable.</li><li><strong>4 — Mostly template:</strong> tokens and copy do most of the differentiation.</li><li><strong>5 — Interchangeable:</strong> generic template likeness dominates.</li></ol><form id="calibration-form"><fieldset><legend>Scenario 1</legend><div class="calibration-visual is-bespoke" role="img" aria-label="Bespoke authored composition"><span class="v1"></span><span class="v2"></span><span class="v3"></span></div><p>An authored composition has a register-specific structure and signature that would not survive a swap to another design family.</p><div class="scale"><label><input required type="radio" name="calibration-1" value="1"> 1</label><label><input required type="radio" name="calibration-1" value="2"> 2</label><label><input required type="radio" name="calibration-1" value="3"> 3</label><label><input required type="radio" name="calibration-1" value="4"> 4</label><label><input required type="radio" name="calibration-1" value="5"> 5</label></div></fieldset><fieldset><legend>Scenario 2</legend><div class="calibration-visual is-system" role="img" aria-label="System-led but distinctive composition"><span class="v1"></span><span class="v2"></span><span class="v3"></span></div><p>A governed component system remains recognizable, but one clear register signature and composition make the result distinctive.</p><div class="scale"><label><input required type="radio" name="calibration-2" value="1"> 1</label><label><input required type="radio" name="calibration-2" value="2"> 2</label><label><input required type="radio" name="calibration-2" value="3"> 3</label><label><input required type="radio" name="calibration-2" value="4"> 4</label><label><input required type="radio" name="calibration-2" value="5"> 5</label></div></fieldset><fieldset><legend>Scenario 3</legend><div class="calibration-visual is-familiar" role="img" aria-label="Familiar reusable composition"><span class="v1"></span><span class="v2"></span><span class="v3"></span></div><p>The page is polished and styled, but its familiar composition could be reused for many products with modest changes.</p><div class="scale"><label><input required type="radio" name="calibration-3" value="1"> 1</label><label><input required type="radio" name="calibration-3" value="2"> 2</label><label><input required type="radio" name="calibration-3" value="3"> 3</label><label><input required type="radio" name="calibration-3" value="4"> 4</label><label><input required type="radio" name="calibration-3" value="5"> 5</label></div></fieldset><button class="submit" type="submit">Check calibration</button><div class="status" id="calibration-status"></div></form></div></section><main class="shell" id="review-shell" hidden><section class="visual"><div class="bar"><button id="live" class="active">Live page</button><span id="captures"></span><span class="progress" id="progress"></span></div><div class="stage" id="stage"></div></section><form class="panel" id="form"><div class="kicker" id="blind"></div><h1 id="archetype"></h1><p class="prompt" id="prompt"></p>
<p class="kicker" id="register"></p><div class="field"><label>Required evidence coverage</label><span class="anchor">Open every evidence view. Section views pair narrow and wide crops; a label cannot be saved until all are inspected.</span><div class="coverage" id="coverage"></div></div><div class="field"><label>Release-worthy?</label><span class="anchor">Yes = you would ship the complete page as presented; No = a serious defect requires repair.</span><div class="scale"><label><input required type="radio" name="release" value="yes"> Yes</label><label><input required type="radio" name="release" value="no"> No</label></div></div>
<div id="scores"></div><div class="field defects"><label>Serious defects</label><div id="defects"></div></div>
<div class="field"><label for="rationale">Short rationale</label><textarea id="rationale" maxlength="2000" rows="5" style="width:100%"></textarea></div>
<button class="submit" type="submit">Save and continue</button><div class="status" id="status"></div></form></main>
<script>
const scoreNames=[['archetypeFidelity','Archetype fidelity','1 mismatch · 3 recognizable family · 5 unmistakable family'],['signatureLegibility','Signature legibility','1 absent · 3 present but subtle/familiar · 5 unmistakable register move'],['genericity','Generic/template likeness','1 bespoke · 2 system-led but distinctive · 3 familiar composition · 4 mostly template · 5 interchangeable'],['hierarchyUsability','Hierarchy and usability','1 unusable · 3 workable · 5 exceptionally clear'],['responsiveCoherence','Responsive coherence','1 collapses · 3 survives · 5 intentionally recomposes'],['confidence','Confidence','1 uncertain · 3 moderate · 5 highly certain']];
const defectNames=['broken-layout','overflow-or-clipping','illegible-text','broken-or-missing-asset','generic-composition','archetype-mismatch','weak-hierarchy','responsive-collapse','interaction-confusion'];
const scores=document.querySelector('#scores'); for(const [name,label,anchor] of scoreNames){const wrap=document.createElement('div');wrap.className='field';wrap.innerHTML='<label>'+label+' (1–5)</label><span class="anchor">'+anchor+'</span><div class="scale">'+[1,2,3,4,5].map(n=>'<label><input required type="radio" name="'+name+'" value="'+n+'"> '+n+'</label>').join('')+'</div>';scores.append(wrap)}
const defects=document.querySelector('#defects');for(const name of defectNames){const l=document.createElement('label');l.innerHTML='<input type="checkbox" name="defect" value="'+name+'"> '+name;defects.append(l)}
let assignment,existing={},index=0,viewedEvidenceIds=new Set();
function nextPending(start){for(let i=start;i<assignment.items.length;i++)if(!existing[assignment.items[i].blindId])return i;return assignment.items.length}
async function startReview(){document.querySelector('#calibration').hidden=true;document.querySelector('#review-shell').hidden=false;assignment=await fetch('/api/assignment').then(r=>r.json());existing=await fetch('/api/labels').then(r=>r.json());show(nextPending(0))}
async function boot(){const calibration=await fetch('/api/calibration').then(r=>r.json());if(!calibration.required||calibration.complete)return startReview();document.querySelector('#calibration').hidden=false}
function renderLive(item){const stage=document.querySelector('#stage');stage.innerHTML='';const frame=document.createElement('iframe');frame.sandbox='allow-scripts';frame.src='/asset/'+item.blindId+'/preview';stage.append(frame);activate('live')}
function activate(id){document.querySelectorAll('.bar button').forEach(b=>b.classList.toggle('active',b.id===id))}
function updateCoverage(item){const root=document.querySelector('#coverage');root.innerHTML='';for(const view of item.evidenceViews){const row=document.createElement('div');row.className=viewedEvidenceIds.has(view.id)?'seen':'';row.textContent=(viewedEvidenceIds.has(view.id)?'✓ ':'○ ')+view.label;root.append(row)}}
function renderEvidence(item,view,viewIndex,buttonId){const stage=document.querySelector('#stage');stage.innerHTML='';const wrap=document.createElement('div');wrap.className=view.images.length>1?'evidence-pair':'';view.images.forEach((image,imageIndex)=>{const shot=document.createElement('div');shot.className='evidence-shot';const label=document.createElement('b');label.textContent=image.viewport;const img=document.createElement('img');img.src='/asset/'+item.blindId+'/evidence/'+viewIndex+'/'+imageIndex;shot.append(label,img);wrap.append(shot)});stage.append(wrap);viewedEvidenceIds.add(view.id);updateCoverage(item);activate(buttonId)}
function show(next){index=next;if(index>=assignment.items.length){document.querySelector('.panel').innerHTML='<h1>Review complete</h1><p>All complete-page evidence has been reviewed and saved.</p>';document.querySelector('#stage').innerHTML='';return}const item=assignment.items[index];viewedEvidenceIds=new Set();document.querySelector('#form').reset();document.querySelector('#blind').textContent='Blinded artifact '+item.blindId;document.querySelector('#archetype').textContent=item.archetypeId;document.querySelector('#register').textContent='Target register: '+(item.registerId||'canonical');document.querySelector('#prompt').textContent=item.prompt;const retained=Object.keys(existing).length,pending=assignment.items.length-retained;document.querySelector('#progress').textContent=pending+' pending · '+retained+' retained';const cap=document.querySelector('#captures');cap.innerHTML='';item.evidenceViews.forEach((view,i)=>{const b=document.createElement('button');b.type='button';b.id='evidence-'+i;b.textContent=view.label;b.onclick=()=>renderEvidence(item,view,i,b.id);cap.append(b)});updateCoverage(item);document.querySelector('#live').onclick=()=>renderLive(item);renderLive(item)}
document.querySelector('#calibration-form').addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(e.currentTarget);const answers=[1,2,3].map(n=>Number(fd.get('calibration-'+n)));const response=await fetch('/api/calibration',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({answers})});if(!response.ok){document.querySelector('#calibration-status').textContent='Not calibrated yet. Re-read the anchors and try all three scenarios again.';return}document.querySelector('#calibration-status').textContent='Calibration passed.';setTimeout(startReview,300)});
document.querySelector('#form').addEventListener('submit',async e=>{e.preventDefault();const item=assignment.items[index],fd=new FormData(e.currentTarget);const required=item.evidenceViews.map(view=>view.id);if(required.some(id=>!viewedEvidenceIds.has(id))){document.querySelector('#status').textContent='Open every required evidence view before saving.';return}const completedAt=new Date().toISOString();const label={schemaVersion:1,batchId:assignment.batchId,reviewerId:assignment.reviewerId,blindId:item.blindId,rubricVersion:assignment.rubricVersion,releaseWorthy:fd.get('release')==='yes',archetypeFidelity:Number(fd.get('archetypeFidelity')),signatureLegibility:Number(fd.get('signatureLegibility')),genericity:Number(fd.get('genericity')),hierarchyUsability:Number(fd.get('hierarchyUsability')),responsiveCoherence:Number(fd.get('responsiveCoherence')),defects:fd.getAll('defect'),confidence:Number(fd.get('confidence')),rationale:String(document.querySelector('#rationale').value),judgedAt:completedAt,evidenceCoverage:{schemaVersion:1,visualDigest:item.visualDigest,viewedEvidenceIds:required,completedAt}};const response=await fetch('/api/labels',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(label)});if(!response.ok){document.querySelector('#status').textContent='Could not save: '+await response.text();return}existing[item.blindId]=label;document.querySelector('#status').textContent='Saved';setTimeout(()=>show(nextPending(index+1)),250)});boot();
</script></body></html>`;

const batchId = safeId(option("batch") ?? "asa-v7-calibration-v1", "batch id");
const reviewerId = safeId(option("reviewer") ?? "reviewer-a", "reviewer id");
const port = Number(option("port") ?? 4317);
if (!Number.isInteger(port) || port < 1024 || port > 65_535) throw new Error("Port must be 1024..65535.");
const root = resolve(option("root") ?? join(process.cwd(), "output", "calibration", batchId));
const packet = await loadV7ReviewPacket(root, batchId, reviewerId);
const assignment = packet.assignment;
const itemById = new Map(packet.items.map((item) => [item.itemId, item]));
const assignmentByBlind = new Map(assignment.items.map((item) => [item.blindId, item]));
const labelRoot = resolve(option("labels-root") ?? join(root, "labels", reviewerId));
const calibrationRoot = resolve(option("calibration-root") ?? join(root, "rubric-calibration"));
const calibrationPath = join(calibrationRoot, `${reviewerId}.json`);
const calibrationAnswers = [1, 2, 3] as const;
await mkdir(labelRoot, { recursive: true });
await mkdir(calibrationRoot, { recursive: true });

interface ReviewerCalibration {
  schemaVersion: 1;
  batchId: string;
  reviewerId: string;
  rubricVersion: number;
  answers: readonly number[];
  passedAt: string;
}

function isReviewerCalibration(value: unknown): value is ReviewerCalibration {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<ReviewerCalibration>;
  return candidate.schemaVersion === 1
    && candidate.batchId === batchId
    && candidate.reviewerId === reviewerId
    && candidate.rubricVersion === assignment.rubricVersion
    && Array.isArray(candidate.answers)
    && candidate.answers.length === calibrationAnswers.length
    && candidate.answers.every((answer, index) => answer === calibrationAnswers[index])
    && typeof candidate.passedAt === "string"
    && !Number.isNaN(Date.parse(candidate.passedAt));
}

async function reviewerCalibration(): Promise<ReviewerCalibration | undefined> {
  try {
    const value = JSON.parse(await readFile(calibrationPath, "utf8")) as unknown;
    return isReviewerCalibration(value) ? value : undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

async function labels(): Promise<Record<string, V7HumanLabel>> {
  const result: Record<string, V7HumanLabel> = {};
  for (const item of assignment.items) {
    try {
      const label = JSON.parse(await readFile(join(labelRoot, `${item.blindId}.json`), "utf8")) as V7HumanLabel;
      if (isV7HumanLabel(label) && label.rubricVersion === assignment.rubricVersion) result[item.blindId] = label;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return result;
}

async function serveAsset(res: ServerResponse, blindId: string, kind: string, indexText?: string, imageIndexText?: string): Promise<void> {
  const assigned = assignmentByBlind.get(blindId);
  const item = assigned ? itemById.get(assigned.itemId) : undefined;
  if (!item) return json(res, 404, { error: "Unknown blinded artifact" });
  const relativePath = kind === "preview"
    ? item.previewPath
    : kind === "evidence"
      ? item.reviewEvidence?.[Number(indexText)]?.images[Number(imageIndexText)]?.path
      : item.capturePaths[Number(indexText)];
  if (!relativePath) return json(res, 404, { error: "Artifact view does not exist" });
  const path = resolve(root, relativePath);
  if (path !== root && !path.startsWith(`${root}${sep}`)) return json(res, 400, { error: "Unsafe artifact path" });
  const data = await readFile(path);
  res.writeHead(200, {
    "Content-Type": contentType(path),
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": kind === "preview" ? "sandbox allow-scripts; default-src 'self' data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'" : "default-src 'none'",
  });
  res.end(data);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(REVIEW_HTML);
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/assignment") {
      json(res, 200, {
        schemaVersion: assignment.schemaVersion,
        batchId,
        reviewerId,
        rubricVersion: assignment.rubricVersion,
        items: assignment.items.map((assigned) => ({
          blindId: assigned.blindId,
          archetypeId: assigned.archetypeId,
          registerId: assigned.registerId,
          prompt: assigned.prompt,
          evidenceViews: (itemById.get(assigned.itemId)?.reviewEvidence ?? []).map((view) => ({
            id: view.id,
            label: view.label,
            kind: view.kind,
            images: view.images.map((image) => ({ viewport: image.viewport })),
          })),
          visualDigest: itemById.get(assigned.itemId)?.visualDigest,
        })),
      });
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/labels") return json(res, 200, await labels());
    if (req.method === "GET" && url.pathname === "/api/calibration") {
      const required = assignment.rubricVersion >= 2;
      return json(res, 200, {
        required,
        complete: !required || Boolean(await reviewerCalibration()),
        rubricVersion: assignment.rubricVersion,
      });
    }
    if (req.method === "POST" && url.pathname === "/api/calibration") {
      if (assignment.rubricVersion < 2) return json(res, 200, { complete: true });
      const value = await body(req) as { answers?: unknown };
      const answers = value && Array.isArray(value.answers) ? value.answers : [];
      if (answers.length !== calibrationAnswers.length || !answers.every((answer, index) => answer === calibrationAnswers[index])) {
        return json(res, 400, { error: "Rubric calibration answers do not match the anchors." });
      }
      const record: ReviewerCalibration = {
        schemaVersion: 1,
        batchId,
        reviewerId,
        rubricVersion: assignment.rubricVersion,
        answers: calibrationAnswers,
        passedAt: new Date().toISOString(),
      };
      const temporary = `${calibrationPath}.tmp`;
      await writeFile(temporary, `${JSON.stringify(record, null, 2)}\n`, "utf8");
      await rename(temporary, calibrationPath);
      return json(res, 201, { complete: true });
    }
    if (req.method === "POST" && url.pathname === "/api/labels") {
      const value = await body(req);
      if (assignment.rubricVersion >= 2 && !await reviewerCalibration()) {
        return json(res, 409, { error: "Complete rubric calibration before saving labels." });
      }
      const assigned = value && typeof value === "object" && "blindId" in value ? assignmentByBlind.get(String(value.blindId)) : undefined;
      const studyItem = assigned ? itemById.get(assigned.itemId) : undefined;
      if (!isV7HumanLabel(value) || value.rubricVersion !== assignment.rubricVersion || value.batchId !== batchId || value.reviewerId !== reviewerId || !assigned || !studyItem || !hasCompleteV7HumanEvidenceCoverage(value, studyItem)) {
        return json(res, 400, { error: "Invalid or unassigned human label" });
      }
      const target = join(labelRoot, `${value.blindId}.json`);
      try {
        const existing = JSON.parse(await readFile(target, "utf8")) as unknown;
        if (isV7HumanLabel(existing) && existing.carriedForwardFrom) {
          return json(res, 409, { error: "Content-addressed carried evidence cannot be overwritten; changed captures require a new packet digest." });
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      const temporary = `${target}.tmp`;
      await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
      await rename(temporary, target);
      return json(res, 201, { saved: true });
    }
    const asset = url.pathname.match(/^\/asset\/([a-f0-9]{16})\/(preview|capture|evidence)(?:\/(\d+))?(?:\/(\d+))?$/);
    if (req.method === "GET" && asset) return await serveAsset(res, asset[1]!, asset[2]!, asset[3], asset[4]);
    json(res, 404, { error: "Not found" });
  } catch (error) {
    json(res, 500, { error: error instanceof Error ? error.message : String(error) });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`[asa:v7:review] reviewer=${reviewerId} http://127.0.0.1:${port}`);
});
