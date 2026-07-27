import { Fragment, h, type VNode } from "preact";
import type { Meta, StoryObj } from "@storybook/preact-vite";
import type { PageDocument, PageNode } from "../src/core/v7/contracts.js";
import { V7_COMPONENT_CATALOG } from "../src/core/v7/catalog.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import { createPageVNode, renderV7Css, type RenderableV7Asset } from "../src/core/v7/renderer-preact.js";
import { previewDesignSystem, type PreviewArchetype } from "./preview-design-system.js";
import { marketingFixture } from "../src/core/v7/fixtures.js";
import { ARCHETYPE_PROFILES, getArchetypeProfile } from "../src/core/v7/profiles.js";
import { resolveStyleCommitment } from "../src/core/v7/registers.js";

interface StoryArgs {
  archetype: PreviewArchetype;
  component: string;
  register: string;
}

const samples: Record<string, PageNode> = {
  Stack: {
    id: "stack_story",
    component: "Stack",
    componentVersion: 1,
    props: { gap: "md" },
    slots: { children: [
      { id: "stack_heading", component: "Heading", componentVersion: 1, props: { text: "Stack preserves deliberate rhythm", level: 2 } },
      { id: "stack_text", component: "Text", componentVersion: 1, props: { text: "Children stay governed while the layout remains explicit." } },
      { id: "stack_button", component: "Button", componentVersion: 1, props: { label: "Continue", href: "#continue" } },
    ] },
  },
  Grid: {
    id: "grid_story",
    component: "Grid",
    componentVersion: 1,
    props: { columns: 3, gap: "md" },
    slots: { children: [
      { id: "grid_a", component: "Text", componentVersion: 1, props: { text: "01 — Schema" } },
      { id: "grid_b", component: "Text", componentVersion: 1, props: { text: "02 — Compiler" } },
      { id: "grid_c", component: "Text", componentVersion: 1, props: { text: "03 — Renderer" } },
    ] },
  },
  Heading: { id: "heading_story", component: "Heading", componentVersion: 1, props: { text: "Governed heading", level: 2 } },
  Text: { id: "text_story", component: "Text", componentVersion: 1, props: { text: "A readable text block whose content and treatment are validated before rendering." } },
  Button: { id: "button_story", component: "Button", componentVersion: 1, props: { label: "Inspect contract", href: "#contract" } },
  Link: { id: "link_story", component: "Link", componentVersion: 1, props: { label: "Read the field report", href: "#report" } },
  Image: { id: "image_story", component: "Image", componentVersion: 1, variant: "inline", props: { caption: "A governed foreground image.", credit: "ASA archive" }, bindings: { assets: { media: { assetId: "asset_story_hero", alt: "Abstract governed component records", presentation: { fit: "cover", focalPoint: { x: 62, y: 44 } } } } } },
  MediaSection: { id: "media_story", component: "MediaSection", componentVersion: 1, props: { heading: "Field evidence", caption: "An objective visual record of the governed system.", credit: "ASA archive" }, bindings: { assets: { media: { assetId: "asset_story_hero", alt: "Abstract governed component records" } } } },
  DataLedger: { id: "ledger_story", component: "DataLedger", componentVersion: 1, props: { heading: "System manifest", columns: ["Item", "State", "Owner"], rows: [["Schema", "Valid", "Compiler"], ["Renderer", "Ready", "Runtime"], ["Review", "Pending", "Human"]] } },
  StatBand: { id: "stats_story", component: "StatBand", componentVersion: 1, props: { heading: "Expression coverage", items: [{ value: "92", label: "Registers" }, { value: "26", label: "Components" }, { value: "184", label: "Fixtures" }] } },
  Gallery: { id: "gallery_story", component: "Gallery", componentVersion: 1, props: { heading: "Selected evidence" }, slots: { items: [
    { id: "gallery_media_a", component: "MediaSection", componentVersion: 1, props: { caption: "Archive field A" }, bindings: { assets: { media: { assetId: "asset_story_hero", alt: "Abstract archive field A" } } } },
    { id: "gallery_media_b", component: "MediaSection", componentVersion: 1, props: { caption: "Archive field B" }, bindings: { assets: { media: { assetId: "asset_story_hero", alt: "Abstract archive field B" } } } },
  ] } },
  Ticker: { id: "ticker_story", component: "Ticker", componentVersion: 1, props: { items: ["Edition 01", "Updated 14:32", "All systems visible"] } },
  TelemetryRail: { id: "telemetry_story", component: "TelemetryRail", componentVersion: 1, props: { label: "Flight telemetry", readouts: [{ label: "Azimuth", value: "031.4", unit: "deg" }, { label: "Altitude", value: "4,280", unit: "m" }, { label: "Range", value: "18.2", unit: "km" }] } },
  DataFigure: { id: "datafigure_story", component: "DataFigure", componentVersion: 1, props: { heading: "Incident recovery", summary: "Median recovery time fell across four governed releases.", unit: "minutes", series: [{ label: "R1", value: 82, displayValue: "82 min" }, { label: "R2", value: 64, displayValue: "64 min" }, { label: "R3", value: 41, displayValue: "41 min", annotation: "Runbooks introduced" }, { label: "R4", value: 29, displayValue: "29 min" }], source: "ASA local fixture", methodology: "Normalized release comparison using deterministic demonstration values." } },
  SceneField: { id: "scenefield_story", component: "SceneField", componentVersion: 1, variant: "plotter-field", props: { heading: "A field in three movements", description: "A deterministic local composition whose visible seed and semantic chapters survive without a canvas runtime.", seed: "ASA-0042C0DE", interactionHint: "Regenerate this local field from the next deterministic seed", chapters: [{ label: "01", title: "Origin" }, { label: "02", title: "Drift" }, { label: "03", title: "Return" }] } },
  FlowField: { id: "flowfield_story", component: "FlowField", componentVersion: 1, variant: "concrete-calligram", props: { heading: "Language follows a visible contour", text: "The passage remains one semantic sequence while its measure responds to a governed shape. Reading order is durable, selection remains ordinary, and no word becomes a positioned particle.", shapeLabel: "Contour 04 / released", annotation: "One passage. One contour. No glyph choreography.", interactionHint: "Toggle the local contour state" } },
  SignalFrame: { id: "signalframe_story", component: "SignalFrame", componentVersion: 1, variant: "digital-violence", props: { headline: "The message survives the break", message: "Corruption is confined to the display frame. Navigation, reading order, and body copy stay intact.", signalId: "SIG-7F31", fragments: ["FRAME LOCKED", "CHANNEL +03", "COPY PROTECTED"], interactionHint: "Reseat this local signal" } },
  DioramaStage: { id: "diorama_story", component: "DioramaStage", componentVersion: 1, variant: "abyssal-aqua", props: { heading: "A world held behind glass", description: "Three labelled planes hold one visible specimen in a motionless, complete habitat.", habitatId: "HAB-07A2", specimen: { commonName: "Moon jelly", scientificName: "Aurelia aurita" }, depthLabels: ["Glass line", "Midwater drift", "Abyssal horizon"], interactionHint: "Tap the glass gently" } },
  InstrumentPanel: { id: "instrument_story", component: "InstrumentPanel", componentVersion: 1, variant: "engine-room", props: { heading: "A machine you can read", systemId: "SYS-4271", description: "Every gauge exposes a textual value and every mechanism belongs to the same connected apparatus.", gauges: [{ label: "Boiler pressure", value: "82", unit: "psi", position: 68 }, { label: "Furnace heat", value: "740", unit: "°C", position: 76 }, { label: "Shaft speed", value: "118", unit: "rpm", position: 58 }], mechanismLabels: ["Copper feed", "Flywheel train", "Pressure governor"], interactionHint: "Engage the brass governor" } },
  Navbar: {
    id: "navbar_story",
    component: "Navbar",
    componentVersion: 1,
    props: { brand: "ASA", links: [{ label: "System", href: "#system" }, { label: "Proof", href: "#proof" }], action: { label: "Start", href: "#start" } },
  },
  Hero: {
    id: "hero_story",
    component: "Hero",
    componentVersion: 1,
    props: { eyebrow: "ASA / VERSION 07", headline: "Expressive pages. Governed foundations.", body: "The same semantic component resolves through a distinct archetypal recipe.", primaryAction: { label: "Inspect system", href: "#system" }, metric: { value: "12", label: "governed components" } },
    bindings: { assets: { media: { assetId: "asset_story_hero", alt: "An abstract archive of governed component records" } } },
  },
  FeatureGrid: {
    id: "features_story",
    component: "FeatureGrid",
    componentVersion: 1,
    props: { heading: "One contract, several projections", items: [{ badge: "01", title: "Author", body: "Emit durable data." }, { badge: "02", title: "Compile", body: "Reject invalid combinations." }, { badge: "03", title: "Render", body: "Produce trusted markup." }] },
  },
  EditorialMasthead: {
    id: "editorial_masthead_story",
    component: "EditorialMasthead",
    componentVersion: 1,
    props: { publication: "Common Field", issue: "Edition 07 / Summer", category: "Systems & Material Culture", headline: "What we keep shapes what comes next.", deck: "A field guide to repairable tools, living archives, and durable public life.", byline: "Edited by Mara Venn", publishedAt: "July 2026" },
  },
  StoryIndex: {
    id: "story_index_story",
    component: "StoryIndex",
    componentVersion: 1,
    props: { heading: "Inside edition seven", intro: "Reports on maintenance as a creative practice.", items: [{ category: "Objects", title: "Tools that ask to be repaired", summary: "Inside workshops designing an object's next life into its first one.", href: "#tools", date: "12 min" }, { category: "Archives", title: "The evidence stays visible", summary: "Provenance becomes a public interface rather than a hidden record.", href: "#archive", date: "9 min" }] },
  },
  ArticleBody: {
    id: "article_body_story",
    component: "ArticleBody",
    componentVersion: 1,
    props: { kicker: "Lead report", heading: "The evidence stays visible", lede: "An archive earns trust when every claim keeps a legible path to its source.", sections: [{ heading: "A public record", paragraphs: ["Provenance belongs in the reading experience, where it can be understood and challenged."], pullQuote: "The record is part of the interface." }, { heading: "Designed to endure", paragraphs: ["Durable systems make revision visible without erasing what came before."] }], closingNote: "Common Field / Edition 07" },
  },
  CTA: { id: "cta_story", component: "CTA", componentVersion: 1, props: { headline: "Build the durable page.", body: "HTML is an artifact, not the source.", primaryAction: { label: "Begin", href: "#begin" } } },
  Footer: {
    id: "footer_story",
    component: "Footer",
    componentVersion: 1,
    props: { brand: "ASA", statement: "Component-authored generation.", columns: [{ heading: "System", links: [{ label: "Components", href: "#components" }] }, { heading: "Project", links: [{ label: "Architecture", href: "/docs" }] }], legal: "ASA v7" },
  },
};

