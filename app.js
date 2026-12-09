"use strict";
/* Flowin v0.1, clean-room web manager for Google Flow + ElevenLabs accounts.
   All data lives in localStorage on the user's own device. No credentials are
   ever stored: login happens inside each service's own (isolated) session. */

const SERVICES = {
  flow: {
    label: "Google Flow",
    openLabel: "Buka Flow",
    url: "https://labs.google/fx/tools/flow",
    icon: "▶",
    starterNames: Array.from({ length: 19 }, (_, i) => "Flow " + (i + 1)),
  },
  elevenlabs: {
    label: "ElevenLabs",
    openLabel: "Buka ElevenLabs",
    url: "https://elevenlabs.io/app/speech-synthesis",
    icon: "♪",
    starterNames: Array.from({ length: 10 }, (_, i) => "ElevenLabs " + (i + 1)),
  },
};

const KEY = "flowin-data-v1";
const uid = () =>
  crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now() + "-" + Math.random().toString(36).slice(2, 9);

function starterData() {
  const accounts = [];
  for (const [service, cfg] of Object.entries(SERVICES)) {
    cfg.starterNames.forEach((name, i) =>
      accounts.push({ id: uid(), service, name, favorite: false, order: i })
    );
  }
  return { accounts, prompts: [], scenes: [], sessionUrl: "" };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* fall through to starter data */ }
  const data = starterData();
  localStorage.setItem(KEY, JSON.stringify(data));
  return data;
}
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

let view = "accounts";
let service = "flow";
let query = "";

const $ = (s) => document.querySelector(s);
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => (t.hidden = true), 2200);
}

/* ---------- Accounts ---------- */
function visibleAccounts() {
  return state.accounts
    .filter((a) => a.service === service)
    .filter((a) => view !== "favorites" || a.favorite)
    .filter((a) => (a.name + " " + SERVICES[a.service].label).toLowerCase().includes(query.toLowerCase()))
    .sort((x, y) => x.order - y.order);
}

function isBoxViewUrl(base) {
  // Simular Box live view: one shared desktop screen. Opening the pasted
  // link as-is shows the box, where the account's own Chrome profile runs.
  try { return new URL(base).hostname.includes("simular.ai"); } catch { return false; }
}

function openAccount(a) {
  const base = (state.sessionUrl || "").replace(/\/$/, "");
  if (base && isBoxViewUrl(base)) {
    window.open(base, "_blank");
  } else if (base) {
    // Isolated cloud session: one persistent browser profile per account id.
    // The pasted base may carry query params (e.g. ?token=...); merge them
    // properly instead of gluing the path behind them.
    try {
      const bu = new URL(base);
      const u = new URL(bu.origin + bu.pathname.replace(/\/$/, "") + "/session/" + encodeURIComponent(a.id));
      for (const [k, v] of bu.searchParams) u.searchParams.set(k, v);
      u.searchParams.set("service", a.service);
      window.open(u.toString(), "_blank");
    } catch { window.open(base + "/session/" + encodeURIComponent(a.id) + "?service=" + a.service, "_blank"); }
  } else {
    window.open(SERVICES[a.service].url, "_blank");
    toast("Session server belum terhubung, membuka " + SERVICES[a.service].label + " di tab baru.");
  }
}

