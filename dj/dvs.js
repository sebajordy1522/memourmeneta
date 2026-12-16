/* FusiónDJ · DVS: controlar los decks con vinilos o CD de código de tiempo (modo relativo).
   El vinilo de control lleva un tono en cuadratura (izquierda y derecha desfasados 90°): 1 kHz en Serato CV02.5,
   2 kHz en Traktor MK2. La fase atan2(izq, der) avanza una vuelta por ciclo, así que contando vueltas se sabe
   cuánto se ha movido el disco (y hacia dónde) con precisión de muestra, sin depender de pasos por cero.
   Lo usa index.html: necesita ctx, decks, toast, resume y $ (globales). */
(function(){
'use strict';
const WORKLET=`class FusionDVS extends AudioWorkletProcessor{
  constructor(o){super();const p=(o&&o.processorOptions)||{};this.pair=p.pair||0;this.block=p.block||256;
    this.a=1/(1+2*Math.PI*20/sampleRate);this.xl=0;this.xr=0;this.yl=0;this.yr=0;
    this.peak=.01;this.ph=0;this.prev=false;this.acc=0;this.sq=0;this.n=0;this.okN=0;
    this.port.onmessage=e=>{if(e.data&&e.data.pair!=null)this.pair=e.data.pair}}
  process(inputs){
    const inp=inputs[0]||[],L=inp[2*this.pair],R=inp[2*this.pair+1];
    if(!L||!R){this.n+=128;if(this.n>=this.block){this.port.postMessage({c:0,n:this.n,lvl:0,ok:0,ch:inp.length});this.n=0}return true}
    const a=this.a,TAU=2*Math.PI;
    for(let i=0;i<L.length;i++){
      // paso alto a 20 Hz (quita zumbido y corriente continua del plato), igual en los dos canales
      const l=this.yl=a*(this.yl+L[i]-this.xl),r=this.yr=a*(this.yr+R[i]-this.xr);this.xl=L[i];this.xr=R[i];
      const e=Math.sqrt(l*l+r*r);this.peak=Math.max(e,this.peak*.99997,.002);
      const ok=e>.18*this.peak&&e>.0015,ph=Math.atan2(l,r);
      if(ok&&this.prev){let d=ph-this.ph;if(d>Math.PI)d-=TAU;else if(d<-Math.PI)d+=TAU;this.acc+=d}
      this.ph=ph;this.prev=ok;if(ok)this.okN++;this.sq+=e*e;
    }
    this.n+=L.length;
    if(this.n>=this.block){this.port.postMessage({c:this.acc/TAU,n:this.n,lvl:Math.sqrt(this.sq/this.n),ok:this.okN/this.n,ch:inp.length});this.acc=0;this.sq=0;this.n=0;this.okN=0}
    return true}
}
registerProcessor('fusion-dvs',FusionDVS);`;

const TC={serato:{name:'Serato CV02.5 (1 kHz)',f:1000},traktor:{name:'Traktor MK2 (2 kHz)',f:2000}};
const store=k=>{try{return JSON.parse(localStorage.getItem('fusiondj.dvs')||'{}')[k]||{}}catch(e){return{}}};
const save=()=>{try{const o={};for(const id in cfg){const c=cfg[id];o[id]={dev:c.dev,pair:c.pair,tc:c.tc,rpm:c.rpm,sign:c.sign}}localStorage.setItem('fusiondj.dvs',JSON.stringify(o))}catch(e){}};
const cfg={};for(const id of['A','B']){const s=store(id);cfg[id]={id,on:false,dev:s.dev||'',pair:s.pair??(id==='A'?0:1),tc:s.tc||'serato',rpm:s.rpm||33,sign:s.sign||1,auto:true,spd:0,lvl:0,ok:0,node:null,src:null,run:0,ch:0}}
let ready=null;const streams=new Map(); // dispositivo → {stream,src,users}
function load(){if(!ready)ready=ctx.audioWorklet?ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET],{type:'application/javascript'}))):Promise.reject(new Error('sin AudioWorklet'));return ready}
const deckOf=id=>decks[id==='A'?0:1];
const f0=c=>TC[c.tc].f*(c.rpm==45?1.35:1);

