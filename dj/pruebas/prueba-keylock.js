const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-keylock.js
// Compara los dos motores de key lock (Normal = granos WSOLA, HQ = vocoder de fase) y prueba el selector Auto/Normal/HQ.
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(BASE);await p.click('#wClose');
 // 1) medida offline: pureza de un acorde desplazado, nitidez de golpes y latencia
 const m=await ev(async()=>{
   const sr=44100,url=URL.createObjectURL(new Blob([PS_CODE],{type:'application/javascript'}));
   async function run(name,ratio,gen,dur=4,rate=1){const oc=new OfflineAudioContext(2,sr*dur,sr);await oc.audioWorklet.addModule(url);
     const buf=oc.createBuffer(2,sr*dur*2,sr);for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=gen(i/sr,c)}
     const s=oc.createBufferSource();s.buffer=buf;s.playbackRate.value=rate;const n=new AudioWorkletNode(oc,name,{outputChannelCount:[2],processorOptions:{win:PS_WIN,search:PS_SEARCH}});
     n.parameters.get('ratio').value=ratio;s.connect(n);n.connect(oc.destination);s.start();return(await oc.startRendering()).getChannelData(0)}
   function fft(re,im){const N=re.length;for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
     for(let len=2;len<=N;len<<=1){const a=-2*Math.PI/len;for(let i=0;i<N;i+=len)for(let j=0;j<len/2;j++){const wr=Math.cos(a*j),wi=Math.sin(a*j),u=i+j,v=u+len/2,xr=re[v]*wr-im[v]*wi,xi=re[v]*wi+im[v]*wr;re[v]=re[u]-xr;im[v]=im[u]-xi;re[u]+=xr;im[u]+=xi}}}
   const F=[220,277.18,329.63,440],chord=(t,c)=>F.reduce((a,f,i)=>a+.2*Math.sin(2*Math.PI*f*t+i+c*.3),0);
   function spec(out){const N=65536,st=sr*1.5|0,re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++)re[i]=out[st+i]*(.5-.5*Math.cos(2*Math.PI*i/N));fft(re,im);return{re,im,N}}
   function purity(out,ratio){const{re,im,N}=spec(out);let inB=0,tot=0;for(let k=1;k<N/2;k++){const e=re[k]*re[k]+im[k]*im[k],f=k*sr/N;tot+=e;if(F.some(g=>Math.abs(f-g*ratio)<g*ratio*.012))inB+=e}return 10*Math.log10(inB/Math.max(1e-12,tot-inB))}
   function peak(out){const{re,im,N}=spec(out);let bk=1,be=0;for(let k=1;k<N/2;k++){const e=re[k]*re[k]+im[k]*im[k];if(e>be){be=e;bk=k}}return bk*sr/N}
   const click=t=>{const ph=t%.5;return ph<.004?Math.sin(2*Math.PI*1500*ph)*Math.exp(-ph*800)*.8:0};
   function sharp(out){let best=0;for(let lag=0;lag<4000;lag+=20){let w=0;for(let c=1;c<7;c++){const ctr=c*sr*.5+lag;for(let i=ctr-353;i<ctr+353;i++)w+=out[i]*out[i]}best=Math.max(best,w)}let tot=0;for(let i=sr*.4;i<sr*3.6;i++)tot+=out[i]*out[i];return best/tot}
   function lat(out){let best=-1,bi=0;for(let i=sr*.5;i<sr*.5+6000;i++){const a=Math.abs(out[i]);if(a>best){best=a;bi=i}}return bi-sr*.5}
   const r={};
   for(const[k,name]of[['normal','fusion-pitch'],['hq','fusion-pitch-hq']]){const o={pureza:{}};
     for(const ra of[.8,.89,1.12,1.25])o.pureza[ra]=+purity(await run(name,ra,chord),ra).toFixed(1);
     o.golpes=+sharp(await run(name,.8,click)).toFixed(2);
     const imp=t=>Math.abs(t-.5)<1/sr/2?1:0;o.lat=lat(await run(name,1,t=>{const i=Math.round(t*sr);return i===sr/2?1:0}));
     o.tono=+peak(await run(name,1/1.2,(t)=>.5*Math.sin(2*Math.PI*440*t),4,1.2)).toFixed(1); // tema a +20% con key lock: debe seguir en 440 Hz
     r[k]=o}
   r.PS_HQ_LAT=PS_HQ_LAT;r.psLat1=psLatency(1);return r});
 const tab=k=>Object.entries(m[k].pureza).map(([a,v])=>`${a}:${v}dB`).join(' ');
 ok('HQ: acorde limpio en cambios grandes (≥ 35 dB en 0,8 · 0,89 · 1,12 · 1,25)',Object.values(m.hq.pureza).every(v=>v>=35),'HQ '+tab('hq')+' · Normal '+tab('normal'));
 ok('HQ supera a Normal en pureza por más de 20 dB',Object.keys(m.hq.pureza).every(a=>m.hq.pureza[a]-m.normal.pureza[a]>20));
 ok('HQ conserva la pegada de los golpes (detección de golpes)',m.hq.golpes>=.75&&m.hq.golpes>=m.normal.golpes-.08,`nitidez HQ ${m.hq.golpes} · Normal ${m.normal.golpes} (sin detección HQ daba 0,56)`);
 ok('Latencia de HQ = la que usa SYNC para compensar',Math.abs(m.hq.lat-m.PS_HQ_LAT)<=8,`medida ${m.hq.lat} · esperada ${m.PS_HQ_LAT} muestras (Normal: medida ${m.normal.lat}, fórmula ${Math.round(m.psLat1)})`);
 ok('Key lock HQ: tema a +20% sigue en 440 Hz',Math.abs(m.hq.tono-440)<2,m.hq.tono+' Hz (Normal: '+m.normal.tono+' Hz)');
 // 2) en la app: Auto elige el motor según el rango de tempo, cambio sin cortar
 await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Prueba - C mayor 128.wav'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 const a=await ev(async()=>{const sl=ms=>new Promise(r=>setTimeout(r,ms));const A=decks[0],B=decks[1];await A.load(library[0]);await B.load(library[1]);
   const el=A.el,rng=el.querySelector('.rng'),klm=el.querySelector('.klm');rng.value='0.08';rng.onchange({target:rng});
   A.play();A.setKeylock(true);await sl(300);const t1=A.psType;
   const lvl=()=>{const d=new Float32Array(A.an.fftSize);A.an.getFloatTimeDomainData(d);return Math.sqrt(d.reduce((s,x)=>s+x*x,0)/d.length)};
   rng.value='0.16';rng.onchange({target:rng});A.ui.tempo.value=75;A.ui.tempo.oninput();let mid=1;for(let i=0;i<12;i++){await sl(25);mid=Math.min(mid,lvl())}await sl(300);
   const t2=A.psType,ratio=A.ps.parameters.get('ratio').value,lv=lvl(),play=A.playing;
   klm.value='normal';klm.onchange({target:klm});await sl(200);const t3=A.psType;klm.value='hq';klm.onchange({target:klm});rng.value='0.08';rng.onchange({target:rng});await sl(200);const t4=A.psType;
   // SYNC con los dos decks en HQ: los golpes quedan alineados
   klm.value='auto';klm.onchange({target:klm});B.el.querySelector('.klm').value='hq';B.el.querySelector('.klm').onchange({target:B.el.querySelector('.klm')});
   B.play();B.setKeylock(true);await sl(400);B.sync();await sl(500);
   const ph=d=>((d.audPos()-d.grid)/(60/d.bpm/d.rate*d.rate)%1+1)%1;let dlt=(ph(A)-ph(B))*60/A.bpm;dlt=Math.abs(((dlt+30/A.bpm)%(60/A.bpm))-30/A.bpm);
   A.setKeylock(false);await sl(200);const off=!A.psOn,still=A.playing&&lvl()>.001;A.pause();B.pause();
   return{t1,t2,t3,t4,ratio,lv,mid,play,dlt,off,still,bType:B.psType}});
 ok('Auto con rango ±8%: motor Normal',a.t1==='normal',a.t1);
 ok('Auto con rango ±16%: pasa a HQ sin cortar el sonido',a.t2==='hq'&&a.play&&a.lv>.005&&a.mid>.02,`${a.t2} · nivel mínimo durante el cambio ${a.mid.toFixed(3)} · después ${a.lv.toFixed(3)}`);
 ok('HQ recibe la relación de tono correcta (+12% → 0,893)',Math.abs(a.ratio-1/1.12)<.005,a.ratio.toFixed(4));
 ok('Selector: «Normal» y «HQ» fuerzan el motor',a.t3==='normal'&&a.t4==='hq',`${a.t3} · ${a.t4}`);
 ok('SYNC con key lock HQ deja los golpes alineados',a.dlt<.012&&a.bType==='hq',`desfase ${(a.dlt*1000).toFixed(1)} ms`);
 ok('Quitar el key lock sigue sonando',a.off&&a.still);
 // 3) cambiar de motor sonando y sincronizado no descuadra la mezcla
 const sw=await ev(async()=>{const sl=ms=>new Promise(r=>setTimeout(r,ms));const A=decks[0],B=decks[1],k=A.el.querySelector('.klm');
   k.value='normal';k.onchange({target:k});B.setKeylock(false);A.play();B.play();A.setKeylock(true);await sl(300);B.sync();await sl(400);
   const ph=()=>{let d=(A.audPos()-A.grid)/(60/A.bpm)-(B.audPos()-B.grid)/(60/B.bpm);d-=Math.round(d);return d*60/(A.bpm*A.rate)};
   const d0=ph();k.value='hq';k.onchange({target:k});await sl(300);const during=!!A.latFix;await sl(2300);const d1=ph();
   const rateOk=Math.abs(A.src.playbackRate.value-A.rate)<1e-6;A.pause();B.pause();return{d0,d1,during,rateOk,fix:A.latFix}});
 ok('Cambiar Normal → HQ sonando no descuadra la mezcla (recupera los 65 ms)',sw.during&&!sw.fix&&sw.rateOk&&Math.abs(sw.d1-sw.d0)<.005,`desfase antes ${(sw.d0*1000).toFixed(1)} ms · después ${(sw.d1*1000).toFixed(1)} ms`);
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(74)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