function renderAccounts() {
  const cfg = SERVICES[service];
  $("#accounts-title").firstChild.textContent =
    (view === "favorites" ? "Favorite " : "") + cfg.label + " Accounts ";
  $("#accounts-sub").textContent = "Semua akun " + cfg.label + " kamu dalam satu tempat.";
  for (const k of Object.keys(SERVICES)) {
    $("#count-" + k).textContent = state.accounts.filter((a) => a.service === k).length;
  }
  $("#accounts-count").textContent = state.accounts.filter((a) => a.service === service).length;
  document.querySelectorAll("#service-tabs .seg").forEach((t) => {
    const on = t.dataset.service === service;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  $("#add-row-service").textContent = cfg.label;
  $("#add-row").style.display = view === "accounts" ? "" : "none";
  const grid = $("#account-grid");
  grid.innerHTML = "";
  const list = visibleAccounts();
  const all = state.accounts.filter((a) => a.service === service).sort((x, y) => x.order - y.order);
  for (const a of list) {
    const takeNo = String(all.indexOf(a) + 1).padStart(2, "0");
    const card = document.createElement("article");
    card.className = "card" + (a.favorite ? " favorite" : "");
    card.innerHTML =
      '<div class="card-top"><span class="take" aria-hidden="true">' + takeNo + '</span>' +
      '<button class="star" aria-label="Tandai favorit"></button></div>' +
      "<h3></h3><p class='svc'></p><p class='status'></p>";
    const star = card.querySelector(".star");
    star.textContent = a.favorite ? "★" : "☆";
    star.classList.toggle("fav", a.favorite);
    star.setAttribute("aria-pressed", a.favorite ? "true" : "false");
    star.onclick = () => { a.favorite = !a.favorite; save(); renderAccounts(); };
    card.querySelector("h3").textContent = a.name;
    card.querySelector(".svc").textContent = cfg.label;
    card.querySelector(".status").textContent = state.sessionUrl
      ? (isBoxViewUrl(state.sessionUrl) ? "Sesi cloud: Simular Box" : "Sesi cloud: profil sendiri di server")
      : "Sesi belum terhubung";
    const open = document.createElement("button");
    open.className = "primary open-btn"; open.textContent = cfg.openLabel;
    open.onclick = () => openAccount(a);
    const links = document.createElement("div");
    links.className = "card-links";
    const ren = document.createElement("button"); ren.textContent = "Rename";
    ren.onclick = () => renameAccount(a);
    const del = document.createElement("button"); del.textContent = "Remove";
    del.onclick = () => removeAccount(a);
    links.append(ren, del);
    card.append(open, links);
    grid.append(card);
  }
  $("#accounts-empty").hidden = list.length > 0;
}

function dialog(title, fields) {
  return new Promise((resolve) => {
    const d = $("#dlg"), box = $("#dlg-fields");
    $("#dlg-title").textContent = title;
    $("#dlg-error").hidden = true;
    box.innerHTML = "";
    const inputs = {};
    for (const f of fields) {
      const label = document.createElement("label");
      label.className = "field"; label.textContent = f.label;
      const input = f.textarea ? document.createElement("textarea") : document.createElement("input");
      if (f.textarea) input.rows = 5;
      input.value = f.value || ""; input.placeholder = f.placeholder || "";
      if (f.maxLength) input.maxLength = f.maxLength;
      label.append(input); box.append(label);
      inputs[f.key] = input;
    }
    d.onclose = () => resolve(d.returnValue === "ok" ? inputs : null);
    d.showModal();
    const first = box.querySelector("input,textarea");
    if (first) first.focus();
  });
}
const dlgError = (msg) => { const e = $("#dlg-error"); e.textContent = msg; e.hidden = false; };

async function addAccount() {
  const cfg = SERVICES[service];
  for (;;) {
    const inputs = await dialog("Add Account", [
      { key: "name", label: "Nama akun " + cfg.label, placeholder: "cth. Flow 20", maxLength: 80 },
    ]);
    if (!inputs) return;
    const name = inputs.name.value.trim();
    if (!name) { dlgError("Isi nama akun dulu."); continue; }
    state.accounts.push({
      id: uid(), service, name, favorite: false,
      order: state.accounts.filter((a) => a.service === service).length,
    });
    save(); renderAccounts(); toast("Akun ditambahkan.");
    return;
  }
}
async function renameAccount(a) {
  const inputs = await dialog("Rename Account", [{ key: "name", label: "Nama baru", value: a.name, maxLength: 80 }]);
  if (!inputs) return;
  const name = inputs.name.value.trim();
  if (name) { a.name = name; save(); renderAccounts(); }
}
function removeAccount(a) {
  if (!confirm("Remove " + a.name + "? Kartu akun dihapus dari Flowin, akun " + SERVICES[a.service].label + "-nya sendiri tidak terpengaruh.")) return;
  state.accounts = state.accounts.filter((x) => x.id !== a.id);
  save(); renderAccounts();
}

/* ---------- Prompt Library ---------- */
function renderPrompts() {
  const list = $("#prompt-list"); list.innerHTML = "";
  for (const p of state.prompts) {
    const el = document.createElement("div"); el.className = "item";
    el.innerHTML = "<h3></h3><p></p>";
    el.querySelector("h3").textContent = p.title;
    el.querySelector("p").textContent = p.body;
    const row = document.createElement("div"); row.className = "row";
    const copy = document.createElement("button"); copy.className = "secondary"; copy.textContent = "Copy";
    copy.onclick = async () => { await navigator.clipboard.writeText(p.body); toast("Prompt disalin."); };
    const toScene = document.createElement("button"); toScene.className = "secondary"; toScene.textContent = "Jadikan adegan";
    toScene.onclick = () => addScene(p.title, p.body);
    const del = document.createElement("button"); del.className = "danger"; del.textContent = "Delete";
    del.onclick = () => { state.prompts = state.prompts.filter((x) => x.id !== p.id); save(); renderPrompts(); };
    row.append(copy, toScene, del); el.append(row); list.append(el);
  }
  $("#prompts-empty").hidden = state.prompts.length > 0;
}
async function addPrompt() {
  const inputs = await dialog("Add Prompt", [
    { key: "title", label: "Judul", placeholder: "cth. Marble race, start" },
    { key: "body", label: "Isi prompt", textarea: true, placeholder: "Tulis prompt Flow di sini..." },
  ]);
  if (!inputs) return;
  const title = inputs.title.value.trim(), body = inputs.body.value.trim();
  if (!title || !body) return;
  state.prompts.push({ id: uid(), title, body });
  save(); renderPrompts();
}

/* ---------- Storyboard ---------- */
function flowAccountOptions(selected) {
  return state.accounts.filter((a) => a.service === "flow")
    .map((a) => '<option value="' + a.id + '"' + (a.id === selected ? " selected" : "") + ">" + a.name + "</option>").join("");
}
function renderScenes() {
  const list = $("#scene-list"); list.innerHTML = "";
  state.scenes.forEach((s, i) => {
    const el = document.createElement("div"); el.className = "item";
    const acc = state.accounts.find((a) => a.id === s.accountId);
    el.innerHTML = "<h3></h3><p></p><span class='badge'></span> <span class='badge'></span>";
    el.querySelector("h3").textContent = "Scene " + (i + 1) + ", " + s.title;
    el.querySelector("p").textContent = s.prompt;
    const badges = el.querySelectorAll(".badge");
    badges[0].textContent = acc ? acc.name : "Belum ditugaskan";
    badges[1].textContent = s.status;
    const row = document.createElement("div"); row.className = "row";
    const cycle = document.createElement("button"); cycle.className = "secondary"; cycle.textContent = "Ubah status";
    cycle.onclick = () => {
      const order = ["draft", "queued", "generating", "done"];
      s.status = order[(order.indexOf(s.status) + 1) % order.length];
      save(); renderScenes();
    };
    const del = document.createElement("button"); del.className = "danger"; del.textContent = "Delete";
    del.onclick = () => { state.scenes = state.scenes.filter((x) => x.id !== s.id); save(); renderScenes(); };
    row.append(cycle, del); el.append(row); list.append(el);
  });
  $("#scenes-empty").hidden = state.scenes.length > 0;
}
async function addScene(title, prompt) {
  const inputs = await dialog("Add Scene", [
    { key: "title", label: "Judul adegan", value: title || "" },
    { key: "prompt", label: "Prompt video", textarea: true, value: prompt || "" },
  ]);
  if (!inputs) return;
  const t = inputs.title.value.trim(), p = inputs.prompt.value.trim();
  if (!t || !p) return;
  // Round-robin: tugaskan ke akun Flow yang paling sedikit menanggung adegan aktif.
  const flows = state.accounts.filter((a) => a.service === "flow");
  let chosen = flows[0];
  if (flows.length) {
    const load = (id) => state.scenes.filter((s) => s.accountId === id && s.status !== "done").length;
    chosen = flows.reduce((best, a) => (load(a.id) < load(best.id) ? a : best), flows[0]);
  }
  state.scenes.push({ id: uid(), title: t, prompt: p, accountId: chosen ? chosen.id : null, status: "draft" });
  save(); renderScenes(); setView("storyboard");
  toast(chosen ? "Ditugaskan ke " + chosen.name : "Adegan ditambahkan.");
}

/* ---------- TTS ---------- */
function renderTtsAccounts() {
  const sel = $("#tts-account"); sel.innerHTML = "";
  for (const a of state.accounts.filter((x) => x.service === "elevenlabs")) {
    const o = document.createElement("option"); o.value = a.id; o.textContent = a.name; sel.append(o);
  }
}

/* ---------- Navigation & wiring ---------- */
function setView(v) {
  view = v === "favorites" ? "favorites" : v;
  const page = v === "favorites" ? "accounts" : v;
  document.querySelectorAll(".view").forEach((el) => el.classList.toggle("active", el.id === "view-" + page));
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === v));
  if (page === "accounts") renderAccounts();
  if (v === "prompts") renderPrompts();
  if (v === "storyboard") renderScenes();
  if (v === "tts") renderTtsAccounts();
}
document.querySelectorAll(".nav-btn").forEach((b) => (b.onclick = () => setView(b.dataset.view)));
document.querySelectorAll("#service-tabs .seg").forEach((t) => (t.onclick = () => { service = t.dataset.service; renderAccounts(); }));
$("#search").oninput = (e) => { query = e.target.value; renderAccounts(); };
$("#add-account-btn").onclick = addAccount;
$("#add-row").onclick = addAccount;
$("#add-prompt-btn").onclick = addPrompt;
$("#add-scene-btn").onclick = () => addScene("", "");
$("#tts-copy").onclick = async () => { await navigator.clipboard.writeText($("#tts-text").value); toast("Naskah disalin."); };
$("#tts-preview").onclick = () => {
  const text = $("#tts-text").value.trim();
  if (!text) return toast("Tulis naskahnya dulu.");
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "id-ID";
  speechSynthesis.cancel(); speechSynthesis.speak(u);
};
$("#tts-open").onclick = () => {
  const a = state.accounts.find((x) => x.id === $("#tts-account").value);
  if (a) openAccount(a);
};
$("#session-url").value = state.sessionUrl || "";
$("#save-settings").onclick = () => { state.sessionUrl = $("#session-url").value.trim(); save(); toast("Settings disimpan."); };
$("#export-data").onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "flowin-data.json"; a.click();
  URL.revokeObjectURL(a.href);
};
$("#reset-data").onclick = () => {
  if (!confirm("Reset semua data Flowin di browser ini?")) return;
  state = starterData(); save(); renderAccounts(); renderTtsAccounts(); toast("Data direset.");
};

renderAccounts();
renderTtsAccounts();
