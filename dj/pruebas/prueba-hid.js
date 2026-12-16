const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-hid.js
// Simula una Traktor Kontrol S2 MK2 y una S2 MK1 por WebHID (reportes de bytes como los del aparato real).
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.addInitScript(()=>{
   class FakeHID{constructor(pid,name){this.vendorId=0x17cc;this.productId=pid;this.productName=name;this.opened=false;this.sent=[];this.l=[];this.collections=[];
       this.r1=new Uint8Array(0x20);this.r2=new Uint8Array(0x50)}
     async open(){this.opened=true}
     async sendReport(rid,data){this.sent.push([rid,Array.from(data)])}
     async receiveFeatureReport(rid){const d=new Uint8Array([0x01,0x00,0x05,0x00,0x01,0x00,0x05,0x00]);return new DataView(d.buffer)} // reposo 256, pisado 1280
     addEventListener(t,f){if(t==='inputreport')this.l.push(f)}
     emit(rid){const src=rid===1?this.r1:this.r2,c=src.slice();for(const f of this.l)f({reportId:rid,data:new DataView(c.buffer),device:this})}
     bit(o,m,v){if(v)this.r1[o-1]|=m;else this.r1[o-1]&=~m;this.emit(1)}
     tap(o,m){this.bit(o,m,1);this.bit(o,m,0)}
     h(o,v){this.r2[o-1]=v&255;this.r2[o]=v>>8;this.emit(2)}
     nib(o,m,v){const sh=m===0xF0?4:0;this.r2[o-1]=(this.r2[o-1]&~m)|((v<<sh)&m);this.emit(2)}
     jog(o,d){this.r1[o-1]=(this.r1[o-1]+d+256)&255;this.emit(1)}
     jog10(o,d){const v=((this.r1[o-1]|(this.r1[o]<<8))+d+1024)&1023;this.r1[o-1]=v&255;this.r1[o]=(this.r1[o]&0xFC)|(v>>8);this.emit(1)}
     center(rid,offs){const r=rid===1?this.r1:this.r2;for(const o of offs){r[o-1]=0;r[o]=8}this.emit(rid)}
     led(rid,off){const s=this.sent.filter(x=>x[0]===rid).pop();return s?s[1][off-1]:undefined}
     ledLen(rid){const s=this.sent.filter(x=>x[0]===rid).pop();return s?s[1].length:0}}
   window.FakeHID=FakeHID;
   window.__connect=(pid,name)=>{const d=new FakeHID(pid,name);for(const f of window.__hidL.connect)f({device:d});return d};
   const mk2=new FakeHID(0x1320,'Traktor Kontrol S2 MK2');window.__mk2=mk2;window.__mk1=new FakeHID(0x1101,'Traktor Kontrol S2');
   const ls={connect:[],disconnect:[]};window.__hidL=ls;
   Object.defineProperty(navigator,'hid',{value:{
     getDevices:async()=>[mk2], // ya autorizado antes: se reconecta solo
     requestDevice:async({filters})=>{window.__filters=filters;return[window.__mk1]},
     addEventListener:(t,f)=>ls[t]&&ls[t].push(f)}});
 });
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(BASE);await p.click('#wClose');
 await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Prueba - C mayor 128.wav'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 await ev(async()=>{await decks[0].load(library[0]);await decks[1].load(library[1])});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));

 // 1) reconexión automática del aparato ya autorizado
 const c=await ev(()=>({ids:Object.values(devProf).filter(Boolean).map(x=>x.id),btn:document.querySelector('#hidBtn').textContent,info:document.querySelector('#ctrlInfo').textContent,n:CONTROLADORES_HID.length,opened:__mk2.opened}));
 ok('Hay perfiles HID para 6 Traktor (S2 MK1/MK2/MK3, S3, S4 MK2, Z1)',c.n===6);
 ok('S2 MK2 ya autorizada se conecta sola al abrir',c.opened&&c.ids.includes('traktor-s2-mk2')&&/S2 MK2/.test(c.btn),c.btn);
 ok('Muestra qué hace cada botón de la S2 MK2',/S2 MK2.*hot cues/i.test(c.info),c.info.slice(0,100));

 // estado inicial de los reportes (posición de reposo de faders y jogs)
 await ev(()=>{const d=__mk2;for(const o of[0x05,0x07,0x09,0x0B,0x0D,0x13,0x15,0x17,0x19,0x1F,0x21,0x27,0x29,0x2B,0x2D,0x2F,0x31]){d.r2[o-1]=0;d.r2[o]=8}d.emit(2);d.emit(1)});

 // 2) botones, luces, faders, EQ, tempo, crossfader
 const r=await ev(async()=>{const d=__mk2,A=decks[0],B=decks[1],f={};if(A.playing)A.pause();
   d.tap(0x0B,0x01);await new Promise(r=>setTimeout(r,250));f.play=A.playing;f.ledPlay=d.led(0x81,0x1C);f.len81=d.ledLen(0x81);f.len80=d.ledLen(0x80);f.usb=d.led(0x80,0x1D);
   d.tap(0x0B,0x01);await new Promise(r=>setTimeout(r,250));f.stop=!A.playing;f.ledOff=d.led(0x81,0x1C);
   d.h(0x15,16);const v0=+document.querySelectorAll('.k-vol')[1].value;d.h(0x15,4080);const v1=+document.querySelectorAll('.k-vol')[1].value;f.vol=[v0,v1];f.volOk=v1===100;d.h(0x15,16);f.vol0=+document.querySelectorAll('.k-vol')[1].value===0;
   d.h(0x29,3500);d.h(0x29,2048);f.eq=+document.querySelector('[data-ctl="A.mid"]').value;
   d.h(0x07,4080);f.tempo=+A.ui.tempo.value;d.h(0x07,2048);f.tempo0=+A.ui.tempo.value;
   d.h(0x05,16);const xf=document.querySelector('[data-ctl="xf"]');f.xf=+xf.value===+xf.min;d.h(0x05,2048);
   d.h(0x15,18);f.jitter=+document.querySelectorAll('.k-vol')[1].value===0; // 2 pasos de ruido no mueven nada
   return f}).catch(e=>({err:e.message}));
 ok('PLAY enciende el deck A y su luz',r.play&&r.ledPlay===0x7f&&r.stop&&r.ledOff===0x04,JSON.stringify({p:r.ledPlay,off:r.ledOff,err:r.err}));
 ok('Reportes de luces con el largo de la S2 MK2 (0x80: 38, 0x81: 33) y luz USB',r.len80===38&&r.len81===33&&r.usb===0x7f,`${r.len80}/${r.len81}`);
 ok('Fader de volumen B de 0 a 100',r.volOk&&r.vol0,JSON.stringify(r.vol));
 ok('EQ al centro = 0 dB',r.eq===0,String(r.eq));
 ok('Pitch fader: arriba = +100 %, centro = 0',r.tempo===100&&Math.abs(r.tempo0)<2,`${r.tempo} / ${r.tempo0}`);
 ok('Crossfader',r.xf===true);
 ok('El ruido del fader (±2 de 4096) no mueve nada',r.jitter===true);

 // 3) pads, SHIFT, luces RGB de pad
 const pad=await ev(async()=>{const d=__mk2,A=decks[0];A.cues[0]=null;
   d.tap(0x0B,0x80);const set=A.cues[0]!=null;await new Promise(r=>setTimeout(r,200));const led=[d.led(0x81,1),d.led(0x81,2),d.led(0x81,3)];
   d.bit(0x0B,0x08,1);d.tap(0x0B,0x80);d.bit(0x0B,0x08,0);const clr=A.cues[0]==null;await new Promise(r=>setTimeout(r,200));const led2=[d.led(0x81,1),d.led(0x81,2),d.led(0x81,3)];
   const kl=A.keylock;d.bit(0x0B,0x08,1);d.tap(0x0B,0x04);d.bit(0x0B,0x08,0);const klOn=A.keylock!==kl;if(A.keylock!==kl)A.ui.root?.querySelector('[data-ctl="A.keylock"]')?.click();
   return{set,clr,led,led2,klOn}});
 ok('Pad 1 = hot cue, SHIFT + pad 1 = borrar',pad.set&&pad.clr);
 ok('Luz del pad: naranja con cue, azul tenue sin cue',pad.led[0]===0x7f&&pad.led[1]>0&&pad.led[2]===0&&pad.led2[0]===0&&pad.led2[2]===0x04,JSON.stringify(pad));
 ok('SHIFT + SYNC = key lock',pad.klOn);

 // 4) jog: empujar y scratch con el jog tocado
 const jg=await ev(async()=>{const d=__mk2,A=decks[0],f={};if(!A.playing)A.play();await new Promise(r=>setTimeout(r,200));
   d.jog(0x01,3);f.nudge=A.bendDir===1;A.endBend();
   if(!A.vinyl)document.querySelector('[data-ctl="A.vinyl"]').click();
   d.bit(0x0A,0x01,1);f.held=!!A.scr;const p0=A.position;for(let i=0;i<17;i++)d.jog(0x01,10);await new Promise(r=>setTimeout(r,250));f.moved=A.position-p0;
   d.bit(0x0A,0x01,0);await new Promise(r=>setTimeout(r,200));f.released=!A.scr&&A.playing;
   d.jog(0x01,-3);f.back=A.bendDir===-1;A.endBend();A.pause();return f});
 ok('Jog sin tocar arriba: empuja el tema (nudge)',jg.nudge&&jg.back);
 ok('Jog tocado con VINYL: 170 ticks = 0,3 s de scratch (1024 ticks/vuelta)',jg.held&&Math.abs(jg.moved-.3)<.12&&jg.released,JSON.stringify(jg));

 // 5) encoders de 4 bits: navegador y ganancia; FX; LOAD
 const en=await ev(async()=>{const d=__mk2,f={};selIdx=0;renderLib();
   d.nib(0x02,0x0F,1);f.down=selIdx===1;d.nib(0x02,0x0F,0);f.up=selIdx===0;d.nib(0x02,0x0F,15);d.nib(0x02,0x0F,0);f.wrap=selIdx===1;
   const tr=document.querySelector('[data-ctl="A.trim"]'),t0=+tr.value;d.nib(0x03,0xF0,1);d.nib(0x03,0xF0,2);f.trim=+tr.value>t0;
   const on=decks[0].fxOn;d.tap(0x0E,0x80);f.fx=decks[0].fxOn!==on;d.tap(0x0E,0x80);
   d.h(0x17,4080);f.fxAmt=+document.querySelector('[data-ctl="A.fx.amt"]').value===100;
   return f});
 ok('Encoder BROWSE mueve la lista (también al dar la vuelta 15→0)',en.down&&en.up&&en.wrap,JSON.stringify(en));
 ok('Encoder de ganancia sube el trim del deck A',en.trim);
 ok('Unidad FX 1: botón y knob de mezcla controlan el FX del deck A',en.fx&&en.fxAmt);

 // 6) MIDI Learn también sirve con HID
 const lr=await ev(()=>{learning=true;learnTarget=document.querySelector('[data-ctl="B.pfl"]');__mk2.bit(0x0C,0x10,1);learning=false;
   const a0=decks[0].pflOn,b0=decks[1].pflOn;__mk2.bit(0x0C,0x10,0);__mk2.tap(0x0C,0x10);const res={A:decks[0].pflOn===a0,B:decks[1].pflOn!==b0};
   for(const k of Object.keys(maps))if(k.includes('(HID)'))delete maps[k];saveMaps();return res});
 ok('MIDI Learn funciona con los botones de la Traktor',lr.A&&lr.B,JSON.stringify(lr));

 // 7) S2 MK1: botón «Conectar Traktor», calibración del jog a presión, luces de 0x1F
 await p.click('#hidBtn');await p.waitForTimeout(300);
 const m1=await ev(async()=>{const d=__mk1,A=decks[0],f={};f.filters=JSON.stringify(window.__filters);f.btn=document.querySelector('#hidBtn').textContent;
   for(const o of[0x0B,0x09,0x0F,0x1F,0x2B,0x2D,0x11,0x21,0x23,0x25,0x27,0x29,0x2F,0x31,0x13]){d.r2[o-1]=0;d.r2[o]=8}d.r2[0x0D-1]=0;d.r2[0x0D]=1;d.emit(2);d.emit(1);
   if(A.playing)A.pause();d.tap(0x0D,0x10);await new Promise(r=>setTimeout(r,250));f.play=A.playing;f.led=d.led(0x80,0x03);f.len=d.ledLen(0x80);
   if(!A.vinyl)document.querySelector('[data-ctl="A.vinyl"]').click();
   d.h(0x0D,600);f.light=!!A.scr;d.h(0x0D,1200);f.held=!!A.scr;const p0=A.position;for(let i=0;i<17;i++)d.jog(0x01,10);await new Promise(r=>setTimeout(r,250));f.moved=A.position-p0;
   d.h(0x0D,260);await new Promise(r=>setTimeout(r,200));f.released=!A.scr;
   A.cues[1]=null;d.tap(0x0D,0x04);f.hc2=A.cues[1]!=null;await new Promise(r=>setTimeout(r,200));f.padG=d.led(0x80,0x0B);
   d.h(0x2D,4080);f.volB=+document.querySelectorAll('.k-vol')[1].value===100;
   A.pause();return f});
 ok('«Conectar Traktor» pide solo las S2 de Native Instruments',/6092/.test(m1.filters)&&/4896/.test(m1.filters)&&/4353/.test(m1.filters),m1.filters);
 ok('S2 MK1: conectada y PLAY con su luz (brillo 0x1F, reporte de 61)',m1.play&&m1.led===0x1f&&m1.len===61&&/S2 MK1/.test(m1.btn),JSON.stringify({led:m1.led,len:m1.len}));
 ok('S2 MK1: jog a presión con calibración (pisar = scratch, rozar no)',!m1.light&&m1.held&&Math.abs(m1.moved-.3)<.12&&m1.released,JSON.stringify(m1));
 ok('S2 MK1: pad 2 = hot cue 2 con luz verde, y volumen B',m1.hc2&&m1.padG===0x1f&&m1.volB);

 // 7b) luz SYNC y medidores VU (S2 MK2)
 const vs=await ev(async()=>{const d=__mk2,A=decks[0],B=decks[1],f={};
   B.ui.tempo.value=0;B.setRate(1);A.ui.tempo.value=0;A.setRate(1);await new Promise(r=>setTimeout(r,150));f.off=d.led(0x81,0x1A);
   d.tap(0x0B,0x04);await new Promise(r=>setTimeout(r,150));f.on=d.led(0x81,0x1A);
   document.querySelectorAll('.k-vol')[0].value=100;document.querySelectorAll('.k-vol')[0].dispatchEvent(new Event('input'));
   A.seek(20);A.play();await new Promise(r=>setTimeout(r,700));f.lit=[1,2,3,4].map(o=>d.led(0x80,o));A.pause();await new Promise(r=>setTimeout(r,1500));f.after=[1,2,3,4].map(o=>d.led(0x80,o));
   return f});
 ok('Luz SYNC: se enciende cuando el deck queda sincronizado',vs.off===0x04&&vs.on===0x7f,JSON.stringify({off:vs.off,on:vs.on}));
 ok('Medidor VU en las luces: sube con la música y baja en silencio',vs.lit.filter(x=>x===0x7f).length>=2&&vs.after.every(x=>x===0),JSON.stringify(vs));

 // 7c) S2 MK3: jog de 10 bits, modo SAMPLES, pads de un byte de color, filtro
 const m3=await ev(async()=>{const d=__connect(0x1710,'Traktor Kontrol S2 MK3');await new Promise(r=>setTimeout(r,200));const A=decks[0],f={};
   f.id=Object.values(devProf).some(p=>p&&p.id==='traktor-s2-mk3');
   d.center(2,[0x01,0x03,0x05,0x07,0x09,0x0B,0x0D,0x0F,0x11,0x13,0x17,0x19,0x1B,0x1D,0x1F,0x21,0x23,0x25]);d.r1[0x0C-1]=0xF6;d.r1[0x0C]=3;d.emit(1); // jog en 1014
   if(A.playing)A.pause();d.tap(0x02,0x08);await new Promise(r=>setTimeout(r,200));f.play=A.playing;f.led=d.led(0x80,0x0C);d.tap(0x02,0x08);
   A.play();await new Promise(r=>setTimeout(r,150));d.jog10(0x0C,20);f.wrap=A.bendDir===1;A.endBend();A.pause(); // 1014 → 10 (pasa por 0)
   A.cues[0]=null;d.tap(0x02,0x10);f.hc=A.cues[0]!=null;await new Promise(r=>setTimeout(r,150));f.padLed=d.led(0x80,0x0D);
   let fired=-1;const fp=window.firePad;window.firePad=i=>{fired=i};
   d.tap(0x01,0x80);d.tap(0x02,0x20);f.smp=fired===1;await new Promise(r=>setTimeout(r,150));f.smpLed=[d.led(0x80,0x08),d.led(0x80,0x0D)];
   d.tap(0x01,0x40);fired=-1;A.cues[1]=null;d.tap(0x02,0x20);f.back=fired===-1&&A.cues[1]!=null;window.firePad=fp;
   d.h(0x13,4000);f.filter=+document.querySelector('[data-ctl="A.filter"]').value>90;d.h(0x13,2048);f.filter0=+document.querySelector('[data-ctl="A.filter"]').value===0;
   d.h(0x0B,4080);f.trim=+document.querySelector('[data-ctl="A.trim"]').value===200;d.h(0x0B,2048);
   f.len=d.ledLen(0x80);A.pause();return f});
 ok('S2 MK3: se conecta al enchufarla y PLAY con su luz (0x7E)',m3.id&&m3.play&&m3.led===0x7e,JSON.stringify({led:m3.led,len:m3.len}));
 ok('S2 MK3: jog de 10 bits (también al dar la vuelta)',m3.wrap);
 ok('S2 MK3: HOT CUE / SAMPLES cambian lo que hacen los pads y su luz',m3.hc&&m3.padLed===0x0a&&m3.smp&&m3.smpLed[0]===0x7e&&m3.smpLed[1]===0x7e&&m3.back,JSON.stringify(m3));
 ok('S2 MK3: filtro y ganancia absolutos con centro',m3.filter&&m3.filter0&&m3.trim);

 // 7d) S3, S4 MK2 y Z1: lo básico de cada una
 const others=await ev(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),A=decks[0],B=decks[1],res={};
   const vol=i=>+document.querySelectorAll('.k-vol')[i].value,mid=()=>+document.querySelector('[data-ctl="A.mid"]').value;
   // S3
   let d=__connect(0x1900,'Traktor Kontrol S3');await W(150);let f={};
   d.center(2,[0x01,0x05,0x07,0x0B,0x0D,0x11,0x13,0x1B,0x1D,0x25,0x27,0x29,0x2B,0x2D,0x2F,0x39,0x3B]);d.emit(1);
   if(A.playing)A.pause();d.tap(0x03,0x01);await W(200);f.play=A.playing;f.led=d.led(0x80,0x11);d.tap(0x03,0x01);
   d.h(0x07,4080);f.volB=vol(1)===100;d.h(0x07,16);d.h(0x27,3000);d.h(0x27,2048);f.eq=mid()===0;
   A.play();await W(150);d.jog(0x0E,3);f.jog=A.bendDir===1;A.endBend();A.pause();A.cues[0]=null;d.tap(0x03,0x02);f.hc=A.cues[0]!=null;
   d.bit(0x0A,0x10,1);f.touch=!A.vinyl||!!A.scr;d.bit(0x0A,0x10,0);
   f.vuLen=d.ledLen(0x81);res.s3=f;
   // S4 MK2
   d=__connect(0x1310,'Traktor Kontrol S4 MK2');await W(150);f={};
   d.center(2,[0x07,0x09,0x0B,0x0D,0x17,0x19,0x1B,0x1D,0x1F,0x21,0x23,0x25,0x37,0x39,0x3F,0x41,0x47,0x49]);d.emit(1);
   if(B.playing)B.pause();d.tap(0x0C,0x01);await W(200);f.play=B.playing;f.led=d.led(0x81,0x28);d.tap(0x0C,0x01);
   d.h(0x39,4080);f.volB=vol(1)===100;d.h(0x39,16);d.h(0x19,3000);d.h(0x19,2048);f.eq=mid()===0;
   A.play();await W(150);d.jog(0x01,3);f.jog=A.bendDir===1;A.endBend();A.pause();B.cues[0]=null;d.tap(0x0C,0x80);f.hc=B.cues[0]!=null;await W(150);f.padRGB=[d.led(0x81,0x0D),d.led(0x81,0x0E),d.led(0x81,0x0F)];
   let fired=-1;const fp=window.firePad;window.firePad=i=>{fired=i};d.bit(0x0D,0x08,1);d.tap(0x0E,0x40);d.bit(0x0D,0x08,0);f.shiftSmp=fired===1;window.firePad=fp;
   f.lens=[d.ledLen(0x80),d.ledLen(0x81),d.ledLen(0x82)];res.s4=f;
   // Z1 (todo en el reporte 1)
   d=__connect(0x1210,'Traktor Kontrol Z1');await W(150);f={};
   d.r1=new Uint8Array(0x20);for(const o of[0x01,0x03,0x05,0x07,0x09,0x0B,0x0D,0x0F,0x11,0x13,0x15,0x17,0x19,0x1B]){d.r1[o-1]=0;d.r1[o]=8}d.emit(1);
   const h1=(o,v)=>{d.r1[o-1]=v&255;d.r1[o]=v>>8;d.emit(1)};
   h1(0x19,4080);f.volB=vol(1)===100;h1(0x19,16);h1(0x05,3000);h1(0x05,2048);f.eq=mid()===0;h1(0x1B,16);const xf=document.querySelector('[data-ctl="xf"]');f.xf=+xf.value===+xf.min;h1(0x1B,2048);
   const pf=B.pflOn;d.tap(0x1D,0x01);f.pfl=B.pflOn!==pf;await W(150);f.pflLed=d.led(0x80,0x10)===(B.pflOn?0x7f:0x0a)?0x7f:d.led(0x80,0x10);f.len=d.ledLen(0x80);if(B.pflOn!==pf)d.tap(0x1D,0x01);
   res.z1=f;return res});
 const allOk=o=>Object.entries(o).filter(([k,v])=>v===false).map(([k])=>k);
 ok('S3: play con luz, volumen, EQ, jog, hot cue, reporte de VU de 78',allOk(others.s3).length===0&&others.s3.led===0x77&&others.s3.vuLen===78,JSON.stringify(others.s3));
 ok('S4 MK2: play deck B con luz, volumen, EQ, jog, hot cue con luz RGB, SHIFT + REMIX = sampler',allOk(others.s4).length===0&&others.s4.led===0x7f&&others.s4.padRGB[0]===0x7f&&others.s4.lens.join()==='52,62,60',JSON.stringify(others.s4));
 ok('Z1: volumen, EQ, crossfader y CUE con luz (faders en el reporte 1)',allOk(others.z1).length===0&&others.z1.pflLed===0x7f&&others.z1.len===21,JSON.stringify(others.z1));

 // 8) desconectar
 const dc=await ev(()=>{for(const f of __hidL.disconnect)f({device:__mk1});return{ids:Object.values(devProf).filter(Boolean).map(x=>x.id),btn:document.querySelector('#hidBtn').textContent}});
 ok('Al desconectar la MK1 se quita y la MK2 sigue',!dc.ids.includes('traktor-s2-mk1')&&dc.ids.includes('traktor-s2-mk2'),dc.btn);
 // 9) conectar MIDI no borra los aparatos HID
 const mx=await ev(()=>{window.__m={inputs:new Map([['DDJ-400',{name:'DDJ-400'}]]),outputs:new Map()};navigator.requestMIDIAccess=async()=>__m;return 1});
 await p.click('#midiBtn');await p.waitForTimeout(200);
 const both=await ev(()=>Object.values(devProf).filter(Boolean).map(x=>x.id));
 ok('MIDI y Traktor HID funcionan a la vez',both.includes('ddj-400')&&both.includes('traktor-s2-mk2'),both.join(', '));

 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(80)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
