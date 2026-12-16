const {chromium}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: python3 servidor.py 8765 (en dj/) · python3 pruebas/generar-archivos.py · node pruebas/prueba-plugins.js
// Plugins WAM 2.0: carga del plugin de ejemplo, sonido, interfaz, control «Parámetro», URL y limpieza.
const BASE=process.env.BASE||'http://localhost:8765/';
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 const p=await b.newPage({viewport:{width:1400,height:1200}});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.goto(BASE);await p.click('#wClose');
 const [i,inSel]=await ev(()=>[fxLib.findIndex(f=>f.type==='wam'),[...decks[0].ui.fxSel.options].some(o=>/Eco de cinta/.test(o.textContent))]);
 ok('El plugin WAM de ejemplo aparece en la lista de FX',i>=0&&inSel,String(i));
 const ld=await ev(async i=>{resume();const A=decks[0];A.ui.fxSel.value=i;A.ui.fxSel.dispatchEvent(new Event('change'));
   for(let k=0;k<100&&!(A.fx.wam&&A.fx.wam.inst);k++)await new Promise(r=>setTimeout(r,50));const w=A.fx.wam;
   return{loaded:!!(w&&w.inst),name:w&&w.inst&&w.inst.name,btn:!A.el.querySelector('.fxGui').hidden&&!A.el.querySelector('.fxGui').disabled}},i);
 ok('Se carga en el deck A (SDK WAM 2.0) y aparece «🎛️ Plugin»',ld.loaded&&ld.name==='Eco de cinta'&&ld.btn,JSON.stringify(ld));
 // sonido: un golpe de 50 ms y ver que vuelve como eco a los 0,375 s
 const snd=await ev(async()=>{const fx=decks[0].fx,an=ctx.createAnalyser();an.fftSize=1024;const z=ctx.createGain();z.gain.value=0;fx.output.connect(an);an.connect(z);z.connect(ctx.destination);
   const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=440;o.connect(g);g.connect(fx.input);const t=ctx.currentTime+.05;g.gain.setValueAtTime(0,0);g.gain.setValueAtTime(.8,t);g.gain.setValueAtTime(0,t+.05);o.start();
   const buf=new Float32Array(1024),lvl=()=>{an.getFloatTimeDomainData(buf);return Math.max(...buf.map(Math.abs))};
   const at=ms=>new Promise(r=>setTimeout(()=>r(lvl()),ms));const quiet=await at(300),echo=await at(150);o.stop();fx.output.disconnect(an);return{quiet,echo}});
 ok('Suena: el golpe vuelve como eco ≈0,375 s después',snd.quiet<.05&&snd.echo>.08,`silencio ${snd.quiet.toFixed(3)} · eco ${snd.echo.toFixed(3)}`);
 // interfaz del plugin
 await p.click('[data-d="A"] .fxGui');await p.waitForSelector('#wamWin input[data-param]');
 const gui=await ev(async()=>{const w=document.querySelector('#wamWin'),r=w.querySelector('input[data-param="tiempo"]');r.value=.5;r.dispatchEvent(new Event('input'));
   const v=await decks[0].fx.wam.node.getParameterValues(false);return{n:w.querySelectorAll('input[data-param]').length,title:w.querySelector('.wamTitle').textContent,t:v.tiempo.value}});
 ok('La interfaz del plugin se abre y sus controles funcionan',gui.n===4&&/Eco de cinta/.test(gui.title)&&Math.abs(gui.t-.5)<.01,JSON.stringify(gui));
 const par=await ev(async()=>{const A=decks[0],s=A.el.querySelector('.fxPar');s.value=20;s.dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,50));return(await A.fx.wam.node.getParameterValues(false)).mezcla.value});
 ok('El control «Parámetro» del deck mueve el primer parámetro del plugin',Math.abs(par-.2)<.01,String(par));
 // al cambiar de efecto se libera el plugin y se cierra su ventana
 const fr=await ev(async()=>{const A=decks[0],w=A.fx.wam;A.setFx(0);return{dead:w.dead,win:document.querySelector('#wamWin').hidden,btn:A.el.querySelector('.fxGui').hidden}});
 ok('Al cambiar de efecto se libera el plugin y se cierra su ventana',fr.dead&&fr.win&&fr.btn,JSON.stringify(fr));
 // añadir por URL (como uno publicado en la web) y que se recuerde
 await p.fill('#fxUrl',BASE+'plugins/eco-cinta/index.js?copia=1');await p.click('#fxUrlBtn');
 await p.waitForFunction(()=>fxLib.some(f=>f.type==='wam'&&/copia=1/.test(f.url)),null,{timeout:10000});
 const url=await ev(()=>({saved:JSON.parse(localStorage.getItem('fusiondj.wams')||'[]').length,pill:document.querySelector('#fxPacks').textContent.includes('WAM: Eco de cinta')}));
 ok('Plugin añadido por URL: queda en la lista y se recuerda',url.saved===1&&url.pill,JSON.stringify(url));
 await p.reload();await p.click('#wClose').catch(()=>{});
 await p.waitForFunction(()=>fxLib.some(f=>f.type==='wam'&&/copia=1/.test(f.url)),null,{timeout:10000}).catch(()=>{});
 ok('Tras recargar, el plugin añadido sigue disponible',await ev(()=>fxLib.filter(f=>f.type==='wam').length===2));
 const bad=await ev(async()=>{try{await addWam('fx-packs/ejemplo.json',true);return'sin error'}catch(e){return e.message}});
 ok('Una URL que no es un plugin da un error claro',/WAM|module|MIME|import/i.test(bad),bad);
 ok('Sin errores en la consola',errs.filter(e=>!/ejemplo\.json|MIME type of "application\/json"/.test(e)).length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(64)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