function onBlock(c,m){
  c.ch=m.ch;const dt=m.n/ctx.sampleRate,inst=c.sign*m.c/f0(c)/dt;c.lvl=m.lvl;c.ok=m.ok;
  // sin señal (aguja levantada o plato parado): parar en seco; si no, suavizar un poco (≈10 ms)
  c.spd=m.ok<.3?0:c.spd*.5+inst*.5;if(Math.abs(c.spd)<.015)c.spd=0;
  // el sentido de giro depende de cómo estén conectados los cables: al empezar se corrige solo
  if(c.auto){const a=Math.abs(inst);if(a>.85&&a<1.6&&m.ok>.9){c.run+=Math.sign(inst);if(Math.abs(c.run)>=30){c.auto=false;if(c.run<0){c.sign*=-1;c.spd=-c.spd;save();toast(`DVS deck ${c.id}: sentido corregido (cables cruzados)`)}}}else c.run=0}
  const d=deckOf(c.id);if(!d||!d.buffer)return;
  if(!d.scr&&c.spd!==0)d.scratchTouch(true,true);
  if(d.scr){d.scr.dvs=c.spd;d.scr.was=false}
}
function attach(c,src,channels){
  detachNode(c);c.auto=true;c.run=0;c.spd=0;
  const node=new AudioWorkletNode(ctx,'fusion-dvs',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:Math.max(2,channels||2),channelCountMode:'explicit',channelInterpretation:'discrete',processorOptions:{pair:c.pair}});
  const mute=ctx.createGain();mute.gain.value=0;src.connect(node);node.connect(mute);mute.connect(ctx.destination);
  node.port.onmessage=e=>onBlock(c,e.data);c.node=node;c.mute=mute;c.src=src;
}
function detachNode(c){if(c.node){try{c.src.disconnect(c.node);c.node.disconnect();c.mute.disconnect()}catch(e){}c.node.port.onmessage=null;c.node=null}
  const d=deckOf(c.id);if(d&&d.scr&&d.scr.dvs!=null){d.scr.dvs=null;d.scratchTouch(false)}c.spd=0;c.lvl=0}
