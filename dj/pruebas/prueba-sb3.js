const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-sb3.js
// Simula la Pioneer DDJ-SB3 (mensajes MIDI reales de cada botón) y comprueba que hace lo mismo que en Serato DJ Lite.
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'✅':'❌',name,typeof info==='string'?info:JSON.stringify(info)]);};
const PORT='PIONEER DDJ-SB3';
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const ctx=await b.newContext({viewport:{width:1500,height:1200}});const p=await ctx.newPage();
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const init=()=>{window.__sent=[];window.__midi={inputs:new Map(),outputs:new Map(),onstatechange:null};navigator.requestMIDIAccess=async()=>window.__midi};
 await p.addInitScript(init);
 const ev=(f,a)=>p.evaluate(f,a),W=ms=>p.waitForTimeout(ms);
 const setup=async()=>{
   await p.goto(BASE);await p.click('#wClose').catch(()=>{});
   await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Prueba - C mayor 128.wav'].map(x=>T+x));
   await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
   await ev(async()=>{await decks[0].load(library[0]);await decks[1].load(library[1])});
   await ev(P=>{__midi.inputs=new Map([[P,{name:P,onmidimessage:null}]]);__midi.outputs=new Map([[P,{name:P,send:m=>__sent.push(m.join(','))}]]);
     window.note=(ch,n,v=1)=>__midi.inputs.get(P).onmidimessage({data:[(v?0x90:0x80)|ch,n,v?127:0]});
     window.tap=(ch,n)=>{note(ch,n,1);note(ch,n,0)};window.cc=(ch,n,v)=>__midi.inputs.get(P).onmidimessage({data:[0xB0|ch,n,v]});
     window.lit=(ch,n)=>{for(let i=__sent.length-1;i>=0;i--){const[s,nn,v]=__sent[i].split(',').map(Number);if(s===(0x90|ch)&&nn===n)return v>0}return null}},PORT);
   await p.click('#midiBtn');await W(200);
 };
 await setup();
 ok('Reconoce la DDJ-SB3 con su mapeo nuevo',await ev(P=>devProf[P]&&devProf[P].id==='ddj-sb3'&&Object.keys(devProf[P].map).length>200,PORT));

 // 1) modos de pads: botón de modo → cambia los pads de la pantalla y enciende su luz
 const modes=await ev(async()=>{const A=decks[0],o={};const W=ms=>new Promise(r=>setTimeout(r,ms));
   for(const[n,m]of[[0x1B,'hotcue'],[0x69,'jump'],[0x6B,'roll'],[0x6D,'slicer'],[0x22,'sampler'],[0x1E,'fxfade'],[0x20,'scratch'],[0x6E,'trans']]){tap(0,n);await W(150);o[m]=A.padMode===m&&lit(0,n)===true}
   tap(0,0x1B);await W(150);o.vuelveHotcue=A.padMode==='hotcue'&&lit(0,0x22)===false;return o});
 ok('Botones de modo (HOT CUE, SALTOS, ROLL, SLICER, SAMPLER, FX FADE, PAD SCRATCH, TRANS) con su luz',Object.values(modes).every(Boolean),modes);

 // 2) 8 hot cues y SHIFT + pad = borrar
 const hc=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms));A.cues.fill(null);A.seek(10);tap(7,7);await W(120);const set=A.cues[7];
   const led=lit(7,7);tap(7,0x0F);await W(120);return{set:set!=null&&Math.abs(set-10)<.05,led,clr:A.cues[7]==null,pad8:document.querySelectorAll('.deck[data-d=A] .pad')[7].classList.contains('set')===false}});
 ok('Hot cue 8 con luz; SHIFT + pad 8 la borra',hc.set&&hc.led===true&&hc.clr&&hc.pad8,hc);

 // 3) ROLL: mantener el pad repite y al soltar sigue donde iba (slip)
 const roll=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms));A.seek(20);A.play();await W(300);const t0=A.position;
   note(7,0x52,1);await W(60);const rolling=!!A.loop&&A.loop.roll&&Math.abs(A.loop.end-A.loop.start-A.beat/4)<.01;await W(700);
   note(7,0x52,0);await W(80);const after=A.position,exp=t0+.84*A.rate;A.pause();return{rolling,after:+after.toFixed(2),exp:+exp.toFixed(2),ok:Math.abs(after-exp)<.25&&!A.loop}});
 ok('ROLL (pad 3 = ¼ beat): repite mientras se mantiene y al soltar sigue donde iba',roll.rolling&&roll.ok,roll);

 // 4) SALTOS: pad 4 = atrás 8 beats, pad 8 = adelante 8 beats
 const bj=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms));A.seek(30);tap(7,0x43);await W(80);const back=A.position;tap(7,0x47);await W(80);const fwd=A.position;
   return{back:+(30-back).toFixed(2),fwd:+(fwd-back).toFixed(2),beat8:+(8*A.beat).toFixed(2)}});
 ok('SALTOS: atrás y adelante 8 beats',Math.abs(bj.back-bj.beat8)<.02&&Math.abs(bj.fwd-bj.beat8)<.02,bj);

 // 5) SLICER: pad 3 salta al 3.er beat del compás de 8 y lo repite mientras se mantiene
 const sl=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms));A.seek(40);A.play();await W(200);
   note(7,0x62,1);await W(80);const L=A.loop,dom=8*A.beat,base=A.grid+Math.floor((40.2-A.grid)/dom)*dom,good=L&&Math.abs(L.start-(base+2*A.beat))<.02&&A.position>=L.start-.01&&A.position<=L.end;
   note(7,0x62,0);await W(80);const free=!A.loop;A.pause();return{good:!!good,free}});
 ok('SLICER: el pad 3 repite el 3.er trozo y al soltar sigue',sl.good&&sl.free,sl);

 // 6) SAMPLER: pads 1-8 suenan, SHIFT + pad para; luz mientras suena
 const smp=await ev(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));tap(7,0x35);await W(150);const on=pads[5].playing.size>0,led=lit(7,0x35);tap(7,0x3D);await W(150);return{on,led,off:pads[5].playing.size===0,n:pads.length}});
 ok('SAMPLER: pad 6 suena con luz, SHIFT + pad 6 lo para (8 sonidos)',smp.on&&smp.led===true&&smp.off&&smp.n===8,smp);

 // 7) sampler: tu propio sonido se guarda y sigue después de recargar
 await ev(async()=>{const r=await fetch(new URL('pruebas/archivos/Prueba - A menor 124.wav',location.href));const blob=await r.blob();await samplerLoadFile(2,new File([blob],'Mi grito.wav'))});
 const own1=await ev(()=>pads[2].name);
 await setup();await W(800);
 const own2=await ev(()=>({name:pads[2].name,buf:!!pads[2].buf,btn:document.querySelector('#pads [data-i="2"]').textContent}));
 ok('Sampler: tu sonido se guarda y sigue tras cerrar y abrir',own1==='Mi grito'&&own2.name==='Mi grito'&&own2.buf&&/Mi grito/.test(own2.btn),own2);
 await ev(()=>samplerReset(2));

 // 8) FX: botones 1/2/3 encienden los 3 efectos del deck, SHIFT + botón cambia el efecto, LEVEL = cantidad
 const fx=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms));const o={};
   cc(4,0x06,127);await W(50);o.amt=A.fxAmt===1;
   tap(4,0x47);tap(4,0x48);tap(4,0x49);await W(120);o.on=[A.fxOn,A.fxs[0].on,A.fxs[1].on];o.leds=[lit(4,0x47),lit(4,0x48),lit(4,0x49)];
   o.wet=[A.wet.gain.value,A.fxs[0].wet.gain.value,A.fxs[1].wet.gain.value].map(x=>+x.toFixed(2));
   const before=A.fxs[0].i;tap(4,0x64);await W(80);o.changed=A.fxs[0].i!==before;o.names=[A.ui.fxSel.selectedOptions[0]?.text,A.fxs[0].sel.selectedOptions[0]?.text,A.fxs[1].sel.selectedOptions[0]?.text];
   tap(4,0x47);tap(4,0x48);tap(4,0x49);await W(120);o.off=!A.fxOn&&!A.fxs[0].on&&!A.fxs[1].on;return o});
 ok('FX: botones 1/2/3 encienden 3 efectos con luz; SHIFT + botón cambia; LEVEL al máximo',fx.amt&&fx.on.every(Boolean)&&fx.leds.every(x=>x===true)&&fx.wet.every(x=>x>.9)&&fx.changed&&fx.off,fx);

 // 9) loops: AUTO LOOP, ½X, 2X, SHIFT: IN/OUT y RELOOP
 const lp=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms)),o={};A.seek(50);A.play();await W(150);
   tap(0,0x14);await W(200);o.auto4=A.loop&&Math.abs((A.loop.end-A.loop.start)/A.beat-4)<.01&&lit(0,0x14)===true;
   tap(0,0x12);await W(60);o.half=Math.abs((A.loop.end-A.loop.start)/A.beat-2)<.01;tap(0,0x13);tap(0,0x13);await W(60);o.double=Math.abs((A.loop.end-A.loop.start)/A.beat-8)<.01;
   tap(0,0x14);await W(60);o.off=!A.loop;tap(0,0x50);await W(60);o.reloop=!!A.loop&&Math.abs((A.loop.end-A.loop.start)/A.beat-8)<.01;tap(0,0x50);
   A.seek(60);await W(50);tap(0,0x61);await W(600);tap(0,0x62);await W(60);o.inout=!!A.loop&&A.loop.end-A.loop.start>.4&&A.loop.end-A.loop.start<.9;A.clearLoop();A.pause();return o});
 ok('Loops: AUTO LOOP (con luz), ½X, 2X, RELOOP e IN/OUT con SHIFT',Object.values(lp).every(Boolean),lp);

 // 10) SLIP (SHIFT + VINYL): al soltar un loop sigue donde habría ido
 const slip=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms));tap(0,0x40);await W(200);const on=A.slipMode&&lit(0,0x40)===true;
   A.seek(70);A.play();await W(200);const t0=A.position;tap(0,0x14);await W(1200);tap(0,0x14);await W(80);const pos=A.position,exp=t0+1.28*A.rate;A.pause();tap(0,0x40);
   return{on,pos:+pos.toFixed(2),exp:+exp.toFixed(2),off:!A.slipMode}});
 ok('SLIP (SHIFT + VINYL): al soltar el loop sigue donde habría ido',slip.on&&Math.abs(slip.pos-slip.exp)<.3&&slip.off,slip);

 // 11) SHIFT + CUE = al inicio · SHIFT + KEY LOCK = rango de tempo · SHIFT + PLAY = al revés mientras se mantiene · KEY LOCK y VINYL con luz
 const sh=await ev(async()=>{const A=decks[0],W=ms=>new Promise(r=>setTimeout(r,ms)),o={};A.seek(30);tap(0,0x48);await W(60);o.start=A.position<.05;
   const r0=A.range;tap(0,0x60);await W(60);o.range=A.range!==r0;tap(0,0x60);tap(0,0x60);
   A.seek(30);A.play();await W(200);note(0,0x47,1);await W(300);o.reverse=!!A.tfxSrc&&!A.playing;note(0,0x47,0);await W(100);o.back=A.playing;A.pause();
   tap(0,0x1A);await W(200);o.keylock=A.keylock&&lit(0,0x1A)===true;tap(0,0x1A);
   const v0=A.vinyl;tap(0,0x17);await W(200);o.vinyl=A.vinyl!==v0&&lit(0,0x17)===A.vinyl;tap(0,0x17);return o});
 ok('SHIFT + CUE (inicio), SHIFT + KEY LOCK (rango), SHIFT + PLAY (al revés), KEY LOCK y VINYL con luz',Object.values(sh).every(Boolean),sh);

 // 12) mezclador: volumen, EQ, filtro, crossfader y tempo del deck B
 const mx=await ev(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),o={},B=decks[1];cc(1,0x13,0);await W(30);o.vol=+document.querySelectorAll('.k-vol')[1].value===0;cc(1,0x13,127);
   cc(1,0x0F,0);await W(30);o.low=+document.querySelector('[data-ctl="B.low"]').value===+document.querySelector('[data-ctl="B.low"]').min;cc(1,0x0F,64);
   cc(6,0x18,0);await W(30);o.filter=+document.querySelector('[data-ctl="B.filter"]').value===+document.querySelector('[data-ctl="B.filter"]').min;cc(6,0x18,64);
   cc(1,0x00,127);await W(30);o.tempo=Math.abs(+B.ui.tempo.value)===100;cc(1,0x00,64);
   cc(6,0x1F,0);await W(30);o.xf=+document.querySelector('[data-ctl="xf"]').value===0;cc(6,0x1F,64);return o});
 ok('Mezclador del deck B: volumen, EQ, filtro, tempo y crossfader',Object.values(mx).every(Boolean),mx);

 // 13) en la pantalla: los pads se pueden usar con el ratón en cada modo
 await p.click('.deck[data-d=B] .pm[data-m="jump"]');await ev(()=>decks[1].seek(30));
 await p.click('.deck[data-d=B] .pad[data-i="7"]');const scr=await ev(()=>({pos:decks[1].position,b8:8*decks[1].beat,mode:decks[1].padMode}));
 ok('Pantalla: modo SALTOS y pad 8 con el ratón',scr.mode==='jump'&&Math.abs(scr.pos-30-scr.b8)<.02,scr);
 // 14) al terminar: parar (auto stop) o Autoplay (la siguiente de la lista en el mismo deck)
 await p.setInputFiles('#addFiles',[T+'Prueba - E menor 126.wav']);
 await p.waitForFunction(()=>library.length===3&&document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 const end=await ev(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),A=decks[0],o={};const sel=document.querySelector('#endMode');
   sel.value='stop';sel.dispatchEvent(new Event('change'));A.seek(A.buffer.duration-.5);A.play();await W(1000);
   o.stopped=!A.playing&&A.track.id===library[0].id&&lit(0,0x0B)===false;
   sel.value='autoplay';sel.dispatchEvent(new Event('change'));const l=filtered(),nx=l.slice(l.findIndex(t=>t.id===A.track.id)+1).find(t=>t.id!==decks[1].track.id);  // se salta la que ya está en el deck B
  
   A.seek(A.buffer.duration-.5);A.play();await W(2500);o.next=A.track.id===nx.id&&A.playing&&A.position<2.5;
   o.saved=JSON.parse(localStorage.getItem('fusiondj.prefs')).endMode==='autoplay';
   A.seek(A.buffer.duration-.3);await W(1500);o.finLista=!A.playing;   // B ya tiene la otra canción: no hay siguiente libre
   sel.value='stop';sel.dispatchEvent(new Event('change'));return o});
 ok('Al terminar: auto stop para el deck; Autoplay toca la siguiente de la lista y se guarda',Object.values(end).every(Boolean),end);
 // 15) decks 3 y 4: el botón DECK de la SB3 pasa al canal de la cubierta 3; los efectos siguen al deck activo de cada lado
 const d4=await ev(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),o={},[A,B,C,D]=decks;localStorage.removeItem('fusiondj.four');
   tap(2,0x72);await W(150);o.four=document.body.classList.contains('four')&&focus.L==='C'&&C.el.offsetParent!==null&&document.querySelector('.ch[data-ch=C]').offsetParent!==null;
   selIdx=2;tap(6,0x48);await W(1500);o.load=C.track&&C.track.id===filtered()[2].id;
   tap(2,0x0B);await W(200);o.play=C.playing&&!A.playing&&lit(2,0x0B)===true;
   C.cues.fill(null);tap(9,0);await W(100);o.cue=C.cues[0]!=null;
   tap(4,0x47);await W(200);o.fxC=C.fxOn&&!A.fxOn&&lit(4,0x47)===true;
   tap(0,0x72);await W(200);o.backA=focus.L==='A'&&lit(4,0x47)===false;tap(2,0x72);await W(100);tap(4,0x47);await W(100);o.fxOff=!C.fxOn;
   cc(6,0x19,0);await W(50);o.filter=+document.querySelector('[data-ctl="C.filter"]').value===-100;cc(6,0x19,64);
   cc(2,0x13,0);await W(50);o.vol=+document.querySelector('[data-ctl="C.vol"]').value===0;cc(2,0x13,127);
   // crossfader: C va a la izquierda; con el crossfader a la derecha se calla, y con «Sin xfader» suena siempre
   cc(6,0x1F,127);await W(100);o.xfL=C.xf.gain.value<.01;const sel=document.querySelector('.ch[data-ch=C] .xfa');sel.value='T';sel.dispatchEvent(new Event('change'));await W(100);o.thru=C.xf.gain.value>.99;
   sel.value='L';sel.dispatchEvent(new Event('change'));cc(6,0x1F,64);
   // SYNC de D con el deck que más suena (C)
   await D.load(library[0],true);D.ui.tempo.value=30;D.ui.tempo.dispatchEvent(new Event('input'));tap(3,0x58);await W(150);o.sync=Math.abs(D.effBpm()-C.effBpm())<.05;
   tap(3,0x72);await W(100);o.focusR=focus.R==='D';C.pause();
   // pasar a 2 decks: C y D se paran y se esconden, y se recuerda
   const dc=document.querySelector('#deckCount');dc.value='2';dc.dispatchEvent(new Event('change'));await W(100);o.two=!C.playing&&C.el.offsetParent===null&&focus.L==='A'&&focus.R==='B'&&!localStorage.getItem('fusiondj.four');
   dc.value='4';dc.dispatchEvent(new Event('change'));o.saved=localStorage.getItem('fusiondj.four')==='1';return o});
 ok('Decks 3 y 4: DECK de la SB3, cargar, play, pads, FX del deck activo, filtro, volumen, crossfader, SYNC y modo 2/4',Object.values(d4).every(Boolean),d4);
 await p.click('.wfrow[data-d=C] .wfl');const fc=await ev(()=>focus.L+(decks[2].el.offsetParent&&!decks[0].el.offsetParent?'':'?'));
 await p.click('#libBody tr[data-i="1"] button[data-load="D"]');await W(1500);const ld=await ev(()=>decks[3].track&&decks[3].track.id===filtered()[1].id);
 ok('Vista Serato: clic en la franja elige el deck que se ve abajo; la biblioteca carga en D',fc==='C'&&ld,{fc,ld});
 // 16) fader start: SHIFT + fader del canal
 const fs=await ev(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),A=decks[0],o={};A.pause();A.seek(12);cc(0,0x13,0);await W(50);
   note(0,0x3F,1);cc(0,0x13,100);await W(400);o.start=A.playing;cc(0,0x13,0);await W(100);o.back=!A.playing&&Math.abs(A.position-12)<.05;note(0,0x3F,0);
   cc(0,0x13,100);await W(100);o.sinShift=!A.playing;return o});
 ok('Fader start: SHIFT + subir el fader arranca, bajarlo a 0 para y vuelve; sin SHIFT no',Object.values(fs).every(Boolean),fs);
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));

 await b.close();
 const w=Math.max(...results.map(r=>r[1].length));let pass=0;
 for(const[s,n,i]of results){if(s==='✅')pass++;console.log(s,n.padEnd(w),i.slice(0,180))}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})().catch(e=>{console.error('TEST CRASH',e);process.exit(1)});
