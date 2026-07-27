import { createHash } from "node:crypto";

export const V7_CALIBRATION_ARCHETYPES = [
  "swiss-modernist",
  "brutalist-maximalist",
  "art-deco-luxe",
] as const;

export type V7CalibrationArchetypeId = typeof V7_CALIBRATION_ARCHETYPES[number];
export type V7CalibrationStress =
  | "asset-led"
  | "conversion"
  | "data-led"
  | "editorial"
  | "long-copy"
  | "luxury"
  | "technical";

export interface V7CalibrationCase {
  id: string;
  category: string;
  prompt: string;
  stressors: readonly V7CalibrationStress[];
}

export interface V7CalibrationCorpus {
  schemaVersion: 1;
  id: string;
  pageKind: "marketing";
  minimumRepeats: number;
  cases: readonly V7CalibrationCase[];
}

/** Fixed, source-controlled corpus. Prompts are synthetic and contain no customer data. */
export const V7_MARKETING_CALIBRATION_CORPUS = Object.freeze<V7CalibrationCorpus>({
  schemaVersion: 1,
  id: "asa-v7-marketing-calibration-v1",
  pageKind: "marketing",
  minimumRepeats: 2,
  cases: [
    {
      id: "developer-observability",
      category: "developer-tools",
      prompt: "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.",
      stressors: ["technical", "data-led", "conversion"],
    },
    {
      id: "industrial-circularity",
      category: "climate-industrial",
      prompt: "Create a marketing site for Reforge Materials, a circular manufacturing company publishing recovery rates, process documentation, and partnership opportunities for industrial buyers.",
      stressors: ["data-led", "long-copy", "technical"],
    },
    {
      id: "museum-archive",
      category: "culture",
      prompt: "Create a marketing site for an independent museum archive presenting a new exhibition, selected collection stories, visiting information, and a membership invitation.",
      stressors: ["editorial", "asset-led", "long-copy"],
    },
    {
      id: "private-hotel",
      category: "hospitality",
      prompt: "Create a marketing site for The Alder House, a small private hotel focused on architectural heritage, quiet service, seasonal dining, and direct reservations.",
      stressors: ["luxury", "asset-led", "conversion"],
    },
    {
      id: "research-institute",
      category: "education-research",
      prompt: "Create a marketing site for a public-interest research institute explaining its mission, current programs, published findings, fellowship applications, and funding transparency.",
      stressors: ["editorial", "data-led", "long-copy"],
    },
    {
      id: "payments-infrastructure",
      category: "financial-services",
      prompt: "Create a marketing site for Meridian Rail, payment infrastructure for regional businesses, with product capabilities, security principles, integration steps, and a sales enquiry.",
      stressors: ["technical", "conversion", "data-led"],
    },
    {
      id: "design-studio",
      category: "creative-services",
      prompt: "Create a marketing site for a multidisciplinary design studio showing three case studies, its working philosophy, capabilities, collaborators, and a concise project enquiry.",
      stressors: ["asset-led", "editorial", "conversion"],
    },
    {
      id: "civic-transit",
      category: "civic-service",
      prompt: "Create a marketing site for a city transit improvement program that explains the plan, project timeline, neighborhood impacts, public evidence, and ways to participate.",
      stressors: ["data-led", "long-copy", "editorial"],
    },
    {
      id: "specialty-commerce",
      category: "commerce",
      prompt: "Create a marketing site for Field Standard, a maker of repairable outdoor tools, featuring material details, field stories, product families, service guarantees, and shopping calls to action.",
      stressors: ["asset-led", "conversion", "long-copy"],
    },
    {
      id: "performing-arts-festival",
      category: "events",
      prompt: "Create a marketing site for a three-day experimental performing arts festival with a program overview, artist highlights, venue information, access notes, and ticket sales.",
      stressors: ["editorial", "asset-led", "conversion"],
    },
    {
      id: "workforce-nonprofit",
      category: "nonprofit",
      prompt: "Create a marketing site for a workforce nonprofit reporting measurable outcomes, participant stories, employer programs, upcoming workshops, and donation options.",
      stressors: ["data-led", "long-copy", "conversion"],
    },
    {
      id: "audio-instrument",
      category: "consumer-product",
      prompt: "Create a marketing site for an experimental hardware synthesizer, balancing sound demonstrations, interface details, technical specifications, artist notes, and preorders.",
      stressors: ["technical", "asset-led", "conversion"],
    },
  ],
});

export function v7PromptDigest(prompt: string): string {
  return `sha256:${createHash("sha256").update(prompt).digest("hex")}`;
}

export function v7CalibrationCorpusDigest(corpus: V7CalibrationCorpus): string {
  return v7PromptDigest(JSON.stringify({
    schemaVersion: corpus.schemaVersion,
    id: corpus.id,
    pageKind: corpus.pageKind,
    minimumRepeats: corpus.minimumRepeats,
    cases: corpus.cases.map((item) => ({
      id: item.id,
      category: item.category,
      prompt: item.prompt,
      stressors: [...item.stressors],
    })),
  }));
}

export function validateV7CalibrationCorpus(corpus: V7CalibrationCorpus): string[] {
  const issues: string[] = [];
  if (!/^asa-v7-[a-z0-9-]+-v\d+$/.test(corpus.id)) issues.push("Corpus id must be a versioned asa-v7 slug.");
  if (corpus.cases.length < 9 || corpus.cases.length > 30) issues.push("Corpus must contain 9..30 cases.");
  if (!Number.isInteger(corpus.minimumRepeats) || corpus.minimumRepeats < 2 || corpus.minimumRepeats > 10) {
    issues.push("minimumRepeats must be an integer from 2 to 10.");
  }
  const ids = new Set<string>();
  const categories = new Set<string>();
  const stressors = new Set<V7CalibrationStress>();
  for (const item of corpus.cases) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) issues.push(`Case ${item.id} has an invalid id.`);
    if (ids.has(item.id)) issues.push(`Case id ${item.id} is duplicated.`);
    ids.add(item.id);
    categories.add(item.category);
    item.stressors.forEach((stressor) => stressors.add(stressor));
    if (item.prompt.length < 80 || item.prompt.length > 600) issues.push(`Case ${item.id} prompt must be 80..600 characters.`);
    if (item.stressors.length < 2) issues.push(`Case ${item.id} needs at least two stressors.`);
  }
  if (categories.size < 9) issues.push("Corpus must cover at least nine categories.");
  const required: readonly V7CalibrationStress[] = [
    "asset-led", "conversion", "data-led", "editorial", "long-copy", "luxury", "technical",
  ];
  for (const stressor of required) if (!stressors.has(stressor)) issues.push(`Corpus does not cover ${stressor}.`);
  return issues;
}

const CORPUS_ISSUES = validateV7CalibrationCorpus(V7_MARKETING_CALIBRATION_CORPUS);
if (CORPUS_ISSUES.length > 0) throw new Error(`Invalid v7 calibration corpus: ${CORPUS_ISSUES.join(" ")}`);
