# Freeform browser preview

`scripts/preview.sh` runs `preview.mts` using Node and ASA's installed `tsx` loader and Playwright.
Set `ASA_DIR` to an ASA checkout with dependencies installed; otherwise the helper detects the
enclosing checkout or uses `~/Desktop/Jays-Lab/ASA-UI-UX`. It needs an installed Playwright Chromium.
It does not need a model API key, a database, the V7 runtime or a PageDocument.

```bash
bash <skill-dir>/scripts/preview.sh ./site/index.html ./review
bash <skill-dir>/scripts/preview.sh ./dist/index.html ./review --root ./dist
bash <skill-dir>/scripts/preview.sh http://127.0.0.1:5173/ ./review
bash <skill-dir>/scripts/preview.sh ./site/index.html ./review-motion --motion
bash <skill-dir>/scripts/preview.sh ./site/index.html ./review --require-content-image
bash <skill-dir>/scripts/preview.sh ./site/index.html ./review --require-launch-ready
```

For files, a temporary server serves only the chosen root (the input file's directory by default).
Hidden path components and links outside that root are rejected. All relative assets should live
under that root. For framework projects, build and serve them with their normal tooling; then pass
their local URL rather than rewriting the project into standalone HTML.

For local apps, supported hosts are `127.0.0.1`, `localhost` and `[::1]`. The helper captures the current
page; it does not manage the app process or sign into protected pages. Request interception permits
the page's origin and `data:`/`blob:` resources. Other HTTP origins are blocked unless supplied with
repeatable `--allow-origin https://exact-origin.example` options. Blocked resources are findings, not
silently accepted missing content. The helper never navigates external links or submits forms.

Outputs include `compact.png` (320), `narrow.png` (390), `medium.png` (768), `wide.png` (1440), their
full-page counterparts and `findings.json`. It scrolls through the page to load local lazy images and
reveal content before captures. The default context requests reduced motion; `--motion` uses normal
motion. It stops scrolling after a bounded number of steps and reports excessively long pages.
Review positioning uses explicit instant scrolling, preserving the page's chosen navigation
behaviour. A smooth-scroll page should not need a design change to produce a correctly positioned
normal-motion capture. Pointer-state evidence still needs a separate browser interaction.

The JSON report contains per-viewport findings and manual-review counts. Exit 0 means the implemented
mechanical checks found no errors, exit 1 means findings need attention, and exit 2 means capture or
configuration failed. Source is never rewritten. The tool reports:

- Horizontal document overflow; visible text clipped by its own overflow box.
- Missing local resources, image load failures and runtime errors.
- Duplicate ids, unresolved same-page fragment links and empty link destinations.
- Unnamed visible buttons, links and form controls.
- Low text contrast where computed foreground and ancestor backgrounds can be resolved to solid
  sRGB colours. Images, gradients, filters, blend modes and opacity require visual review instead.
- Per-viewport content-image evidence: loaded local imagery, displayed bounds and qualifying
  presence near the opening. `--require-content-image` makes missing content imagery a finding.
  See [art direction and imagery](art-direction.md) for markup, thresholds and limitations.
- Placeholder copy in visible text (Lorem ipsum, "John Doe"/"Jane Doe", "Acme", "your headline
  here"), checked once at the wide viewport and always reported as `placeholder-copy`.
- Launch gaps under `launch.gaps`: missing `<title>`, meta description, `og:image`, favicon icon
  link, `lang` on `<html>`, `<main>` landmark, a page without exactly one `h1`, and a first
  focusable element that is not a skip link reaching the main content. They count as findings only
  with `--require-launch-ready`.

Two review lists never change the exit code. `launch.copyReview.cliches` quotes stock phrases
("elevate", "seamless", "game-changing" and similar) with their context. Each viewport's
`headingOrphans` lists `h1`–`h3` headings whose last rendered line holds a single word while an
earlier line holds several; deliberately stacked one-word lines are not reported. Fix an orphan
with `text-wrap: balance`, measure or a deliberate line break, never by rewriting the business name.
See [conversion pages](conversion.md) for the launch checks the helper cannot perform.

The audit cannot decide whether a design is distinctive, validate business facts, prove an image's
licence, understand every visual overlap, test keyboard journeys or establish full accessibility
conformance. It does not automatically contrast-check pseudo-elements, shadow roots, canvas text or
every widget state. Exercise important interactions separately and inspect the screenshots, including
text over images and normal/reduced motion. Do not describe a zero-finding result as a visual approval.
