/* FusiónDJ · DVS: controlar los decks con vinilos o CD de código de tiempo.
   El vinilo de control lleva un tono en cuadratura (izquierda y derecha desfasados 90°).
   - Velocidad y sentido (modos relativo y absoluto): la fase atan2(izq, der) avanza una vuelta por ciclo; contando
     vueltas se sabe cuánto se ha movido el disco, con precisión de muestra.
   - Posición de la aguja (modo absoluto): en cada ciclo, la amplitud del canal principal lleva un bit (alta = 1,
     baja = 0). Esos bits forman una secuencia LFSR: cada ventana de 20 o 23 bits aparece una sola vez en el disco,
     así que una tabla «ventana → número de ciclo» da la posición exacta.
     Como cada marca elige qué canal lleva los bits, en qué semiciclo y en qué sentido avanza la secuencia, el
     decodificador prueba las 8 combinaciones a la vez y se queda con la que da una secuencia válida.
   Los datos de cada formato (bits, semilla, taps, longitud) son los del proyecto libre xwax; el código es propio.
   Lo usa index.html: necesita ctx, decks, toast, resume y $ (globales). */
(function(){
'use strict';
const WORKLET=`
const par=x=>{x^=x>>>16;x^=x>>>8;x^=x>>>4;return(0x6996>>>(x&15))&1};
class FusionDVS extends AudioWorkletProcessor{
  constructor(o){super();const p=(o&&o.processorOptions)||{};this.pair=p.pair||0;this.block=p.block||256;
    this.a=1/(1+2*Math.PI*20/sampleRate);this.xl=0;this.xr=0;this.yl=0;this.yr=0;
    this.peak=.01;this.ph=0;this.prev=false;this.acc=0;this.sq=0;this.n=0;this.okN=0;this.dv=0;
    this.zs=[1,1];this.setDefs(p.defs||[]);
    this.port.onmessage=e=>{const d=e.data||{};if(d.pair!=null)this.pair=d.pair;if(d.defs)this.setDefs(d.defs)}}
  // estado por formato: 2 conexiones (cables normales o cruzados); el Traktor MK2 además lee los dos semiciclos por
  // separado y con las dos polaridades (8 lectores). Cada estado guarda la ventana de bits en 4 palabras de 32 bits
  // (hasta 110 bits para el MK2).
  setDefs(defs){let n=0;this.defs=defs.map(d=>{const mk2=!!(d.flags&8),o={bits:d.bits,flags:d.flags|0,mk2,base:n,nv:mk2?8:2};n+=o.nv;
      if(mk2){o.t=Uint32Array.from(d.taps);o.t[0]|=1;o.r=new Uint32Array(4);   // taps hacia delante (con el bit 0) y hacia atrás
        for(let w=0;w<4;w++)o.r[w]=(d.taps[w]>>>1)|(w<3?(d.taps[w+1]&1)<<31:0);o.r[3]=(o.r[3]&0x1fff)|(1<<13)}
      else{o.taps=d.taps>>>0;o.mask=d.bits>=32?0xffffffff:((1<<d.bits)>>>0)-1}
      return o});
    this.bs=new Uint32Array(4*n);this.tc=new Uint32Array(4*n);this.valid=new Int32Array(n);this.ref=new Float64Array(n);this.ago=new Float64Array(n);this.who=new Int32Array(n)}
  fwd(c,d){return((c>>>1)|(par(c&(d.taps|1))<<(d.bits-1)))>>>0}
  rev(c,d){return(((c<<1)&d.mask)|par(c&((d.taps>>>1)|(1<<(d.bits-1)))))>>>0}
  // secuencias de 110 bits: x[o..o+3] = bits 0-31, 32-63, 64-95 y 96-109
  par4(x,o,t){return par((x[o]&t[0])^(x[o+1]&t[1])^(x[o+2]&t[2])^(x[o+3]&t[3]))}
  shr(x,o,b){x[o]=(x[o]>>>1)|(x[o+1]<<31);x[o+1]=(x[o+1]>>>1)|(x[o+2]<<31);x[o+2]=(x[o+2]>>>1)|(x[o+3]<<31);x[o+3]=(x[o+3]>>>1)|(b<<13)}
  shl(x,o,b){x[o+3]=((x[o+3]<<1)|(x[o+2]>>>31))&0x3fff;x[o+2]=(x[o+2]<<1)|(x[o+1]>>>31);x[o+1]=(x[o+1]<<1)|(x[o]>>>31);x[o]=(x[o]<<1)|b}
  step(i,d,fw,b){
    if(!d.mk2){const o=4*i;
      if(fw){this.tc[o]=this.fwd(this.tc[o],d);this.bs[o]=((this.bs[o]>>>1)|(b<<(d.bits-1)))>>>0}
      else{this.tc[o]=this.rev(this.tc[o],d);this.bs[o]=(((this.bs[o]<<1)&d.mask)|b)>>>0}
      if(this.tc[o]===this.bs[o])this.valid[i]++;else{this.tc[o]=this.bs[o];this.valid[i]=0}return}
    const o=4*i,T=this.tc,B=this.bs;
    if(fw){this.shr(T,o,this.par4(T,o,d.t));this.shr(B,o,b)}else{this.shl(T,o,this.par4(T,o,d.r));this.shl(B,o,b)}
    if(T[o]===B[o]&&T[o+1]===B[o+1]&&T[o+2]===B[o+2]&&T[o+3]===B[o+3])this.valid[i]++;
    else{T[o]=B[o];T[o+1]=B[o+1];T[o+2]=B[o+2];T[o+3]=B[o+3];this.valid[i]=0}}
  // el canal p (0 = izq., 1 = der.) está en su pico (el otro acaba de cruzar el cero) con valor pv
  reading(p,pv){
    const m=Math.abs(pv);
    for(let j=0;j<this.defs.length;j++){const d=this.defs[j];
      for(let v=0;v<2;v++){
        // canal con los bits: el derecho (el izquierdo con el flag 2); con los cables cruzados, el otro
        const left=((d.flags&2)?1:0)^v;if((left?0:1)!==p)continue;
        // adelante = la fase (secundario sobre principal) avanza; al revés con el flag 1
        const fw=((left?-this.dv:this.dv)>0)!==!!(d.flags&1);
        if(d.mk2){
          // MK2: cada semiciclo (arriba/abajo) es una lectura aparte; se prueban las dos polaridades del bit
          const st=pv>0?0:1,i0=d.base+v*4+st*2,b=m>this.ref[i0]?1:0;this.ref[i0]+=(m-this.ref[i0])/48;
          for(let q=0;q<2;q++){this.ago[i0+q]=0;this.who[i0+q]=v;this.step(i0+q,d,fw,b^q)}continue}
        // el bit se lee en el pico positivo (negativo con el flag 4, solo hacia delante)
        if((pv>0)!==!((d.flags&4)&&fw))continue;
        const i=d.base+v,b=m>this.ref[i]?1:0;this.ref[i]+=(m-this.ref[i])/48;this.ago[i]=0;this.who[i]=v;this.step(i,d,fw,b)}}
  }
  process(inputs){
    const inp=inputs[0]||[],L=inp[2*this.pair],R=inp[2*this.pair+1];
    if(!L||!R){this.n+=128;if(this.n>=this.block){this.port.postMessage({c:0,n:this.n,lvl:0,ok:0,ch:inp.length});this.n=0}return true}
    const a=this.a,TAU=2*Math.PI,abs=this.defs.length>0;
    for(let i=0;i<L.length;i++){
      // paso alto a 20 Hz (quita zumbido y corriente continua del plato), igual en los dos canales
      const l=this.yl=a*(this.yl+L[i]-this.xl),r=this.yr=a*(this.yr+R[i]-this.xr);this.xl=L[i];this.xr=R[i];
      const e=Math.sqrt(l*l+r*r);this.peak=Math.max(e,this.peak*.99997,.002);
      const ok=e>.18*this.peak&&e>.0015,ph=Math.atan2(l,r);
      if(ok&&this.prev){let d=ph-this.ph;if(d>Math.PI)d-=TAU;else if(d<-Math.PI)d+=TAU;this.acc+=d;this.dv+=(d-this.dv)*.002}
      this.ph=ph;this.prev=ok;if(ok)this.okN++;this.sq+=e*e;
      if(abs&&ok){
        // cruce por cero (con histéresis) de un canal = pico del otro: se lee el bit en el otro canal
        const H=.08*this.peak;for(let c=0;c<this.ago.length;c++)this.ago[c]++;
        for(let s=0;s<2;s++){const v=s?r:l;if(this.zs[s]>0?v<-H:v>H){this.zs[s]=-this.zs[s];this.reading(s?0:1,s?l:r)}}
      }
    }
    this.n+=L.length;
    if(this.n>=this.block){const m={c:this.acc/TAU,n:this.n,lvl:Math.sqrt(this.sq/this.n),ok:this.okN/this.n,ch:inp.length};
      if(abs){
        // candidatos: cada formato/conexión con 24 bits válidos seguidos o más (Traktor A y B comparten secuencia,
        // así que puede haber dos: el hilo principal se queda con el que está en su tabla)
        let c=null;for(let j=0;j<this.defs.length;j++){const d=this.defs[j];for(let i=d.base;i<d.base+d.nv;i++)if(this.valid[i]>=24){
          const left=((d.flags&2)?1:0)^this.who[i];
          (c||(c=[])).push({abs:this.bs[4*i],abs2:this.bs[4*i+1],def:j,k:(left?-1:1)*((d.flags&1)?-1:1),valid:this.valid[i],ago:this.ago[i]})}}
        if(c)m.cand=c}
      this.port.postMessage(m);this.acc=0;this.sq=0;this.n=0;this.okN=0}
    return true}
}
registerProcessor('fusion-dvs',FusionDVS);`;

/* formatos de vinilo/CD de control (bits, semilla, taps, ciclos totales, ciclos por segundo a 33⅓ y disposición:
   flags 1 = fase invertida, 2 = bits en el canal izquierdo, 4 = bits en el semiciclo negativo, 8 = Traktor MK2: secuencia de
   110 bits en el canal secundario, leída en los dos semiciclos; semilla y taps en palabras de 32 bits, de la menos significativa) */
// número de 128 bits (alto, bajo) → 4 palabras de 32 bits, de la menos significativa
function w128(hi,lo){const v=(hi<<64n)|lo;return[0,1,2,3].map(k=>Number((v>>BigInt(32*k))&0xffffffffn))}
const DEFS={
  serato_2a:{bits:20,seed:0x59017,taps:0x361e4,length:712000,res:1000,flags:0},
  serato_2b:{bits:20,seed:0x8f3c6,taps:0x4f0d8,length:922000,res:1000,flags:0},
  serato_cd:{bits:20,seed:0xd8b40,taps:0x34d54,length:950000,res:1000,flags:0},
  traktor_a:{bits:23,seed:0x134503,taps:0x041040,length:1500000,res:2000,flags:7},
  traktor_b:{bits:23,seed:0x32066c,taps:0x041040,length:2110000,res:2000,flags:7},
  pioneer_a:{bits:20,seed:0x78370,taps:0x7933a,length:635000,res:1000,flags:4},
  pioneer_b:{bits:20,seed:0xf7012,taps:0x2ef1c,length:918500,res:1000,flags:4},
  mixvibes:{bits:20,seed:0x22c90,taps:0x00008,length:950000,res:1300,flags:1},
  algoriddim_a:{bits:20,seed:0x1ba77,taps:0x1a0f1b,length:600000,res:1000,flags:0},
  algoriddim_b:{bits:20,seed:0xe4606,taps:0x1f1e7b,length:900000,res:1000,flags:0},
  traktor_mk2_a:{bits:110,seed:w128(0xc6007c63en,0x3fc00c60f8c1f00n),taps:w128(0x400000000040n,0x0000010800000001n),length:1845000,res:2500,flags:11},
  traktor_mk2_b:{bits:110,seed:w128(0x1ff9f00003n,0xe73ff00f9fe0c7c1n),taps:w128(0x400000000040n,0x0000010800000001n),length:2590000,res:2500,flags:11},
  traktor_mk2_cd:{bits:110,seed:w128(0x7ce73n,0xe0e0fff1fc1cf8c1n),taps:w128(0x400000000000n,0x1000010800000001n),length:4500000,res:3000,flags:11},
};
const TC={
  serato:{name:'Serato CV02.5 / CD (1 kHz)',f:1000,defs:['serato_2a','serato_2b','serato_cd']},
  traktor:{name:'Traktor Scratch (2 kHz)',f:2000,defs:['traktor_a','traktor_b']},
  traktormk2:{name:'Traktor Scratch MK2 (2,5 kHz)',f:2500,defs:['traktor_mk2_a','traktor_mk2_b']},
  traktormk2cd:{name:'Traktor Scratch MK2 CD (3 kHz)',f:3000,defs:['traktor_mk2_cd']},
  pioneer:{name:'Pioneer rekordbox DVS (1 kHz)',f:1000,defs:['pioneer_a','pioneer_b']},
  mixvibes:{name:'MixVibes (1,3 kHz)',f:1300,defs:['mixvibes']},
  algoriddim:{name:'Algoriddim djay (1 kHz)',f:1000,defs:['algoriddim_a','algoriddim_b']},
};
const parity=x=>{x^=x>>>16;x^=x>>>8;x^=x>>>4;return(0x6996>>>(x&15))&1};
const fwd=(c,d)=>((c>>>1)|(parity(c&(d.taps|1))<<(d.bits-1)))>>>0;
const tables={};
// tabla «ventana de bits → ciclo» (se crea la primera vez: 4 MB para Serato, 32 MB para Traktor)
function lookup(name){if(tables[name])return tables[name];const d=DEFS[name],t=new Int32Array(1<<d.bits).fill(-1);let c=d.seed>>>0;for(let n=0;n<d.length;n++){t[c]=n;c=fwd(c,d)}return tables[name]=t}
// Traktor MK2: 110 bits no caben en una tabla directa → tabla hash por las palabras 0 y 1 de la ventana
// (64 bits: únicos en todo el disco). 12 bytes por ciclo: ~50 MB por cara de vinilo, ~100 MB el CD.
const fwd110=(x,t)=>{const l=parity((x[0]&t[0])^(x[1]&t[1])^(x[2]&t[2])^(x[3]&t[3]));
  x[0]=(x[0]>>>1)|(x[1]<<31);x[1]=(x[1]>>>1)|(x[2]<<31);x[2]=(x[2]>>>1)|(x[3]<<31);x[3]=(x[3]>>>1)|(l<<13);return x};
const hash64=(a,b,bits)=>Math.imul(a^Math.imul(b,0x9e3779b1)^(b>>>15),0x85ebca77)>>>(32-bits);
function lookupMk2(name){if(tables[name])return tables[name];const d=DEFS[name];let hb=1;while((1<<hb)<d.length*1.6)hb++;
  const N=1<<hb,k0=new Uint32Array(N),k1=new Uint32Array(N),ix=new Int32Array(N).fill(-1),t=Uint32Array.from(d.taps);t[0]|=1;
  const x=Uint32Array.from(d.seed);x[3]&=0x3fff;
  for(let n=0;n<d.length;n++){let h=hash64(x[0],x[1],hb);while(ix[h]>=0)h=(h+1)&(N-1);k0[h]=x[0];k1[h]=x[1];ix[h]=n;fwd110(x,t)}
  const get=(a,b)=>{a>>>=0;b>>>=0;let h=hash64(a,b,hb);while(ix[h]>=0){if(k0[h]===a&&k1[h]===b)return ix[h];h=(h+1)&(N-1)}return-1};
  return tables[name]={get}}
const prep=name=>DEFS[name].flags&8?lookupMk2(name):lookup(name);
const findIdx=(name,k)=>DEFS[name].flags&8?lookupMk2(name).get(k.abs,k.abs2):lookup(name)[k.abs];

const store=k=>{try{return JSON.parse(localStorage.getItem('fusiondj.dvs')||'{}')[k]||{}}catch(e){return{}}};
const save=()=>{try{const o={};for(const id in cfg){const c=cfg[id];o[id]={dev:c.dev,pair:c.pair,tc:c.tc,rpm:c.rpm,sign:c.sign,mode:c.mode}}localStorage.setItem('fusiondj.dvs',JSON.stringify(o))}catch(e){}};
const cfg={};for(const id of['A','B']){const s=store(id);cfg[id]={id,on:false,dev:s.dev||'',pair:s.pair??(id==='A'?0:1),tc:TC[s.tc]?s.tc:'serato',rpm:s.rpm||33,sign:s.sign||1,mode:s.mode||'abs',auto:true,spd:0,lvl:0,ok:0,node:null,src:null,run:0,ch:0,abs:null,absAt:0}}
let ready=null;const streams=new Map(); // dispositivo → {stream,src,users}
function load(){if(!ready)ready=ctx.audioWorklet?ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET],{type:'application/javascript'}))):Promise.reject(new Error('sin AudioWorklet'));return ready}
const deckOf=id=>decks[id==='A'?0:1];
const rpmF=c=>c.rpm==45?1.35:1;
const f0=c=>TC[c.tc].f*rpmF(c);
const absOn=c=>c.mode==='abs'&&TC[c.tc].defs.length>0;
const defsFor=c=>absOn(c)?TC[c.tc].defs.map(n=>({bits:DEFS[n].bits,taps:DEFS[n].taps,flags:DEFS[n].flags})):[];

