// Flowin session server v1
// One account = one Chromium process = one persistent profile folder
// (profiles/<account-id>/). The phone sees a live screencast of that
// Chromium over a WebSocket and sends touch/mouse/keyboard back over the
// same socket. The dashboard never sees credentials: login happens inside
// the streamed session, directly on the real service.
//
// Run:  FLOWIN_TOKEN=<secret> CHROME_BIN=<path to chrome> node server.js
// Then in Flowin: Settings -> Session server URL = http://<host>:8787?token=<secret>
// The dashboard Open button lands on GET /session/<id>?service=flow|elevenlabs
//
// Design rules (docs/ARSITEKTUR.md): max 2 live sessions, 15 min idle sleep,
// profiles are secrets (never commit, encrypt the disk they live on).

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const WebSocket = require("ws");

const PORT = Number(process.env.PORT || 8787);
const TOKEN = process.env.FLOWIN_TOKEN || "";
const CHROME = process.env.CHROME_BIN || "google-chrome";
const PROFILES = path.join(__dirname, "profiles");
const MAX_LIVE = 2;
const IDLE_MS = 15 * 60 * 1000;
const WIDTH = 1280, HEIGHT = 800;

const SERVICE_URL = {
  flow: "https://labs.google/fx/tools/flow",
  elevenlabs: "https://elevenlabs.io/app/speech-synthesis",
};

fs.mkdirSync(PROFILES, { recursive: true });

/** accountId -> { proc, debugPort, cdp, viewers:Set, lastActive } */
const sessions = new Map();
/** accountId -> Promise<session>, kept separate so it can never overwrite a live session entry */
const startingMap = new Map();
let nextDebugPort = 9222;

function authed(req, url) {
  if (!TOKEN) return true; // local/dev only; ALWAYS set FLOWIN_TOKEN in production
  return url.searchParams.get("token") === TOKEN || req.headers["x-flowin-token"] === TOKEN;
}

async function cdpConnect(debugPort) {
  const res = await fetch(`http://127.0.0.1:${debugPort}/json/version`);
  const info = await res.json();
  const ws = new WebSocket(info.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.on("message", (buf) => {
    let msg; try { msg = JSON.parse(buf); } catch { return; }
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result); }
    else if (msg.method) listeners.forEach((fn) => fn(msg));
  });
  // Page/Runtime/Input domains live on the page target, not the browser
  // endpoint: attach first (flat mode) and route calls with sessionId.
  let sessionId = null;
  const rawSend = (method, params = {}, withSession) => {
    const mid = ++id;
    return new Promise((resolve, reject) => {
      pending.set(mid, { resolve, reject });
      const payload = { id: mid, method, params };
      if (withSession && sessionId) payload.sessionId = sessionId;
      ws.send(JSON.stringify(payload));
    });
  };
  const targets = await rawSend("Target.getTargets", {}, false);
  const page = (targets.targetInfos || []).find((t) => t.type === "page");
  if (!page) throw new Error("no page target");
  const att = await rawSend("Target.attachToTarget", { targetId: page.targetId, flatten: true }, false);
  sessionId = att.sessionId;
  return {
    ws,
    send(method, params = {}) { return rawSend(method, params, true); },
    sendBrowser(method, params = {}) { return rawSend(method, params, false); },
    on(fn) { listeners.push(fn); },
    close() { try { ws.close(); } catch {} },
  };
}

async function startSession(accountId, service) {
  const existing = sessions.get(accountId);
  if (existing) { existing.lastActive = Date.now(); return existing; }
  if (startingMap.has(accountId)) return startingMap.get(accountId);
  if (sessions.size + startingMap.size >= MAX_LIVE) throw new Error(`Maksimal ${MAX_LIVE} sesi hidup bersamaan. Tutup sesi lain dulu.`);

  const starting = (async () => {
    const debugPort = nextDebugPort++;
    const profileDir = path.join(PROFILES, accountId);
    fs.mkdirSync(profileDir, { recursive: true });
    const chromeArgs = [
      "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
      `--remote-debugging-port=${debugPort}`, "--remote-debugging-address=127.0.0.1",
      `--user-data-dir=${profileDir}`, `--window-size=${WIDTH},${HEIGHT}`,
      "--no-first-run", "--no-default-browser-check", "about:blank",
    ];
    // Some hosts route all egress through an HTTP proxy (this VM does);
    // Chromium does not reliably inherit it, so pass it explicitly.
    const proxy = process.env.FLOWIN_PROXY || process.env.HTTPS_PROXY || process.env.https_proxy;
    if (proxy) chromeArgs.push(`--proxy-server=${proxy}`);
    const proc = spawn(CHROME, chromeArgs, { stdio: "ignore" });
    const s = { proc, debugPort, cdp: null, viewers: new Set(), lastActive: Date.now() };
    sessions.set(accountId, s);
    // wait for the debug endpoint
    let cdp = null;
    for (let i = 0; i < 50 && !cdp; i++) {
      try { cdp = await cdpConnect(debugPort); } catch { await new Promise((r) => setTimeout(r, 200)); }
    }
    if (!cdp) { proc.kill("SIGKILL"); sessions.delete(accountId); throw new Error("Chromium gagal start."); }
    s.cdp = cdp;
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    cdp.on((msg) => {
      if (msg.method === "Page.screencastFrame") {
        const raw = JSON.stringify({ type: "frame", data: msg.params.data });
        s.viewers.forEach((v) => { if (v.readyState === 1) v.send(raw); });
        cdp.send("Page.screencastFrameAck", { sessionId: msg.params.sessionId }).catch(() => {});
      }
    });
    proc.on("exit", () => { sessions.delete(accountId); cdp.close(); });
    const url = SERVICE_URL[service] || SERVICE_URL.flow;
    // A navigation failure (offline, blocked) must not kill a healthy session.
    await cdp.send("Page.navigate", { url }).catch((e) => console.error("navigate", accountId, String(e.message || e)));
    return s;
  })();
  startingMap.set(accountId, starting);
  try { return await starting; }
  catch (e) {
    console.error("startSession", accountId, String(e.message || e));
    const s = sessions.get(accountId);
    if (s && s.proc) { try { s.proc.kill("SIGKILL"); } catch {} }
    sessions.delete(accountId);
    throw e;
  } finally { startingMap.delete(accountId); }
}

