/* FusiónDJ · cliente del Puente VST (dj/puente-vst, C++/JUCE).
   El puente carga plugins VST3 (y AU en Mac) en tu computador; FusiónDJ le manda el audio del FX de un deck
   por WebSocket local (ws://127.0.0.1:47800) y recibe el audio procesado.
   - Un AudioWorklet corta el audio en bloques de 256 muestras y guarda una copia del original («seco»).
   - Un Worker hace el envío y la recepción (así la interfaz no frena el audio).
   - El worklet junta lo procesado con su copia seca, alineados al milisegundo, y mezcla según «Mezcla» del deck.
   Latencia fija ≈ 27 ms (1024 + 256 muestras a 48 kHz).
   Los ajustes de cada plugin (su estado completo, como lo guarda un DAW) se guardan en este equipo y vuelven al
   cargarlo otra vez. Cuatro controles por deck («Plugin» bajo el FX) manejan los parámetros que elijas, y como
   tienen data-ctl (A.vst.k1…k4) se asignan con MIDI Learn igual que el resto.
   Usa ctx, fxLib, addPack, toast, $ (globales de index.html). */
(function(){
'use strict';
const PORT=47800,CH=256,PRE=1024;
const WORKLET=`class FusionVST extends AudioWorkletProcessor{
  constructor(o){super();const p=(o&&o.processorOptions)||{};this.pre=p.pre||1024;this.ch=p.ch||256;
    const N=1<<15;this.N=N;this.wL=new Float32Array(N);this.wR=new Float32Array(N);this.dL=new Float32Array(N);this.dR=new Float32Array(N);this.wr=0;this.rd=0;this.count=0;
    this.inL=new Float32Array(this.ch);this.inR=new Float32Array(this.ch);this.n=0;this.sent=[];this.seq=0;this.started=false;this.mix=1;this.under=0;this.link=null;
    this.port.onmessage=e=>{const d=e.data;if(d.link){this.link=d.link;this.link.onmessage=ev=>this.recv(ev.data)}if(d.mix!=null)this.mix=d.mix;if(d.stats)this.port.postMessage({under:this.under,count:this.count,sent:this.sent.length})}}
  recv(m){while(this.sent.length&&this.sent[0].s<m.s)this.sent.shift(); // bloques perdidos (puente cerrado)
    const dry=this.sent[0];if(!dry||dry.s!==m.s)return;this.sent.shift();const L=m.L,R=m.R,N=this.N;
    for(let i=0;i<L.length;i++){const k=(this.wr+i)&(N-1);this.wL[k]=L[i];this.wR[k]=R[i];this.dL[k]=dry.L[i];this.dR[k]=dry.R[i]}
    this.wr=(this.wr+L.length)&(N-1);this.count+=L.length;
    const max=this.pre+8*this.ch;if(this.count>max){const drop=this.count-this.pre;this.rd=(this.rd+drop)&(N-1);this.count-=drop}}
  process(inputs,outputs){
    const inp=inputs[0]||[],a=inp[0],b=inp[1]||inp[0],out=outputs[0],oL=out[0],oR=out[1]||out[0],q=oL.length;
    for(let i=0;i<q;i++){this.inL[this.n]=a?a[i]:0;this.inR[this.n]=b?b[i]:0;if(++this.n===this.ch){
      const L=this.inL.slice(),R=this.inR.slice(),s=++this.seq;this.sent.push({L,R,s});this.n=0;
      if(this.link){const sL=L.slice(),sR=R.slice();this.link.postMessage({L:sL,R:sR,s},[sL.buffer,sR.buffer])}else this.recv({L,R,s});
      if(this.sent.length>64)this.sent.shift()}}
    if(!this.started&&this.count>=this.pre)this.started=true;
    if(this.started&&this.count>=q){const N=this.N,m=this.mix,d=1-m;
      for(let i=0;i<q;i++){const k=(this.rd+i)&(N-1);oL[i]=this.dL[k]*d+this.wL[k]*m;oR[i]=this.dR[k]*d+this.wR[k]*m}
      this.rd=(this.rd+q)&(N-1);this.count-=q}
    else{oL.fill(0);if(oR!==oL)oR.fill(0);if(this.started){this.started=false;this.under++}}
    return true}
}
registerProcessor('fusion-vst',FusionVST);`;
// Worker: una conexión de audio con el puente; cada nodo del deck le da su MessagePort
const WORKER=`let ws=null,url='',open=false;const nodes=new Map(),bySlot=new Map();
function connect(){if(!url)return;try{ws=new WebSocket(url)}catch(e){return}ws.binaryType='arraybuffer';
  ws.onopen=()=>{open=true};ws.onclose=()=>{open=false;ws=null;for(const n of nodes.values())n.wait.length=0;setTimeout(connect,1000)};ws.onerror=()=>{};
  ws.onmessage=e=>{if(typeof e.data==='string')return;const h=new Uint32Array(e.data,0,2),n=bySlot.get(h[0]);if(!n)return;const s=n.wait.shift();if(s==null)return;
    const k=h[1],L=new Float32Array(e.data,8,k).slice(),R=new Float32Array(e.data,8+k*4,k).slice();n.port.postMessage({L,R,s},[L.buffer,R.buffer])}}
onmessage=e=>{const d=e.data;
  if(d.url){url=d.url;if(!ws)connect()}
  if(d.add){const n={port:d.port,slot:0,wait:[]};nodes.set(d.add,n);
    d.port.onmessage=ev=>{const{L,R,s}=ev.data;if(open&&n.slot&&n.wait.length<32){const k=L.length,b=new ArrayBuffer(8+k*8),h=new Uint32Array(b,0,2);h[0]=n.slot;h[1]=k;new Float32Array(b,8,k).set(L);new Float32Array(b,8+k*4,k).set(R);n.wait.push(s);ws.send(b)}
      else n.port.postMessage({L,R,s},[L.buffer,R.buffer])}}
  if(d.slot!=null){const n=nodes.get(d.id);if(n){if(n.slot)bySlot.delete(n.slot);n.slot=d.slot;n.wait.length=0;if(d.slot)bySlot.set(d.slot,n)}}
  if(d.remove){const n=nodes.get(d.remove);if(n){if(n.slot)bySlot.delete(n.slot);n.port.close();nodes.delete(d.remove)}}};`;

const st={ws:null,connected:false,plugins:[],req:0,pending:new Map(),worker:null,wkReady:null,nodeId:0,url:'ws://127.0.0.1:'+PORT,scanning:false};
const status=t=>{const e=$('#vstStatus');if(e)e.textContent=t};
function worklet(){if(!st.wkReady)st.wkReady=ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET],{type:'application/javascript'})));return st.wkReady}
function worker(){if(!st.worker){st.worker=new Worker(URL.createObjectURL(new Blob([WORKER],{type:'application/javascript'})));st.worker.postMessage({url:st.url})}return st.worker}
function send(o){if(!st.ws||st.ws.readyState!==1)return Promise.reject(new Error('El puente no está conectado'));const req=++st.req;o.req=req;st.ws.send(JSON.stringify(o));
  return new Promise((res,rej)=>{st.pending.set(req,{res,rej});setTimeout(()=>{if(st.pending.delete(req))rej(new Error('El puente no responde'))},o.cmd==='scan'?600000:20000)})}
