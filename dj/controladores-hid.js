/* FusiónDJ: controladores HID (WebHID, solo Chrome/Edge/Opera de escritorio).
 * Native Instruments Traktor Kontrol S2 MK1 y S2 MK2 no hablan MIDI: envían reportes HID.
 * La posición de cada botón, fader y jog, y la de cada luz, sale de los mapeos HID de Mixxx
 * (res/controllers/Traktor-Kontrol-S2-MK1/MK2-hid-scripts.js, licencia GPL). Los offsets se
 * escriben como en Mixxx: el byte 0 es el report ID, y en WebHID los datos empiezan en el byte 1.
 *
 * Entradas [reportId, offset, tipo, máscara, control, control con SHIFT]:
 *   b = botón (bit)   f = fader/knob de 12 bits   k = knob con centro (EQ)
 *   j = jog (32 bits; el byte bajo cuenta ticks)  e = encoder de 4 bits (0…15, da la vuelta)
 *   p = jog sensible a presión (MK1): se compara con la calibración del aparato
 *   «shift» no es un control de la app: mientras está pulsado se usan los controles con SHIFT.
 * Salidas: control → [reportId, offset] (o [reportId, offset R, offset G, offset B] para pads RGB).
 */
(function(){
const NI=0x17cc;
const deckMK2=(d,o)=>[ // o = offsets de la cubierta en el reporte 0x01 (botones)
  [1,o.b,'b',0x08,'shift'],[1,o.b,'b',0x04,d+'.sync',d+'.keylock'],[1,o.b,'b',0x02,d+'.cue'],[1,o.b,'b',0x01,d+'.play'],
  [1,o.b,'b',0x80,d+'.hc1',d+'.hc1|clr'],[1,o.b,'b',0x40,d+'.hc2',d+'.hc2|clr'],[1,o.b,'b',0x20,d+'.hc3',d+'.hc3|clr'],[1,o.b,'b',0x10,d+'.hc4',d+'.hc4|clr'],
  [1,o.lp,'b',0x40,d+'.loop4',d+'.loop1'],[1,o.lp,'b',0x80,d+'.loop8',d+'.loop2'],[1,o.lp,'b',0x20,d+'.vinyl'],[1,o.lp,'b',0x10,d+'.pfl'],
  [1,0x0C,'b',o.remix,d+'.roll4',d+'.censor'],[1,0x0C,'b',o.load,d+'.load'],
  [1,0x0A,'b',o.touch,d+'.jogtouch'],[1,o.jog,'j',0,d+'.jog'],
];
const deckMK1=(d,o)=>[
  [1,o.b,'b',0x80,'shift'],[1,o.b,'b',0x40,d+'.sync',d+'.keylock'],[1,o.b,'b',0x20,d+'.cue'],[1,o.b,'b',0x10,d+'.play'],
  [1,o.b,'b',0x08,d+'.hc1',d+'.hc1|clr'],[1,o.b,'b',0x04,d+'.hc2',d+'.hc2|clr'],[1,o.b,'b',0x02,d+'.hc3',d+'.hc3|clr'],[1,o.b,'b',0x01,d+'.hc4',d+'.hc4|clr'],
  [1,o.lp,'b',0x40,d+'.loop4',d+'.loop1'],[1,o.lp,'b',0x20,d+'.loop8',d+'.loop2'],[1,o.lp,'b',0x10,d+'.vinyl'],[1,o.lp,'b',0x80,d+'.pfl'],
  [1,0x0B,'b',o.samples,d+'.roll4',d+'.censor'],[1,0x0B,'b',o.load,d+'.load'],
  [1,o.jog,'j',0,d+'.jog'],[2,o.press,'p',o.cal,d+'.jogtouch'],
];
const PERFILES_HID=[
{
  id:'traktor-s2-mk2',name:'Native Instruments Traktor Kontrol S2 MK2',vendorId:NI,productId:0x1320,rev:1024,
  bright:{on:0x7f,off:0x04},reports:{0x80:38,0x81:33},
  tips:'Pads 1-4 = hot cues (SHIFT + pad = borrar). LOOP IN/OUT = loop de 4/8 tiempos (SHIFT: 1/2). FLUX = VINYL (scratch con el jog tocado). REMIX = roll 1/4 (SHIFT: censura). SHIFT + SYNC = key lock. La unidad FX 1 va al deck A y la 2 al deck B.',
  inputs:[
    ...deckMK2('A',{b:0x0B,lp:0x0C,remix:0x02,load:0x08,touch:0x01,jog:0x01}),
    ...deckMK2('B',{b:0x09,lp:0x0A,remix:0x01,load:0x04,touch:0x02,jog:0x05}),
    [1,0x0E,'b',0x80,'A.fx.on'],[1,0x0E,'b',0x40,'A.fx.next'],[1,0x0D,'b',0x20,'B.fx.on'],[1,0x0D,'b',0x10,'B.fx.next'],
    [2,0x07,'f',0,'A.tempo'],[2,0x09,'f',0,'B.tempo'],
    [2,0x13,'f',0,'A.vol'],[2,0x27,'k',0,'A.high'],[2,0x29,'k',0,'A.mid'],[2,0x2B,'k',0,'A.low'],[2,0x03,'e',0xF0,'A.trim|rel'],
    [2,0x15,'f',0,'B.vol'],[2,0x2D,'k',0,'B.high'],[2,0x2F,'k',0,'B.mid'],[2,0x31,'k',0,'B.low'],[2,0x04,'e',0x0F,'B.trim|rel'],
    [2,0x17,'f',0,'A.fx.amt'],[2,0x19,'f',0,'A.fx.param'],[2,0x1F,'f',0,'B.fx.amt'],[2,0x21,'f',0,'B.fx.param'],
    [2,0x05,'f',0,'xf'],[2,0x0B,'f',0,'hp.mix'],[2,0x0D,'f',0,'sampler.vol'],[2,0x02,'e',0x0F,'lib.scroll'],
  ],
  outputs:{
    'A.play':[0x81,0x1C],'A.cue':[0x81,0x1B],'A.sync':[0x81,0x1A],'B.play':[0x81,0x20],'B.cue':[0x81,0x1F],'B.sync':[0x81,0x1E],
    'A.hc1':[0x81,0x01,0x02,0x03],'A.hc2':[0x81,0x04,0x05,0x06],'A.hc3':[0x81,0x07,0x08,0x09],'A.hc4':[0x81,0x0A,0x0B,0x0C],
    'B.hc1':[0x81,0x0D,0x0E,0x0F],'B.hc2':[0x81,0x10,0x11,0x12],'B.hc3':[0x81,0x13,0x14,0x15],'B.hc4':[0x81,0x16,0x17,0x18],
    'A.pfl':[0x80,0x1B],'B.pfl':[0x80,0x1F],'A.loop4':[0x80,0x21],'A.loop8':[0x80,0x22],'B.loop4':[0x80,0x23],'B.loop8':[0x80,0x24],
    'A.vinyl':[0x80,0x20],'B.vinyl':[0x80,0x25],'A.roll4':[0x80,0x17],'B.roll4':[0x80,0x18],'A.fx.on':[0x80,0x0C],'B.fx.on':[0x80,0x14],
    'A.loaded':[0x80,0x19],'B.loaded':[0x80,0x1A],'usb':[0x80,0x1D],
  },
},
{
  id:'traktor-s2-mk1',name:'Native Instruments Traktor Kontrol S2 MK1',vendorId:NI,productId:0x1101,rev:1024,
  bright:{on:0x1f,off:0x02},reports:{0x80:61},jogCal:0xD4,
  tips:'Pads 1-4 = hot cues (SHIFT + pad = borrar). LOOP IN/OUT = loop de 4/8 tiempos (SHIFT: 1/2). RESET = VINYL (pisa el jog y gíralo para scratch). SAMPLES = roll 1/4 (SHIFT: censura). SHIFT + SYNC = key lock.',
  inputs:[
    ...deckMK1('A',{b:0x0D,lp:0x09,samples:0x02,load:0x08,jog:0x01,press:0x0D,cal:0}),
    ...deckMK1('B',{b:0x0C,lp:0x0B,samples:0x01,load:0x04,jog:0x05,press:0x1D,cal:1}),
    [1,0x09,'b',0x04,'A.fx.on'],[1,0x09,'b',0x02,'A.fx.next'],[1,0x0A,'b',0x40,'B.fx.on'],[1,0x0A,'b',0x20,'B.fx.next'],
    [2,0x0F,'f',0,'A.tempo'],[2,0x1F,'f',0,'B.tempo'],
    [2,0x2B,'f',0,'A.vol'],[2,0x11,'k',0,'A.high'],[2,0x25,'k',0,'A.mid'],[2,0x27,'k',0,'A.low'],[2,0x01,'e',0x0F,'A.trim|rel'],
    [2,0x2D,'f',0,'B.vol'],[2,0x21,'k',0,'B.high'],[2,0x23,'k',0,'B.mid'],[2,0x29,'k',0,'B.low'],[2,0x03,'e',0x0F,'B.trim|rel'],
    [2,0x0B,'f',0,'A.fx.amt'],[2,0x09,'f',0,'A.fx.param'],[2,0x1B,'f',0,'B.fx.amt'],[2,0x19,'f',0,'B.fx.param'],
    [2,0x2F,'f',0,'xf'],[2,0x31,'f',0,'hp.mix'],[2,0x13,'f',0,'sampler.vol'],[2,0x02,'e',0xF0,'lib.scroll'],
  ],
  outputs:{
    'A.play':[0x80,0x03],'A.sync':[0x80,0x04],'A.cue':[0x80,0x07],'A.loop4':[0x80,0x02],'A.loop8':[0x80,0x05],'A.vinyl':[0x80,0x06],'A.pfl':[0x80,0x20],'A.roll4':[0x80,0x35],
    'B.play':[0x80,0x23],'B.sync':[0x80,0x24],'B.cue':[0x80,0x27],'B.loop4':[0x80,0x22],'B.loop8':[0x80,0x21],'B.vinyl':[0x80,0x26],'B.pfl':[0x80,0x1D],'B.roll4':[0x80,0x34],
    // pads: verde y azul (no hay rojo)
    'A.hc1':[0x80,0,0x0C,0x10],'A.hc2':[0x80,0,0x0B,0x0F],'A.hc3':[0x80,0,0x0A,0x0E],'A.hc4':[0x80,0,0x09,0x0D],
    'B.hc1':[0x80,0,0x2C,0x30],'B.hc2':[0x80,0,0x2B,0x2F],'B.hc3':[0x80,0,0x2A,0x2E],'B.hc4':[0x80,0,0x29,0x2D],
    'A.fx.on':[0x80,0x1B],'B.fx.on':[0x80,0x38],'A.loaded':[0x80,0x1F],'B.loaded':[0x80,0x1E],'usb':[0x80,0x33],
  },
},
];
for(const p of PERFILES_HID){p.map={};for(const[r,o,t,m,c,s]of p.inputs){const sub=`hid:${r}:${o}:${m}`;p.map[sub]=c;if(s)p.map[sub+'+s']=s}}

const FADER_MIN=16,FADER_MAX=4080,DEAD=12;
const u16=(b,i)=>b[i]|(b[i+1]<<8);
const enc2=d=>d<0?128+Math.max(-63,d):Math.min(63,d); // delta → byte relativo en complemento a dos (como MIDI)

/* Convierte un reporte de entrada en eventos {sub,val,kind,raw,shift}.
 * bytes = datos SIN el report ID (como los entrega WebHID). st guarda los valores anteriores. */
function decode(prof,st,rid,bytes){
  const out=[];st.prev=st.prev||{};
  const at=o=>o-1; // offset Mixxx → índice WebHID
  for(const[r,o,t,m,c]of prof.inputs){
    if(r!==rid)continue;const i=at(o),sub=`hid:${r}:${o}:${m}`;
    if(t==='j'){if(i+3>=bytes.length)continue;const tick=bytes[i];const p=st.prev[sub];st.prev[sub]=tick;if(p==null)continue;
      let d=tick-p;if(p>=200&&tick<=100)d=tick+256-p;else if(p<=100&&tick>=200)d=tick-p-256;
      if(d)out.push({sub,kind:'cc',raw:enc2(d),val:enc2(d)/127,delta:d});continue}
    if(i>=bytes.length)continue;
    if(t==='b'){const v=bytes[i]&m?1:0,p=st.prev[sub]||0;st.prev[sub]=v;if(v!==p){if(c==='shift')st.shift=(st.shift||0)+(v?1:-1);out.push({sub,kind:'note',raw:v?127:0,val:v,ctl:c})}continue}
    if(t==='e'){let v=bytes[i]&m;if(m===0xF0)v>>=4;const p=st.prev[sub];st.prev[sub]=v;if(p==null||v===p)continue;
      let d;if(p===15&&v===0)d=1;else if(p===0&&v===15)d=-1;else d=v>p?1:-1;out.push({sub,kind:'cc',raw:enc2(d),val:enc2(d)/127,delta:d});continue}
    if(i+1>=bytes.length)continue;const raw=t==='p'?u16(bytes,i):u16(bytes,i)&0x0fff;
    if(t==='p'){const cal=(st.cal||[])[m];let thr;
      if(cal&&cal.pressed>cal.unpressed)thr=(cal.unpressed+cal.pressed)/2;
      else{st.base=st.base||{};if(st.base[sub]==null||raw<st.base[sub])st.base[sub]=raw;thr=st.base[sub]+400} // sin calibración: 400 sobre el reposo
      const v=raw>thr?1:0,p=st.prev[sub]||0;st.prev[sub]=v;if(v!==p)out.push({sub,kind:'note',raw:v?127:0,val:v});continue}
    const p=st.prev[sub];if(p!=null&&Math.abs(raw-p)<DEAD&&raw>FADER_MIN&&raw<FADER_MAX)continue;st.prev[sub]=raw;
    if(p==null&&!st.primed)continue; // el primer reporte solo fija la posición de reposo (evita saltos al conectar)
    let val=Math.min(1,Math.max(0,(raw-FADER_MIN)/(FADER_MAX-FADER_MIN)));if(t==='k'&&Math.abs(val-.5)<.025)val=.5;
    out.push({sub,kind:'cc',raw:Math.round(val*127),val});
  }
  if(rid===2)st.primed=true;
  return out;
}

/* Calibración del jog a presión del MK1 (feature report 0xD4): por cubierta, reposo y pisado (big endian). */
function parseJogCal(bytes){const be=i=>(bytes[i]<<8)|bytes[i+1];if(!bytes||bytes.length<8)return null;
  return[{unpressed:be(0),pressed:be(2)},{unpressed:be(4),pressed:be(6)}]}

/* Arma los reportes de luces. state(ctl) → true / false / null (desconocido = apagado tenue).
 * extra: {usb:true, 'A.loaded':bool...}. Devuelve {reportId: Uint8Array}. */
function leds(prof,state,size){
  const rep={};for(const[r,n]of Object.entries(prof.reports))rep[r]=new Uint8Array((size&&size[r])||n);
  const{on,off}=prof.bright;
  for(const[ctl,o]of Object.entries(prof.outputs)){
    const s=state(ctl),b=rep[o[0]];if(!b)continue;const put=(i,v)=>{if(i>0&&i-1<b.length)b[i-1]=v};
    if(o.length===4){ // pad RGB: cue puesto = naranja (MK1: verde), vacío = azul tenue
      if(s){put(o[1],on);put(o[2],Math.round(on*.35));put(o[3],0)}else{put(o[1],0);put(o[2],0);put(o[3],off)}
      if(!o[1]&&s)put(o[2],on);
    }else put(o[1],s?on:off);
  }
  return rep;
}
window.CONTROLADORES_HID=PERFILES_HID;
window.FusionHID={decode,leds,parseJogCal,perfiles:PERFILES_HID};
})();