const storyAssets: readonly RenderableV7Asset[] = [{
  id: "asset_story_hero",
  kind: "illustration",
  src: "/asa-v7-archive.svg",
  width: 1600,
  height: 720,
  lifecycle: "ready",
}];

const missingStories = V7_COMPONENT_CATALOG.list()
  .map((definition) => definition.name)
  .filter((name) => !samples[name]);
if (missingStories.length > 0) throw new Error(`Storybook samples missing for: ${missingStories.join(", ")}`);

function documentFor(component: string, archetype: PreviewArchetype, registerId: string): PageDocument {
  const sample = samples[component];
  if (!sample) throw new Error(`Missing Storybook sample for ${component}.`);
  const base = marketingFixture(archetype);
  const register = registerId === "auto" ? undefined : getArchetypeProfile(archetype)?.registers.find((candidate) => candidate.id === registerId);
  const style = register ? resolveStyleCommitment(register) : base.style;
  return {
    schemaVersion: 3,
    id: `story_${component.toLowerCase()}`,
    kind: "marketing",
    identity: { archetypeId: archetype, designSystemId: `story_${archetype}`, version: 1 },
    route: "/",
    title: `${component} — ASA v7`,
    style,
    artistry: base.artistry,
    nodes: [sample],
  };
}

function CatalogPreview({ component, archetype, register }: StoryArgs): VNode<any> {
  const registerOwner = register === "auto" ? undefined : ARCHETYPE_PROFILES
    .find((profile) => profile.registers.some((candidate) => candidate.id === register))?.archetypeId as PreviewArchetype | undefined;
  const effectiveArchetype = registerOwner ?? archetype;
  const compiled = compilePageDocument(documentFor(component, effectiveArchetype, register), { distinctivenessGate: "report" });
  if (!compiled.ok || !compiled.page) {
    return h("pre", {}, JSON.stringify(compiled.diagnostics, null, 2));
  }
  const ds = previewDesignSystem(effectiveArchetype);
  return h(Fragment, {}, [h("style", {}, renderV7Css(ds)), createPageVNode(compiled.page, storyAssets)]);
}

