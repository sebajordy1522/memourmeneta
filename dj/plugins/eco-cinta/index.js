/* Plugin WAM 2.0 de ejemplo para FusiónDJ: eco de cinta (retardo + saturación + tono).
   Sirve de plantilla: cualquier plugin WAM 2.0 publicado en la web se carga igual (su URL de index.js). */
import { WebAudioModule } from '../../wam/sdk.js';

const PARAMS = {
  mezcla:     { id: 'mezcla',     label: 'Mezcla',      minValue: 0,   maxValue: 1,   defaultValue: 0.5,  type: 'float' },
  tiempo:     { id: 'tiempo',     label: 'Tiempo (s)',  minValue: 0.05, maxValue: 1.2, defaultValue: 0.375, type: 'float' },
  repeticion: { id: 'repeticion', label: 'Repetición',  minValue: 0,   maxValue: 0.9, defaultValue: 0.5,  type: 'float' },
  tono:       { id: 'tono',       label: 'Tono (Hz)',   minValue: 800, maxValue: 9000, defaultValue: 3500, type: 'float' },
};

/* nodo compuesto: entra por este GainNode y sale por this._out */
class EcoCintaNode extends GainNode {
  constructor(ctx) {
    super(ctx);
    this._out = new GainNode(ctx);
    this._dry = new GainNode(ctx); this._wet = new GainNode(ctx);
    this._delay = new DelayNode(ctx, { maxDelayTime: 2 });
    this._fb = new GainNode(ctx); this._tone = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 0.5 });
    this._sat = new WaveShaperNode(ctx, { curve: EcoCintaNode.curve(), oversample: '2x' });
    GainNode.prototype.connect.call(this, this._dry); GainNode.prototype.connect.call(this, this._delay);
    this._delay.connect(this._sat); this._sat.connect(this._tone); this._tone.connect(this._fb); this._fb.connect(this._delay);
    this._tone.connect(this._wet); this._dry.connect(this._out); this._wet.connect(this._out);
    this._values = {}; for (const p of Object.values(PARAMS)) this._apply(p.id, p.defaultValue);
  }
  static curve() { const n = 1024, k = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / (n - 1) - 1; k[i] = Math.tanh(1.6 * x) / Math.tanh(1.6); } return k; }
  connect(...a) { return this._out.connect(...a); }
  disconnect(...a) { return this._out.disconnect(...a); }
  _apply(id, v) {
    const p = PARAMS[id]; if (!p) return; v = Math.min(p.maxValue, Math.max(p.minValue, v)); this._values[id] = v; const t = this.context.currentTime;
    if (id === 'mezcla') { this._wet.gain.setTargetAtTime(v, t, 0.02); this._dry.gain.setTargetAtTime(1 - v * 0.5, t, 0.02); }
    else if (id === 'tiempo') this._delay.delayTime.setTargetAtTime(v, t, 0.05);
    else if (id === 'repeticion') this._fb.gain.setTargetAtTime(v, t, 0.02);
    else if (id === 'tono') this._tone.frequency.setTargetAtTime(v, t, 0.02);
  }
  // interfaz WamNode (lo que usa el anfitrión)
  async getParameterInfo(...ids) { const o = {}; for (const p of Object.values(PARAMS)) if (!ids.length || ids.includes(p.id)) o[p.id] = { ...p, normalize: (v) => (v - p.minValue) / (p.maxValue - p.minValue), denormalize: (v) => p.minValue + v * (p.maxValue - p.minValue) }; return o; }
  async getParameterValues(normalized, ...ids) { const o = {}; for (const [id, v] of Object.entries(this._values)) if (!ids.length || ids.includes(id)) { const p = PARAMS[id]; o[id] = { id, value: normalized ? (v - p.minValue) / (p.maxValue - p.minValue) : v, normalized: !!normalized }; } return o; }
  async setParameterValues(values) { for (const d of Object.values(values)) { const p = PARAMS[d.id]; if (p) this._apply(d.id, d.normalized ? p.minValue + d.value * (p.maxValue - p.minValue) : d.value); } }
  async getState() { return { ...this._values }; }
  async setState(s) { for (const [id, v] of Object.entries(s || {})) this._apply(id, v); }
  destroy() { for (const n of [this._out, this._dry, this._wet, this._delay, this._fb, this._tone, this._sat]) n.disconnect(); GainNode.prototype.disconnect.call(this); }
}

export default class EcoCinta extends WebAudioModule {
  _base = new URL('.', import.meta.url).href;
  _descriptorUrl = this._base + 'descriptor.json';
  _guiModuleUrl = this._base + 'gui.js';
  async initialize(state) { await this._loadDescriptor(); return super.initialize(state); }
  async createAudioNode(state) { const n = new EcoCintaNode(this.audioContext); if (state) await n.setState(state); return n; }
}