async function ensureScreencast(s) {
  if (s.casting || !s.cdp) return;
  s.casting = true;
  await s.cdp.send("Page.startScreencast", { format: "jpeg", quality: 55, maxWidth: WIDTH, maxHeight: HEIGHT, everyNthFrame: 1 }).catch(() => { s.casting = false; });
}
async function maybeStopScreencast(s) {
  if (s.viewers.size === 0 && s.cdp) { s.casting = false; await s.cdp.send("Page.stopScreencast").catch(() => {}); }
}

async function stopSession(accountId) {
  const s = sessions.get(accountId);
  if (!s) return false;
  sessions.delete(accountId);
  s.viewers.forEach((v) => { try { v.close(); } catch {} });
  // Graceful close first: Browser.close lets Chromium flush cookies and
  // localStorage to the profile folder. A bare SIGTERM can lose them,
  // which would silently log the account out on the next start.
  let exited = false;
  s.proc.once("exit", () => { exited = true; });
  if (s.cdp) {
    try { await s.cdp.sendBrowser("Browser.close"); } catch {}
    for (let i = 0; i < 30 && !exited; i++) await new Promise((r) => setTimeout(r, 100));
    s.cdp.close();
  }
  if (!exited) { try { s.proc.kill("SIGKILL"); } catch {} }
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) if (now - s.lastActive > IDLE_MS) stopSession(id).catch(() => {});
}, 60_000);

