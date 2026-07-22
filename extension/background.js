const HEALTH_URL = "http://localhost:8787/health";

async function pingHealth() {
  const start = performance.now();
  try {
    const res = await fetch(HEALTH_URL, { method: "GET", cache: "no-store" });
    if (res.ok) {
      return { status: "online", latencyMs: Math.round(performance.now() - start) };
    }
    return { status: "offline" };
  } catch {
    return { status: "offline" };
  }
}

// Clicking the toolbar icon opens the docked side panel instead of a popup.
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.warn("[intentflow] setPanelBehavior failed", err));

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(() => { });
  chrome.alarms.create("intentflow-health", { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== "intentflow-health") return;
  const result = await pingHealth();
  await chrome.storage.local.set({ intentflow_last_health: result });
  chrome.action.setBadgeText({ text: result.status === "online" ? "" : "!" });
  chrome.action.setBadgeBackgroundColor({ color: "#1f5a7a" });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "INTENTFLOW_PING_HEALTH") {
    pingHealth().then(sendResponse);
    return true;
  }
  return false;
});
