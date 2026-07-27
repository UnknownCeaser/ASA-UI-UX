import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createAsaMcpServer, listIdentities, resolveIdentityFile, renderAsciiInIdentity } from "./asa-mcp.js";

test("listIdentities returns all identities with id/name/description", () => {
  const ids = listIdentities();
  assert.ok(ids.length >= 20, "the full taxonomy");
  assert.ok(ids.every((i) => i.id && i.name && i.description));
  assert.ok(ids.some((i) => i.id === "swiss-modernist"));
});

test("resolveIdentityFile returns DTCG + DESIGN.md; unknown id throws", () => {
  const r = resolveIdentityFile("fantasy-mythic", "a game site");
  const ext = (r.dtcg as { $extensions: { "com.asa.designSystem": { id: string } } }).$extensions["com.asa.designSystem"];
  assert.ok(ext.id, "dtcg carries the asa identity extension");
  assert.match(r.designMd, /## 2\. Color Palette/);
  assert.throws(() => resolveIdentityFile("nope"), /unknown identity/);
});

test("renderAsciiInIdentity drives the bench engine → an ascii fragment", async () => {
  const frag = await renderAsciiInIdentity({ archetypeId: "swiss-modernist", cols: 40 });
  assert.ok(frag.startsWith("<pre") || frag.startsWith("<img"), "an ascii-art fragment in the identity palette");
});

test("an MCP client can list + call ASA tools and read identity resources (end-to-end)", async () => {
  const server = createAsaMcpServer();
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  try {
    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name);
    assert.ok(
      names.includes("asa_resolve_identity") && names.includes("asa_list_identities") && names.includes("asa_render_ascii_art"),
      "all three ASA tools are advertised",
    );

    const res = await client.callTool({ name: "asa_resolve_identity", arguments: { archetypeId: "swiss-modernist" } });
    const text = (res.content as Array<{ type: string; text: string }>)[0]!.text;
    assert.match(text, /DESIGN\.md/, "returns the human view");
    assert.match(text, /com\.asa\.designSystem/, "returns the DTCG tokens");

    const resources = await client.listResources();
    assert.ok(resources.resources.some((r) => r.uri === "asa://identity/swiss-modernist"), "identities exposed as resources");
    const read = await client.readResource({ uri: "asa://identity/swiss-modernist" });
    assert.match((read.contents as Array<{ text: string }>)[0]!.text, /com\.asa\.designSystem/, "resource is the DTCG identity");

    // The archetype SKILL FILE view: frontmatter machine axes + the prose dossier (or the terse fallback).
    assert.ok(resources.resources.some((r) => r.uri === "asa://archetype/swiss-modernist"), "archetypes exposed as skill files");
    const skill = await client.readResource({ uri: "asa://archetype/swiss-modernist" });
    const skillText = (skill.contents as Array<{ text: string }>)[0]!.text;
    assert.match(skillText, /^---\nid: swiss-modernist\n/, "starts with frontmatter");
    assert.match(skillText, /colorMood: swiss-signal/, "carries the machine axes");
  } finally {
    await client.close();
    await server.close();
  }
});
