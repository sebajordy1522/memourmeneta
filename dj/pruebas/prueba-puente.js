// Prueba el puente VST3 (JUCE) de punta a punta: primero como cliente directo y luego desde FusiónDJ en el navegador.
// Necesita además el servidor de FusiónDJ: python3 servidor.py 8765 (en dj/).
// Uso: compilar el puente con -DFUSION_PLUGIN_PRUEBA=ON (ver puente-vst/LEEME) y luego:
//   PUENTE="/ruta/FusionDJ Puente VST" PLUGINS=/ruta/a/la/carpeta/VST3 xvfb-run -a node pruebas/prueba-puente.js
const {spawn}=require('child_process');const {chromium}=require('playwright');const BASE=process.env.BASE||'http://localhost:8765/';const net=require('net');
const PUENTE=process.env.PUENTE,PLUGINS=process.env.PLUGINS,PORT=+(process.env.PUERTO||47811);
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function client(){return new Promise((res,rej)=>{const ws=new WebSocket(`ws://127.0.0.1:${PORT}`);ws.binaryType='arraybuffer';const q=[],waiters=[];
  ws.onmessage=e=>{const m=typeof e.data==='string'?JSON.parse(e.data):e.data;const w=waiters.findIndex(x=>x.f(m));if(w>=0){const[x]=waiters.splice(w,1);x.r(m)}else q.push(m)};
  ws.next=(f=()=>true,ms=60000)=>new Promise((r,j)=>{const i=q.findIndex(f);if(i>=0)return r(q.splice(i,1)[0]);const x={f,r};waiters.push(x);setTimeout(()=>{const k=waiters.indexOf(x);if(k>=0){waiters.splice(k,1);j(new Error('tiempo agotado'))}},ms)});
  ws.cmd=(o,type)=>{ws.send(JSON.stringify(o));return type?ws.next(m=>m.type===type||m.type==='error'):null};
  ws.onopen=()=>res(ws);ws.onerror=()=>rej(new Error('no conecta'))})}
