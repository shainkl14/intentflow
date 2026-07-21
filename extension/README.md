# IntentFlow Extension

Standalone Chrome MV3 companion for IntentFlow.

## Features

- Multi-step onboarding: **Get started → Next → Done** (opens Swap)
- Docked **side panel** (Chrome 114+)
- Live Intent API health (`localhost:8787/health`)
- Setup checklist, reactor contract field, quick actions
- Logo slot: drop `icons/logo.png` anytime (falls back to **IF**)

## Load unpacked

1. Open `chrome://extensions`
2. Enable Developer mode
3. **Load unpacked** → select this `extension/` folder
4. Click the IntentFlow icon → panel docks on the right

No build step required.
