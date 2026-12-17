const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-controladores.js
// Simula cada controlador con el nombre de puerto que da el sistema y comprueba que su mapeo listo funciona.
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const PUERTOS={'ddj-400':'DDJ-400','ddj-flx4':'DDJ-FLX4','ddj-sb3':'PIONEER DDJ-SB3','mixtrack-pro-3':'Mixtrack Pro 3',
  'mixtrack-platinum-fx':'Numark Mixtrack Platinum FX','party-mix':'Party Mix','inpulse-200':'DJControl Inpulse 200',
  'inpulse-300':'DJControl Inpulse 300','inpulse-500':'DJControl Inpulse 500','mc7000':'MC7000 MIDI 1',
  'ddj-sb2':'PIONEER DDJ-SB2','mixtrack-pro-fx':'Mixtrack Pro FX','starlight':'DJControl Starlight','mc4000':'DENON DJ MC4000',
  'ddj-200':'DDJ-200','djcontrol-mix':'DJControl Mix','dj2go2-touch':'DJ2GO2 Touch',
  'mixage':'Reloop Mixage','beatmix-mk2':'Reloop Beatmix 4 MK2','terminal-mix':'Reloop Terminal Mix 4','kaoss-dj':'KAOSS DJ',
  'jogvision':'DJControl Jogvision','rmx2':'Hercules DJ Console RMX2','djc-4':'Stanton DJC.4'};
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
   window.msg=(sub,v)=>{const[k,ch,num]=sub.split(':').map((x,i)=>i?+x:x);if(k==='pb')return[0xE0|ch,v===127?127:0,v];return k==='note'?[(v?0x90:0x80)|ch,num,v?127:0]:[0xB0|ch,num,v]};
   window.send=(dev,sub,v)=>__midi.inputs.get(dev).onmidimessage({data:msg(sub,v)});
   window.tap=(dev,sub)=>{send(dev,sub,sub.startsWith('cc')?127:1);send(dev,sub,0)};
   window.keyFor=(p,ctl)=>Object.keys(p.map).find(k=>p.map[k].split('|')[0]===ctl&&!p.map[k].endsWith('|clr'));
 });
 await p.click('#midiBtn');await p.waitForTimeout(200);
 const n=await ev(()=>PERFILES.length);ok('Se cargan los mapeos listos',n===25,`${n} controladores`);

 // 1) detección por nombre de puerto (y que no confunda modelos parecidos)
 const det=await ev(P=>{const out={};for(const[id,name]of Object.entries(P)){plug([name]);hookInputs();out[id]=devProf[name]?.id||null}
   const neg={};for(const name of['Party Mix MKII','DJControl Inpulse 200 MK2','Arturia KeyLab 49','DDJ-SX','DJControl Mix Ultra','Reloop Beatmix 4','Reloop Terminal Mix 8','DJ Console RMX']){plug([name]);hookInputs();neg[name]=devProf[name]?.id||null}
   return{out,neg}},PUERTOS);
 const bad=Object.entries(det.out).filter(([id,got])=>id!==got);
 ok('Reconoce los 24 controladores por su nombre',bad.length===0,bad.map(x=>x.join('→')).join(' '));
 const x1=await ev(()=>{const out={};for(const name of['Traktor Kontrol X1','Traktor Kontrol X1 MK2','Kontrol X1 MK3']){plug([name]);hookInputs();out[name]=devProf[name]?.id||null}return out});
 ok('Reconoce la Traktor X1 (y no la X1 MK2/MK3, que usan otro MIDI)',x1['Traktor Kontrol X1']==='traktor-x1'&&!x1['Traktor Kontrol X1 MK2']&&!x1['Kontrol X1 MK3'],JSON.stringify(x1));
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
     if(k('B.vol')){send(port,k('B.vol'),0);const v0=+document.querySelectorAll('.k-vol')[1].value;send(port,k('B.vol'),127);const v1=+document.querySelectorAll('.k-vol')[1].value;f.vol=v0===0&&v1===100}else f.vol='—'; // el DJ2GO2 Touch no tiene faders de canal
     const eq=k('A.mid')||k('A.low');if(eq){send(port,eq,64);f.eq=+document.querySelector(`[data-ctl="${P.map[eq].split('|')[0]}"]`).value===0}else f.eq='—'; // DJ2GO2 Touch: solo filtro
     const tk=k('A.tempo'),inv=P.map[tk].endsWith('|inv');send(port,tk,127);f.tempo=+A.ui.tempo.value===(inv?-100:100);f.tempoDir=inv?'invertido':'directo';send(port,tk,64);
     A.cues[0]=null;tap(port,k('A.hc1'));f.hc=A.cues[0]!=null;
     const clr=Object.keys(P.map).find(x=>P.map[x]==='A.hc1|clr');if(clr){tap(port,clr);f.clr=A.cues[0]==null}else f.clr='—';
     if(k('lib.scroll')){const md=P.map[k('lib.scroll')].split('|')[1],[dn,up]=md==='c64'?[65,63]:md==='c64i'?[63,65]:[1,127];selIdx=0;renderLib();send(port,k('lib.scroll'),dn);f.lib=selIdx===1;send(port,k('lib.scroll'),up);f.lib=f.lib&&selIdx===0}else f.lib='—';
     if(k('xf')){send(port,k('xf'),0);f.xf=+document.querySelector('[data-ctl="xf"]').value===+document.querySelector('[data-ctl="xf"]').min}else f.xf='—';
     return f},[id,port]);
   const must=['play','led','jog','stop','tempo','hc'];const opt=['vol','eq','clr','lib','xf'];
   const fails=[...must.filter(x=>r[x]!==true),...opt.filter(x=>r[x]===false)];
   ok(`${port}: play, LED, jog${r.vol===true?', volumen':''}${r.eq===true?', EQ':''}, tempo, hot cue${r.clr===true?', borrar cue':''}${r.lib===true?', navegador':''}${r.xf===true?', crossfader':''}`,fails.length===0,fails.length?'falla: '+fails.join(','):`tempo ${r.tempoDir}`);
 }

 // 3) los pads 5-8 hacen efectos de deck mientras se mantienen pulsados
 const fx=await ev(async()=>{plug(['DDJ-400']);hookInputs();const P=devProf['DDJ-400'],A=decks[0];
   if(!A.playing)A.play();await new Promise(r=>setTimeout(r,200));const kk=keyFor(P,'A.roll4');
   send('DDJ-400',kk,1);await new Promise(r=>setTimeout(r,250));const on=!!A.slip;send('DDJ-400',kk,0);await new Promise(r=>setTimeout(r,100));
   const off=!A.slip;A.pause();return{on,off}});
 ok('Pads 5-8 (DDJ-400): ROLL ¼ mientras se pulsa',fx.on&&fx.off,JSON.stringify(fx));

 // 3b) scratch: tocar el jog para, girar mueve el tema (adelante y atrás, con sonido) y al soltar sigue
 const sc=await ev(async()=>{plug(['DDJ-400']);hookInputs();const P=devProf['DDJ-400'],A=decks[0],dev='DDJ-400';const sl=ms=>new Promise(r=>setTimeout(r,ms));
   const touch=keyFor(P,'A.jogtouch'),jog=Object.keys(P.map).find(k=>P.map[k]==='A.jog|c64'&&k.endsWith(':34'));
   A.seek(10);if(!A.playing)A.play();await sl(300);send(dev,touch,1);await sl(50);const held=!!A.scr&&!A.playing,p0=A.offset;
   const rms=()=>{const d=new Float32Array(A.an.fftSize);A.an.getFloatTimeDomainData(d);return Math.sqrt(d.reduce((a,x)=>a+x*x,0)/d.length)};
   let lf=0;for(let i=0;i<40;i++){send(dev,jog,67);await sl(5);if(i===30)lf=rms()}await sl(120);const p1=A.offset;
   let lb=0,rev=false;for(let i=0;i<40;i++){send(dev,jog,61);await sl(5);if(i===30){lb=rms();rev=!!A.scr?.src&&A.scr.src.buffer===A.revBuf}}await sl(120);const p2=A.offset;
   send(dev,touch,0);await sl(80);const resumed=A.playing,p3=A.position;A.pause();
   return{held,fwd:p1-p0,back:p2-p1,lf,lb,rev,resumed,p2,p3}});
 ok('Scratch (DDJ-400): tocar el jog para el disco',sc.held);
 ok('Scratch: girar adelante mueve el tema 0,3 s y suena',Math.abs(sc.fwd-.3)<.12&&sc.lf>.005,`${sc.fwd.toFixed(3)} s · nivel ${sc.lf.toFixed(3)}`);
 ok('Scratch: girar atrás suena al revés',Math.abs(sc.back+.3)<.12&&sc.rev&&sc.lb>.005,`${sc.back.toFixed(3)} s · nivel ${sc.lb.toFixed(3)}`);
 ok('Scratch: al soltar sigue sonando desde ahí',sc.resumed&&Math.abs(sc.p3-sc.p2)<.15,`${sc.p2.toFixed(2)} → ${sc.p3.toFixed(2)} s`);
 const box=await p.locator('.deck[data-d=B]').locator('.jog').boundingBox();
 const m0=await ev(()=>{decks[1].seek(5);return decks[1].position});
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();
 for(let i=0;i<20;i++){await p.mouse.move(box.x+box.width/2+(i+1)*5,box.y+box.height/2);await p.waitForTimeout(12)}
 await p.waitForTimeout(150);const mid=await ev(()=>!!decks[1].scr);await p.mouse.up();await p.waitForTimeout(80);
 const m1=await ev(()=>({pos:decks[1].position,scr:!!decks[1].scr}));
 ok('Scratch con el ratón sobre el JOG (arrastrar 100 px ≈ 0,6 s)',mid&&!m1.scr&&Math.abs(m1.pos-m0-.6)<.2,`${(m1.pos-m0).toFixed(2)} s`);
 const pm=await ev(async()=>{plug(['Party Mix']);hookInputs();const P=devProf['Party Mix'],A=decks[0],sl=ms=>new Promise(r=>setTimeout(r,ms));
   tap('Party Mix',keyFor(P,'A.scratchmode'));const mode=A.scrMode;A.seek(10);const p0=A.offset;
   for(let i=0;i<40;i++){send('Party Mix',keyFor(P,'A.jog'),1);await sl(5)}const during=!!A.scr;await sl(350);
   const r={mode,during,after:!A.scr,moved:A.offset-p0};tap('Party Mix',keyFor(P,'A.scratchmode'));return r});
 ok('Party Mix (jog sin sensor): botón SCRATCH y el jog hace scratch',pm.mode&&pm.during&&pm.after&&Math.abs(pm.moved-40*1.8/340)<.08,JSON.stringify(pm));
 const nv=await ev(async()=>{plug(['DDJ-400']);hookInputs();const P=devProf['DDJ-400'],A=decks[0];document.querySelector('.deck .vin').click();
   send('DDJ-400',keyFor(P,'A.jogtouch'),1);const scr=!!A.scr;send('DDJ-400',keyFor(P,'A.jogtouch'),0);document.querySelector('.deck .vin').click();return{scr,vinyl:A.vinyl}});
 ok('Con VINYL apagado, tocar el jog no hace scratch',!nv.scr&&nv.vinyl,JSON.stringify(nv));

 // 4) MIDI Learn tiene prioridad sobre el mapeo listo
 const learn=await ev(async()=>{plug(['DDJ-400']);hookInputs();const P=devProf['DDJ-400'];const sub=keyFor(P,'A.pfl');
   learning=true;learnTarget=document.querySelector('[data-ctl="B.pfl"]');send('DDJ-400',sub,1);learning=false;
   const a0=decks[0].pflOn,b0=decks[1].pflOn;send('DDJ-400',sub,0);tap('DDJ-400',sub);const res={A:decks[0].pflOn===a0,B:decks[1].pflOn!==b0};
   delete maps['DDJ-400|'+sub];saveMaps();return res});
 ok('MIDI Learn manda sobre el mapeo listo',learn.A&&learn.B,JSON.stringify(learn));

 // Traktor X1: play con luz, EQ, encoder de jog (empujar), loop, navegador
 const tx=await ev(async()=>{const port='Traktor Kontrol X1';plug([port]);hookInputs();const A=decks[0],f={};if(A.playing)A.pause();
   const cc=(n,v)=>__midi.inputs.get(port).onmidimessage({data:[0xB0,n,v]});
   cc(0x28,127);cc(0x28,0);await new Promise(r=>setTimeout(r,200));f.play=A.playing;f.led=__sent.includes('176,40,127');
   cc(0x1a,1);f.nudge=A.bendDir===1;A.endBend();cc(0x1a,127);f.back=A.bendDir===-1;A.endBend();
   cc(0x02,64);f.eq=+document.querySelector('[data-ctl="A.mid"]').value===0;
   cc(0x1c,127);cc(0x1c,0);f.loop=!!A.loop&&A.loop.beats===4;cc(0x1c,127);cc(0x1c,0);
   selIdx=0;renderLib();cc(0x11,1);f.lib=selIdx===1;A.pause();return f});
 ok('Traktor X1: play con luz, jog (empujar), EQ, loop de 4 y navegador',Object.values(tx).every(Boolean),JSON.stringify(tx));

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
