// Prueba de stems de FusiónDJ (separación con HTDemucs).
// Uso:  cd dj && python3 servidor.py 8765 &   luego   node pruebas/prueba-stems.js
// Variables opcionales: BASE (URL de la app), ORT_BASE y MODEL_URL (rutas locales para no descargar),
// MEZCLA (archivo .wav de prueba de unos 12 s), MODEL_URL_LITE y CALIDAD (auto, completo o ligero: modelo de 8 bits).
const {chromium}=require('playwright');
const path=require('path');
const BASE=process.env.BASE||'http://localhost:8765/';
const CFG={chunk:+(process.env.TRAMO||4)};if(process.env.ORT_BASE)CFG.ortBase=process.env.ORT_BASE;if(process.env.MODEL_URL)CFG.modelUrl=process.env.MODEL_URL;if(process.env.MODEL_URL_LITE)CFG.modelUrlLite=process.env.MODEL_URL_LITE;if(process.env.CALIDAD)CFG.calidad=process.env.CALIDAD;
const MEZCLA=process.env.MEZCLA||path.join(__dirname,'archivos','mezcla-stems.wav');
const results=[];const ok=(n,c,i='')=>results.push([c?'PASA':'FALLA',n,i]);
(async()=>{
  const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
  const ctxB=await b.newContext({viewport:{width:1400,height:1300}});
  await ctxB.addInitScript(cfg=>{if(!localStorage.getItem('fusiondj.prefs'))localStorage.setItem('fusiondj.prefs',JSON.stringify({welcomed:true}));localStorage.setItem('fusiondj.stemsCfg',JSON.stringify(cfg))},CFG);
  const p=await ctxB.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('dialog',d=>d.accept());
  const ev=(f,a)=>p.evaluate(f,a);
  await p.goto(BASE);
  await p.setInputFiles('#addFiles',[MEZCLA]);
  await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:60000});
  if(process.env.COPIA)await ev(()=>{stems.inPlace=false}); // simula Safari/Firefox: cada tramo crea un búfer nuevo
  await ev(async()=>{await decks[0].load(library[0])});
  ok('Sin stems al principio: botón «Separar» visible',await p.isVisible('[data-ctl="A.stem.go"]'));
  // medir bloqueos del hilo principal durante la separación
  await ev(()=>{window.lt=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>lt.push(e.duration))).observe({type:'longtask'})});
  const t0=Date.now();
  await p.click('[data-ctl="A.stem.go"]');
  // reproducir a mitad de velocidad cuando vaya por la mitad, para que el cambio ocurra con música sonando
  // reproducir a mitad de velocidad desde el principio, para que los cambios de búfer ocurran con música sonando
  await p.waitForFunction(()=>{const s=stems.status[library[0].uid];return s&&s.st==='separando'},null,{timeout:600000});
  await ev(()=>{const d=decks[0];d.el.querySelector('.rng').value='0.5';d.range=.5;d.ui.tempo.value=-100;d.setRate(.5);d.play();
    window.trace=[];window.tr=setInterval(()=>trace.push([d.position,ctx.currentTime,d.stemsReady(),d.playing]),50)});
  // stems al vuelo: con tramos de 4 s, los stems se pueden usar antes de que termine la separación
  await p.waitForFunction(()=>decks[0].stemsReady(),null,{timeout:600000});
  const early=await ev(()=>{const s=stems.status[library[0].uid];return{busy:s.st==='separando',p:s.p,partial:decks[0].stemPartial,txt:decks[0].ui.stStatus.textContent,inPlace:stems.inPlace}});
  ok('Stems al vuelo: se pueden usar antes de terminar de separar',early.busy&&early.partial&&early.p<.95&&/al vuelo/.test(early.txt),JSON.stringify(early));
  await p.waitForFunction(()=>stems.status[library[0].uid].st==='listo'&&!decks[0].stemPartial,null,{timeout:600000});
  await p.waitForTimeout(800);
  const tSep=(Date.now()-t0)/1000;
  const tr=await ev(()=>{clearInterval(tr);return trace});
  let maxErr=0,swapSeen=false;const nTr=tr.length;for(let i=1;i<tr.length;i++){const dp=tr[i][0]-tr[i-1][0],dt=tr[i][1]-tr[i-1][1];if(tr[i][2]&&!tr[i-1][2])swapSeen=true;if(dt>0&&tr[i][3]&&tr[i-1][3]&&tr[i][0]<11.5)maxErr=Math.max(maxErr,Math.abs(dp-dt*.5))}
  const eng=await p.textContent('#stemEngine');
  ok('Separa el tema en segundo plano',await ev(()=>decks[0].buffer.numberOfChannels)===8,`${tSep.toFixed(0)} s · ${eng}`);
  if(process.env.CALIDAD)ok(`Usa el modelo pedido (${process.env.CALIDAD})`,eng.includes('modelo '+(process.env.CALIDAD==='ligero'?'ligero':'completo')),eng);
  ok('Cambio a stems sin cortar ni saltar la música',swapSeen&&maxErr<.03,`desvío máximo ${(maxErr*1000).toFixed(1)} ms`);
  const lt=await ev(()=>Math.max(0,...lt));ok('Interfaz fluida mientras separa',lt<120,`tarea más larga: ${lt.toFixed(0)} ms`);
  // ACAPELLA: debe quitar casi todo el bajo y el bombo (40–100 Hz)
  const lowBand=async()=>ev(async()=>{if(!window.big){big=ctx.createAnalyser();big.fftSize=16384;big.smoothingTimeConstant=0;decks[0].post.connect(big)}
    let acc=0;for(let k=0;k<12;k++){await new Promise(r=>setTimeout(r,120));const a=new Float32Array(big.frequencyBinCount);big.getFloatFrequencyData(a);const bin=ctx.sampleRate/big.fftSize;let s=0,n=0;for(let i=Math.round(40/bin);i<Math.round(100/bin);i++){s+=Math.pow(10,a[i]/10);n++}acc+=s/n}
    return 10*Math.log10(acc/12)});
  await ev(()=>{const d=decks[0];d.ui.tempo.value=0;d.setRate(1);d.seek(2);if(!d.playing)d.play()});
  const full=await lowBand();await p.click('[data-ctl="A.stem.acapella"]');await p.waitForTimeout(150);const aca=await lowBand();
  ok('ACAPELLA quita bajo y bombo',full-aca>20,`graves ${full.toFixed(1)} dB → ${aca.toFixed(1)} dB (−${(full-aca).toFixed(1)} dB)`);
  const st=await ev(()=>decks[0].stemOn.join(','));ok('Botones de stems reflejan el estado',st==='true,false,false,false'&&await p.$eval('[data-ctl="A.stem.vocals"]',e=>e.classList.contains('on')));
  await p.click('[data-ctl="A.stem.acapella"]');ok('Pulsar ACAPELLA otra vez vuelve a la mezcla completa',await ev(()=>decks[0].stemOn.every(Boolean)));
  await p.click('[data-ctl="A.stem.drums"]');ok('Silenciar solo la batería',await ev(()=>decks[0].stemOn.join(','))==='true,false,true,true');
  await p.click('[data-ctl="A.brake"]');await p.waitForTimeout(300);await p.click('[data-ctl="A.spin"]');await p.waitForTimeout(1600);
  ok('BRAKE y BACKSPIN funcionan con stems',!(await ev(()=>decks[0].playing))&&errs.length===0);
  await p.click('[data-ctl="A.play"]');await p.click('[data-ctl="A.keylock"]');await p.click('[data-ctl="A.loop2"]');await p.waitForTimeout(800);
  ok('Key lock y loops funcionan con stems',await ev(()=>decks[0].playing&&decks[0].psOn&&!!decks[0].loop));
  // recargar: los stems deben venir de la caché
  await p.reload();await p.setInputFiles('#addFiles',[MEZCLA]);
  await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:60000});
  const t1=Date.now();await ev(async()=>{await decks[0].load(library[0])});const tl=Date.now()-t1;
  ok('Tras recargar, los stems salen de la caché al instante',await ev(()=>decks[0].stemsReady()),`carga en ${tl} ms`);
  ok('La biblioteca marca el tema con 🎚️',(await p.textContent('#libBody tr td')).includes('🎚️'));
  await p.click('#stemClear');await p.waitForTimeout(500);
  ok('Borrar stems guardados',await ev(async()=>(await stems.call({type:'keys'})).keys.length)===0);
  ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
  await p.screenshot({path:path.join(__dirname,'captura-stems.png')});
  await b.close();
  const w=Math.max(...results.map(r=>r[1].length));
  for(const r of results)console.log((r[0]==='PASA'?'✅':'❌')+' '+r[1].padEnd(w)+'  '+(r[2]||''));
  console.log(`\n${results.filter(r=>r[0]==='PASA').length}/${results.length} pruebas pasadas`);
})().catch(e=>{console.error('FALLO',e);for(const r of results)console.log(r.join(' | '));process.exit(1)});
