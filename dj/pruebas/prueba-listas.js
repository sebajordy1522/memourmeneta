const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Listas inteligentes de la biblioteca.
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-listas.js
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const ctxB=await b.newContext({viewport:{width:1400,height:1300}});const p=await ctxB.newPage();
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a),wait=ms=>p.waitForTimeout(ms);
 const files=['Prueba - A menor 124.wav','Prueba - C mayor 128.wav','Prueba - E menor 126.wav','Prueba - F mayor 95.wav','Serato - A menor 124.mp3','Serato - C mayor 128.flac'].map(x=>T+x);
 const load=async()=>{await p.setInputFiles('#addFiles',files);await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});await wait(300)};
 // nombre de archivo de cada fila visible (los de Serato tienen el mismo título que los WAV)
 const rows=async()=>{const n=await p.$$eval('#libBody tr',r=>r.length);const f=await ev(()=>filtered().map(t=>t.file.name.replace(/\.\w+$/,'')));return f.length===n?f:['filas '+n+' ≠ '+f.length]};
 const pick=async v=>{await p.selectOption('#plSel',v);await wait(150);return rows()};
 await p.goto(BASE);await p.click('#wClose');await load();
 const opts=await p.$$eval('#plSel optgroup[label="Listas inteligentes"] option',o=>o.map(x=>x.textContent));
 ok('Listas inteligentes ya hechas en el selector',opts.length===4&&/Encaja/.test(opts[0]),opts.join(' · '));
 // referencia: A menor 124 (8A) sonando en el deck A
 await ev(async()=>{resume();const t=library.find(x=>x.title==='A menor 124');await decks[0].load(t);decks[0].play()});await wait(300);
 const enc=await pick('smart:enc');
 ok('«Encaja con lo que suena»: BPM ±6 % y tono compatible, sin el que suena',enc.length===4&&!enc.includes('Prueba - A menor 124')&&!enc.some(x=>/F mayor/.test(x)),enc.join(' · '));
 ok('…ordenada por lo que mejor encaja (misma tonalidad primero)',enc[0]==='Serato - A menor 124',enc[0]);
 const pl=await pick('smart:played');ok('«Tocadas en esta sesión»',pl.length===1&&pl[0]==='Prueba - A menor 124',pl.join(' · '));
 const fr=await pick('smart:fresh');ok('«Sin tocar todavía»',fr.length===5&&!fr.includes('Prueba - A menor 124'),fr.join(' · '));
 const cu=await pick('smart:cues');ok('«Con hot cues o loops importados» (los de Serato)',cu.length===2&&cu.every(x=>/^Serato/.test(x)),cu.join(' · '));
 // al cambiar lo que suena, «Encaja» cambia sola
 await ev(async()=>{decks[0].pause();const t=library.find(x=>x.title==='F mayor 95');await decks[1].load(t);decks[1].play()});await wait(300);
 const enc2=await pick('smart:enc');ok('«Encaja» se actualiza con el deck que suena (F mayor 95 → nada compatible)',enc2.length===0,enc2.join(' · ')||'(vacía)');
 await ev(()=>decks[1].pause());
 // nueva lista: 120-127 BPM, tonos 8A 9A
 await p.selectOption('#plSel','');await p.click('#smartBtn');
 ok('«＋ Inteligente» abre el editor de reglas',await p.isVisible('#smartDlg'));
 await p.fill('#smName','Warm-up menor');await p.fill('#smBpm0','120');await p.fill('#smBpm1','127');await p.fill('#smKeys','8a, 9A');await p.click('#smSave');await wait(200);
 const mine=await rows(),sel=await ev(()=>$('#plSel').selectedOptions[0].textContent);
 ok('Crea la lista y la muestra: solo 120-127 BPM en 8A o 9A',sel==='🧠 Warm-up menor'&&mine.length===3&&mine.every(x=>/A menor 124|E menor 126/.test(x)),`${sel}: ${mine.join(' · ')}`);
 await p.click('#smartBtn');ok('Con la lista elegida, el botón la edita (reglas cargadas)',await ev(()=>$('#smName').value==='Warm-up menor'&&$('#smKeys').value==='8a, 9A'&&!$('#smDel').hidden));
 await p.check('#smUnplayed');await p.click('#smSave');await wait(200);
 const mine2=await rows();ok('Editar: «solo los que no han sonado» quita los ya tocados',mine2.length===2&&!mine2.includes('Prueba - A menor 124'),mine2.join(' · '));
 await p.click('#smartBtn');await p.fill('#smKeys','');await p.uncheck('#smUnplayed');await p.fill('#smText','serato');await p.fill('#smBpm0','');await p.fill('#smBpm1','');await p.click('#smSave');await wait(200);
 const mine3=await rows();ok('Regla de texto (título o artista contiene)',mine3.length===2&&mine3.every(x=>/^Serato/.test(x)),mine3.join(' · '));
 // se guarda: al volver a abrir FusiónDJ sigue ahí
 await p.reload();await load();
 const kept=await p.$$eval('#plSel option',o=>o.map(x=>x.textContent));ok('Las listas inteligentes se guardan para la próxima vez',kept.includes('🧠 Warm-up menor'));
 await p.selectOption('#plSel',{label:'🧠 Warm-up menor'});await wait(150);ok('…y vuelven a rellenarse con la biblioteca',(await rows()).length===2);
 await p.click('#smartBtn');await p.click('#smDel');await wait(150);
 const gone=await p.$$eval('#plSel option',o=>o.map(x=>x.textContent));ok('Borrar una lista inteligente',!gone.includes('🧠 Warm-up menor')&&await ev(()=>$('#plSel').value==='')&&(await rows()).length===6);
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(72)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
