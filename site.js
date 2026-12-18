"use strict";

const byId = id => document.getElementById(id);
const menu = byId("menu");
function setMenu(open) {
  byId("nav").classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("click", event => {
  if (event.target !== menu) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
function revealSection() {
  if (location.hash === "#research") byId("research").open = true;
  if (location.hash === "#sr11-7") location.replace("#sr26-2");
}
window.addEventListener("hashchange", revealSection);
document.querySelector('a[href="#research"]').addEventListener("click", () => {
  byId("research").open = true;
});
revealSection();

byId("themeToggle").addEventListener("click", function () {
  const slate = document.body.dataset.theme === "slate";
  document.body.dataset.theme = slate ? "paper" : "slate";
  this.textContent = slate ? "Slate view" : "Paper view";
  this.setAttribute("aria-label", "Switch to " + this.textContent.toLowerCase());
});

document.querySelectorAll("[data-copy]").forEach(button => {
  button.addEventListener("click", async () => {
    const snippet = byId(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(snippet.textContent);
      button.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(snippet);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Select & copy";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 1800);
  });
});

const scenarios = [...document.querySelectorAll("[data-case]")];
const views = [...document.querySelectorAll("[data-view]")];
const descriptions = {
  "01_delegated_agent": "Steady requests with zero DOM events. The browser measured zero every time.",
  "04_disguised_ato": "Rapid requests alternate with long pauses. DOM readings go missing before a $12,400 wire step.",
  "02_iso8583_probe": "Six $0.00 card authorizations precede two larger requests. Those zeros are real readings.",
  "03_scarce_sync": "One token refresh and five account checks. Only three similar examples are indexed."
};
const play = byId("playToggleBtn");
const seconds = 30;
let replay, audit, selected = 0, view = "";
let started = null, elapsed = 0, timer;

function cell(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function format(value) { return value === null ? "NaN" : String(value); }
function gap(events, i) {
  return i ? Date.parse(events[i].event_ts) - Date.parse(events[i-1].event_ts) : 0;
}
function renderTrace(events, amounts) {
  const trace = byId("trace");
  trace.style.gridTemplateColumns = "repeat(" + events.length + ", minmax(0,1fr))";
  trace.replaceChildren(...events.map((event, i) => {
    const value = amounts ? event.amount_usd : event.dom_events;
    const delta = gap(events, i);
    const timing = !i ? "start" : delta >= 1000 ? (delta/1000).toFixed(1) + "s" : delta + "ms";
    const chip = cell("div", amounts ? "$" + value : format(value),
      "sample" + (value === null ? " missing" : "") + (amounts ? " wide" : ""));
    chip.append(cell("small", timing));
    chip.title = event.step_code + " · " + delta + " ms since previous event";
    return chip;
  }));
}

function renderTable(events, result) {
  const table = document.createElement("table");
  const header = table.createTHead().insertRow();
  ["Δ ms", "Channel / step", "POS", "USD", "DOM"].forEach(name => header.append(cell("th", name)));
  const body = table.createTBody();
  events.forEach((e, i) => {
    const row = body.insertRow();
    [gap(events,i), e.channel + " / " + e.step_code, e.pos_mode,
     e.amount_usd === null ? "NaN" : e.amount_usd.toFixed(2), format(e.dom_events)]
      .forEach(text => row.append(cell("td", text)));
  });
  const container = byId("tableView");
  container.replaceChildren(table);
  const best = result.matches[0];
  if (!best) {
    container.append(cell("p", "No candidate cleared the cutoff and lens checks. No match scores to display."));
    return;
  }
  container.append(cell("p", "Top match · " + best.entity_id + " · Weighted cosine " +
    best.weighted_cosine.toFixed(4) + " · Global cutoff " + result.tau_cutoff));
  for (const [name, value] of Object.entries(best.lens_contributions)) {
    const row = cell("div", "", "lens");
    const bar = cell("i", "", value < 0 ? "negative" : "");
    bar.style.width = Math.min(100, 100 * Math.abs(value)) + "%";
    row.append(cell("span", name), bar, cell("span", value.toFixed(3)));
    container.append(row);
  }
}
function inspect() {
  views.forEach(btn => btn.setAttribute("aria-pressed", String(btn.dataset.view === view)));
  byId("inspector").hidden = !view;
  byId("tableView").hidden = view !== "events";
  byId("jsonView").hidden = view === "events";
  if (!view || !replay) return;
  const record = replay.cases[scenarios[selected].dataset.case];
  if (view === "events") {
    renderTable(record.events,record.core_btr);
    byId("tableView").scrollTop = 0;
  } else {
    const payload = view === "audit" ? audit : {
      "POST /match-window": {events: record.events, top_k: replay.top_k},
      response: record.core_btr,
      pooled_knn_comparator: record.pooled_knn
    };
    byId("jsonView").textContent = JSON.stringify(payload, null, 2);
    byId("jsonView").scrollTop = 0;
  }
}
function render() {
  scenarios.forEach((btn, i) => btn.setAttribute("aria-pressed", String(i === selected)));
  const id = scenarios[selected].dataset.case;
  const {events, pooled_knn: pooled, core_btr: result} = replay.cases[id];
  const empty = result.status === "EMPTY_BELOW_CUTOFF";
  const amounts = id === "02_iso8583_probe";
  byId("replayWidget").dataset.outcome = empty ? "empty" : "matched";
  byId("duration").textContent = (amounts ? "USD" : "DOM events") + " · time gaps";
  byId("signal").textContent = descriptions[id];
  renderTrace(events, amounts);
  byId("pooled").textContent = pooled.length + " neighbors";
  byId("pooledInfo").textContent = "Forced match · " + pooled[0].entity_id;
  byId("matches").textContent = empty ? "No match" :
    result.count + (result.count === 1 ? " match" : " matches");
  const info = byId("resultInfo");
  if (empty) {
    info.replaceChildren("EMPTY_BELOW_", document.createElement("wbr"), "CUTOFF");
  } else {
    info.textContent = (result.count < replay.top_k ? "No padding" : "Matched") + " · " + result.matches[0].entity_id;
  }
  byId("action").textContent = empty ? "Off-ramp → Hold queue for review" :
    "Main highway → Continue existing checks";
  inspect();
}

// One 30-second pass. Manual inspection pauses the clock and preserves the chosen window.
function progress() {
  byId("progressFill").style.width = (elapsed / (seconds * 1000) * 100) + "%";
}
function stop() {
  clearInterval(timer);
  started = null;
  play.textContent = elapsed >= seconds * 1000 ? "↻ Replay 30s demo" :
    elapsed ? "▶ Resume demo" : "▶ Play 30s demo";
}
function tick() {
  elapsed = Math.min(seconds * 1000, performance.now() - started);
  progress();
  const next = Math.min(scenarios.length-1, Math.floor(elapsed * scenarios.length / (seconds * 1000)));
  if (next !== selected) { selected = next; render(); }
  if (elapsed >= seconds * 1000) stop();
}
play.addEventListener("click", () => {
  if (started !== null) { tick(); stop(); return; }
  if (elapsed >= seconds * 1000) elapsed = 0;
  view = "";
  started = performance.now() - elapsed;
  play.textContent = "Ⅱ Pause demo";
  inspect();
  tick();
  timer = setInterval(tick, 100);
});
scenarios.forEach((btn, i) => btn.addEventListener("click", () => {
  if (!replay) return;
  elapsed = 0;
  selected = i;
  stop();
  progress();
  render();
}));
views.forEach(btn => btn.addEventListener("click", () => {
  if (!replay) return;
  stop();
  view = view === btn.dataset.view ? "" : btn.dataset.view;
  inspect();
}));
document.addEventListener("visibilitychange", () => {
  if (document.hidden && started !== null) stop();
});
async function loadJSON(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Unavailable: " + path);
  return response.json();
}
async function initialize() {
  try {
    [replay, audit] = await Promise.all([loadJSON("evidence/replay-v0.2.0.json"), loadJSON("evidence/banking-audit.json")]);
    if (replay.bundle_sha256 !== audit.bundle_sha256 || scenarios.some(btn => !replay.cases[btn.dataset.case])) {
      throw new Error("Replay data mismatch");
    }
    render();
    play.disabled = false;
  } catch (error) {
    replay = null;
    console.error(error);
    byId("signal").textContent = "Replay unavailable. See the synthetic banking benchmark below.";
    byId("signal").append(" ", Object.assign(cell("a", "View results"), {href: "#benchmarks"}));
    document.querySelectorAll(".scenarios, .versus, .route, .switches, #trace, .line").forEach(el => el.remove());
    play.hidden = true;
  }
}
initialize();
