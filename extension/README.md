# IntentFlow Extension

Standalone Chrome MV3 companion for IntentFlow. Fully isolated — no references to other projects.

## Features

- Docked **side panel** (Chrome 114+): click the toolbar icon to toggle
- Live Intent API health (`localhost:8787/health`) with dot, pill, and 15s auto-refresh
- Wallet / quote / auction setup checklist with progress bar
- Reactor contract ID stored in `chrome.storage.local`
- Quick actions to Swap, Intents, Inventory, and Settings
- Floating badge on the IntentFlow tab that opens the in-web onboarding wizard
- Background health polling → toolbar badge when API is offline

## Load unpacked

1. Open `chrome://extensions`
2. Enable Developer mode
3. **Load unpacked** → select this `extension/` folder
4. Click the IntentFlow icon → panel docks on the right

No build step required.