function onBlock(c,m){
  c.ch=m.ch;const dt=m.n/ctx.sampleRate;c.lvl=m.lvl;c.ok=m.ok;
  // posición absoluta: ventana de bits válida durante 24 ciclos seguidos o más
  let pos=null;
  if(absOn(c)&&m.cand){const names=TC[c.tc].defs;
    // primero el lado que ya se estaba leyendo
    const cs=m.cand.slice().sort((x,y)=>(names[y.def]===c.side)-(names[x.def]===c.side)||y.valid-x.valid);
    for(const k of cs){const name=names[k.def],idx=findIdx(name,k);if(idx<0)continue;
      c.sign=k.k;c.auto=false;pos=idx/(DEFS[name].res*rpmF(c))+(k.ago/ctx.sampleRate)*c.spd;c.abs=pos;c.absAt=performance.now();c.side=name;break}}
  const inst=c.sign*m.c/f0(c)/dt;
  // sin señal (aguja levantada o plato parado): parar en seco; si no, suavizar un poco (≈10 ms)
  c.spd=m.ok<.3?0:c.spd*.5+inst*.5;if(Math.abs(c.spd)<.015)c.spd=0;
  // el sentido de giro depende de cómo estén conectados los cables: al empezar se corrige solo
  if(c.auto){const a=Math.abs(inst);if(a>.85&&a<1.6&&m.ok>.9){c.run+=Math.sign(inst);if(Math.abs(c.run)>=30){c.auto=false;if(c.run<0){c.sign*=-1;c.spd=-c.spd;save();toast(`DVS deck ${c.id}: sentido corregido (cables cruzados)`)}}}else c.run=0}
  const d=deckOf(c.id);if(!d||!d.buffer)return;
  if(!d.scr&&(c.spd!==0||pos!=null))d.scratchTouch(true,true);
  const sc=d.scr;if(!sc)return;
  sc.dvs=c.spd;sc.was=false;sc.dvsAbs=absOn(c);sc.dvsCorr=0;
  if(pos!=null){
    const dur=d.buffer.duration,P=Math.min(Math.max(pos,0),dur-.01),diff=P-sc.pos;
    // aguja soltada en otro sitio: salto; si no, corrección suave para seguir pegado al disco
    if(Math.abs(diff)>.25){sc.pos=d.offset=P;d.scratchSrcStop();sc.dir=0}
    else if(c.spd!==0)sc.dvsCorr=Math.max(-.08,Math.min(.08,diff*3));
  }
}
function attach(c,src,channels){
  detachNode(c);c.auto=true;c.run=0;c.spd=0;c.abs=null;
  const node=new AudioWorkletNode(ctx,'fusion-dvs',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:Math.max(2,channels||2),channelCountMode:'explicit',channelInterpretation:'discrete',processorOptions:{pair:c.pair,defs:defsFor(c)}});
  const mute=ctx.createGain();mute.gain.value=0;src.connect(node);node.connect(mute);mute.connect(ctx.destination);
  node.port.onmessage=e=>onBlock(c,e.data);c.node=node;c.mute=mute;c.src=src;
  if(absOn(c))setTimeout(()=>TC[c.tc].defs.forEach(prep),0);   // preparar las tablas sin frenar el arranque
}
function detachNode(c){if(c.node){try{c.src.disconnect(c.node);c.node.disconnect();c.mute.disconnect()}catch(e){}c.node.port.onmessage=null;c.node=null}
  const d=deckOf(c.id);if(d&&d.scr&&d.scr.dvs!=null){d.scr.dvs=null;d.scr.dvsAbs=false;d.scratchTouch(false)}c.spd=0;c.lvl=0;c.abs=null}
