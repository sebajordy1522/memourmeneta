const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-dvs.js
// Simula el vinilo de control con dos osciladores en cuadratura (seno a la izquierda, coseno a la derecha).
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const near=(a,b,e)=>a!=null&&Math.abs(a-b)<e;
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);const wait=ms=>p.waitForTimeout(ms);
 await p.goto(BASE);await p.click('#wClose');
 await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Prueba - C mayor 128.wav'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 ok('Panel DVS con los dos decks',await ev(()=>document.querySelectorAll('#dvsRows .dvsrow').length===2&&!!window.FusionDVS));
 await ev(async()=>{resume();await decks[0].load(library[0]);await decks[1].load(library[1]);
   // vinilo simulado: 4 canales (deck A en 1-2, deck B en 3-4); g = volumen (0 = aguja levantada)
   const mk=(swap)=>{const s=ctx.createOscillator(),c=ctx.createOscillator(),g=ctx.createGain();
     s.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,0]),new Float32Array([0,1])));c.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0,1]),new Float32Array([0,0])));
     const gs=ctx.createGain(),gc=ctx.createGain();gs.gain.value=gc.gain.value=.4;s.connect(gs);c.connect(gc);s.start();c.start();
     const set=f=>{const t=ctx.currentTime;s.frequency.setValueAtTime(f,t);c.frequency.setValueAtTime(f,t)};return{s,c,gs,gc,set,swap}};
   const A=mk(false),B=mk(true),m=ctx.createChannelMerger(4);
   A.gs.connect(m,0,0);A.gc.connect(m,0,1);B.gc.connect(m,0,2);B.gs.connect(m,0,3); // B con los cables cruzados
   A.set(0);B.set(0);window.__vin={A,B,m}});
 await ev(async()=>{FusionDVS.cfg.A.pair=0;FusionDVS.cfg.B.pair=1;FusionDVS.cfg.A.sign=1;FusionDVS.cfg.B.sign=1;await FusionDVS.attachNode('A',__vin.m,4)});
 await wait(300);
 const st0=await ev(()=>({pos:decks[0].position,scr:!!decks[0].scr,spd:FusionDVS.cfg.A.spd}));
 ok('Con el plato parado el deck no avanza',st0.spd===0&&st0.pos<.05,JSON.stringify(st0));
 // 1) 33 rpm normal: 1 kHz → velocidad 1
 const t1=await ev(async()=>{__vin.A.set(1000);await new Promise(r=>setTimeout(r,400));const p0=decks[0].position,t0=ctx.currentTime;
   await new Promise(r=>setTimeout(r,1500));return{dp:decks[0].position-p0,dt:ctx.currentTime-t0,spd:FusionDVS.cfg.A.spd,rate:decks[0].scr&&decks[0].scr.src&&decks[0].scr.src.playbackRate.value,st:document.querySelector('#dvsRows .dvsSt').textContent}});
 ok('Serato 1 kHz: el tema avanza a velocidad normal',near(t1.dp/t1.dt,1,.03)&&near(t1.spd,1,.005),`${(t1.dp/t1.dt).toFixed(3)}× · medido ${t1.spd.toFixed(4)} · «${t1.st}»`);
 ok('El audio suena a la velocidad del plato',near(t1.rate,1,.01),String(t1.rate));
 // 2) +5 % de pitch en el plato
 const t2=await ev(async()=>{__vin.A.set(1050);await new Promise(r=>setTimeout(r,500));return{spd:FusionDVS.cfg.A.spd,rate:decks[0].scr.src.playbackRate.value,pct:decks[0].ui.pct.textContent}});
 ok('Pitch del plato +5 % → el tema va al 105 %',near(t2.spd,1.05,.005)&&near(t2.rate,1.05,.01)&&/\+5\.0%/.test(t2.pct),`${t2.spd.toFixed(4)} · ${t2.pct}`);
 // 3) hacia atrás (scratch)
 const t3=await ev(async()=>{__vin.A.set(-1000);await new Promise(r=>setTimeout(r,200));const p0=decks[0].position;await new Promise(r=>setTimeout(r,600));return{dp:decks[0].position-p0,spd:FusionDVS.cfg.A.spd}});
 ok('Girar el disco hacia atrás hace sonar el tema al revés',t3.dp<-.45&&near(t3.spd,-1,.01),`${t3.dp.toFixed(2)} s · ${t3.spd.toFixed(3)}`);
 // 4) aguja levantada
 const t4=await ev(async()=>{__vin.A.set(1000);__vin.A.gs.gain.value=0;__vin.A.gc.gain.value=0;await new Promise(r=>setTimeout(r,250));const p0=decks[0].position;await new Promise(r=>setTimeout(r,500));
   const r={dp:decks[0].position-p0,spd:FusionDVS.cfg.A.spd,src:!!decks[0].scr.src};__vin.A.gs.gain.value=.4;__vin.A.gc.gain.value=.4;return r});
 ok('Aguja levantada: el deck se para',Math.abs(t4.dp)<.01&&t4.spd===0&&!t4.src,JSON.stringify(t4));
 // 5) hot cue durante el DVS: salta y sigue el plato
 const t5=await ev(async()=>{const A=decks[0];await new Promise(r=>setTimeout(r,300));A.cues[0]=20;A.hotcue(0,false);await new Promise(r=>setTimeout(r,500));return{pos:A.position,playing:A.playing}});
 ok('Hot cue con DVS: salta a 20 s y el plato sigue mandando',near(t5.pos,20.5,.12)&&!t5.playing,`${t5.pos.toFixed(2)} s`);
 // 6) loop con DVS
 const t6=await ev(async()=>{const A=decks[0];A.savedLoop({start:30,end:31,name:'x'});await new Promise(r=>setTimeout(r,1600));const r={pos:A.position,loop:!!A.loop};A.clearLoop();return r});
 ok('Loop con DVS: se queda dentro del loop',t6.loop&&t6.pos>=29.99&&t6.pos<=31.01,`${t6.pos.toFixed(2)} s`);
 // 7) deck B: entradas 3-4, cables cruzados → se corrige solo
 const t7=await ev(async()=>{await FusionDVS.attachNode('B',__vin.m,4);__vin.B.set(1000);await new Promise(r=>setTimeout(r,1200));const p0=decks[1].position;await new Promise(r=>setTimeout(r,800));
   return{sign:FusionDVS.cfg.B.sign,dp:decks[1].position-p0,spd:FusionDVS.cfg.B.spd,toast:document.querySelector('#toast').textContent}});
 ok('Deck B en las entradas 3-4 con cables cruzados: se corrige solo',t7.sign===-1&&near(t7.dp,.8,.1)&&near(t7.spd,1,.01),`signo ${t7.sign} · ${t7.dp.toFixed(2)} s · «${t7.toast}»`);
 // 8) Traktor MK2 (2 kHz) y 45 rpm
 const t8=await ev(async()=>{const c=FusionDVS.cfg.B;c.tc='traktor';__vin.B.set(2000);await new Promise(r=>setTimeout(r,400));const a=c.spd;c.rpm=45;__vin.B.set(2700);await new Promise(r=>setTimeout(r,400));const z=c.spd;c.rpm=33;c.tc='serato';return{a,z}});
 ok('Traktor MK2 (2 kHz) y plato a 45 rpm',near(t8.a,1,.005)&&near(t8.z,1,.005),JSON.stringify(t8));
 // 8b) señal real: bits en la amplitud (±25 %), ruido a −30 dB y zumbido de 50 Hz
 const t8b=await ev(async()=>{const v=__vin.A,sr=ctx.sampleRate,n=sr*2,nb=ctx.createBuffer(2,n,sr);for(let c=0;c<2;c++){const d=nb.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*.0126+.05*Math.sin(2*Math.PI*50*i/sr)}
   const ns=ctx.createBufferSource();ns.buffer=nb;ns.loop=true;ns.connect(__vin.m,0,0);const ns2=ctx.createBufferSource();ns2.buffer=nb;ns2.loop=true;
   const sp=ctx.createChannelSplitter(2);ns2.connect(sp);sp.connect(__vin.m,1,1);ns.start();ns2.start();
   await FusionDVS.attachNode('A',__vin.m,4);FusionDVS.cfg.A.auto=false;v.set(1000);
   const am=setInterval(()=>{const g=.4*(Math.random()<.5?.75:1.25);v.gs.gain.setValueAtTime(g,ctx.currentTime);v.gc.gain.setValueAtTime(g,ctx.currentTime)},1);
   await new Promise(r=>setTimeout(r,400));const xs=[];for(let k=0;k<40;k++){await new Promise(r=>setTimeout(r,25));xs.push(FusionDVS.cfg.A.spd)}
   clearInterval(am);ns.stop();ns2.stop();v.gs.gain.value=v.gc.gain.value=.4;
   const m=xs.reduce((a,b)=>a+b)/xs.length,sd=Math.sqrt(xs.reduce((a,b)=>a+(b-m)**2,0)/xs.length);return{m,sd,min:Math.min(...xs)}});
 ok('Con ruido, zumbido y bits en la amplitud la velocidad es estable',near(t8b.m,1,.005)&&t8b.sd<.01,`media ${t8b.m.toFixed(4)} · desviación ${(t8b.sd*100).toFixed(2)} %`);
 // 9) al apagar, el deck vuelve a su transporte normal
 const t9=await ev(async()=>{FusionDVS.detach('A');FusionDVS.detach('B');await new Promise(r=>setTimeout(r,100));const A=decks[0];const r={scr:!!A.scr,st:document.querySelector('#dvsRows .dvsSt').textContent};A.play();await new Promise(r=>setTimeout(r,300));r.playing=A.playing;A.pause();return r});
 ok('Al apagar el DVS el deck vuelve a PLAY normal',!t9.scr&&t9.playing&&t9.st==='apagado',JSON.stringify(t9));
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(64)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
