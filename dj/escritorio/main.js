/* FusiónDJ de escritorio (Electron).
   Sirve la carpeta dj/ por un protocolo propio (app://fusiondj/) con las mismas cabeceras que servidor.py
   (aislamiento entre orígenes: stems con varios núcleos), da los permisos de MIDI, HID (Traktor),
   micrófono/entradas (DVS) sin preguntar cada vez y abre la ventana del proyector.
   También abre el Puente VST que va dentro del instalador (plugins VST3/AU) y busca actualizaciones. */
const { app, BrowserWindow, protocol, session, net, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

// carpeta dj/: en desarrollo es la de arriba; en la app instalada va en resources/dj
const ROOT = app.isPackaged ? path.join(process.resourcesPath, 'dj') : path.join(__dirname, '..');
const ORIGIN = 'app://fusiondj';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm',
  '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.onnx': 'application/octet-stream' };
const NI = 0x17cc; // Native Instruments (Traktor Kontrol)

const BRIDGE_PORT = 47800;

// El nombre interno es «FusionDJ» (sin tilde): con «ó» Electron se cierra al arrancar en Mac.
// En Windows y Linux los datos siguen en la carpeta «FusiónDJ» de siempre (biblioteca, mapeos, ajustes).
if (process.platform !== 'darwin') app.setPath('userData', path.join(app.getPath('appData'), 'FusiónDJ'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// una sola copia de la app abierta
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------- Puente VST integrado ---------- */
let bridge = null;
function bridgePath() {
  const exe = process.platform === 'win32' ? 'FusionDJ Puente VST.exe' : 'FusionDJ Puente VST';
  const dirs = app.isPackaged ? [path.join(process.resourcesPath, 'puente')] : [path.join(__dirname, '..', 'puente-vst', 'build', 'FusionVSTBridge_artefacts', 'Release')];
  for (const d of dirs) {
    const mac = path.join(d, 'FusionDJ Puente VST.app', 'Contents', 'MacOS', 'FusionDJ Puente VST');
    for (const f of [path.join(d, exe), mac]) if (fs.existsSync(f)) return f;
  }
  return null;
}
function portInUse(port) {
  return new Promise((res) => { const s = require('net').connect(port, '127.0.0.1'); s.once('connect', () => { s.destroy(); res(true); }); s.once('error', () => res(false)); });
}
// Devuelve true si hay un puente para conectarse (el integrado o uno que ya estaba abierto)
async function startBridge() {
  if (process.env.FUSION_SIN_PUENTE) return false;
  if (await portInUse(BRIDGE_PORT)) return true;
  const exe = bridgePath();
  if (!exe) return false;
  try {
    bridge = spawn(exe, ['--integrado', '--puerto', String(BRIDGE_PORT)], { stdio: 'ignore', detached: false, windowsHide: true });
    bridge.on('exit', () => { bridge = null; });
    bridge.on('error', () => { bridge = null; });
    return true;
  } catch (e) { return false; }
}
function stopBridge() { if (bridge) { try { bridge.kill(); } catch (e) {} bridge = null; } }

/* ---------- actualizaciones (GitHub Releases) ---------- */
function checkUpdates(win) {
  if (!app.isPackaged || process.env.FUSION_SIN_ACTUALIZAR) return;
  let updater;
  try { updater = require('electron-updater').autoUpdater; } catch (e) { return; }
  updater.autoDownload = process.platform !== 'darwin';   // en Mac sin firma no se puede instalar sola
  updater.on('update-available', (info) => {
    if (process.platform !== 'darwin') return;
    dialog.showMessageBox(win, { type: 'info', buttons: ['Descargar', 'Más tarde'], defaultId: 0, message: `Hay una versión nueva de FusiónDJ (${info.version})`,
      detail: 'Se abrirá la página de descarga.' }).then((r) => { if (r.response === 0) shell.openExternal('https://github.com/sebajordy1522/memourmeneta/releases/latest'); });
  });
  updater.on('update-downloaded', (info) => {
    dialog.showMessageBox(win, { type: 'info', buttons: ['Reiniciar ahora', 'Al cerrar'], defaultId: 1, message: `FusiónDJ ${info.version} está lista`,
      detail: 'Se instala al cerrar la app. No reinicies en mitad de una sesión.' }).then((r) => { if (r.response === 0) updater.quitAndInstall(); });
  });
  updater.on('error', () => {});
  updater.checkForUpdates().catch(() => {});
}
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);

function serve() {
  protocol.handle('app', async (req) => {
    const u = new URL(req.url);
    let rel = decodeURIComponent(u.pathname); if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT)) return new Response('No permitido', { status: 403 });
    const r = await net.fetch(pathToFileURL(file).href).catch(() => null);
    if (!r || !r.ok) return new Response('No encontrado', { status: 404 });
    const h = new Headers({ 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless', 'Cache-Control': 'no-cache',
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || r.headers.get('content-type') || 'application/octet-stream' });
    return new Response(r.body, { status: 200, headers: h });
  });
}

function permissions() {
  const ses = session.defaultSession;
  const ok = new Set(['media', 'midi', 'midiSysex', 'hid', 'fullscreen', 'clipboard-sanitized-write', 'speaker-selection']);
  const ours = (url) => typeof url === 'string' && url.startsWith(ORIGIN);
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(ok.has(perm) && ours(details.requestingUrl || wc.getURL())));
  ses.setPermissionCheckHandler((wc, perm, origin) => ok.has(perm) && ours(origin || (wc && wc.getURL())));
  ses.setDevicePermissionHandler((d) => d.deviceType === 'hid' && ours(d.origin));
  // «Conectar Traktor»: elegir sola la controladora de Native Instruments (o la primera que coincida con el filtro)
  ses.on('select-hid-device', (event, details, callback) => {
    event.preventDefault();
    const dev = details.deviceList.find((d) => d.vendorId === NI) || details.deviceList[0];
    callback(dev ? dev.deviceId : '');
  });
}

function createWindow(withBridge) {
  const win = new BrowserWindow({ width: 1480, height: 940, minWidth: 1024, minHeight: 640, backgroundColor: '#0b0d12', title: 'FusiónDJ',
    autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  // el proyector se abre como ventana propia; los enlaces externos, en el navegador
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url.startsWith(ORIGIN)) return { action: 'allow', overrideBrowserWindowOptions: { backgroundColor: '#000', autoHideMenuBar: true, title: 'FusiónDJ – Proyector' } };
    shell.openExternal(url); return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); shell.openExternal(url); } });
  // ?puente=1: FusiónDJ se conecta sola al puente VST
  win.loadURL(ORIGIN + '/index.html' + (withBridge ? '?puente=1' : ''));
  return win;
}

let hasBridge = false;
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.whenReady().then(async () => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  serve(); permissions();
  hasBridge = await startBridge();
  const win = createWindow(hasBridge);
  win.webContents.once('did-finish-load', () => setTimeout(() => checkUpdates(win), 5000));
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(hasBridge); });
});
app.on('will-quit', stopBridge);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