function cast(o){if(st.ws&&st.ws.readyState===1)st.ws.send(JSON.stringify(o))}

function connect(url){
  if(url)st.url=url;
  return new Promise((res,rej)=>{let ws;try{ws=new WebSocket(st.url)}catch(e){return rej(e)}
    const fail=()=>{if(!st.connected){status('No se encontró el puente: ábrelo («FusionDJ Puente VST») y vuelve a pulsar «Conectar»');rej(new Error('sin puente'))}};
    ws.onerror=fail;
    ws.onclose=()=>{const was=st.connected;st.connected=false;st.ws=null;for(const p of st.pending.values())p.rej(new Error('Se cerró el puente'));st.pending.clear();
      if(was){status('Puente desconectado: los VST suenan sin procesar hasta reconectar');toast('Se cerró el puente VST')}ui()};
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(_){return}
      if(m.type==='scan'){status(`Buscando plugins… ${Math.round(m.progress*100)} %${m.current?' · '+m.current.split(/[\\/]/).pop():''}`);return}
      const p=m.req&&st.pending.get(m.req);if(p){st.pending.delete(m.req);m.type==='error'?p.rej(new Error(m.msg)):p.res(m)}};
    ws.onopen=async()=>{st.ws=ws;try{const h=await send({cmd:'hello'});st.connected=true;remember(true);worker();status(`Conectado a ${h.name} (${h.formats})`);await list(false);ui();res(h)}catch(e){rej(e)}};
  });
}
async function list(scan){
  if(scan){st.scanning=true;ui();status('Buscando plugins…')}
  try{const r=await send({cmd:scan?'scan':'list'});st.plugins=r.plugins||[];register();status(`Conectado · ${st.plugins.length} plugins de efecto${scan?' encontrados':''}`)}
  finally{st.scanning=false;ui()}
}
function register(){
  for(let i=fxLib.length-1;i>=0;i--)if(fxLib[i].type==='vst')fxLib.splice(i,1);
  const ix=fxPacks.findIndex(p=>p.name==='Puente VST');if(ix>=0)fxPacks.splice(ix,1);
  if(st.plugins.length)addPack({name:'Puente VST',author:'en tu computador',effects:st.plugins.map(p=>({type:'vst',id:p.id,name:`${p.name} (${p.format})`,vendor:p.vendor}))},'puente');
  else refreshFxUI();
}
/* ajustes guardados por plugin: {estado en base64, parámetros de los 4 controles} (máx. 40 plugins y ~2 MB) */
const KEY='fusiondj.vstAjustes',NK=4;
function saved(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){return{}}}
function store(id,patch){const all=saved();all[id]=Object.assign(all[id]||{},patch,{t:Date.now()});
  const ks=Object.keys(all).sort((a,b)=>all[b].t-all[a].t);for(const k of ks.splice(40))delete all[k];
  let txt=JSON.stringify(all);while(txt.length>2e6&&ks.length>1){delete all[ks.pop()];txt=JSON.stringify(all)}
  try{localStorage.setItem(KEY,txt)}catch(e){}}
