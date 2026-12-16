const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-cues.js
// Importa hot cues, memory cue y beatgrid de Serato (MP3), rekordbox (XML) y VirtualDJ (database.xml).
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const near=(a,b,e=.01)=>a!=null&&Math.abs(a-b)<e;
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(BASE);await p.click('#wClose');await ev(()=>localStorage.removeItem('fusiondj.cues'));
 await p.setInputFiles('#addFiles',['Serato - A menor 124.mp3','Prueba - F mayor 95.wav','Prueba - E menor 126.wav'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});

 // 1) Serato: GEOB «Markers2» y «BeatGrid» dentro del MP3
 const se=await ev(async()=>{const t=library.find(x=>x.artist==='Serato');const A=decks[0];await A.load(t);
   return{bpm:t.bpm,cues:A.cues.slice(),grid:A.grid,bpmDeck:A.bpm,title:A.ui.hc[0].title,color:A.ui.hc[0].style.borderColor}});
 ok('Serato: lee los hot cues del MP3 (A = 2,0 s «Verso», C = 6,5 s)',near(se.cues[0],2)&&se.cues[1]==null&&near(se.cues[2],6.5)&&/Verso/.test(se.title),JSON.stringify(se.cues)+' · '+se.title);
 ok('Serato: color del hot cue',/204, 0, 0/.test(se.color),se.color);
 ok('Serato: beatgrid (primer beat 0,05 s, 124 BPM)',near(se.grid,.05,.002)&&se.bpmDeck===124,`grid ${se.grid?.toFixed(3)} s · ${se.bpmDeck} BPM`);
 const jump=await ev(async()=>{const A=decks[0];A.hotcue(2,false);await new Promise(r=>setTimeout(r,60));const pos=A.position;A.pause();return pos});
 ok('Pulsar el hot cue C salta a 6,5 s',near(jump,6.5,.15),jump.toFixed(2)+' s');

 // 2) rekordbox: POSITION_MARK (hot cues + memory cue) y TEMPO; los cues propios mandan
 const rb=await ev(async()=>{const t=library.find(x=>x.title==='F mayor 95');const B=decks[1];await B.load(t);
   B.cues[0]=20;B.updateCueUI();return true});
 await p.setInputFiles('#importXml',T+'rekordbox-cues.xml');await p.waitForTimeout(400);
 const rb2=await ev(()=>{const B=decks[1];const kept=B.cues.slice();const grid=B.grid;
   B.cues.fill(null);B.applyImported(true);return{kept,grid,cues:B.cues.slice(),cuePoint:B.cuePoint,title:B.ui.hc[1].title,mark:[...document.querySelectorAll('#libBody tr')].filter(r=>r.textContent.includes('📍')).length}});
 ok('rekordbox: respeta los cues que ya pusiste en FusiónDJ',near(rb2.kept[0],20)&&rb2.kept[1]==null,JSON.stringify(rb2.kept));
 ok('rekordbox: beatgrid (primer beat 0,123 s)',near(rb2.grid,.123,.002),rb2.grid.toFixed(3)+' s');
 ok('rekordbox: hot cues A/B y nombre «Break»',near(rb2.cues[0],4)&&near(rb2.cues[1],8.5)&&/Break/.test(rb2.title),JSON.stringify(rb2.cues)+' · '+rb2.title);
 ok('rekordbox: memory cue → botón CUE (1,25 s)',near(rb2.cuePoint,1.25),String(rb2.cuePoint));

 // 3) VirtualDJ: <Poi Type="cue"> y <Poi Type="beatgrid">
 await p.setInputFiles('#importXml',T+'database.xml');await p.waitForTimeout(400);
 const vd=await ev(async()=>{const t=library.find(x=>x.title==='E menor 126');const A=decks[0];await A.load(t);return{cues:A.cues.slice(),grid:A.grid,title:A.ui.hc[0].title}});
 ok('VirtualDJ: hot cues 1 y 3 («Intro» 3,3 s · 12 s)',near(vd.cues[0],3.3)&&vd.cues[1]==null&&near(vd.cues[2],12)&&/Intro/.test(vd.title),JSON.stringify(vd.cues));
 ok('VirtualDJ: beatgrid (primer beat 0,2 s)',near(vd.grid,.2,.002),vd.grid.toFixed(3)+' s');

 const marks=await ev(()=>[...document.querySelectorAll('#libBody tr')].filter(r=>r.textContent.includes('📍')).length);
 ok('La biblioteca marca con 📍 los temas con datos importados',marks===3,marks+' temas');
 // 4) persisten tras recargar
 await p.waitForTimeout(700);await p.reload();
 const per=await ev(()=>{const s=JSON.parse(localStorage.getItem('fusiondj.cues')||'{}');return Object.values(s).filter(a=>a.some(x=>x!=null)).length});
 ok('Los cues importados se guardan',per>=3,per+' temas con cues guardados');
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(64)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
