// Mide el key lock fuera del navegador (Node): pureza de un acorde, nitidez de golpes y latencia.
// Uso: node herramientas/medir-keylock.js index.html fusion-pitch,fusion-pitch-hq
globalThis.TRT=process.env.TRT??.6;globalThis.TRB=process.env.TRB??2;
// Ejecuta el worklet HQ (o Normal) de index.html en Node y mide pureza / nitidez / latencia.
const fs=require('fs');const html=fs.readFileSync(process.argv[2]||'/home/user/memourmeneta/dj/index.html','utf8');
const m=html.match(/const PS_CODE=`([\s\S]*?)`;/);if(!m)throw'no PS_CODE';
const reg={};global.AudioWorkletProcessor=class{};global.registerProcessor=(n,c)=>reg[n]=c;global.sampleRate=44100;
const consts=(html.match(/const PS_WIN=[^;]+;/)||[''])[0]+(html.match(/const PS_SEARCH=[^;]+;/)||[''])[0];
eval(consts+m[1].replace(/\\`/g,'`').replace(/\\\$/g,'$'));
const sr=44100;
function run(name,ratio,gen,dur=4){const P=reg[name];const n=new P({processorOptions:{win:typeof PS_WIN!=='undefined'?PS_WIN:0,search:typeof PS_SEARCH!=='undefined'?PS_SEARCH:0}});
  const N=sr*dur,out=new Float32Array(N),B=128,l=new Float32Array(B),r=new Float32Array(B),ol=new Float32Array(B),or=new Float32Array(B);
  for(let s=0;s<N;s+=B){for(let i=0;i<B;i++){l[i]=gen((s+i)/sr,0);r[i]=gen((s+i)/sr,1)}n.process([[l,r]],[[ol,or]],{ratio:[ratio]});out.set(ol.subarray(0,Math.min(B,N-s)),s)}return out}
function fft(re,im){const N=re.length;for(let i=1,j=0;i<N;i++){let bit=N>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]]}}
  for(let len=2;len<=N;len<<=1){const a=-2*Math.PI/len;for(let i=0;i<N;i+=len)for(let j=0;j<len/2;j++){const wr=Math.cos(a*j),wi=Math.sin(a*j),u=i+j,v=u+len/2,xr=re[v]*wr-im[v]*wi,xi=re[v]*wi+im[v]*wr;re[v]=re[u]-xr;im[v]=im[u]-xi;re[u]+=xr;im[u]+=xi}}}
const F=[220,277.18,329.63,440],chord=(t,c)=>F.reduce((a,f,i)=>a+.2*Math.sin(2*Math.PI*f*t+i+c*.3),0);
function spec(out){const N=65536,st=sr*1.5|0,re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++)re[i]=out[st+i]*(.5-.5*Math.cos(2*Math.PI*i/N));fft(re,im);return{re,im,N}}
function purity(out,ratio){const{re,im,N}=spec(out);let inB=0,tot=0;for(let k=1;k<N/2;k++){const e=re[k]*re[k]+im[k]*im[k],f=k*sr/N;tot+=e;if(F.some(g=>Math.abs(f-g*ratio)<g*ratio*.012))inB+=e}return 10*Math.log10(inB/Math.max(1e-12,tot-inB))}
const click=t=>{const ph=t%.5;return ph<.004?Math.sin(2*Math.PI*1500*ph)*Math.exp(-ph*800)*.8:0};
function sharp(out){let best=0;for(let lag=0;lag<4000;lag+=20){let w=0;for(let c=1;c<7;c++){const ctr=c*sr*.5+lag;for(let i=ctr-353;i<ctr+353;i++)w+=out[i]*out[i]}best=Math.max(best,w)}let tot=0;for(let i=sr*.4;i<sr*3.6;i++)tot+=out[i]*out[i];return best/tot}
function lat(out){let best=-1,bi=0;for(let i=sr*.5;i<sr*.5+6000;i++){const a=Math.abs(out[i]);if(a>best){best=a;bi=i}}return bi-sr*.5}
// mezcla: acorde + golpes (pureza del acorde con golpes encima y nitidez)
const kick=t=>{const ph=t%.5;return ph<.12?Math.sin(2*Math.PI*(60+120*Math.exp(-ph*40))*ph)*Math.exp(-ph*30)*.9:0};
const mix=(t,c)=>chord(t,c)*.5+click(t);
const names=(process.argv[3]||'fusion-pitch-hq').split(',');
for(const name of names){const o={pur:{}};
  for(const ra of[.8,.89,1.12,1.25])o.pur[ra]=+purity(run(name,ra,chord),ra).toFixed(1);
  o.sharp08=+sharp(run(name,.8,click)).toFixed(2);o.sharp125=+sharp(run(name,1.25,click)).toFixed(2);o.sharp1=+sharp(run(name,1,click)).toFixed(2);
  o.kick=+sharp(run(name,.8,kick)).toFixed(2);o.lat=lat(run(name,1,t=>Math.round(t*sr)===sr/2?1:0));
  {const a=run(name,.89,mix),b=run(name,.89,click);o.mixPur=+purity(a.map((x,i)=>x-b[i]),.89).toFixed(1)}{const a=run(name,.8,mix),b=run(name,.8,(t,c)=>chord(t,c)*.5);const d=a.map((x,i)=>x-b[i]);o.mixSharp=+sharp(d).toFixed(2)}o.kickMix=+purity(run(name,.89,(t,c)=>chord(t,c)*.5+kick(t)),.89).toFixed(1);
  console.log(name,JSON.stringify(o))}
