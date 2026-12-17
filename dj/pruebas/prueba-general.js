const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 -m http.server 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-general.js
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const page=await b.newPage({viewport:{width:1400,height:1500},acceptDownloads:true});
 const errs=[];page.on('pageerror',e=>errs.push('PAGEERROR '+e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const p=page;const ev=(f,a)=>p.evaluate(f,a);const wait=ms=>p.waitForTimeout(ms);
 await p.goto('http://localhost:8765/');
 // 1 bienvenida
 ok('Guía de bienvenida al primer uso',await p.isVisible('#welcome'));
 await p.click('#wClose');ok('Se cierra la guía',!(await p.isVisible('#welcome')));
 // 2 biblioteca + análisis en worker con medición de fluidez
 await ev(()=>{window.lt=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>lt.push(e.duration))).observe({type:'longtask'})});
 await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Prueba - C mayor 128.wav','Prueba - E menor 126.wav','Prueba - F mayor 95.wav','Video - Club 128.webm'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 const gap=await ev(()=>Math.max(0,...lt));
 ok('Interfaz fluida mientras analiza (worker)',gap<100,`tarea más larga del hilo principal: ${gap.toFixed(0)} ms`);
 const lib=await ev(()=>library.map(t=>({t:t.title,bpm:t.bpm,key:t.key,v:t.isVideo,src:t.src})));
 const exp={'A menor 124':[124,'8A'],'C mayor 128':[128,'8B'],'E menor 126':[126,'9A'],'F mayor 95':[95,'7B']};
 const good=lib.filter(x=>exp[x.t]&&exp[x.t][0]===x.bpm&&exp[x.t][1]===x.key).length;
 ok('BPM y tono correctos (4 temas)',good===4,JSON.stringify(lib.map(x=>x.t+':'+x.bpm+':'+x.key)));
 const vid=lib.find(x=>x.v);ok('Vídeo añadido y analizado',!!vid&&vid.bpm>0,vid&&`${vid.t} ${vid.bpm} BPM ${vid.key}`);
 // 3 listas de los 3 programas
 await p.setInputFiles('#importXml',[T+'rekordbox.xml',T+'House%%Deep.crate',T+'Warmup.m3u']);await wait(500);
 const pls=await ev(()=>Object.fromEntries(Object.entries(playlists).map(([k,v])=>[k,v.size])));
 ok('Importa playlist rekordbox, crate Serato y lista m3u',Object.keys(pls).length===3,JSON.stringify(pls));
 await p.selectOption('#plSel','Serato: House / Deep');await wait(200);
 const rows=await p.$$eval('#libBody tr',r=>r.map(x=>x.children[0].textContent));
 ok('Filtra la biblioteca por crate',rows.length===2,rows.join(', '));
 await p.selectOption('#plSel','');await wait(200);
 // 4 decks: cargar B mientras A suena
 const idx=t=>ev(t=>library.findIndex(x=>x.title===t),t);
 await ev(async()=>{await decks[0].load(library.find(x=>x.title==='A menor 124'))});
 await p.click('[data-ctl="A.play"]');await wait(600);
 const posA1=await ev(()=>decks[0].position);
 await ev(async()=>{await decks[1].load(library.find(x=>x.title==='C mayor 128'))});
 await wait(300);const posA2=await ev(()=>decks[0].position);const stillA=await ev(()=>decks[0].playing);
 ok('Cargar en B no corta ni frena el deck A',stillA&&posA2>posA1,`A ${posA1.toFixed(2)}s → ${posA2.toFixed(2)}s`);
 // 5 protección
 const r1=await ev(async()=>decks[0].load(library.find(x=>x.title==='E menor 126')));
 const tA=await ev(()=>decks[0].track.title);
 ok('Protección: bloquea cargar sobre un deck que suena',r1===false&&tA==='A menor 124'&&await ev(()=>decks[0].playing),await p.textContent('#toast'));
 const r2=await ev(async()=>decks[0].load(library.find(x=>x.title==='E menor 126')));
 ok('Protección: segundo «Cargar» en 3 s sí reemplaza',r2===true&&await ev(()=>decks[0].track.title)==='E menor 126');
 await ev(async()=>{await decks[0].load(library.find(x=>x.title==='A menor 124'),true)});
 // 6 sync / loops / hot cues guardadas
 await p.click('[data-ctl="A.play"]');await p.click('[data-ctl="B.play"]');await wait(300);
 await p.click('[data-ctl="B.sync"]');ok('SYNC iguala BPM',Math.abs(await ev(()=>decks[1].effBpm()-decks[0].effBpm()))<.05);
 await p.click('[data-ctl="A.pad2"]');await wait(700); // pad 2 en modo HOT CUE
 const saved=await ev(()=>JSON.parse(localStorage.getItem('fusiondj.cues'))[library.find(x=>x.title==='A menor 124').uid][1]);
 ok('Hot cue se guarda por canción (sobrevive a recargar)',saved!=null,`cue 2 = ${saved&&saved.toFixed(2)}s`);
 await p.click('[data-ctl="A.loop2"]');await wait(1500);
 const lp=await ev(()=>{const d=decks[0];return[d.loop.start,d.loop.end,d.position]});
 ok('Loop de 2 beats se mantiene dentro',lp[2]>=lp[0]-.01&&lp[2]<=lp[1]+.01,lp.map(x=>x.toFixed(2)).join(' / '));
 await p.click('[data-ctl="A.loop2"]');
 // 7 todos los efectos
 const fxRes=await ev(async()=>{const d=decks[0],out=[];const a=new Float32Array(2048);const an=ctx.createAnalyser();an.fftSize=2048;d.wet.connect(an);
   d.fxOn=true;d.fxAmt=1;d.applyFxMix();
   for(let i=0;i<fxLib.length;i++){d.setFx(i);await new Promise(r=>setTimeout(r,450));an.getFloatTimeDomainData(a);let m=0;for(const v of a)m=Math.max(m,Math.abs(v));out.push([fxLib[i].name,+m.toFixed(3)])}
   d.fxOn=false;d.applyFxMix();d.wet.disconnect(an);return out});
 const silent=fxRes.filter(x=>!(x[1]>0.001));
 ok(`Los ${fxRes.length} efectos producen sonido`,silent.length===0,silent.length?'mudos: '+silent.map(x=>x[0]).join(', '):fxRes.map(x=>x[0]).join(', '));
 // 8 efectos de deck
 await p.click('[data-ctl="A.brake"]');const afterBrake=await ev(()=>decks[0].playing);await wait(2700);
 ok('BRAKE frena y para el deck',!afterBrake&&await ev(()=>!decks[0].tfxSrc));
 const pb=await ev(()=>decks[0].position);await p.click('[data-ctl="A.spin"]');await wait(1500);
 ok('BACKSPIN retrocede y para',await ev(()=>decks[0].position)<pb&&!(await ev(()=>decks[0].playing)),`${pb.toFixed(2)} → ${(await ev(()=>decks[0].position)).toFixed(2)}`);
 await p.click('[data-ctl="A.play"]');await wait(400);
 // roll con slip: al soltar, sigue donde habría estado
 const s0=await ev(()=>({p:decks[0].position,t:ctx.currentTime}));
 await p.dispatchEvent('[data-ctl="A.roll4"]','press');await wait(1000);
 const inRoll=await ev(()=>!!decks[0].loop&&decks[0].loop.roll);
 await p.dispatchEvent('[data-ctl="A.roll4"]','release');await wait(50);
 const s1=await ev(()=>({p:decks[0].position,t:ctx.currentTime}));
 const expP=s0.p+(s1.t-s0.t)*1;
 ok('ROLL ¼ repite y al soltar vuelve a su sitio (slip)',inRoll&&Math.abs(s1.p-expP)<.12,`esperado ${expP.toFixed(2)}s, real ${s1.p.toFixed(2)}s`);
 const c0=await ev(()=>({p:decks[0].position,t:ctx.currentTime}));
 await p.dispatchEvent('[data-ctl="A.censor"]','press');await wait(700);const rev=await ev(()=>!!decks[0].tfxSrc);
 await p.dispatchEvent('[data-ctl="A.censor"]','release');await wait(50);const c1=await ev(()=>({p:decks[0].position,t:ctx.currentTime,pl:decks[0].playing}));
 ok('CENSOR suena al revés y retoma la posición',rev&&c1.pl&&Math.abs(c1.p-(c0.p+(c1.t-c0.t)))<.12);
 await p.click('[data-ctl="A.echoout"]');await wait(1200);
 ok('ECHO OUT para el deck dejando la cola de eco',!(await ev(()=>decks[0].playing)));
 // 9 key lock rápido
 await p.click('[data-ctl="A.play"]');
 await p.fill('.tempoS >> nth=0','100');await p.dispatchEvent('.tempoS >> nth=0','input');await p.click('[data-ctl="A.keylock"]');
 ok('Key lock activo con relación de tono correcta',Math.abs(await ev(()=>decks[0].ratio)-1/1.08)<.001);
 // 10 pre-escucha
 await p.selectOption('#hpMode','split');await p.click('[data-ctl="A.pfl"]');await wait(500);
 ok('Pre-escucha suena en auriculares',await ev(()=>{const a=new Float32Array(512);hpAn.getFloatTimeDomainData(a);return Math.max(...a.map(Math.abs))})>0.01);
 // 11 MIDI simulado: learn, momentáneo y LEDs
 const midiRes=await ev(async()=>{const sent=[];midi={inputs:new Map(),outputs:new Map([['o',{name:'Controlador X',send:m=>sent.push(m.join(','))}]])};ledCache={};
   const inp={name:'Controlador X'};const learnOn=(ctl,msg)=>{learning=true;learnTarget=document.querySelector(`[data-ctl="${ctl}"]`);onMidi({data:msg},inp);learning=false};
   learnOn('A.play',[0x90,11,127]);learnOn('A.roll4',[0x90,12,127]);learnOn('B.vol',[0xB0,7,100]);
   onMidi({data:[0xB0,7,0]},inp);const vol=document.querySelectorAll('.k-vol')[1].value;
   await new Promise(r=>setTimeout(r,200));const ledPlaying=sent.slice();
   onMidi({data:[0x90,12,127]},inp);await new Promise(r=>setTimeout(r,300));const rolling=!!decks[0].slip;
   onMidi({data:[0x80,12,0]},inp);const released=!decks[0].slip;
   onMidi({data:[0x90,11,127]},inp);onMidi({data:[0x90,11,0]},inp);await new Promise(r=>setTimeout(r,200));
   return{vol,ledPlaying,rolling,released,sent,playing:decks[0].playing}});
 ok('MIDI: fader por CC',midiRes.vol==='0');
 ok('MIDI: botón momentáneo (ROLL mientras se pulsa)',midiRes.rolling&&midiRes.released);
 ok('MIDI: luces LED (play encendido → apagado)',midiRes.sent.includes('144,11,127')&&midiRes.sent.includes('144,11,0'),midiRes.sent.join(' | '));
 // 12 vídeo
 await p.fill('.k-vol >> nth=1','80');await p.dispatchEvent('.k-vol >> nth=1','input');
 await ev(async()=>{await decks[1].load(library.find(x=>x.isVideo),true)});
 await p.click('[data-ctl="B.play"]');
 await p.fill('#xf','100');await p.dispatchEvent('#xf','input');await wait(2000);
 const vs=await ev(()=>({vt:decks[1].video.currentTime,pos:decks[1].position,rs:decks[1].video.readyState,paused:decks[1].video.paused}));
 ok('Vídeo sigue al deck (sincronía < 0,3 s)',vs.rs>=2&&!vs.paused&&Math.abs(vs.vt-vs.pos)<.3,`vídeo ${vs.vt.toFixed(2)}s / audio ${vs.pos.toFixed(2)}s`);
 const lit=c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=400)if(d[i]+d[i+1]+d[i+2]>60)n++;return n};
 ok('Mezclador de vídeo dibuja imagen',await ev(lit=>{return eval(lit)(document.querySelector('#vmix'))},lit.toString())>50);
 const [popup]=await Promise.all([p.waitForEvent('popup'),p.click('#projBtn')]);await wait(800);
 ok('Ventana de proyector recibe la imagen',await popup.evaluate(lit=>eval(lit)(document.querySelector('canvas')),lit.toString())>50);
 await popup.screenshot({path:path.join(__dirname,'proyector.png')});
 await p.selectOption('#vMode','A');await p.selectOption('#vVis','ring');await wait(400);
 ok('Visuales cuando el deck no tiene vídeo',await ev(lit=>eval(lit)(document.querySelector('#vmix')),lit.toString())>20);
 await p.selectOption('#vMode','xf');
 // 13 grabación
 await p.click('#recBtn');await wait(1500);
 const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#recBtn')]);
 ok('Grabar mezcla descarga un archivo',!!dl,dl&&dl.suggestedFilename());
 // 14 historial
 const [dh]=await Promise.all([p.waitForEvent('download'),p.click('#histBtn')]);
 ok('Exportar historial (setlist)',!!dh,dh&&dh.suggestedFilename());
 // 15 modo sencillo
 await p.check('#simpleMode');ok('Modo sencillo oculta controles avanzados',!(await p.isVisible('[data-ctl="A.keylock"]'))&&await p.isVisible('[data-ctl="A.play"]'));
 await p.uncheck('#simpleMode');
 await p.evaluate(()=>window.scrollTo(0,0));
 await p.screenshot({path:path.join(__dirname,'captura-general.png'),fullPage:true});
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 // 16 Safari simulado
 const p2=await b.newPage();const errs2=[];p2.on('pageerror',e=>errs2.push(e.message));p2.on('console',m=>{if(m.type()==='error')errs2.push(m.text())});
 await p2.addInitScript(()=>{delete Navigator.prototype.requestMIDIAccess;delete AudioContext.prototype.setSinkId;delete HTMLMediaElement.prototype.setSinkId;
   Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15'})});
 await p2.goto('http://localhost:8765/');await p2.click('#wClose');
 await p2.click('#midiBtn');await p2.waitForTimeout(300);
 await p2.setInputFiles('#addFiles',[T+'Prueba - A menor 124.wav']);
 await p2.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:60000});
 await p2.evaluate(async()=>{await decks[0].load(library[0])});await p2.click('[data-ctl="A.play"]');await p2.selectOption('#hpMode','device');await p2.waitForTimeout(500);
 const sc=await p2.evaluate(()=>({name:document.querySelector('#browserName').textContent,tip:document.querySelector('#compatTip').textContent,mode:hpRouting.mode,playing:decks[0].playing,toast:document.querySelector('#toast').textContent}));
 ok('Safari simulado: funciona sin MIDI ni salidas, con aviso',sc.playing&&sc.mode==='off'&&/Safari/.test(sc.tip)&&errs2.length===0,`${sc.name} · aviso: "${sc.tip.slice(0,80)}…" · ${errs2.join('|')}`);
 await b.close();
 const w=Math.max(...results.map(r=>r[1].length));
 for(const r of results)console.log((r[0]==='PASA'?'✅':'❌')+' '+r[1].padEnd(w)+'  '+(r[2]||''));
 console.log(`\n${results.filter(r=>r[0]==='PASA').length}/${results.length} pruebas pasadas`);
})().catch(e=>{console.error('TEST CRASH',e);for(const r of results)console.log(r.join(' | '));process.exit(1)});
