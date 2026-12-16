/* Interfaz del plugin de ejemplo: un deslizador por parámetro */
export async function createElement(plugin) {
  const node = plugin.audioNode, info = await node.getParameterInfo(), vals = await node.getParameterValues(false);
  const el = document.createElement('div');
  el.style.cssText = 'display:grid;grid-template-columns:auto 180px 60px;gap:6px 10px;align-items:center;padding:6px;font:13px system-ui,sans-serif;color:#e7ecf5';
  for (const p of Object.values(info)) {
    const lab = document.createElement('span'); lab.textContent = p.label;
    const r = document.createElement('input'); r.type = 'range'; r.min = p.minValue; r.max = p.maxValue; r.step = (p.maxValue - p.minValue) / 200; r.value = vals[p.id].value; r.dataset.param = p.id;
    const out = document.createElement('b'); const show = () => { out.textContent = (+r.value).toFixed(p.maxValue > 100 ? 0 : 2); }; show();
    r.oninput = () => { node.setParameterValues({ [p.id]: { id: p.id, value: +r.value, normalized: false } }); show(); };
    el.append(lab, r, out);
  }
  return el;
}