const meta = {
  title: "ASA v7/Governed catalog",
  render: (args) => h(CatalogPreview, args),
  args: { archetype: "swiss-modernist", register: "auto", component: "Hero" },
  argTypes: {
    archetype: {
      control: "select",
      options: ARCHETYPE_PROFILES.map((profile) => profile.archetypeId),
      description: "Machine-readable archetype profile applied by the compiler.",
    },
    register: {
      control: "select",
      options: ["auto", ...ARCHETYPE_PROFILES.flatMap((profile) => profile.registers.map((candidate) => candidate.id))],
      description: "A family register; mismatched archetype/register pairs intentionally surface compiler diagnostics.",
    },
    component: { table: { disable: true } },
  },
  parameters: {
    docs: {
      description: {
        component: "These stories compile the same canonical v7 contracts consumed by the authoring agent and runtime.",
      },
    },
  },
} satisfies Meta<StoryArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Stack: Story = { args: { component: "Stack" } };
export const Grid: Story = { args: { component: "Grid" } };
export const Heading: Story = { args: { component: "Heading" } };
export const Text: Story = { args: { component: "Text" } };
export const Button: Story = { args: { component: "Button" } };
export const Link: Story = { args: { component: "Link" } };
export const Image: Story = { args: { component: "Image" } };
export const MediaSection: Story = { args: { component: "MediaSection" } };
export const DataLedger: Story = { args: { component: "DataLedger" } };
export const StatBand: Story = { args: { component: "StatBand" } };
export const Gallery: Story = { args: { component: "Gallery" } };
export const Ticker: Story = { args: { component: "Ticker" } };
export const TelemetryRail: Story = { args: { component: "TelemetryRail" } };
export const DataFigure: Story = { args: { component: "DataFigure" } };
export const SceneField: Story = { args: { component: "SceneField", archetype: "generative-procedural", register: "plotter-classical" } };
export const FlowField: Story = { args: { component: "FlowField", archetype: "liquid-text", register: "concrete-poetry" } };
export const SignalFrame: Story = { args: { component: "SignalFrame", archetype: "glitch-broken", register: "digital-violence" } };
export const DioramaStage: Story = { args: { component: "DioramaStage", archetype: "diorama-aquarium", register: "abyssal-aquarium" } };
export const InstrumentPanel: Story = { args: { component: "InstrumentPanel", archetype: "steampunk", register: "engine-room-brute" } };
export const Navbar: Story = { args: { component: "Navbar" } };
export const Hero: Story = { args: { component: "Hero" } };
export const FeatureGrid: Story = { args: { component: "FeatureGrid" } };
export const EditorialMasthead: Story = { args: { component: "EditorialMasthead" } };
export const StoryIndex: Story = { args: { component: "StoryIndex" } };
export const ArticleBody: Story = { args: { component: "ArticleBody" } };
export const CTA: Story = { args: { component: "CTA" } };
export const Footer: Story = { args: { component: "Footer" } };