const packet=(slot,L,R)=>{const n=L.length,b=new ArrayBuffer(8+n*8),h=new Uint32Array(b,0,2);h[0]=slot;h[1]=n;new Float32Array(b,8,n).set(L);new Float32Array(b,8+n*4,n).set(R);return b};
const unpack=b=>{const n=new Uint32Array(b,0,2)[1];return{slot:new Uint32Array(b,0,2)[0],L:new Float32Array(b,8,n),R:new Float32Array(b,8+n*4,n)}};
(async()=>{
 const p=spawn(PUENTE,['--puerto',String(PORT),'--carpeta',PLUGINS],{stdio:['ignore','pipe','pipe']});let out='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>out+=d);
 for(let i=0;i<100&&!/FUSION_PUENTE_LISTO/.test(out);i++)await sleep(100);
 ok('El puente arranca y escucha en 127.0.0.1',/FUSION_PUENTE_LISTO/.test(out),out.split('\n').filter(l=>/LISTO/.test(l)).join(''));
 const ws=await client();
 const h=await ws.cmd({cmd:'hello',req:1},'hello');
 ok('Saludo: nombre, versión y formatos',h.name==='FusionDJ Puente VST'&&h.version===2&&/VST3/.test(h.formats)&&h.req===1,JSON.stringify(h));
 const t0=Date.now();ws.send(JSON.stringify({cmd:'scan'}));let prog=0,list;
 for(;;){const m=await ws.next(m=>m.type==='scan'||m.type==='plugins',120000);if(m.type==='scan')prog++;else{list=m.plugins;break}}
 const gp=list.find(x=>x.name==='Fusion Ganancia Prueba');
 ok('Busca plugins (VST3) y encuentra el de prueba',!!gp&&gp.format==='VST3'&&prog>0,`${list.length} plugins · ${prog} avisos de progreso · ${Date.now()-t0} ms`);
 const ld=await ws.cmd({cmd:'load',id:gp.id,sampleRate:48000,block:256,req:2},'loaded');
 ok('Carga el plugin en una ranura con sus parámetros',ld.type==='loaded'&&ld.slot>0&&ld.params.some(x=>x.name==='Ganancia'&&Math.abs(x.value-.5)<1e-6),JSON.stringify({slot:ld.slot,params:ld.params,latency:ld.latency}));
 // audio por una conexión aparte (como hace el worker de FusiónDJ)
 const au=await client();const n=512,L=new Float32Array(n),R=new Float32Array(n);for(let i=0;i<n;i++){L[i]=Math.sin(i/10)*.8;R[i]=Math.cos(i/7)*.6}
 const t1=performance.now();au.send(packet(ld.slot,L,R));const r1=unpack(await au.next());const rt=performance.now()-t1;
 const err=(a,b,g)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i]*g)));
 ok('El audio pasa por el plugin (×0,5) y vuelve',r1.slot===ld.slot&&err(r1.L,L,.5)<1e-6&&err(r1.R,R,.5)<1e-6,`error ${Math.max(err(r1.L,L,.5),err(r1.R,R,.5)).toExponential(1)} · ida y vuelta ${rt.toFixed(2)} ms`);
 ws.cmd({cmd:'param',slot:ld.slot,index:0,value:1});await sleep(100);
 au.send(packet(ld.slot,L,R));const r2=unpack(await au.next());
 const pv=await ws.cmd({cmd:'getParams',slot:ld.slot,req:3},'params');
 ok('Mover su parámetro cambia el sonido (Ganancia = 1)',err(r2.L,L,1)<1e-6&&Math.abs(pv.values[0]-1)<1e-6,JSON.stringify(pv.values));
 // rendimiento: 10 s de audio en bloques de 256 por la misma conexión
 const nb=Math.round(48000*10/256),blk=new Float32Array(256);let lat=[];const t2=performance.now();
 for(let i=0;i<nb;i++){const s=performance.now();au.send(packet(ld.slot,blk,blk));await au.next();lat.push(performance.now()-s)}
 lat.sort((a,b)=>a-b);const tot=performance.now()-t2;
 ok('Rendimiento: 10 s de audio en bloques de 256 muestras',tot<5000&&lat[Math.floor(lat.length*.99)]<10,`total ${tot.toFixed(0)} ms · mediana ${lat[lat.length>>1].toFixed(2)} ms · p99 ${lat[Math.floor(lat.length*.99)].toFixed(2)} ms`);
 // estado completo del plugin (como el proyecto de un DAW): leerlo, cambiar el plugin y devolverlo
 const gs=await ws.cmd({cmd:'getState',slot:ld.slot,req:6},'state');
 ws.cmd({cmd:'param',slot:ld.slot,index:0,value:.25});await sleep(50);
 const ss=await ws.cmd({cmd:'setState',slot:ld.slot,data:gs.data,req:7},'state');
 const pv2=await ws.cmd({cmd:'getParams',slot:ld.slot,req:8},'params');
 ok('Guarda y devuelve el estado del plugin (getState / setState)',gs.data&&Buffer.from(gs.data,'base64').length>8&&ss.ok===true&&Math.abs(pv2.values[0]-1)<1e-6&&pv2.texts&&pv2.texts.length===3,
   `estado ${Buffer.from(gs.data||'','base64').length} bytes · tras setState: ${pv2.values.map(x=>x.toFixed(2)).join(', ')} · textos ${JSON.stringify(pv2.texts)}`);
 ws.cmd({cmd:'param',slot:ld.slot,index:0,value:1});await sleep(50);
 ws.cmd({cmd:'editor',slot:ld.slot,title:'Prueba'});await sleep(800);
 const alive=await ws.cmd({cmd:'hello',req:4},'hello');
 ok('Abre la ventana del plugin sin colgarse',alive.req===4);
 ws.cmd({cmd:'unload',slot:ld.slot});await sleep(300);au.send(packet(ld.slot,L,R));const r3=unpack(await au.next());
 ok('Al liberar la ranura, el audio vuelve sin tocar',err(r3.L,L,1)<1e-9);
 const bad=await ws.cmd({cmd:'load',id:'no-existe',req:5},'loaded');
 ok('Un plugin que no existe da un error claro',bad.type==='error'&&/lista/.test(bad.msg),bad.msg);
 // seguridad: una web cualquiera no puede usar el puente
 const evil=await new Promise(res=>{const s=net.connect(PORT,'127.0.0.1',()=>s.write('GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nOrigin: https://otra-web.com\r\n\r\n'));let d='';s.on('data',x=>d+=x);s.on('close',()=>res(d));setTimeout(()=>{s.destroy();res(d)},2000)});
 ok('Rechaza conexiones de otras webs (Origin)',/^HTTP\/1\.1 403/.test(evil),evil.split('\r\n')[0]);
 const good=await new Promise(res=>{const s=net.connect(PORT,'127.0.0.1',()=>s.write('GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nOrigin: app://fusiondj\r\n\r\n'));let d='';s.on('data',x=>{d+=x;if(/\r\n\r\n/.test(d)){s.destroy();res(d)}});setTimeout(()=>{s.destroy();res(d)},2000)});
 ok('Acepta la app de escritorio (saludo RFC 6455 correcto)',/101 Switching/.test(good)&&/Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/.test(good),good.split('\r\n').find(l=>/Accept/.test(l)));
 ws.close();au.close();
 // ---------- desde FusiónDJ (navegador) ----------
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const pg=await b.newPage();
 const errs=[];pg.on('pageerror',e=>errs.push('PAGEERROR '+e.message));pg.on('console',m=>{if(m.type()==='error'&&!/47800/.test(m.text()))errs.push(m.text())});
 const ev=(f,a)=>pg.evaluate(f,a);await pg.goto(BASE);await pg.click('#wClose');await sleep(800);
 const c1=await ev(async port=>{resume();await FusionVST.connect('ws://127.0.0.1:'+port);const i=fxLib.findIndex(f=>f.type==='vst'&&/Ganancia Prueba/.test(f.name));
   return{i,status:document.querySelector('#vstStatus').textContent,inSel:[...decks[0].ui.fxSel.options].some(o=>/Ganancia Prueba \(VST3\)/.test(o.textContent))}},PORT);
 ok('FusiónDJ se conecta al puente y lista sus plugins',c1.i>=0&&c1.inSel&&/Conectado/.test(c1.status),c1.status);
 const c2=await ev(async i=>{const A=decks[0];A.setFx(i);for(let k=0;k<100&&!(A.fx.vst&&A.fx.vst.slot);k++)await new Promise(r=>setTimeout(r,50));
   return{slot:A.fx.vst.slot,first:A.fx.vst.first&&A.fx.vst.first.name,gui:!A.el.querySelector('.fxGui').hidden&&!A.el.querySelector('.fxGui').disabled}},c1.i);
 ok('Elegido en el FX del deck A: se carga en el puente',c2.slot>0&&c2.first==='Ganancia'&&c2.gui,JSON.stringify(c2));
 // amplitud de un seno de 0,8 a la salida del efecto con distintas mezclas: si seco y procesado están alineados, se suman exactos
 const amp=await ev(async()=>{const fx=decks[0].fx,an=ctx.createAnalyser();an.fftSize=4096;const z=ctx.createGain();z.gain.value=0;fx.output.connect(an);an.connect(z);z.connect(ctx.destination);
   const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=330;g.gain.value=.8;o.connect(g);g.connect(fx.input);o.start();window.__o=o;
   const buf=new Float32Array(4096),pk=async()=>{await new Promise(r=>setTimeout(r,350));an.getFloatTimeDomainData(buf);let m=0;for(const x of buf)m=Math.max(m,Math.abs(x));return m};
   const r={};for(const m of[1,0,.5]){fx.vst.setMix(m);r[m]=await pk()}
   const st=await new Promise(res=>{const n=fx.vst.node;n.port.onmessage=e=>res(e.data);n.port.postMessage({stats:1})});r.under=st.under;r.lat=fx.vst.latency;return r});
 ok('Suena procesado (×0,5) y el seco queda alineado al mezclar',Math.abs(amp[1]-.4)<.01&&Math.abs(amp[0]-.8)<.01&&Math.abs(amp[.5]-.6)<.01,`mezcla 100 %: ${amp[1].toFixed(3)} · 0 %: ${amp[0].toFixed(3)} · 50 %: ${amp[.5].toFixed(3)} (alineado = 0,600)`);
 ok('Sin cortes y con latencia fija',amp.under===0&&amp.lat<.03,`cortes ${amp.under} · latencia ${(amp.lat*1000).toFixed(1)} ms`);
 const par=await ev(async()=>{const A=decks[0],s=A.el.querySelector('.fxPar');s.value=100;s.dispatchEvent(new Event('input'));A.fx.vst.setMix(1);await new Promise(r=>setTimeout(r,400));
   const an=ctx.createAnalyser();an.fftSize=4096;A.fx.output.connect(an);const z=ctx.createGain();z.gain.value=0;an.connect(z);z.connect(ctx.destination);await new Promise(r=>setTimeout(r,300));
   const buf=new Float32Array(4096);an.getFloatTimeDomainData(buf);return Math.max(...buf.map(Math.abs))});
 ok('«Parámetro» del deck mueve el parámetro del VST (Ganancia = 1)',Math.abs(par-.8)<.01,par.toFixed(3));
 const deckMix=await ev(async()=>{const A=decks[0];A.fxOn=true;A.fxAmt=.3;A.applyFxMix();return{mix:A.fx.vst.mix,wet:A.wet.gain.value,dry:A.dry.gain.value}});
 ok('«Mezcla» del deck va al plugin (seco y procesado alineados dentro)',Math.abs(deckMix.mix-.3)<1e-6,JSON.stringify(deckMix));
 await pg.click('[data-d="A"] .fxGui');await sleep(800);
 const h2=await ev(()=>FusionVST.send({cmd:'hello'}));
 ok('«🎛️ Plugin» abre la ventana del VST',h2.loaded===1,`ranuras cargadas: ${h2.loaded}`);
 const fr=await ev(async()=>{decks[0].setFx(0);await new Promise(r=>setTimeout(r,500));return(await FusionVST.send({cmd:'hello'})).loaded});
 ok('Al cambiar de efecto se libera el VST en el puente',fr===0,`ranuras cargadas: ${fr}`);
 // ajustes guardados: al cerrarse se guardó el estado (Ganancia = 1 por «Parámetro») y al volver a cargarlo vuelve
 const sv=await ev(()=>{const a=FusionVST.saved(),k=Object.keys(a).find(k=>/Ganancia/.test(k));return k?{len:a[k].state.length,knobs:a[k].knobs}:null});
 ok('Al quitar el VST se guardan sus ajustes en este equipo',sv&&sv.len>8&&sv.knobs.join()==='0,1,-1,-1',JSON.stringify(sv));
 const re=await ev(async i=>{const A=decks[0],t0=document.querySelectorAll('.toast,#toast').length;A.setFx(i);for(let k=0;k<100&&!(A.fx.vst&&A.fx.vst.slot&&A.fx.vst.timer);k++)await new Promise(r=>setTimeout(r,50));
   const p=await FusionVST.send({cmd:'getParams',slot:A.fx.vst.slot}),el=A.el.querySelector('.vstk'),sels=[...el.querySelectorAll('select')].map(s=>s.value),rs=[...el.querySelectorAll('input')].map(r=>+r.value);
   return{g:p.values[0],hidden:el.hidden,sels,rs,names:[...el.querySelector('select').options].map(o=>o.textContent)}},c1.i);
 ok('Al volver a cargarlo recupera sus ajustes y muestra sus controles',Math.abs(re.g-1)<1e-6&&!re.hidden&&re.sels.join()==='0,1,-1,-1'&&re.rs[0]===1000&&re.rs[1]===500&&re.names.join()==='—,Ganancia,Balance',JSON.stringify(re));
 // MIDI Learn: los controles del plugin tienen data-ctl como el resto; un knob asignado mueve el parámetro elegido
 const ml=await ev(async()=>{const A=decks[0];maps['prueba|cc|0|20']='A.vst.k2';applyCtl('A.vst.k2',.25,'cc',32,'prueba|cc|0|20');delete maps['prueba|cc|0|20'];await new Promise(r=>setTimeout(r,200));
   const p=await FusionVST.send({cmd:'getParams',slot:A.fx.vst.slot});return{bal:p.values[1],learn:!!A.el.querySelector('[data-ctl="A.vst.k2"]')}});
 ok('Un knob MIDI asignado a «Plugin 2» mueve el Balance del VST',Math.abs(ml.bal-.25)<.002&&ml.learn,JSON.stringify(ml));
 // cambios hechos en la ventana del plugin: los controles del deck se ponen al día y se guardan
 const ed=await ev(async()=>{const A=decks[0],v=A.fx.vst,key=Object.keys(FusionVST.saved()).find(k=>/Ganancia/.test(k)),before=FusionVST.saved()[key].state;FusionVST.state.ws.send(JSON.stringify({cmd:'param',slot:v.slot,index:0,value:.3}));await new Promise(r=>setTimeout(r,2600));
   const r=A.el.querySelector('[data-ctl="A.vst.k1"]');return{v:+r.value,title:r.title,changed:FusionVST.saved()[key].state!==before}});
 ok('Lo que cambias en la ventana del plugin se ve en el deck y se guarda',ed.v===300&&/Ganancia: 0[.,]3/.test(ed.title)&&ed.changed,JSON.stringify(ed));
 // elegir otro parámetro para un control se recuerda
 const ch=await ev(async()=>{const A=decks[0],s=A.el.querySelector('.vstk select');s.value='1';s.dispatchEvent(new Event('change'));const k=Object.keys(FusionVST.saved()).find(k=>/Ganancia/.test(k));return FusionVST.saved()[k].knobs});
 ok('El parámetro elegido para cada control se recuerda',ch.join()==='1,1,-1,-1',JSON.stringify(ch));
 await ev(()=>{const A=decks[0],s=A.el.querySelector('.vstk select');s.value='0';s.dispatchEvent(new Event('change'))});
 // puente cerrado en plena sesión: el deck sigue sonando (sin procesar) y avisa
 await ev(async i=>{const A=decks[0];A.setFx(i);for(let k=0;k<100&&!(A.fx.vst&&A.fx.vst.slot);k++)await new Promise(r=>setTimeout(r,50));const fx=A.fx;__o.disconnect();const g=ctx.createGain();g.gain.value=.8;__o.connect(g);g.connect(fx.input);fx.vst.setMix(1)},c1.i);
 p.kill('SIGKILL');await sleep(1500);
 const dead=await ev(async()=>{const fx=decks[0].fx,an=ctx.createAnalyser();an.fftSize=4096;fx.output.connect(an);const z=ctx.createGain();z.gain.value=0;an.connect(z);z.connect(ctx.destination);await new Promise(r=>setTimeout(r,500));
   const buf=new Float32Array(4096);an.getFloatTimeDomainData(buf);return{amp:Math.max(...buf.map(Math.abs)),status:document.querySelector('#vstStatus').textContent}});
 ok('Si se cierra el puente, el deck sigue sonando y avisa',Math.abs(dead.amp-.8)<.02&&/desconectado/.test(dead.status),`${dead.amp.toFixed(3)} · ${dead.status}`);
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await b.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(60)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