// parámetros que no sirven para un control (los VST3 hechos con JUCE publican cientos de «MIDI CC»)
const usable=p=>!/^(bypass|MIDI CC \d+\|\d+)$/i.test(p.name);
/* efecto de deck: entrada → worklet ⇄ worker ⇄ puente → salida */
function attach(def,deck,input,output){
  const v={def,deck,slot:0,dead:false,params:[],first:null,pv:null,node:null,id:++st.nodeId,mix:1,inst:null,values:[],texts:[],knobs:[],snap:'',timer:0,touch:0};
  // mientras se prepara, el audio pasa tal cual
  input.connect(output);
  (async()=>{
    await worklet();if(v.dead)return;
    const node=new AudioWorkletNode(ctx,'fusion-vst',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',processorOptions:{pre:PRE,ch:CH}});
    const mc=new MessageChannel();worker().postMessage({add:v.id,port:mc.port2},[mc.port2]);node.port.postMessage({link:mc.port1},[mc.port1]);
    node.port.postMessage({mix:v.mix});v.node=node;
    try{input.disconnect(output)}catch(e){}input.connect(node);node.connect(output);
    if(!st.connected){toast(`«${def.name}»: conecta el puente VST para que suene procesado`);return}
    const r=await send({cmd:'load',id:def.id,sampleRate:ctx.sampleRate,block:CH});
    if(v.dead){cast({cmd:'unload',slot:r.slot});return}
    v.slot=r.slot;v.params=r.params||[];v.first=v.params.find(usable)||null;v.inst=r;
    v.values=v.params.map(p=>p.value);
    // ajustes de la última vez: el estado completo del plugin y qué parámetro lleva cada control
    const sv=saved()[def.id]||{},ok=i=>v.params[i]&&usable(v.params[i]);let restored=false;
    if(sv.state){try{const a=await send({cmd:'setState',slot:v.slot,data:sv.state});restored=!!a.ok}catch(e){}}
    const def4=v.params.filter(usable).slice(0,NK).map(p=>p.i);
    v.knobs=[...Array(NK)].map((_,k)=>sv.knobs&&ok(sv.knobs[k])?sv.knobs[k]:def4[k]??-1);
    worker().postMessage({id:v.id,slot:v.slot});
    if(v.pv!=null&&!restored)v.set(v.pv);
    await v.poll(true);if(v.dead)return;
    if(restored)toast(`«${r.name}»: ajustes de la última vez`);
    v.timer=setInterval(()=>v.poll(false),1500);
    deck.updateFxGui&&deck.updateFxGui();
  })().catch(e=>{console.warn(e);toast(`Plugin «${def.name}»: ${e.message}`)});
  v.set=x=>{v.pv=x;if(v.slot&&v.first)cast({cmd:'param',slot:v.slot,index:v.first.i,value:x})};
  v.setMix=a=>{v.mix=a;if(v.node)v.node.port.postMessage({mix:a})};
  v.param=(i,x)=>{if(!v.slot||!v.params[i])return;v.values[i]=x;v.touch=performance.now();cast({cmd:'param',slot:v.slot,index:i,value:x})};
  // lee los valores (también cambian desde la ventana del plugin); si algo cambió, guarda el estado completo
  v.poll=async first=>{if(!v.slot||v.dead||!st.connected)return;
    try{const r=await send({cmd:'getParams',slot:v.slot});if(v.dead)return;v.values=r.values||v.values;v.texts=r.texts||[];
      const snap=JSON.stringify(v.values);if(!first&&snap!==v.snap)await v.save();v.snap=snap;panelValues(v)}catch(e){}};
  v.save=async()=>{if(!v.slot)return;try{const r=await send({cmd:'getState',slot:v.slot});if(r.data)store(def.id,{state:r.data,knobs:v.knobs})}catch(e){}};
  v.gui=title=>{if(v.slot)cast({cmd:'editor',slot:v.slot,title});else toast('El plugin todavía se está cargando')};
  v.stop=()=>{v.dead=true;clearInterval(v.timer);
    // guardar los ajustes antes de cerrar el plugin (el puente atiende las órdenes en orden)
    if(v.slot){const slot=v.slot;send({cmd:'getState',slot}).then(r=>{if(r.data)store(def.id,{state:r.data,knobs:v.knobs})}).catch(()=>{});cast({cmd:'unload',slot})}if(st.worker)st.worker.postMessage({remove:v.id});
    if(v.node){try{input.disconnect(v.node);v.node.disconnect()}catch(e){}v.node.port.postMessage({link:null});v.node=null}};
  v.latency=(PRE+CH)/ctx.sampleRate;
  return v;
}
/* controles «Plugin» del deck: 4 parámetros a elegir, con MIDI Learn (data-ctl A.vst.k1…k4) */
function panel(deck){
  const el=deck.el&&deck.el.querySelector('.vstk');if(!el)return;const v=deck.fx&&deck.fx.vst;
  if(!v||!v.slot){el.hidden=true;return}
  el.hidden=false;const opts=v.params.filter(usable).map(p=>`<option value="${p.i}">${esc(p.name)}</option>`).join('');
  el.querySelectorAll('.vk').forEach((lab,k)=>{const sel=lab.querySelector('select'),r=lab.querySelector('input');
    sel.innerHTML='<option value="-1">—</option>'+opts;sel.value=v.knobs[k];
    sel.onchange=()=>{v.knobs[k]=+sel.value;store(v.def.id,{knobs:v.knobs});panelValues(v)};
    r.oninput=()=>{const i=v.knobs[k];if(i>=0)v.param(i,r.value/1000)}});
  panelValues(v);
}
function panelValues(v){
  const el=v.deck.el&&v.deck.el.querySelector('.vstk');if(!el||el.hidden||v.deck.fx?.vst!==v)return;const busy=performance.now()-v.touch<800;
  el.querySelectorAll('.vk').forEach((lab,k)=>{const i=v.knobs[k],r=lab.querySelector('input'),p=v.params[i];r.disabled=!p;
    if(p&&!busy)r.value=Math.round((v.values[i]??0)*1000);r.title=p?`${p.name}: ${v.texts[i]||Math.round((v.values[i]??0)*100)+' %'}`:'Elige un parámetro'})}
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function ui(){
  const c=$('#vstConnect'),s=$('#vstScan');if(!c)return;
  c.textContent=st.connected?'Desconectar':'Conectar puente';s.disabled=!st.connected||st.scanning;
}
const c=$('#vstConnect'),s=$('#vstScan');
if(c)c.onclick=()=>{if(st.connected){remember(false);st.ws.close();return}connect().catch(()=>{})};
if(s)s.onclick=()=>list(true).catch(e=>status('Error: '+e.message));
// si ya usaste el puente, se vuelve a conectar solo al abrir FusiónDJ
function remember(on){try{localStorage.setItem('fusiondj.vst',on?'1':'0')}catch(e){}}
let auto=false;try{auto=localStorage.getItem('fusiondj.vst')==='1'}catch(e){}
// app de escritorio con el puente dentro (?puente=1): el puente tarda un momento en arrancar, se reintenta unos segundos
const integrated=/[?&]puente=1\b/.test(location.search);
if(integrated){status('Abriendo el puente VST…');let n=0;const tryIt=()=>connect().catch(()=>{if(++n<20)setTimeout(tryIt,500);else status('El puente VST no arrancó. Reinicia FusiónDJ o ábrelo a mano.')});setTimeout(tryIt,300)}
else if(auto)setTimeout(()=>{connect().catch(()=>status('Puente no abierto. Ábrelo y pulsa «Conectar puente».'))},300);
ui();
window.FusionVST={connect,list,attach,send,panel,saved,state:st};
})();
