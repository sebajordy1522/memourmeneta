// Prueba la app instalada todo en uno (AppImage de Linux o la carpeta linux-unpacked): puente VST dentro.
// Uso: cd puente-vst && cmake -B build -DFUSION_PLUGIN_PRUEBA=ON && cmake --build build
//      cd ../escritorio && npx electron-builder --linux AppImage --publish never
//      cd .. && xvfb-run -a -s '-screen 0 1920x1080x24' node pruebas/prueba-instalador.js
const {_electron}=require('playwright');const path=require('path');const fs=require('fs');const os=require('os');const net=require('net');const {execSync,spawn}=require('child_process');
const results=[];const ok=(name,cond,info='')=>{results.push([cond?'PASA':'FALLA',name,info]);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const dist=path.join(__dirname,'..','escritorio','dist');
const app_=process.env.APP||fs.readdirSync(dist).filter(f=>f.endsWith('.AppImage')).map(f=>path.join(dist,f))[0];
const portOpen=()=>new Promise(r=>{const s=net.connect(47800,'127.0.0.1');s.once('connect',()=>{s.destroy();r(true)});s.once('error',()=>r(false))});
const bridges=()=>{try{return execSync('pgrep -f "FusionDJ Puente VS[T]"').toString().trim().split('\n').filter(Boolean).length}catch(e){return 0}};
(async()=>{
 // el VST3 de prueba, instalado donde Linux guarda los plugins del usuario (~/.vst3)
 const vst=path.join(__dirname,'..','puente-vst','build','prueba-plugin','FusionGananciaPrueba_artefacts','Release','VST3','Fusion Ganancia Prueba.vst3');
 const dest=path.join(os.homedir(),'.vst3','Fusion Ganancia Prueba.vst3');fs.mkdirSync(path.dirname(dest),{recursive:true});fs.rmSync(dest,{recursive:true,force:true});fs.cpSync(vst,dest,{recursive:true});
 ok('Instalador generado',!!app_&&fs.statSync(app_).size>50e6,app_&&`${path.basename(app_)} · ${(fs.statSync(app_).size/1e6).toFixed(0)} MB`);
 ok('Antes de abrir no hay puente',!(await portOpen())&&bridges()===0);
 const env={...process.env,APPIMAGE_EXTRACT_AND_RUN:'1',FUSION_SIN_ACTUALIZAR:'1'};
 const T0=Date.now();const app=await _electron.launch({executablePath:app_,args:['--no-sandbox'],env,timeout:90000});
 const p=await app.firstWindow();const errs=[];p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));p.on('console',m=>{if(m.type()==='error'&&!/47800/.test(m.text()))errs.push(m.text())});
 const ev=(f,a)=>p.evaluate(f,a);
 await p.waitForFunction(()=>window.FusionVST&&FusionVST.state.connected,null,{timeout:30000}).catch(()=>{});
 const c=await ev(()=>({url:location.href,connected:FusionVST.state.connected,status:document.querySelector('#vstStatus').textContent,packaged:true}));
 ok('Abre FusiónDJ y arranca el puente VST solo',(await portOpen())&&bridges()===1,`${bridges()} puente · ${((Date.now()-T0)/1000).toFixed(1)} s`);
 ok('FusiónDJ se conecta sola al puente',c.connected&&/puente=1/.test(c.url),c.status);
 await p.click('#wClose').catch(()=>{});
 await p.click('#vstScan');await p.waitForFunction(()=>fxLib.some(f=>f.type==='vst'),null,{timeout:60000}).catch(()=>{});
 const l=await ev(()=>fxLib.filter(f=>f.type==='vst').map(f=>f.name));
 ok('«Buscar plugins» encuentra los VST3 instalados (~/.vst3)',l.includes('Fusion Ganancia Prueba (VST3)'),l.join(', '));
 const a=await ev(async()=>{resume();const i=fxLib.findIndex(f=>f.type==='vst');const A=decks[0];A.setFx(i);for(let k=0;k<100&&!(A.fx.vst&&A.fx.vst.slot);k++)await new Promise(r=>setTimeout(r,50));
   const fx=A.fx,an=ctx.createAnalyser();an.fftSize=4096;const z=ctx.createGain();z.gain.value=0;fx.output.connect(an);an.connect(z);z.connect(ctx.destination);
   const o=ctx.createOscillator(),g=ctx.createGain();g.gain.value=.8;o.connect(g);g.connect(fx.input);o.start();fx.vst.setMix(1);await new Promise(r=>setTimeout(r,500));
   const buf=new Float32Array(4096);an.getFloatTimeDomainData(buf);o.stop();return{slot:fx.vst.slot,amp:Math.max(...buf.map(Math.abs))}});
 ok('Un VST suena en el deck A desde la app instalada (×0,5)',a.slot>0&&Math.abs(a.amp-.4)<.01,JSON.stringify(a));
 ok('Sin errores en la consola',errs.length===0,errs.join(' | '));
 await app.close();await sleep(1500);
 ok('Al cerrar FusiónDJ se cierra también el puente',!(await portOpen())&&bridges()===0,`${bridges()} puentes abiertos`);
 // si ya había un puente abierto (p. ej. el usuario lo abrió a mano), la app lo usa en lugar de abrir otro
 const ext=spawn(path.join(__dirname,'..','puente-vst','build','FusionVSTBridge_artefacts','Release','FusionDJ Puente VST'),[],{stdio:'ignore'});
 for(let i=0;i<50&&!(await portOpen());i++)await sleep(100);
 const app2=await _electron.launch({executablePath:app_,args:['--no-sandbox'],env,timeout:90000});const p2=await app2.firstWindow();
 await p2.waitForFunction(()=>window.FusionVST&&FusionVST.state.connected,null,{timeout:30000}).catch(()=>{});
 const re=await p2.evaluate(()=>FusionVST.state.connected);const n=bridges();await app2.close();await sleep(1000);
 ok('Si el puente ya estaba abierto, lo usa y no abre otro',re&&n===1&&(await portOpen()),`${n} puente(s) · conectado ${re}`);
 ext.kill();fs.rmSync(dest,{recursive:true,force:true});
 let pass=0;for(const[st,name,info]of results){if(st==='PASA')pass++;console.log(`${st==='PASA'?'✅':'❌'} ${name.padEnd(60)} ${info}`)}
 console.log(`\n${pass}/${results.length} pruebas pasadas`);process.exit(pass===results.length?0:1);
})().catch(e=>{console.error(e);process.exit(1)});
