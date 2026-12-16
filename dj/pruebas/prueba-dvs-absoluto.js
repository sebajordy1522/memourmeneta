const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-dvs-absoluto.js
// DVS modo absoluto: genera la señal de un vinilo de control (tono en cuadratura con los bits LFSR en la amplitud)
// para Serato y Traktor Scratch y comprueba que el deck sigue la posición de la aguja.
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const near=(a,b,e)=>a!=null&&Math.abs(a-b)<e;
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(BASE);await p.click('#wClose');
 await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Prueba - C mayor 128.wav'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 await ev(async()=>{resume();await decks[0].load(library[0]);await decks[1].load(library[1]);
   // codificador con la disposición de cada formato (como en el disco real): principal = A·cos φ, secundario = sin φ
   // (−sin φ con fase invertida); el ciclo n del disco lleva el bit n en la amplitud del principal (1 → 1,0 · 0 → 0,72)
   window.__tc=(name,startCycle,cycles,o={})=>{const D=FusionDVS.DEFS[name],sr=ctx.sampleRate,res=D.res*(o.rpm45?1.35:1),n=Math.ceil(cycles/res*sr);
     const bits=new Uint8Array(cycles+2);
     if(D.flags&8){const x=Uint32Array.from(D.seed),t=Uint32Array.from(D.taps);x[3]&=0x3fff;t[0]|=1;for(let k=0;k<startCycle;k++)FusionDVS.fwd110(x,t);for(let k=0;k<bits.length;k++){bits[k]=x[3]>>>13&1;FusionDVS.fwd110(x,t)}}   // MK2: 110 bits
     else{let c=D.seed>>>0;for(let k=0;k<startCycle;k++)c=FusionDVS.fwd(c,D);for(let k=0;k<bits.length;k++){bits[k]=c>>>(D.bits-1)&1;c=FusionDVS.fwd(c,D)}}
     const buf=ctx.createBuffer(2,n,sr),left=!!(D.flags&2)!==!!o.swap,P=buf.getChannelData(left?0:1),S=buf.getChannelData(left?1:0),ps=D.flags&1?-1:1;
     for(let i=0;i<n;i++){const cy=i*res/sr,k=Math.floor(cy+.25),ph=2*Math.PI*cy,A=bits[k]?1:.72;P[i]=.5*A*Math.cos(ph);S[i]=.5*ps*Math.sin(ph);
       if(o.noise){P[i]+=(Math.random()*2-1)*o.noise+.03*Math.sin(2*Math.PI*50*i/sr);S[i]+=(Math.random()*2-1)*o.noise+.03*Math.sin(2*Math.PI*50*i/sr)}}
     if(o.reverse)for(const ch of[P,S])ch.reverse();
     return buf};
   window.__in=ctx.createGain();window.__src=null;
   window.__play=(buf,offset=0,rate=1)=>{if(__src)try{__src.stop()}catch(e){}const s=ctx.createBufferSource();s.buffer=buf;s.playbackRate.value=rate;s.connect(__in);s.start(0,offset);window.__src=s;return s};
   window.__stop=()=>{if(__src)try{__src.stop()}catch(e){}__src=null}});
 const t0=await ev(async()=>{const t=performance.now();FusionDVS.lookup('serato_2a');return performance.now()-t});
 await ev(async()=>{const c=FusionDVS.cfg.A;c.tc='serato';c.rpm=33;c.sign=1;FusionDVS.setMode(c,'abs',true);await FusionDVS.attachNode('A',__in,2);window.__sa=__tc('serato_2a',30000,20000)});
 // 1) poner la aguja en el minuto 0:30 del disco
 const r1=await ev(async()=>{__play(__sa);const A=decks[0];await new Promise(r=>setTimeout(r,1500));const t=ctx.currentTime;const pos=A.position;
   return{pos,expect:30+(ctx.currentTime-__src.__t0||0),st:document.querySelector('#dvsRows .dvsSt').textContent,side:FusionDVS.cfg.A.side}});
 ok('Serato: encuentra la posición de la aguja (≈0:31,5)',near(r1.pos,31.5,.12)&&/^ABS 0:3/.test(r1.st)&&r1.side==='serato_2a',`deck ${r1.pos.toFixed(3)} s · «${r1.st}» · tabla en ${t0.toFixed(0)} ms`);
 const drift=await ev(async()=>{const A=decks[0],xs=[];const s0=ctx.currentTime,p0=A.position;for(let i=0;i<10;i++){await new Promise(r=>setTimeout(r,200));xs.push(A.position-p0-(ctx.currentTime-s0))}return Math.max(...xs.map(Math.abs))});
 ok('Sigue pegado al disco mientras suena',drift<.03,`desvío máx. ${(drift*1000).toFixed(1)} ms`);
 // 2) soltar la aguja en otro sitio (0:42)
 const r2=await ev(async()=>{__play(__sa,12);await new Promise(r=>setTimeout(r,700));return decks[0].position});
 ok('Aguja soltada en otro sitio: el tema salta ahí (≈0:42,7)',near(r2,42.7,.12),r2.toFixed(3)+' s');
 // 3) pitch del plato +8 %
 const r3=await ev(async()=>{const s=__play(__sa,2,1.08);const t=ctx.currentTime;await new Promise(r=>setTimeout(r,1500));const el=ctx.currentTime-t;return{pos:decks[0].position,exp:30+2+el*1.08,spd:FusionDVS.cfg.A.spd}});
 ok('Plato a +8 %: velocidad 1,08 y posición exacta',near(r3.spd,1.08,.005)&&near(r3.pos,r3.exp,.06),`${r3.spd.toFixed(4)} · ${r3.pos.toFixed(3)} s (esperado ${r3.exp.toFixed(3)})`);
 // 4) hacia atrás
 const r4=await ev(async()=>{const rv=__tc('serato_2a',30000,20000,{reverse:true});__play(rv,10);const t=ctx.currentTime;await new Promise(r=>setTimeout(r,1500));const el=ctx.currentTime-t;return{pos:decks[0].position,exp:40-el,spd:FusionDVS.cfg.A.spd}});
 ok('Disco hacia atrás: la posición baja y sigue a la aguja',near(r4.pos,r4.exp,.08)&&r4.spd<-.95,`${r4.pos.toFixed(3)} s (esperado ${r4.exp.toFixed(3)}) · ${r4.spd.toFixed(3)}`);
 // 5) parar el plato: se queda quieto en su sitio
 const r5=await ev(async()=>{__play(__sa,5);await new Promise(r=>setTimeout(r,800));__stop();await new Promise(r=>setTimeout(r,300));const a=decks[0].position;await new Promise(r=>setTimeout(r,500));return{a,b:decks[0].position,st:document.querySelector('#dvsRows .dvsSt').textContent}});
 ok('Plato parado: el tema se queda en su sitio',Math.abs(r5.a-r5.b)<.005&&near(r5.a,35.8,.15),`${r5.a.toFixed(3)} → ${r5.b.toFixed(3)} s · «${r5.st}»`);
 // 6) cables cruzados y ruido con zumbido
 const r6=await ev(async()=>{const sw=__tc('serato_2a',30000,20000,{swap:true,noise:.01});__play(sw,3);await new Promise(r=>setTimeout(r,1500));return decks[0].position});
 ok('Cables cruzados, ruido y zumbido: también la encuentra',near(r6,34.5,.12),r6.toFixed(3)+' s');
 // 7) hot cue en absoluto → pasa a relativo (como Serato) y el cue funciona
 const r7=await ev(async()=>{const A=decks[0];__play(__sa,1);await new Promise(r=>setTimeout(r,800));A.cues[0]=10;A.hotcue(0,false);await new Promise(r=>setTimeout(r,600));
   return{pos:A.position,mode:FusionDVS.cfg.A.mode,sel:document.querySelector('#dvsRows .dvsrow[data-d="A"] .dvsMode').value,st:document.querySelector('#dvsRows .dvsSt').textContent}});
 ok('Hot cue en absoluto: pasa a relativo y salta al cue',r7.mode==='rel'&&r7.sel==='rel'&&near(r7.pos,10.6,.12)&&/^REL/.test(r7.st),`${r7.pos.toFixed(3)} s · ${r7.st}`);
 // 8) Traktor Scratch (2 kHz, 23 bits) en el deck B, con su propia entrada estéreo
 const r8=await ev(async()=>{FusionDVS.detach('A');const c=FusionDVS.cfg.B;c.tc='traktor';c.rpm=33;c.pair=0;FusionDVS.setMode(c,'abs',true);const t=performance.now();FusionDVS.lookup('traktor_b');const tl=performance.now()-t;
   const g=ctx.createGain();await FusionDVS.attachNode('B',g,2);const buf=__tc('traktor_b',100000,30000);const s=ctx.createBufferSource();s.buffer=buf;s.connect(g);s.start(0,4);
   await new Promise(r=>setTimeout(r,1500));const r={pos:decks[1].position,side:c.side,st:document.querySelectorAll('#dvsRows .dvsSt')[1].textContent,tl};s.stop();FusionDVS.detach('B');return r});
 ok('Traktor Scratch cara B (2 kHz): encuentra la posición (≈0:55,5)',near(r8.pos,55.5,.12)&&r8.side==='traktor_b',`${r8.pos.toFixed(3)} s · ${r8.st} · tabla en ${r8.tl.toFixed(0)} ms`);
 // 9) 45 rpm
 const r9=await ev(async()=>{const c=FusionDVS.cfg.A;c.rpm=45;FusionDVS.setMode(c,'abs',true);await FusionDVS.attachNode('A',__in,2);const buf=__tc('serato_2b',27000,27000,{rpm45:true});__play(buf,2);
   await new Promise(r=>setTimeout(r,1500));const r={pos:decks[0].position,spd:c.spd,side:c.side};__stop();c.rpm=33;return r});
 ok('Plato a 45 rpm (Serato cara B): posición y velocidad correctas',near(r9.pos,20/1+3.5,.15)&&near(r9.spd,1,.01)&&r9.side==='serato_2b',`${r9.pos.toFixed(3)} s · ${r9.spd.toFixed(3)}`);

 // 9b) otros formatos: Pioneer (bits en el semiciclo negativo) y MixVibes (fase invertida, 1,3 kHz), con cables cruzados
 for(const[tc,name,start,res]of[['pioneer','pioneer_b',40000,1000],['mixvibes','mixvibes',52000,1300]]){
   const r=await ev(async([tc,name,start])=>{const c=FusionDVS.cfg.A;c.tc=tc;c.rpm=33;FusionDVS.setMode(c,'abs',true);await FusionDVS.attachNode('A',__in,2);
     const buf=__tc(name,start,9000,{swap:true});__play(buf,1);await new Promise(r=>setTimeout(r,1500));const o={pos:decks[0].position,side:c.side,spd:c.spd};__stop();return o},[tc,name,start]);
   const e=start/res+2.5;
   ok(`${tc==='pioneer'?'Pioneer rekordbox DVS':'MixVibes'} (cables cruzados): posición correcta (≈${e.toFixed(1)} s)`,near(r.pos,e,.15)&&r.side===name&&r.spd>.9,`${r.pos.toFixed(3)} s · ${r.side}`)}
 // 9c) Traktor Scratch MK2: secuencia de 110 bits en el canal secundario (cara A, cara B con cables cruzados y CD a 3 kHz)
 for(const[tc,name,start,res,swap]of[['traktormk2','traktor_mk2_a',60000,2500,false],['traktormk2','traktor_mk2_b',90000,2500,true],['traktormk2cd','traktor_mk2_cd',120000,3000,false]]){
   const r=await ev(async([tc,name,start,swap])=>{const c=FusionDVS.cfg.A;c.tc=tc;c.rpm=33;FusionDVS.setMode(c,'abs',true);const t0=performance.now();FusionDVS.TC[tc].defs.forEach(n=>FusionDVS.lookupMk2(n));const tl=performance.now()-t0;
     await FusionDVS.attachNode('A',__in,2);const buf=__tc(name,start,12000,{swap});__play(buf,1);await new Promise(r=>setTimeout(r,1500));const o={pos:decks[0].position,side:c.side,spd:c.spd,tl};__stop();return o},[tc,name,start,swap]);
   const e=start/res+2.5;
   ok(`Traktor MK2 ${name.slice(12).toUpperCase()}${swap?' (cables cruzados)':''}: posición correcta (≈${e.toFixed(1)} s)`,near(r.pos,e,.15)&&r.side===name&&r.spd>.9,`${r.pos.toFixed(3)} s · ${r.side} · tablas en ${r.tl.toFixed(0)} ms`)}
 // MK2 hacia atrás
 const mk2r=await ev(async()=>{const c=FusionDVS.cfg.A;c.tc='traktormk2';FusionDVS.setMode(c,'abs',true);await FusionDVS.attachNode('A',__in,2);
   const rv=__tc('traktor_mk2_a',60000,12000,{reverse:true});__play(rv,1);const t=ctx.currentTime;await new Promise(r=>setTimeout(r,1500));const el=ctx.currentTime-t;const o={pos:decks[0].position,exp:60000/2500+12000/2500-1-el,spd:c.spd};__stop();return o});
 ok('Traktor MK2 hacia atrás: sigue a la aguja',near(mk2r.pos,mk2r.exp,.1)&&mk2r.spd<-.9,`${mk2r.pos.toFixed(3)} s (esperado ${mk2r.exp.toFixed(3)})`);
 await ev(async()=>{const c=FusionDVS.cfg.A;c.tc='serato';FusionDVS.setMode(c,'abs',true);await FusionDVS.attachNode('A',__in,2)});
 // 10) relativo: la aguja no manda
 const r10=await ev(async()=>{const c=FusionDVS.cfg.A;FusionDVS.setMode(c,'rel',true);decks[0].seek(5);__play(__sa,0);await new Promise(r=>setTimeout(r,1000));return decks[0].position});
 ok('Modo relativo: no salta a la aguja (sigue desde donde estaba)',near(r10,6,.15),r10.toFixed(3)+' s');
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(64)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
