const STORAGE_KEY = "intentflow_ext_state";
const APP_BASE = "http://127.0.0.1:3001";
const APP_OPEN = `${APP_BASE}/swap?onboard=1`;

const TOUR = [
  {
    kicker: "IntentFlow",
    title: "Intent-centric swaps on Stellar",
    body: "Sign what you want. Let solvers compete on how to fill it — across SDEX, Soroban, and hybrid routes.",
  },
  {
    kicker: "What it is",
    title: "Intents, not orders",
    body: "You declare the outcome — assets and amount. Pathfinder compares routes; an order-flow auction lets solvers bid on the fill.",
  },
  {
    kicker: "How it works",
    title: "Quote → Sign → Auction → Settle",
    body: "Connect a wallet on Testnet, request quotes, sign a canonical intent, then watch solvers compete and settlement land.",
  },
  {
    kicker: "You're ready",
    title: "Track fills on Intents",
    body: "Use Swap to open an auction, Intents for live status, and Settings for expert mode when you want a faster demo.",
  },
];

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

let tourIndex = -1;
let appWired = false;

async function getState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return (
    data[STORAGE_KEY] ?? {
      tourComplete: false,
      onboarded: false,
      completedSteps: [],
      contractId: "",
    }
  );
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

function tryLogo() {
  const img = document.getElementById("logo-img");
  const fallback = document.getElementById("logo-fallback");
  img.hidden = false;
  img.addEventListener(
    "error",
    () => {
      img.hidden = true;
      fallback.hidden = false;
    },
    { once: true },
  );
  img.addEventListener(
    "load",
    () => {
      fallback.hidden = true;
    },
    { once: true },
  );
}

function showOnboard() {
  document.getElementById("onboard").hidden = false;
  document.getElementById("app").hidden = true;
  renderTour();
}

function showApp() {
  document.getElementById("onboard").hidden = true;
  document.getElementById("app").hidden = false;
  if (!appWired) {
    wireApp();
    appWired = true;
  }
}

function renderTour() {
  const root = document.getElementById("onboard");
  const kicker = document.getElementById("onboard-kicker");
  const title = document.getElementById("onboard-title");
  const body = document.getElementById("onboard-body");
  const dots = document.getElementById("onboard-dots");
  const back = document.getElementById("onboard-back");
  const next = document.getElementById("onboard-next");

  root.classList.remove("slide-enter");
  void root.offsetWidth;
  root.classList.add("slide-enter");

  if (tourIndex < 0) {
    const welcome = TOUR[0];
    kicker.textContent = welcome.kicker;
    title.textContent = welcome.title;
    body.textContent = welcome.body;
    dots.hidden = true;
    back.hidden = true;
    next.textContent = "Get started";
    return;
  }

  const slide = TOUR[tourIndex];
  kicker.textContent = slide.kicker;
  title.textContent = slide.title;
  body.textContent = slide.body;
  const slideIndexes = TOUR.map((_, i) => i).filter((i) => i > 0);
  dots.hidden = false;
  dots.innerHTML = slideIndexes
    .map((i) => `<span class="${i === tourIndex ? "active" : ""}"></span>`)
    .join("");
  back.hidden = false;
  next.textContent = tourIndex === TOUR.length - 1 ? "Done" : "Next";
}

async function finishTour() {
  await setState({ tourComplete: true, onboarded: true });
  chrome.tabs.create({ url: APP_OPEN });
  showApp();
}

function wireOnboard() {
  document.getElementById("onboard-next").addEventListener("click", async () => {
    if (tourIndex < 0) {
      tourIndex = 1;
      renderTour();
      return;
    }
    if (tourIndex >= TOUR.length - 1) {
      await finishTour();
      return;
    }
    tourIndex += 1;
    renderTour();
  });

  document.getElementById("onboard-back").addEventListener("click", () => {
    if (tourIndex <= 1) {
      tourIndex = -1;
    } else {
      tourIndex -= 1;
    }
    renderTour();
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
      const next = await setState({ completedSteps });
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

function wireApp() {
  renderLinks();

  getState().then((state) => {
    renderSteps(state);
    renderProgress(state);
    document.getElementById("contract-id").value = state.contractId || "";
  });

  document.getElementById("save-contract").addEventListener("click", async () => {
    const input = document.getElementById("contract-id");
    await setState({ contractId: input.value.trim() });
    const hint = document.getElementById("contract-hint");
    hint.textContent = "Saved ✓";
    hint.classList.add("saved");
    setTimeout(() => {
      hint.textContent = "Stored locally for quick reference.";
      hint.classList.remove("saved");
    }, 1500);
  });

  document.getElementById("refresh").addEventListener("click", () => refreshHealth(true));
  document.getElementById("replay-tour").addEventListener("click", async () => {
    await setState({ tourComplete: false });
    tourIndex = -1;
    showOnboard();
  });

  void refreshHealth(false);
  setInterval(() => refreshHealth(false), 15000);
}

(async () => {
  tryLogo();
  wireOnboard();
  const state = await getState();
  if (state.tourComplete) {
    showApp();
  } else {
    tourIndex = -1;
    showOnboard();
  }
})();
