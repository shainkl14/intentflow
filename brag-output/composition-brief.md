# Hyperframes Composition Brief: IntentFlow

## Objective
Create a short launch-style brag video for IntentFlow (stellar-intent-solver).

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080
- Duration: 20 seconds

## Source Material
- Project root: `stellar-intent-solver/`
- Primary files read: `README.md`, `frontend/src/app/page.tsx`, `frontend/src/app/landing.css`, `frontend/src/app/globals.css`, `frontend/src/components/SwapPanel.tsx`
- Product name: IntentFlow
- Tagline / strongest claim: Sign once. Best path wins.
- Key UI or visual moment to recreate: Trading console — Trade ticket + Route comparison (SDEX / Soroban / Best combined) + Live auction winner
- Copy that must appear verbatim:
  - IntentFlow
  - Sign once. Best path wins.
  - Sign once. Execute everywhere.
  - SDEX only / Soroban only / Best combined
  - Get quotes
  - Sign intent & open OFA

## Creative Direction
- Tone preset: polished
- Creative direction: quiet premium Stellar intent film — steel-blue accent on limestone desk + dark hero bookends
- Interpretation: Fewer scenes, longer holds, soft crossfades, restrained SFX; product UI and real copy do the selling
- Angle: Stellar liquidity is split across venues that cannot atomically share one tx; IntentFlow unifies quotes and lets solvers compete via OFA so the user signs once
- Hook: Dark field → IntentFlow brand → "Sign once. Best path wins."
- Outro / punchline: IntentFlow + "Sign once. Execute everywhere."
- Avoid:
  - Generic SaaS language ("streamline your workflow")
  - Abstract filler visuals / particle-only scenes
  - Unrelated visual redesign (keep limestone desk + steel accent + dark landing bookends)

## Visual Identity
- Background: `#010101` (landing bookends), `#f3f1ec` (app desk)
- Text: `#ffffff` (dark scenes), `#141816` (app UI)
- Accent: `#2C5C88` / `#1f5a7a` / highlight `#5a9fd4`; success `#1f6b4a`
- Display font: Syne (or geometric sans fallback)
- Body font: Source Sans 3 / Inter
- Visual references from the project: landing hero brand scale; SwapPanel trade ticket + route rows + live auction; Best pill; status pill `open`/`closed`

## Storyboard
Use the storyboard in `brag-output/brag-plan.md` as the creative contract.

Scene summary:
1. Hook — 3.2s — IntentFlow + Sign once. Best path wins.
2. The split — 3.5s — Without vs With IntentFlow contrast
3. Quote surface — 5.5s — Trade ticket + Get quotes + 3 route rows sequential
4. Auction — 4.5s — Sign intent → live bid → Winner
5. Outro — 3.3s — IntentFlow + Sign once. Execute everywhere.

## Audio
- Audio role: warm corporate bed with sparse professional accents
- Audio arc: establish → product UI clicks → auction payoff → fade under logo
- Music: `happy-beats-business-moves-vol-11-by-ende-dot-app.mp3`
- Music treatment: volume ~0.30; fade under final logo (~18.5–20s)
- Music cue guidance: bundled preset for vol-11 (~114.84 BPM); strong cues ~1.60s (hook), ~5.80s (console), ~12.65s (winner); beat-grid for route rows ~8.96–11.06s
- Audio-reactive treatment: subtle; panel presence / accent glow with RMS — no waveforms
- Audio-coupled moments:
  - Scene 1 — headline land
  - Scene 3 — Get quotes click + route card sequence
  - Scene 4 — sign click + bid + winner announcement
  - Scene 5 — final logo
- SFX selection guidance: low/medium HF risk interface + soft impact; prefer bong/click over harsh casino
- SFX analysis guidance: `skills/brag/assets/sfx/sfx-analysis.md` if present
- Exact SFX choice: Hyperframes should choose filenames, timestamps, density, and volume based on the implemented animation.
- Audio files: music already staged in `brag-output/composition/assets/music/`; copy selected SFX into `brag-output/composition/assets/`

## Hyperframes Instructions
Load the composition-building Hyperframes domain skills — `hyperframes-core`, `hyperframes-animation`, `hyperframes-creative`, `hyperframes-keyframes`, and `hyperframes-cli`. /brag is its own workflow: do not enter the `hyperframes` entry-point intent interview and do not route into its generic promo / launch-video workflow. Prefer native Hyperframes conventions over anything in `/brag`.

Requirements:
- Show at least one real UI, copy, or visual element from the source project.
- Keep all text readable in the final render.
- Keep the video within 15-25 seconds.
- Include the planned music/SFX layer unless audio was explicitly disabled or documented as intentionally silent.
- Treat `/brag` audio notes as guidance, not a fixed cue sheet. Choose SFX after the visual animation exists.
- Treat music cue metadata as optional timing hints. Hyperframes decides exact animation timing and should ignore cues that hurt readability, scene pacing, or the product story.
- Major reveals may move toward nearby strong cues within about 0.15s. Smaller entrances may align to nearby beat points within about 0.10s. Use only 1-3 strong cue locks in a 15-25s video unless the edit clearly benefits from more.
- Use SFX to support motion and interaction: card sounds for card-like reveals, short announcement cues for major payoffs, key/click sounds for text or user actions, and restraint when the edit is already busy.
- Honor planned music treatment such as fade-outs, ducking, beat-aligned reveals, or letting a final SFX ring over the music, using the best Hyperframes-supported implementation.
- When music is present and the treatment is not `none`, consider Hyperframes audio-reactive workflow: extract audio data and use RMS/frequency bands for subtle, brand-specific motion. Good targets are glow, depth, background warmth, card presence, title emphasis, or other existing visual elements. Avoid waveform/equalizer visuals, musical-note graphics, generic particle systems, strobing, or heavy pulsing.
- Use local assets for audio and any required runtime/media dependencies when possible.
- Run `hyperframes check` before render — it is brag's single gate.
