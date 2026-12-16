const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-cues.js
// Importa hot cues, loops guardados, memory cue y beatgrid de Serato (MP3, FLAC y M4A), rekordbox (XML) y VirtualDJ (database.xml).
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const near=(a,b,e=.01)=>a!=null&&Math.abs(a-b)<e;
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(BASE);await p.click('#wClose');await ev(()=>localStorage.removeItem('fusiondj.cues'));
 await p.setInputFiles('#addFiles',['Serato - A menor 124.mp3','Prueba - F mayor 95.wav','Prueba - E menor 126.wav','Serato - C mayor 128.flac','Serato - F mayor 95.m4a'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});

 // 1) Serato: GEOB «Markers2» y «BeatGrid» dentro del MP3
 const se=await ev(async()=>{const t=library.find(x=>x.artist==='Serato');const A=decks[0];await A.load(t);
   return{bpm:t.bpm,cues:A.cues.slice(),grid:A.grid,bpmDeck:A.bpm,title:A.ui.hc[0].title,color:A.ui.hc[0].style.borderColor}});
 ok('Serato: lee los hot cues del MP3 (A = 2,0 s «Verso», C = 6,5 s)',near(se.cues[0],2)&&se.cues[1]==null&&near(se.cues[2],6.5)&&/Verso/.test(se.title),JSON.stringify(se.cues)+' · '+se.title);
 ok('Serato: color del hot cue',/204, 0, 0/.test(se.color),se.color);
 ok('Serato: beatgrid (primer beat 0,05 s, 124 BPM)',near(se.grid,.05,.002)&&se.bpmDeck===124,`grid ${se.grid?.toFixed(3)} s · ${se.bpmDeck} BPM`);
 const jump=await ev(async()=>{const A=decks[0];A.hotcue(2,false);await new Promise(r=>setTimeout(r,60));const pos=A.position;A.pause();return pos});
 ok('Pulsar el hot cue C salta a 6,5 s',near(jump,6.5,.15),jump.toFixed(2)+' s');
 const sl=await ev(async()=>{const A=decks[0],b=A.ui.slb.querySelector('.sl');const vis=!A.ui.sl.hidden;b.click();
   await new Promise(r=>setTimeout(r,2600));const pos=A.position,loop=A.loop&&[A.loop.start,A.loop.end],on=b.classList.contains('on'),led=ledState('A.sloop1');
   b.click();const off=!A.loop&&!b.classList.contains('on');A.pause();return{vis,txt:b.textContent,pos,loop,on,led,off}});
 ok('Serato: loop guardado «Bucle 4» (8,0–9,935 s) en el MP3',sl.vis&&/Bucle 4/.test(sl.txt)&&sl.loop&&near(sl.loop[0],8)&&near(sl.loop[1],9.935),JSON.stringify(sl.loop)+' · '+sl.txt);
 ok('Loop guardado: salta, se queda dentro y se suelta con otro clic',sl.pos>=7.99&&sl.pos<=9.94&&sl.on&&sl.led===true&&sl.off,`pos ${sl.pos.toFixed(2)} s · LED ${sl.led}`);
 const fl=await ev(async()=>{const t=library.find(x=>x.artist==='Serato FLAC');if(!t)return{lib:library.map(x=>x.title+'/'+x.artist)};const A=decks[0];await A.load(t);
   return{title:t.title,cues:A.cues.slice(),grid:A.grid,bpm:A.bpm,loops:t.loopsImp,name:A.ui.hc[1].title}});
 ok('FLAC: título, artista y hot cue B «Entrada» (3 s) de Serato',fl&&fl.title==='C mayor 128'&&fl.cues[0]==null&&near(fl.cues[1],3)&&/Entrada/.test(fl.name),fl&&JSON.stringify(fl.cues));
 ok('FLAC: beatgrid (0,07 s · 128 BPM) y loop «Groove» 10–11,875 s',fl&&near(fl.grid,.07,.002)&&fl.bpm===128&&fl.loops&&near(fl.loops[0].start,10)&&near(fl.loops[0].end,11.875)&&fl.loops[0].name==='Groove',fl&&`grid ${fl.grid?.toFixed(3)} · ${JSON.stringify(fl.loops)}`);
 const m4=await ev(async()=>{const t=library.find(x=>x.artist==='Serato M4A');const A=decks[0];await A.load(t);
   return{title:t.title,cues:A.cues.slice(),grid:A.grid,bpm:A.bpm,loops:t.loopsImp,color:A.ui.slb.querySelector('.sl')?.style.borderColor}});
 ok('M4A: título, hot cue A «Golpe» (5 s) y beatgrid (0,11 s · 95 BPM)',m4&&m4.title==='F mayor 95'&&near(m4.cues[0],5)&&near(m4.grid,.11,.002)&&m4.bpm===95,m4&&JSON.stringify(m4.cues)+` grid ${m4.grid?.toFixed(3)}`);
 ok('M4A: loop «Coro» 15–17,526 s con su color',m4&&m4.loops&&near(m4.loops[0].start,15)&&near(m4.loops[0].end,17.526)&&/136, 0, 204/.test(m4.color),m4&&JSON.stringify(m4.loops)+' '+m4.color);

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
 const rl=await ev(async()=>{const B=decks[1],L=importedLoops(B.track);B.applyImported(true);const btn=[...B.ui.slb.querySelectorAll('.sl')].map(b=>b.textContent);
   B.hotcue(2,false);await new Promise(r=>setTimeout(r,80));const hl=B.loop&&[B.loop.start,B.loop.end],pos=B.position;B.clearLoop();B.pause();return{L,btn,hl,pos}});
 ok('rekordbox: hot loop «Vocal» y memory loop «Outro»',rl.L&&rl.L.length===2&&near(rl.L[0].end,14.526)&&near(rl.L[1].start,40)&&rl.btn.join()==='Vocal,Outro',JSON.stringify(rl.btn));
 ok('rekordbox: el hot cue C (hot loop) salta a 12 s y activa el loop',rl.hl&&near(rl.hl[0],12)&&near(rl.hl[1],14.526)&&near(rl.pos,12,.15),JSON.stringify(rl.hl)+' pos '+rl.pos.toFixed(2));

 // 3) VirtualDJ: <Poi Type="cue"> y <Poi Type="beatgrid">
 await p.setInputFiles('#importXml',T+'database.xml');await p.waitForTimeout(400);
 const vd=await ev(async()=>{const t=library.find(x=>x.title==='E menor 126');const A=decks[0];await A.load(t);return{cues:A.cues.slice(),grid:A.grid,title:A.ui.hc[0].title}});
 ok('VirtualDJ: hot cues 1 y 3 («Intro» 3,3 s · 12 s)',near(vd.cues[0],3.3)&&vd.cues[1]==null&&near(vd.cues[2],12)&&/Intro/.test(vd.title),JSON.stringify(vd.cues));
 ok('VirtualDJ: beatgrid (primer beat 0,2 s)',near(vd.grid,.2,.002),vd.grid.toFixed(3)+' s');
 const vl=await ev(()=>importedLoops(decks[0].track));
 ok('VirtualDJ: loop guardado «Bucle» 20–21,905 s',vl&&vl.length===1&&near(vl[0].start,20)&&near(vl[0].end,21.905)&&vl[0].name==='Bucle',JSON.stringify(vl));

 const marks=await ev(()=>[...document.querySelectorAll('#libBody tr')].filter(r=>r.textContent.includes('📍')).length);
 ok('La biblioteca marca con 📍 los temas con datos importados',marks===5,marks+' temas');
 // 4) persisten tras recargar
 await p.waitForTimeout(700);await p.reload();
 const per=await ev(()=>{const s=JSON.parse(localStorage.getItem('fusiondj.cues')||'{}');return Object.values(s).filter(a=>a.some(x=>x!=null)).length});
 ok('Los cues importados se guardan',per>=3,per+' temas con cues guardados');
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(64)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