async function openDev(dev){
  if(streams.has(dev))return streams.get(dev);
  const stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:dev?{exact:dev}:undefined,channelCount:{ideal:4},echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  const tr=stream.getAudioTracks()[0],ch=(tr.getSettings&&tr.getSettings().channelCount)||2;
  const e={stream,src:ctx.createMediaStreamSource(stream),ch,users:0};streams.set(dev,e);return e;
}
function release(dev){const e=streams.get(dev);if(e&&--e.users<=0){e.stream.getTracks().forEach(t=>t.stop());streams.delete(dev)}}
async function enable(c,on){
  if(!on){if(c.on){detachNode(c);release(c.dev)}c.on=false;ui();return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){toast('Este navegador no deja leer entradas de audio');ui();return}
  try{resume();await load();const e=await openDev(c.dev);e.users++;c.on=true;attach(c,e.src,e.ch);
    if(e.ch<2*c.pair+2)toast(`DVS deck ${c.id}: la tarjeta solo entrega ${e.ch} canales; elige «Entradas 1-2» o usa Chrome/Edge`);
    else toast(`💿 DVS activo en el deck ${c.id} · pon el vinilo de control`)}
  catch(err){c.on=false;toast('No se pudo abrir la entrada de audio: '+(err.name==='NotAllowedError'?'falta el permiso':err.message))}
  ui();
}
async function scan(){
  try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop())}catch(e){}
  await fillDevs();
}
async function fillDevs(){
  let list=[];try{list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput')}catch(e){}
  document.querySelectorAll('#dvsRows .dvsDev').forEach(sel=>{const c=cfg[sel.dataset.d];
    sel.innerHTML='<option value="">Entrada predeterminada</option>'+list.filter(d=>d.deviceId&&d.deviceId!=='default').map((d,i)=>`<option value="${d.deviceId}">${(d.label||'Entrada '+(i+1)).replace(/</g,'&lt;')}</option>`).join('');
    sel.value=c.dev;if(sel.value!==c.dev)sel.value=''});
}
function rows(){
  const box=$('#dvsRows');if(!box)return;
  box.innerHTML=['A','B'].map(id=>`<div class="dvsrow" data-d="${id}"><b style="color:var(--${id==='A'?'a':'b'})">Deck ${id}</b>
    <label class="pill"><input type="checkbox" class="dvsOn" data-ctl="${id}.dvs"> Activar</label>
    <select class="dvsDev" data-d="${id}" title="Tarjeta de sonido donde está conectado el plato"></select>
    <select class="dvsPair" title="Entradas de la tarjeta"><option value="0">Entradas 1-2</option><option value="1">Entradas 3-4</option><option value="2">Entradas 5-6</option><option value="3">Entradas 7-8</option></select>
    <select class="dvsTc" title="Tipo de vinilo o CD de control">${Object.entries(TC).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join('')}</select>
    <select class="dvsRpm" title="Velocidad del plato"><option value="33">33 rpm</option><option value="45">45 rpm</option></select>
    <button class="dvsInv" title="Invierte el sentido (si el tema suena al revés)">⇄</button>
    <span class="dvsm" title="Nivel de la señal de control"><i></i></span><span class="dvsSt muted">apagado</span></div>`).join('');
  box.querySelectorAll('.dvsrow').forEach(r=>{const c=cfg[r.dataset.d],q=s=>r.querySelector(s);
    q('.dvsPair').value=c.pair;q('.dvsTc').value=c.tc;q('.dvsRpm').value=c.rpm;
    q('.dvsOn').onchange=e=>enable(c,e.target.checked);
    q('.dvsDev').onchange=async e=>{const was=c.on;if(was)await enable(c,false);c.dev=e.target.value;save();if(was)enable(c,true)};
    q('.dvsPair').onchange=e=>{c.pair=+e.target.value;save();if(c.node)c.node.port.postMessage({pair:c.pair});c.auto=true;c.run=0};
    q('.dvsTc').onchange=e=>{c.tc=e.target.value;save()};q('.dvsRpm').onchange=e=>{c.rpm=+e.target.value;save()};
    q('.dvsInv').onclick=()=>{c.sign*=-1;c.auto=false;save();toast(`DVS deck ${c.id}: sentido invertido`)}});
  fillDevs();ui();
}
function ui(){
  document.querySelectorAll('#dvsRows .dvsrow').forEach(r=>{const c=cfg[r.dataset.d];r.querySelector('.dvsOn').checked=c.on;
    r.querySelector('.dvsm i').style.width=Math.min(100,Math.round(c.lvl*250))+'%';
    const st=r.querySelector('.dvsSt');
    st.textContent=!c.on?'apagado':c.ch&&c.ch<2*c.pair+2?`la tarjeta da ${c.ch} canales`:c.ok<.3?'sin señal (¿aguja arriba o entradas equivocadas?)':c.spd===0?'parado':`${c.spd<0?'◀ ':''}${(Math.abs(c.spd)*100).toFixed(1)} %`});
}
setInterval(()=>{if(cfg.A.on||cfg.B.on){ui();for(const id in cfg){const c=cfg[id],d=deckOf(id);if(c.on&&d&&d.buffer&&c.spd)d.ui.pct.textContent='DVS '+((Math.abs(c.spd)-1)*100>=0?'+':'')+((Math.abs(c.spd)-1)*100).toFixed(1)+'%'}}},120);
if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',fillDevs);
const sb=$('#dvsScan');if(sb)sb.onclick=scan;
rows();
// para pruebas y para quien quiera conectar otra fuente (p. ej. un nodo de audio propio)
window.FusionDVS={cfg,enable,TC,async attachNode(id,node,channels){await load();const c=cfg[id];c.on=true;attach(c,node,channels);ui()},detach(id){const c=cfg[id];detachNode(c);c.on=false;ui()}};
})();
