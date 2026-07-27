/**
 * ASA VS Code Extension — entry point
 *
 * Registers all commands and manages the singleton DesignFeedPanel.
 * The extension communicates with the ASA backend server (separate Node process)
 * rather than embedding generation logic here — keeping the extension thin.
 */

import * as vscode from "vscode";
import { DesignFeedPanel } from "./panel";

export function activate(context: vscode.ExtensionContext): void {
  // ─── Command: ASA: Generate Designs ──────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand("asa.generate", async () => {
      const prompt = await vscode.window.showInputBox({
        title: "ASA: Generate Designs",
        prompt: 'Describe the UI you want to generate (e.g. "travel app, dark theme")',
        placeHolder: "travel app, dark theme, 6 variants",
      });

      if (!prompt) return;

      // Parse optional variant count suffix: "travel app, 6 variants"
      const variantMatch = prompt.match(/,?\s*(\d+)\s*variants?$/i);
      const variantCount = variantMatch ? parseInt(variantMatch[1]!, 10) : undefined;
      const cleanPrompt = variantMatch ? prompt.replace(variantMatch[0], "").trim() : prompt;

      const panel = DesignFeedPanel.getOrCreate(context);
      panel.startGeneration(cleanPrompt, variantCount);
    })
  );

  // ─── Command: ASA: Open Design Feed ──────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand("asa.openFeed", () => {
      DesignFeedPanel.getOrCreate(context);
    })
  );

  // ─── Command: ASA: New Board ──────────────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand("asa.newBoard", async () => {
      const name = await vscode.window.showInputBox({
        title: "ASA: New Board",
        prompt: "Board name",
        placeHolder: "My Design Board",
      });
      if (!name) return;

      const serverUrl = getServerUrl();
      try {
        const res = await fetch(`${serverUrl}/boards`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        if (res.ok) {
          vscode.window.showInformationMessage(`Board "${name}" created.`);
          DesignFeedPanel.current?.refreshBoards();
        } else {
          vscode.window.showErrorMessage("Failed to create board. Is the ASA server running?");
        }
      } catch {
        vscode.window.showErrorMessage("Cannot reach ASA server. Run: npm run dev in the asa/ directory.");
      }
    })
  );

  // ─── Command: ASA: Style Drop ────────────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand("asa.styleDrop", () => {
      DesignFeedPanel.current?.activateStyleDropMode();
    })
  );

  // ─── Command: ASA: Export React ──────────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand("asa.exportReact", () => {
      DesignFeedPanel.current?.exportSelectedReact();
    })
  );

  // ─── Command: ASA: Open in OpenPencil ────────────────────────────────────

  context.subscriptions.push(
    vscode.commands.registerCommand("asa.openInOpenPencil", () => {
      DesignFeedPanel.current?.openSelectedInOpenPencil();
    })
  );

  // ─── Command: ASA: Sync from OpenPencil ──────────────────────────────────
  // Pulls the current state of an OpenPencil document back into ASA's library.
  // The user supplies the docRef (returned by an earlier create-doc call) — in
  // a future iteration the panel will track this automatically per refinement.

  context.subscriptions.push(
    vscode.commands.registerCommand("asa.syncFromOpenPencil", async () => {
      const docRef = await vscode.window.showInputBox({
        title: "ASA: Sync from OpenPencil",
        prompt: "Enter the OpenPencil document/node id to sync back",
        placeHolder: "node-uuid",
      });
      if (!docRef) return;

      const serverUrl = getServerUrl();
      try {
        const res = await fetch(`${serverUrl}/openpencil/sync/${encodeURIComponent(docRef)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (res.ok) {
          vscode.window.showInformationMessage("OpenPencil document synced. Design saved to output/designs/.");
          DesignFeedPanel.current?.refreshBoards();
        } else {
          const { error } = await res.json() as { error: string };
          vscode.window.showErrorMessage(`Sync failed: ${error}`);
        }
      } catch {
        vscode.window.showErrorMessage("Cannot reach ASA server or OpenPencil is not running.");
      }
    })
  );
}

export function deactivate(): void {
  // Nothing to clean up — panel disposes itself
}

export function getServerUrl(): string {
  return (
    vscode.workspace.getConfiguration("asa").get<string>("serverUrl") ??
    "http://localhost:3721"
  );
}
