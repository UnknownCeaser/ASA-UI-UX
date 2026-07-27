---
id: terminal-interactive
---

## The world

This aesthetic was born in windowless machine rooms: raised floors, Halon extinguishers, a VT100 humming at 9600 baud. It lives on in the SSH session at 2am, the BBS door game, the MUD you telnetted into from a university lab, the sysadmin's tmux full of tailing logs. Its people are demoscene coders, IRC lifers, Plan 9 romantics, maintainers of man pages nobody thanks. Everything here was typed, never clicked — the mouse is a tourist.

## Materials & light

The material is phosphor: P1 green (#00FF41) or P3 amber (#FFB000) excited behind curved glass, on absolute black. Light is emissive, never reflected — characters glow, bleed slightly at their edges, and persist as faint ghosts when the screen scrolls. Real artifacts to reach for: scanlines from the raster, a soft barrel vignette where the tube curves away, interlace flicker, the bloom halo around a bold character, the burn-in shadow of a login prompt that ran for eleven years. CSS gradient overlays earn their keep here; a repeating 2px scanline plus radial vignette is period-correct, not decoration.

## Type & composition

One monospace face carries everything — IBM Plex Mono, JetBrains Mono, or VT323 when the tube should show. The character cell is the only unit: layout is an 80-column grid, and every rule, border, and diagram is drawn IN characters (`═`, `│`, `+--+`). Density is a virtue — this world is permitted to pack the screen like `htop` and to run everything at one size, one weight, letting position and brackets do the hierarchy. Whitespace exists only as deliberate blank lines, like paragraph breaks in a README.

## Signature moments

A figlet banner that types itself character-by-character, cursor blinking at the end, then a `>` prompt appears below. A menu rendered as `> ls ./sections` whose output is numbered entries — press the number, screen "clears," new output scrolls in. Inline keybindings that actually work: `[J]/[K]` moves a highlight bar (inverse video, not a box-shadow). A "man page" about section: `NAME`, `SYNOPSIS`, `DESCRIPTION` headers, justified to 80 columns. A fake `tail -f` of live activity crawling in a bottom pane. A konami-style easter egg: type `sudo` anywhere and get `permission denied` in red.

## Ways this world varies

**Mainframe green, 1978** — pure P1 phosphor, uppercase-heavy, slow baud-rate typing, institutional and cold. **Amber workstation, 1985** — warmer, denser, Wyse-terminal office energy, tables and forms. **Demoscene/BBS, 1993** — ANSI color blocks, CP437 art, a little loud and proud, saturation ceiling gleefully violated. **Brutalist refusal, now** — motherfuckingwebsite.com's spirit: no CRT cosplay at all, just monospace text and links, the terminal as ethics rather than costume.

## What mediocre executions get wrong

Green-on-black with a rounded sans headline poking through — one proportional glyph breaks the spell. CRT effects so heavy the text is unreadable (scanlines are seasoning). Keyboard hints painted on but not wired up — hackertyper.net works, so must you. Matrix rain, the aesthetic's stalest cliché. Centered, airy layouts: terminals are left-aligned and packed, or they are lying.

## Copy voice

Terse, lowercase, imperative — the voice of a man page or a commit message. Errors are honest, help is dry. "connection established. 3 unread. press [enter] to continue." or "usage: about [--long]. no flags? you get the short version."
