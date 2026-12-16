/* FusiónDJ de escritorio (Electron).
   Sirve la carpeta dj/ por un protocolo propio (app://fusiondj/) con las mismas cabeceras que servidor.py
   (aislamiento entre orígenes: stems con varios núcleos), da los permisos de MIDI, HID (Traktor),
   micrófono/entradas (DVS) sin preguntar cada vez y abre la ventana del proyector. */
const { app, BrowserWindow, protocol, session, net, shell, Menu } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

// carpeta dj/: en desarrollo es la de arriba; en la app instalada va en resources/dj
const ROOT = app.isPackaged ? path.join(process.resourcesPath, 'dj') : path.join(__dirname, '..');
const ORIGIN = 'app://fusiondj';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm',
  '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.onnx': 'application/octet-stream' };
const NI = 0x17cc; // Native Instruments (Traktor Kontrol)

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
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

function createWindow() {
  const win = new BrowserWindow({ width: 1480, height: 940, minWidth: 1024, minHeight: 640, backgroundColor: '#0b0d12', title: 'FusiónDJ',
    autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  // el proyector se abre como ventana propia; los enlaces externos, en el navegador
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url.startsWith(ORIGIN)) return { action: 'allow', overrideBrowserWindowOptions: { backgroundColor: '#000', autoHideMenuBar: true, title: 'FusiónDJ – Proyector' } };
    shell.openExternal(url); return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); shell.openExternal(url); } });
  win.loadURL(ORIGIN + '/index.html');
  return win;
}

app.whenReady().then(() => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  serve(); permissions(); createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
