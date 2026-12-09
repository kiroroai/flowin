// Proof test for the Flowin session server (no Google login involved):
// 1. Two sessions get two different identities on /whoami (cookie+localStorage).
// 2. Identity survives a full session stop/start (persistent profile folder).
// 3. The screencast stream actually delivers frames.
// Run the server first, then: node test-isolation.js
const WebSocket = require("ws");

const BASE = process.env.BASE || "http://127.0.0.1:8787";
const TOKEN = process.env.FLOWIN_TOKEN || "";
const q = TOKEN ? `?token=${TOKEN}` : "";

async function cdpEval(debugPort, expr) {
  const info = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json();
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.once("open", r); ws.once("error", j); });
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  // Use the browser-level WS with Target.attachToTarget via sessionId is complex;
  // simpler: use the page target's own webSocketDebuggerUrl.
  ws.close();
  const page = targets.find((t) => t.type === "page");
  const pws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { pws.once("open", r); pws.once("error", j); });
  const result = await new Promise((resolve) => {
    pws.on("message", (b) => { const m = JSON.parse(b); if (m.id === 1) resolve(m.result); });
    pws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, returnByValue: true } }));
  });
  pws.close();
  return result && result.result ? result.result.value : undefined;
}

async function debugPortOf(accountId) {
  // server does not expose ports; find chrome procs by profile dir instead
  const { execSync } = require("child_process");
  const out = execSync(`pgrep -af "user-data-dir=.*profiles/${accountId}" | head -1`).toString();
  const m = out.match(/--remote-debugging-port=(\d+)/);
  if (!m) throw new Error("chrome for " + accountId + " not found");
  return Number(m[1]);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log((ok ? "PASS" : "FAIL") + "  " + name + "  " + (detail || "")); };

  // start two sessions via the public landing route (service ignored for whoami test)
  for (const id of ["flow-1", "flow-2"]) {
    const r = await fetch(`${BASE}/session/${id}${q}${q ? "&" : "?"}service=flow`, { redirect: "manual" });
    check(`start ${id}`, r.status === 302, "http " + r.status);
  }
  await sleep(1500);
  const p1 = await debugPortOf("flow-1");
  const p2 = await debugPortOf("flow-2");
  check("separate debug ports / processes", p1 !== p2, `${p1} vs ${p2}`);

  // set distinct identities
  for (const [port, val] of [[p1, "AKUN-SATU"], [p2, "AKUN-DUA"]]) {
    await cdpEval(port, `location.href = "${BASE}/whoami?set=${val}"`);
  }
  await sleep(1200);
  const t1 = await cdpEval(p1, "document.body.innerText");
  const t2 = await cdpEval(p2, "document.body.innerText");
  check("flow-1 identity", String(t1).includes("AKUN-SATU"), String(t1).trim());
  check("flow-2 identity differs", String(t2).includes("AKUN-DUA"), String(t2).trim());

  // screencast frames flow (frames are emitted on visual change, so reload to force them)
  const frames = await new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:8787/stream/flow-1${q}`);
    let n = 0;
    ws.on("open", async () => { await sleep(600); cdpEval(p1, "location.reload()"); });
    ws.on("message", () => { n++; if (n >= 2) { ws.close(); resolve(n); } });
    ws.on("error", () => resolve(0));
    setTimeout(() => resolve(n), 10000);
  });
  check("screencast frames received", frames >= 2, frames + " frames");

  // persistence: stop flow-1 completely, start again, identity must survive
  await fetch(`${BASE}/session/flow-1${q}`, { method: "DELETE" });
  await sleep(800);
  const r = await fetch(`${BASE}/session/flow-1${q}${q ? "&" : "?"}service=flow`, { redirect: "manual" });
  check("restart flow-1", r.status === 302, "http " + r.status);
  await sleep(1500);
  const p1b = await debugPortOf("flow-1");
  await cdpEval(p1b, `location.href = "${BASE}/whoami"`);
  await sleep(1200);
  const t1b = await cdpEval(p1b, "document.body.innerText");
  check("flow-1 identity persists after restart", String(t1b).includes("AKUN-SATU"), String(t1b).trim());

  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? "ALL PASS" : failed + " FAILED");
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error("ERROR", e); process.exit(2); });
