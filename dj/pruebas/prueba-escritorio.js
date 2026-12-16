const {_electron}=require('playwright');
const path=require('path');const T=path.join(__dirname,'archivos')+'/';
// Uso: cd escritorio && npm install · cd .. · xvfb-run -a -s '-screen 0 1920x1080x24' node pruebas/prueba-escritorio.js   (en Linux sin pantalla)
// Abre la app de escritorio (Electron) y comprueba que FusiónDJ funciona dentro: audio, permisos, HID, MIDI, plugins y proyector.
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
(async()=>{
 const dir=path.join(__dirname,'..','escritorio');
 const app=await _electron.launch({executablePath:require(path.join(dir,'node_modules','electron')),args:[dir,'--use-fake-device-for-media-stream','--no-sandbox'],timeout:60000});
 const p=await app.firstWindow();const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.waitForLoadState('load');await p.waitForFunction(()=>typeof decks!=='undefined'&&decks.length===2,null,{timeout:30000});
 const base=await ev(()=>({url:location.href,title:document.title,iso:crossOriginIsolated,sab:typeof SharedArrayBuffer}));
 ok('Abre FusiónDJ en su ventana (app://fusiondj)',base.url.startsWith('app://fusiondj/index.html')&&/FusiónDJ/.test(base.title),base.url+' · '+base.title);
 ok('Aislamiento entre orígenes activo (stems con varios núcleos)',base.iso&&base.sab==='function',JSON.stringify(base));
 const win=await app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows()[0];return{menu:w.isMenuBarVisible(),bounds:w.getBounds()}});
 ok('Ventana de escritorio de 1480×940',win.bounds.width===1480&&win.bounds.height===940,JSON.stringify(win.bounds));
 await p.click('#wClose').catch(()=>{});
 await p.setInputFiles('#addFiles',['Prueba - A menor 124.wav','Serato - C mayor 128.flac'].map(x=>T+x));
 await p.waitForFunction(()=>document.querySelector('#analysisStatus').textContent==='Análisis completo',null,{timeout:120000});
 const an=await ev(async()=>{const t=library[0];await decks[0].load(t);decks[0].play();await new Promise(r=>setTimeout(r,700));const pos=decks[0].position;decks[0].pause();return{bpm:t.bpm,key:t.key,pos,flac:library[1].loopsImp&&library[1].loopsImp[0].name}});
 ok('Analiza, carga y reproduce (124 BPM, 8A)',an.bpm===124&&an.key==='8A'&&an.pos>.5,JSON.stringify(an));
 ok('Lee los datos de Serato del FLAC',an.flac==='Groove',String(an.flac));
 const kl=await ev(async()=>{for(let k=0;k<50&&!pitchReady;k++)await new Promise(r=>setTimeout(r,100));return pitchReady});
 ok('Key lock (AudioWorklet) disponible',kl===true);
 const midi=await ev(async()=>{const st=(await navigator.permissions.query({name:'midi',sysex:true})).state;let acc;try{const m=await navigator.requestMIDIAccess({sysex:true});acc='ok, '+m.inputs.size+' entradas'}catch(e){acc=e.name}return{st,acc}});
 // InvalidStateError = el sistema no tiene MIDI (contenedor Linux sin ALSA); un permiso denegado daría NotAllowedError o SecurityError
 ok('MIDI permitido sin preguntar (con SysEx)',midi.st==='granted'&&!/NotAllowed|Security/.test(midi.acc),JSON.stringify(midi));
 const hid=await ev(async()=>{if(!navigator.hid)return'sin WebHID';const r=await Promise.race([navigator.hid.requestDevice({filters:[{vendorId:0x17cc}]}).then(d=>'ok '+d.length,e=>e.name),new Promise(r=>setTimeout(()=>r('colgado'),5000))]);return r});
 ok('WebHID: «Conectar Traktor» elige la controladora sin diálogo',/^ok/.test(hid),hid+' (sin controladora conectada aquí)');
 const mic=await ev(async()=>{try{const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false}});s.getTracks().forEach(t=>t.stop());return'ok'}catch(e){return e.name}});
 ok('Entradas de audio para el DVS permitidas',mic==='ok',mic);
 const wam=await ev(async()=>{const i=fxLib.findIndex(f=>f.type==='wam');decks[1].setFx(i);for(let k=0;k<100&&!(decks[1].fx.wam&&decks[1].fx.wam.inst);k++)await new Promise(r=>setTimeout(r,50));return decks[1].fx.wam&&decks[1].fx.wam.inst?decks[1].fx.wam.inst.name:'no'});
 ok('Plugins WAM: carga «Eco de cinta»',wam==='Eco de cinta',wam);
 const [proj]=await Promise.all([app.waitForEvent('window',{timeout:10000}).catch(()=>null),p.click('#projBtn')]);
 ok('El proyector se abre en una ventana aparte',!!proj&&(await app.windows()).length===2,proj?await proj.title():'no');
 const ext=await app.evaluate(({BrowserWindow})=>new Promise(r=>{const w=BrowserWindow.getAllWindows().find(x=>x.webContents.getURL().startsWith('app://'));const before=BrowserWindow.getAllWindows().length;
   w.webContents.executeJavaScript("window.open('https://example.com','_blank')").then(()=>setTimeout(()=>r(BrowserWindow.getAllWindows().length===before),300))}));
 ok('Los enlaces de internet no abren ventanas dentro de la app',ext);
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await app.close();
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(64)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})();