function setMode(c,mode,quiet){c.mode=mode;save();if(c.node)c.node.port.postMessage({defs:defsFor(c)});c.abs=null;
  const d=deckOf(c.id);if(d&&d.scr)d.scr.dvsAbs=absOn(c);if(absOn(c))setTimeout(()=>TC[c.tc].defs.forEach(prep),0);
  const sel=document.querySelector(`#dvsRows .dvsrow[data-d="${c.id}"] .dvsMode`);if(sel)sel.value=mode;
  if(!quiet)toast(`DVS deck ${c.id}: modo ${absOn(c)?'absoluto (manda la aguja)':'relativo'}`)}
// hot cues, loops o clic en la forma de onda en modo absoluto: pasar a relativo (como Serato)
function toRelative(id){const c=cfg[id];if(c&&absOn(c)){setMode(c,'rel',true);toast(`DVS deck ${id}: modo relativo para usar cues y saltos (vuelve a «Absoluto» cuando quieras)`)}}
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
    <select class="dvsMode" title="Absoluto: la posición del tema sigue a la aguja (soltarla en otro sitio salta ahí) · Relativo: solo velocidad y sentido; los hot cues y loops funcionan"><option value="abs">Absoluto</option><option value="rel">Relativo</option></select>
    <button class="dvsInv" title="Invierte el sentido (si el tema suena al revés)">⇄</button>
    <span class="dvsm" title="Nivel de la señal de control"><i></i></span><span class="dvsSt muted">apagado</span></div>`).join('');
  box.querySelectorAll('.dvsrow').forEach(r=>{const c=cfg[r.dataset.d],q=s=>r.querySelector(s);
    q('.dvsPair').value=c.pair;q('.dvsTc').value=c.tc;q('.dvsRpm').value=c.rpm;q('.dvsMode').value=c.mode;
    q('.dvsOn').onchange=e=>enable(c,e.target.checked);
    q('.dvsDev').onchange=async e=>{const was=c.on;if(was)await enable(c,false);c.dev=e.target.value;save();if(was)enable(c,true)};
    q('.dvsPair').onchange=e=>{c.pair=+e.target.value;save();if(c.node)c.node.port.postMessage({pair:c.pair});c.auto=true;c.run=0};
    q('.dvsTc').onchange=e=>{c.tc=e.target.value;save();setMode(c,c.mode,true)};q('.dvsRpm').onchange=e=>{c.rpm=+e.target.value;save()};
    q('.dvsMode').onchange=e=>setMode(c,e.target.value);
    q('.dvsInv').onclick=()=>{c.sign*=-1;c.auto=false;save();toast(`DVS deck ${c.id}: sentido invertido`)}});
  fillDevs();ui();
}
const fmtT=s=>`${Math.floor(s/60)}:${(s%60).toFixed(1).padStart(4,'0')}`;
function ui(){
  document.querySelectorAll('#dvsRows .dvsrow').forEach(r=>{const c=cfg[r.dataset.d];r.querySelector('.dvsOn').checked=c.on;
    r.querySelector('.dvsm i').style.width=Math.min(100,Math.round(c.lvl*250))+'%';
    const st=r.querySelector('.dvsSt'),fresh=c.abs!=null&&performance.now()-c.absAt<600;
    const sp=c.spd===0?'parado':`${c.spd<0?'◀ ':''}${(Math.abs(c.spd)*100).toFixed(1)} %`;
    st.textContent=!c.on?'apagado':c.ch&&c.ch<2*c.pair+2?`la tarjeta da ${c.ch} canales`:c.ok<.3?'sin señal (¿aguja arriba o entradas equivocadas?)':
      absOn(c)?(fresh?`ABS ${fmtT(c.abs)} · ${sp}`:c.spd===0?'ABS · parado':`ABS · buscando posición… · ${sp}`):`REL · ${sp}`});
}
setInterval(()=>{if(cfg.A.on||cfg.B.on){ui();for(const id in cfg){const c=cfg[id],d=deckOf(id);if(c.on&&d&&d.buffer&&c.spd)d.ui.pct.textContent='DVS '+((Math.abs(c.spd)-1)*100>=0?'+':'')+((Math.abs(c.spd)-1)*100).toFixed(1)+'%'}}},120);
if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',fillDevs);
const sb=$('#dvsScan');if(sb)sb.onclick=scan;
rows();
// para pruebas y para quien quiera conectar otra fuente (p. ej. un nodo de audio propio)
window.FusionDVS={cfg,enable,TC,DEFS,lookup,lookupMk2,fwd,fwd110,setMode,toRelative,async attachNode(id,node,channels){await load();const c=cfg[id];c.on=true;attach(c,node,channels);ui()},detach(id){const c=cfg[id];detachNode(c);c.on=false;ui()}};
})();
