# Color Link — The Devil's Plan

A 2-player spatial strategy & bluffing duel inspired by **The Devil's Plan: Dead Again** (Season 3 Finale, Round 2) — built with zero dependencies, Puter.js Hosting, and serverless WebRTC multiplayer via **Puter.js Peer**.

**Live Demo:** https://color-link-dp.puter.site/

## Features

- **Authentic Color Link Rules:**
  - **14 Colors (A–N)**, 2 stones each (28 stones total) with high-contrast colorblind-friendly letter badges.
  - **Opening & Turn Flow:** First player places **1 opening stone**; thereafter, players alternate placing **2 stones of different colors** or calling **"Impossible!"**.
  - **Non-Crossing ≥ 6-Cell Paths:** Every pair must be connectable by an orthogonal path of at least **6 cells** (including both endpoints) with zero crossing or overlap, and every unpaired single stone must still have a valid ≥ 6-cell path to a phantom partner on an empty cell.
  - **Multiple Board Presets:** `7×7 Classic`, `8×8 Arena`, `9×9 Finale`, and `9×9 Cutout` (shaped board with pre-placed pair `A`).
- **Interactive "Impossible!" Proof Phase:**
  - Smooth drag-to-draw SVG pipes with backtracking, live per-color validation checklist, phantom partner placement for unpaired stones, and configurable Proof Timer (`Off / 3 min / 5 min`).
- **Online P2P Multiplayer (Puter.js Peer):**
  - Host via `puter.peer.serve()` with invite code & `?join=` link, join via `puter.peer.connect()`, live peer chat, and **real-time Proof path streaming** so the challenger watches the defender draw their proof live.
- **1P vs AI & 2P Local:**
  - Built-in backtracking non-crossing path solver powers 3 AI tiers (**Challenger**, **Strategist**, **The Devil**) that place tactical stones, call **"Impossible!"** when you box the board in, and prove solutions live when challenged.
  - Supports **Single Round** or **Best of 3** (loser picks first turn), Web Audio SFX, and post-game replay.

## Run Locally

Zero dependencies — open `index.html` directly or serve with any static HTTP server:

```bash
python3 -m http.server 8000
```
