const STORAGE_KEY = "intentflow_ext_state";
const APP_BASE = "http://127.0.0.1:3001";

const STEPS = [
  {
    title: "Connect your wallet",
    body: "IntentFlow uses Stellar Wallets Kit (Freighter by default). Connect on Testnet before signing swap intents.",
  },
  {
    title: "Request a quote",
    body: "On Swap, pick assets and amount. Pathfinder compares SDEX-only, Soroban-only, and hybrid routes.",
  },
  {
    title: "Sign & open auction",
    body: "Sign the canonical intent. OFA opens an auction window; the reference solver competes on spread and speed.",
  },
  {
    title: "Track settlement",
    body: "View active intents and fills on the Intents page. Expert mode in Settings skips wallet signing for demos.",
  },
];

const LINKS = [
  { title: "Swap", sub: "Get quotes", path: "/swap?onboard=1" },
  { title: "Intents", sub: "Auctions", path: "/intents" },
  { title: "Inventory", sub: "Capital", path: "/inventory" },
  { title: "Settings", sub: "Config", path: "/settings" },
];

async function getState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] ?? { onboarded: false, completedSteps: [], contractId: "" };
}

async function setState(partial) {
  const current = await getState();
  const next = { ...current, ...partial };
  await chrome.storage.local.set({ [STORAGE_KEY]: next });
  return next;
}

function pingHealth() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "INTENTFLOW_PING_HEALTH" }, (res) => {
      if (chrome.runtime.lastError || !res) return resolve({ status: "offline" });
      resolve(res);
    });
  });
}

function renderHealth(health) {
  const dot = document.getElementById("api-dot");
  const pill = document.getElementById("api-pill");
  dot.className = `status-dot ${health.status}`;
  pill.className = `pill ${health.status}`;
  pill.textContent =
    health.status === "online"
      ? `online${health.latencyMs != null ? ` · ${health.latencyMs}ms` : ""}`
      : "offline";
}

function renderSteps(state) {
  const list = document.getElementById("steps");
  list.innerHTML = "";
  STEPS.forEach((step, i) => {
    const done = state.completedSteps.includes(i);
    const li = document.createElement("li");
    if (done) li.classList.add("done");
    li.innerHTML = `
      <button type="button" class="check" data-index="${i}" aria-pressed="${done}">${done ? "✓" : i + 1}</button>
      <div>
        <strong>${step.title}</strong>
        <p>${step.body}</p>
      </div>`;
    list.appendChild(li);
  });

  list.querySelectorAll(".check").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const index = Number(btn.dataset.index);
      const set = new Set(state.completedSteps);
      set.has(index) ? set.delete(index) : set.add(index);
      const completedSteps = [...set].sort((a, b) => a - b);
      const next = await setState({
        completedSteps,
        onboarded: completedSteps.length === STEPS.length,
      });
      renderSteps(next);
      renderProgress(next);
    });
  });
}

function renderProgress(state) {
  const pct = Math.round((state.completedSteps.length / STEPS.length) * 100);
  document.getElementById("progress-bar").style.width = `${pct}%`;
}

function renderLinks() {
  const wrap = document.getElementById("links");
  wrap.innerHTML = "";
  LINKS.forEach((l) => {
    const a = document.createElement("a");
    a.className = "link";
    a.href = `${APP_BASE}${l.path}`;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.innerHTML = `<strong>${l.title}</strong><span>${l.sub}</span>`;
    wrap.appendChild(a);
  });
}

async function refreshHealth(spin) {
  const btn = document.getElementById("refresh");
  if (spin) {
    btn.classList.remove("spin");
    void btn.offsetWidth;
    btn.classList.add("spin");
  }
  renderHealth(await pingHealth());
}

(async () => {
  renderLinks();

  const state = await getState();
  renderSteps(state);
  renderProgress(state);

  const input = document.getElementById("contract-id");
  input.value = state.contractId || "";

  document.getElementById("save-contract").addEventListener("click", async () => {
    await setState({ contractId: input.value.trim() });
    const hint = document.getElementById("contract-hint");
    hint.textContent = "Saved ✓";
    hint.classList.add("saved");
    setTimeout(() => {
      hint.textContent = "Stored locally for quick reference.";
      hint.classList.remove("saved");
    }, 1500);
  });

  document.getElementById("mark-done").addEventListener("click", async () => {
    const next = await setState({ onboarded: true, completedSteps: STEPS.map((_, i) => i) });
    renderSteps(next);
    renderProgress(next);
  });

  document.getElementById("refresh").addEventListener("click", () => refreshHealth(true));

  await refreshHealth(false);
  setInterval(() => refreshHealth(false), 15000);
})();
