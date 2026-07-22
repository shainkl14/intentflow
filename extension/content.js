(function () {
  const BADGE_ID = "intentflow-extension-badge";
  if (document.getElementById(BADGE_ID)) return;

  const el = document.createElement("button");
  el.id = BADGE_ID;
  el.type = "button";
  el.title = "IntentFlow guide";
  el.setAttribute("aria-label", "Open IntentFlow onboarding");
  el.textContent = "IF";
  el.style.cssText = [
    "position:fixed",
    "bottom:16px",
    "right:16px",
    "z-index:99999",
    "width:40px",
    "height:40px",
    "border-radius:50%",
    "background:linear-gradient(135deg,#f3f1ec,#e8e4db)",
    "border:1px solid rgba(31,90,122,0.35)",
    "box-shadow:0 8px 32px rgba(20,24,22,0.18)",
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "cursor:pointer",
    "font-size:11px",
    "font-weight:700",
    "letter-spacing:0.04em",
    "color:#1f5a7a",
    "font-family:Source Sans 3,system-ui,sans-serif",
  ].join(";");

  el.addEventListener("click", () => {
    window.postMessage({ type: "INTENTFLOW_OPEN_ONBOARDING" }, window.location.origin);
  });

  document.documentElement.appendChild(el);

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.data?.type === "INTENTFLOW_REQUEST_ONBOARDING") {
      window.postMessage({ type: "INTENTFLOW_OPEN_ONBOARDING" }, window.location.origin);
    }
  });
})();