const VIEWER_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Flowin Session</title>
<style>html,body{margin:0;background:#000;height:100%;overflow:hidden;font-family:-apple-system,system-ui,sans-serif}
#screen{width:100%;height:100%;object-fit:contain;display:block;touch-action:none}
#bar{position:fixed;left:8px;right:8px;bottom:8px;display:flex;gap:8px}
#bar input{flex:1;min-height:44px;border-radius:10px;border:0;padding:0 12px;font-size:16px}
#bar button{min-height:44px;border-radius:10px;border:0;padding:0 16px;font-size:15px;font-weight:600;background:#0071e3;color:#fff}
#stat{position:fixed;top:8px;left:8px;color:#fff;background:rgba(0,0,0,.55);padding:4px 10px;border-radius:8px;font-size:12.5px}</style>
</head><body>
<canvas id="screen" width="${WIDTH}" height="${HEIGHT}"></canvas>
<div id="stat">Menghubungkan…</div>
<div id="bar"><input id="typebox" placeholder="Ketik di sini untuk mengetik di sesi…" autocomplete="off"><button id="send">Kirim</button></div>
<script>
const accountId = location.pathname.split("/").pop();
const token = new URLSearchParams(location.search).get("token") || "";
const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/stream/" + accountId + "?token=" + encodeURIComponent(token));
const cv = document.getElementById("screen"), ctx = cv.getContext("2d"), stat = document.getElementById("stat");
ws.onopen = () => stat.textContent = "Terhubung: " + accountId;
ws.onclose = () => stat.textContent = "Terputus";
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.type === "frame") { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0); img.src = "data:image/jpeg;base64," + m.data; }
};
function pos(e){ const r = cv.getBoundingClientRect(); const sx = ${WIDTH} / r.width, sy = ${HEIGHT} / r.height; return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy }; }
let down = false;
cv.addEventListener("pointerdown", (e) => { down = true; const p = pos(e); ws.send(JSON.stringify({type:"mouse", event:"mousePressed", x:p.x, y:p.y})); });
cv.addEventListener("pointermove", (e) => { if (!down) return; const p = pos(e); ws.send(JSON.stringify({type:"mouse", event:"mouseMoved", x:p.x, y:p.y})); });
cv.addEventListener("pointerup", (e) => { down = false; const p = pos(e); ws.send(JSON.stringify({type:"mouse", event:"mouseReleased", x:p.x, y:p.y})); });
cv.addEventListener("wheel", (e) => { e.preventDefault(); const p = pos(e); ws.send(JSON.stringify({type:"wheel", x:p.x, y:p.y, deltaY:e.deltaY})); }, { passive:false });
document.getElementById("send").onclick = () => { const v = document.getElementById("typebox").value; if (v) ws.send(JSON.stringify({type:"text", text:v})); document.getElementById("typebox").value = ""; };
document.getElementById("typebox").addEventListener("keydown", (e) => { if (e.key === "Enter") document.getElementById("send").click(); });
</script></body></html>`;

const WHOAMI_HTML = `<!doctype html><title>whoami</title><body><h1 id="out">…</h1><script>
const q = new URLSearchParams(location.search);
if (q.get("set")) { document.cookie = "acct=" + q.get("set") + "; path=/; max-age=31536000"; localStorage.setItem("acct", q.get("set")); }
const c = (document.cookie.match(/acct=([^;]+)/) || [])[1] || "(kosong)";
document.getElementById("out").textContent = "cookie=" + c + " local=" + (localStorage.getItem("acct") || "(kosong)");
</script></body>`;

const requestHandler = async (req, res) => {
  const url = new URL(req.url, "http://x");
  const send = (code, body, type = "application/json") => { res.writeHead(code, { "content-type": type }); res.end(typeof body === "string" ? body : JSON.stringify(body)); };
  if (url.pathname === "/health") return send(200, { ok: true, live: [...sessions.keys()] });
  if (url.pathname === "/whoami") return send(200, WHOAMI_HTML, "text/html"); // isolation test page
  if (!authed(req, url)) return send(401, { error: "token salah atau hilang" });

  const mView = url.pathname.match(/^\/view\/([\w-]+)$/);
  if (mView) return send(200, VIEWER_HTML, "text/html");

  const mSess = url.pathname.match(/^\/session\/([\w-]+)$/);
  if (mSess && req.method === "GET") {
    try {
      await startSession(mSess[1], url.searchParams.get("service") || "flow");
      res.writeHead(302, { location: `/view/${mSess[1]}?token=${encodeURIComponent(url.searchParams.get("token") || "")}` });
      return res.end();
    } catch (e) { console.error("GET /session", mSess[1], String(e.message || e)); return send(503, { error: String(e.message || e) }); }
  }
  if (mSess && req.method === "DELETE") return send(200, { stopped: await stopSession(mSess[1]) });
  if (url.pathname === "/sessions") return send(200, { live: [...sessions.entries()].map(([id, s]) => ({ id, viewers: s.viewers.size, lastActive: s.lastActive })) });
  return send(404, { error: "not found" });
};

// Optional HTTPS: set FLOWIN_CERT/FLOWIN_KEY (e.g. a self-signed pair when
// the server is exposed through a plain-TCP tunnel such as bore).
const server = (process.env.FLOWIN_CERT && process.env.FLOWIN_KEY)
  ? https.createServer({ cert: fs.readFileSync(process.env.FLOWIN_CERT), key: fs.readFileSync(process.env.FLOWIN_KEY) }, requestHandler)
  : http.createServer(requestHandler);

const wss = new WebSocket.Server({ noServer: true });
server.on("upgrade", async (req, socket, head) => {
  const url = new URL(req.url, "http://x");
  const m = url.pathname.match(/^\/stream\/([\w-]+)$/);
  if (!m || !authed(req, url)) { socket.destroy(); return; }
  const s = sessions.get(m[1]);
  if (!s || !s.cdp) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, async (ws) => {
    s.viewers.add(ws); s.lastActive = Date.now();
    await ensureScreencast(s);
    ws.on("message", async (buf) => {
      let m2; try { m2 = JSON.parse(buf); } catch { return; }
      s.lastActive = Date.now();
      try {
        if (m2.type === "mouse") await s.cdp.send("Input.dispatchMouseEvent", { type: m2.event, x: Math.round(m2.x), y: Math.round(m2.y), button: "left", clickCount: m2.event === "mousePressed" ? 1 : 0 });
        else if (m2.type === "wheel") await s.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: Math.round(m2.x), y: Math.round(m2.y), deltaX: 0, deltaY: Math.round(m2.deltaY) });
        else if (m2.type === "text") await s.cdp.send("Input.insertText", { text: m2.text });
      } catch {}
    });
    ws.on("close", () => { s.viewers.delete(ws); maybeStopScreencast(s); });
  });
});

server.listen(PORT, () => console.log(`flowin-session-server on :${PORT} (token ${TOKEN ? "on" : "OFF, dev only"})`));
