const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-controladores.js
// Simula cada controlador con el nombre de puerto que da el sistema y comprueba que su mapeo listo funciona.
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const PUERTOS={'ddj-400':'DDJ-400','ddj-flx4':'DDJ-FLX4','ddj-sb3':'PIONEER DDJ-SB3','mixtrack-pro-3':'Mixtrack Pro 3',
  'mixtrack-platinum-fx':'Numark Mixtrack Platinum FX','party-mix':'Party Mix','inpulse-200':'DJControl Inpulse 200',
  'inpulse-300':'DJControl Inpulse 300','inpulse-500':'DJControl Inpulse 500','mc7000':'MC7000 MIDI 1'};
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.addInitScript(()=>{window.__sent=[];window.__midi={inputs:new Map(),outputs:new Map(),onstatechange:null};
   navigator.requestMIDIAccess=async()=>window.__midi});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(BASE);await p.click('#wClose');
 await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Prueba - C mayor 128.wav'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 await ev(async()=>{await decks[0].load(library[0]);await decks[1].load(library[1])});
 // helpers dentro de la página
 await ev(()=>{
   window.plug=names=>{__midi.inputs=new Map(names.map(n=>[n,{name:n,onmidimessage:null}]));__sent.length=0;
     __midi.outputs=new Map(names.map(n=>[n,{name:n,send:m=>__sent.push(m.join(','))}]));};
   window.msg=(sub,v)=>{const[k,ch,num]=sub.split(':').map((x,i)=>i?+x:x);return k==='note'?[(v?0x90:0x80)|ch,num,v?127:0]:[0xB0|ch,num,v]};
   window.send=(dev,sub,v)=>__midi.inputs.get(dev).onmidimessage({data:msg(sub,v)});
   window.tap=(dev,sub)=>{send(dev,sub,1);send(dev,sub,0)};
   window.keyFor=(p,ctl)=>Object.keys(p.map).find(k=>p.map[k].split('|')[0]===ctl&&!p.map[k].endsWith('|clr'));
 });
 await p.click('#midiBtn');await p.waitForTimeout(200);
 const n=await ev(()=>PERFILES.length);ok('Se cargan los mapeos listos',n===10,`${n} controladores`);

 // 1) detección por nombre de puerto (y que no confunda modelos parecidos)
 const det=await ev(P=>{const out={};for(const[id,name]of Object.entries(P)){plug([name]);hookInputs();out[id]=devProf[name]?.id||null}
   const neg={};for(const name of['Party Mix MKII','DJControl Inpulse 200 MK2','Arturia KeyLab 49','DDJ-SX']){plug([name]);hookInputs();neg[name]=devProf[name]?.id||null}
   return{out,neg}},PUERTOS);
 const bad=Object.entries(det.out).filter(([id,got])=>id!==got);
 ok('Reconoce los 10 controladores por su nombre',bad.length===0,bad.map(x=>x.join('→')).join(' '));
 ok('No confunde modelos parecidos (MKII, MK2, otros)',Object.values(det.neg).every(x=>x===null),JSON.stringify(det.neg));

 // 2) cada controlador: play, volumen, EQ al centro, tempo, jog, hot cue (y borrar), navegador, crossfader, LED
 for(const[id,port]of Object.entries(PUERTOS)){
   const r=await ev(async([id,port])=>{
     plug([port]);hookInputs();const P=devProf[port];const A=decks[0],B=decks[1],f={};const k=c=>keyFor(P,c);
     if(A.playing)A.pause();
     tap(port,k('A.play'));await new Promise(r=>setTimeout(r,150));f.play=A.playing;
     await new Promise(r=>setTimeout(r,120));f.led=__sent.some(s=>{const m=msg(k('A.play'),1);return s===m.join(',')});
     send(port,k('A.jog'),P.map[k('A.jog')].endsWith('|c64')?65:1);f.jog=A.bendDir===1;A.endBend();
     tap(port,k('A.play'));await new Promise(r=>setTimeout(r,100));f.stop=!A.playing;
     send(port,k('B.vol'),0);const v0=+document.querySelectorAll('.k-vol')[1].value;send(port,k('B.vol'),127);const v1=+document.querySelectorAll('.k-vol')[1].value;f.vol=v0===0&&v1===100;
     const eq=k('A.mid')||k('A.low');send(port,eq,64);f.eq=+document.querySelector(`[data-ctl="${P.map[eq].split('|')[0]}"]`).value===0;
     const tk=k('A.tempo'),inv=P.map[tk].endsWith('|inv');send(port,tk,127);f.tempo=+A.ui.tempo.value===(inv?-100:100);f.tempoDir=inv?'invertido':'directo';send(port,tk,64);
     A.cues[0]=null;tap(port,k('A.hc1'));f.hc=A.cues[0]!=null;
     const clr=Object.keys(P.map).find(x=>P.map[x]==='A.hc1|clr');if(clr){tap(port,clr);f.clr=A.cues[0]==null}else f.clr='—';
     if(k('lib.scroll')){selIdx=0;renderLib();send(port,k('lib.scroll'),1);f.lib=selIdx===1;send(port,k('lib.scroll'),127);f.lib=f.lib&&selIdx===0}else f.lib='—';
     if(k('xf')){send(port,k('xf'),0);f.xf=+document.querySelector('[data-ctl="xf"]').value===+document.querySelector('[data-ctl="xf"]').min}else f.xf='—';
     return f},[id,port]);
   const must=['play','led','jog','stop','vol','eq','tempo','hc'];const opt=['clr','lib','xf'];
   const fails=[...must.filter(x=>r[x]!==true),...opt.filter(x=>r[x]===false)];
   ok(`${port}: play, LED, jog, volumen, EQ, tempo, hot cue${r.clr===true?', borrar cue':''}${r.lib===true?', navegador':''}${r.xf===true?', crossfader':''}`,fails.length===0,fails.length?'falla: '+fails.join(','):`tempo ${r.tempoDir}`);
 }

 // 3) los pads 5-8 hacen efectos de deck mientras se mantienen pulsados
 const fx=await ev(async()=>{plug(['DDJ-400']);hookInputs();const P=devProf['DDJ-400'],A=decks[0];
   if(!A.playing)A.play();await new Promise(r=>setTimeout(r,200));const kk=keyFor(P,'A.roll4');
   send('DDJ-400',kk,1);await new Promise(r=>setTimeout(r,250));const on=!!A.slip;send('DDJ-400',kk,0);await new Promise(r=>setTimeout(r,100));
   const off=!A.slip;A.pause();return{on,off}});
 ok('Pads 5-8 (DDJ-400): ROLL ¼ mientras se pulsa',fx.on&&fx.off,JSON.stringify(fx));

 // 4) MIDI Learn tiene prioridad sobre el mapeo listo
 const learn=await ev(async()=>{plug(['DDJ-400']);hookInputs();const P=devProf['DDJ-400'];const sub=keyFor(P,'A.pfl');
   learning=true;learnTarget=document.querySelector('[data-ctl="B.pfl"]');send('DDJ-400',sub,1);learning=false;
   const a0=decks[0].pflOn,b0=decks[1].pflOn;send('DDJ-400',sub,0);tap('DDJ-400',sub);const res={A:decks[0].pflOn===a0,B:decks[1].pflOn!==b0};
   delete maps['DDJ-400|'+sub];saveMaps();return res});
 ok('MIDI Learn manda sobre el mapeo listo',learn.A&&learn.B,JSON.stringify(learn));

 // 5) selector manual: «Ninguno» y forzar un perfil en un puerto con otro nombre
 const sel=await ev(()=>{const s=document.querySelector('#ctrlSel');plug(['Mi controlador USB']);
   s.value='off';s.onchange();const off=devProf['Mi controlador USB']===null;
   s.value='inpulse-200';s.onchange();const forced=devProf['Mi controlador USB']?.id;
   s.value='auto';s.onchange();const auto=devProf['Mi controlador USB'];
   return{off,forced,auto,info:document.querySelector('#ctrlInfo').textContent}});
 ok('Selector: «Ninguno», elegir modelo a mano y «Automático»',sel.off&&sel.forced==='inpulse-200'&&sel.auto===null,sel.info.slice(0,90));
 const info=await ev(()=>{plug(['DDJ-400']);hookInputs();return document.querySelector('#ctrlInfo').textContent});
 ok('Muestra qué hace cada pad del controlador detectado',/DDJ-400.*HOT CUE/.test(info),info.slice(0,120));

 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(80)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
