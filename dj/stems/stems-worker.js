// FusiónDJ · separación de stems con HTDemucs (ONNX Runtime Web) en segundo plano.
import { DemucsProcessor } from './demucs/processor.js';

let ort = null, proc = null, current = null;
const jobs = {};
function sendPart(j, k, fresh) {
  const s0 = k * j.CH, e0 = Math.min(j.n, s0 + j.CH), ch = j.out.map((x) => x.slice(s0, e0));
  post({ type: 'partial', job: j.id, start: s0, ch, fresh, covered: j.done.reduce((x, y) => x + y, 0) / j.nC }, ch.map((x) => x.buffer));
}
const post = (m, t) => self.postMessage(m, t || []);

// --- Caché de stems en IndexedDB (16 bits, la mitad de memoria) ---
let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open('fusiondj-stems', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('stems');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction('stems', mode); const rq = fn(t.objectStore('stems'));
    t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
}
function toInt16(f) { const q = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const v = f[i]; q[i] = v >= 1 ? 32767 : v <= -1 ? -32767 : v * 32767; } return q; }
function toFloat(q) { const f = new Float32Array(q.length), k = 1 / 32767; for (let i = 0; i < q.length; i++) f[i] = q[i] * k; return f; }

async function getModel(url) {
  // Se guarda en la caché del navegador para no volver a descargar ~180 MB.
  let cache = null;
  try { cache = await caches.open('fusiondj-modelos'); } catch (e) { /* sin Cache API */ }
  if (cache) {
    const hit = await cache.match(url);
    if (hit) { post({ type: 'dl', cached: true }); return await hit.arrayBuffer(); }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error('No se pudo descargar el modelo (HTTP ' + res.status + ')');
  const total = +res.headers.get('Content-Length') || 0;
  const reader = res.body.getReader(); const chunks = []; let loaded = 0, last = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    chunks.push(value); loaded += value.length;
    if (loaded - last > 2e6) { last = loaded; post({ type: 'dl', loaded, total }); }
  }
  const buf = new Uint8Array(loaded); let o = 0; for (const c of chunks) { buf.set(c, o); o += c.length; }
  if (cache) { try { await cache.put(url, new Response(buf.slice(0), { headers: { 'Content-Type': 'application/octet-stream' } })); } catch (e) { /* sin espacio */ } }
  return buf.buffer;
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') {
      const rec = await tx('readonly', (st) => st.get(m.uid)).catch(() => null);
      if (!rec) { post({ type: 'loaded', id: m.id, none: true }); return; }
      const stems = []; for (let i = 0; i < 4; i++) stems.push([toFloat(rec.ch[2 * i]), toFloat(rec.ch[2 * i + 1])]);
      post({ type: 'loaded', id: m.id, sr: rec.sr, stems }, stems.flat().map((a) => a.buffer));
    } else if (m.type === 'keys') {
      post({ type: 'keys', id: m.id, keys: await tx('readonly', (st) => st.getAllKeys()).catch(() => []) });
    } else if (m.type === 'clear') {
      await tx('readwrite', (st) => st.clear()); post({ type: 'cleared', id: m.id });
    } else if (m.type === 'init') {
      ort = await import(m.ortBase + 'ort.webgpu.min.mjs');
      ort.env.wasm.wasmPaths = m.ortBase;
      const threads = self.crossOriginIsolated ? Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)) : 1;
      ort.env.wasm.numThreads = threads;
      let gpu = false;
      if (m.useGpu !== false && navigator.gpu) { try { gpu = !!(await navigator.gpu.requestAdapter()); } catch (err) { gpu = false; } }
      // modelo ligero (8 bits, para CPU): si se pide, o en «auto» sin GPU o con poca memoria; con GPU, el completo
      const lite = !!m.modelUrlLite && (m.calidad === 'ligero' || (m.calidad !== 'completo' && (!gpu || m.lowMem)));
      if (lite) gpu = false;   // sus operaciones de 8 bits van mejor en la CPU
      const model = await getModel(lite ? m.modelUrlLite : m.modelUrl);
      const tag = lite ? ' · modelo ligero' : ' · modelo completo';
      post({ type: 'dl', done: true });
      const make = (eps) => new DemucsProcessor({ ort, sessionOptions: { executionProviders: eps },
        onProgress: (p) => post({ type: 'progress', id: current, p: Math.min(1, p.progress) }) });
      let device;
      try {
        proc = make(gpu ? ['webgpu', 'wasm'] : ['wasm']); await proc.loadModel(model.slice(0));
        device = (gpu ? 'GPU (WebGPU)' : 'CPU (' + threads + (threads > 1 ? ' hilos' : ' hilo') + ')') + tag;
      } catch (err) {
        if (!gpu) throw err;
        proc = make(['wasm']); await proc.loadModel(model);
        device = 'CPU (' + threads + (threads > 1 ? ' hilos' : ' hilo') + ')' + tag;
      }
      post({ type: 'ready', device });
    } else if (m.type === 'prio') {
      // el DJ movió la aguja (o cargó el tema): separar primero desde ahí; «resend» vuelve a mandar lo ya separado
      const j = jobs[m.job]; if (!j) return;
      j.prio = Math.min(j.nC - 1, Math.max(0, Math.floor(m.start * 44100 / j.CH)));
      if (m.resend) for (let k = 0; k < j.nC; k++) if (j.done[k]) sendPart(j, k, false);
    } else if (m.type === 'separate') {
      // Por tramos de ~15 s (con 1,5 s de contexto a cada lado), empezando donde está sonando:
      // cada tramo se manda en cuanto está listo, así los stems se pueden usar sin esperar al tema entero.
      current = m.id;
      const t0 = performance.now(), L = m.left, R = m.right, n = L.length, SR = 44100;
      const CH = Math.round(SR * (m.chunk || 15)), M = Math.round(SR * 1.5), nC = Math.max(1, Math.ceil(n / CH));
      const out = Array.from({ length: 8 }, () => new Float32Array(n));
      const j = jobs[m.id] = { id: m.id, CH, nC, n, out, done: new Uint8Array(nC), prio: Math.min(nC - 1, Math.max(0, Math.floor((m.start || 0) * SR / CH))) };
      const order = ['vocals', 'drums', 'bass', 'other'];
      for (let left = nC; left > 0; left--) {
        let k = -1; for (let i = j.prio; i < nC; i++) if (!j.done[i]) { k = i; break; }
        if (k < 0) for (let i = 0; i < nC; i++) if (!j.done[i]) { k = i; break; }
        const s0 = k * CH, e0 = Math.min(n, s0 + CH), a = nC > 1 ? Math.max(0, s0 - M) : 0, b = nC > 1 ? Math.min(n, e0 + M) : n;
        const base = nC - left;
        proc.onProgress = (p) => post({ type: 'progress', id: current, p: Math.min(1, (base + p.progress) / nC) });
        const r = await proc.separate(L.slice(a, b), R.slice(a, b));
        order.forEach((key, t) => { out[2 * t].set(r[key].left.subarray(s0 - a, e0 - a), s0); out[2 * t + 1].set(r[key].right.subarray(s0 - a, e0 - a), s0); });
        j.done[k] = 1;
        if (m.partial && nC > 1) sendPart(j, k, true);
      }
      delete jobs[m.id];
      const stems = [0, 1, 2, 3].map((t) => [out[2 * t], out[2 * t + 1]]);
      if (m.uid) { try { await tx('readwrite', (st) => st.put({ sr: 44100, len: n, ch: out.map(toInt16), date: Date.now() }, m.uid)); } catch (err) { post({ type: 'warn', msg: 'No se pudieron guardar los stems: ' + err.message }); } }
      post({ type: 'done', id: m.id, stems, ms: performance.now() - t0 }, out.map((a) => a.buffer));
      current = null;
    }
  } catch (err) {
    post({ type: 'error', id: m.id, msg: String((err && err.message) || err) });
  }
};
