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
 *   «mode:A:hc» / «mode:A:smp» cambian los pads del deck A entre HOT CUE y SAMPLES (S2 MK3, S3);
 *   en modo SAMPLES se usan los controles marcados «+m».
 * Salidas: control → [reportId, offset] (luz sencilla), [reportId, offset, 'pad'] (pad de un byte
 *   con color), [reportId, offR, offG, offB] (pad RGB) o [reportId, 'vu', [offsets…], offset del pico].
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

// S2 MK3 y S3: 8 pads, botones HOT CUE / SAMPLES, jog táctil
const pads8=(d,offs,smp)=>{const acts=[d+'.hc1',d+'.hc2',d+'.hc3',d+'.hc4',d+'.brake',d+'.spin',d+'.echoout',d+'.roll4'];
  return offs.map(([o,m],i)=>{const e=[1,o,'b',m,acts[i],i<4?acts[i]+'|clr':undefined];e.smp='S.'+(i%4+1);return e})};
const deckMK3=(d,o)=>[
  [1,o.shift[0],'b',o.shift[1],'shift'],[1,o.play[0],'b',o.play[1],d+'.play'],[1,o.cue[0],'b',o.cue[1],d+'.cue'],
  [1,o.sync[0],'b',o.sync[1],d+'.sync'],[1,o.kl[0],'b',o.kl[1],d+'.keylock'],
  [1,o.hc[0],'b',o.hc[1],`mode:${d}:hc`],[1,o.smp[0],'b',o.smp[1],`mode:${d}:smp`],
  ...pads8(d,o.pads),
  [1,o.load[0],'b',o.load[1],d+'.load'],[1,o.loop[0],'b',o.loop[1],d+'.loop4',d+'.loop8'],[1,o.bj[0],'b',o.bj[1],d+'.roll4',d+'.censor'],
  [1,o.rev[0],'b',o.rev[1],d+'.censor'],[1,o.flux[0],'b',o.flux[1],d+'.vinyl'],
  [1,o.touch[0],'b',o.touch[1],d+'.jogtouch'],[1,o.jog,'j',0,d+'.jog'],[1,o.browse[0],'e',o.browse[1],'lib.scroll'],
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
    'A.vu':[0x80,'vu',[0x01,0x02,0x03,0x04],0x05],'B.vu':[0x80,'vu',[0x06,0x07,0x08,0x09],0x0A],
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
    'A.vu':[0x80,'vu',[0x15,0x16,0x17,0x18],0x01],'B.vu':[0x80,'vu',[0x11,0x12,0x13,0x14],0x25],
  },
},
{
  id:'traktor-s2-mk3',name:'Native Instruments Traktor Kontrol S2 MK3',vendorId:NI,productId:0x1710,rev:600,jogBits:10,
  bright:{on:0x7e,off:0x7c},pad:{on:0x0a,off:0x7c,smp:0x7e},reports:{0x80:61},
  tips:'HOT CUE: pads 1-4 = hot cues (SHIFT + pad = borrar), 5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL. SAMPLES: los pads tocan el sampler. FLUX = VINYL (scratch con el jog tocado). REVERSE = censura. Botón del encoder de loop = loop de 4 tiempos (SHIFT: 8). Botones FX 1-2 encienden el FX de A y B; 3-4 cambian de efecto.',
  inputs:[
    ...deckMK3('A',{shift:[0x01,0x20],play:[0x02,0x08],cue:[0x02,0x04],sync:[0x02,0x01],kl:[0x02,0x02],hc:[0x01,0x40],smp:[0x01,0x80],
      pads:[[0x02,0x10],[0x02,0x20],[0x02,0x40],[0x02,0x80],[0x03,0x01],[0x03,0x02],[0x03,0x04],[0x03,0x08]],
      load:[0x07,0x01],loop:[0x07,0x04],bj:[0x07,0x02],rev:[0x01,0x01],flux:[0x01,0x02],touch:[0x08,0x40],jog:0x0C,browse:[0x09,0x0F]}),
    ...deckMK3('B',{shift:[0x04,0x80],play:[0x05,0x20],cue:[0x05,0x10],sync:[0x05,0x04],kl:[0x05,0x08],hc:[0x05,0x01],smp:[0x05,0x02],
      pads:[[0x05,0x40],[0x05,0x80],[0x06,0x01],[0x06,0x02],[0x06,0x04],[0x06,0x08],[0x06,0x10],[0x06,0x20]],
      load:[0x07,0x08],loop:[0x07,0x20],bj:[0x07,0x10],rev:[0x04,0x04],flux:[0x04,0x08],touch:[0x08,0x80],jog:0x10,browse:[0x0A,0xF0]}),
    [1,0x04,'b',0x01,'A.pfl'],[1,0x04,'b',0x02,'B.pfl'],
    [1,0x03,'b',0x10,'A.fx.on'],[1,0x03,'b',0x20,'B.fx.on'],[1,0x03,'b',0x40,'A.fx.next'],[1,0x03,'b',0x80,'B.fx.next'],
    [2,0x01,'f',0,'A.tempo'],[2,0x09,'f',0,'B.tempo'],[2,0x03,'f',0,'A.vol'],[2,0x07,'f',0,'B.vol'],
    [2,0x0B,'k',0,'A.trim'],[2,0x1D,'k',0,'B.trim'],
    [2,0x0D,'k',0,'A.high'],[2,0x0F,'k',0,'A.mid'],[2,0x11,'k',0,'A.low'],[2,0x1F,'k',0,'B.high'],[2,0x21,'k',0,'B.mid'],[2,0x23,'k',0,'B.low'],
    [2,0x13,'k',0,'A.filter'],[2,0x25,'k',0,'B.filter'],
    [2,0x05,'f',0,'xf'],[2,0x17,'f',0,'sampler.vol'],[2,0x19,'f',0,'hp.mix'],[2,0x1B,'f',0,'hp.vol'],
  ],
  outputs:{
    'A.play':[0x80,0x0C],'A.cue':[0x80,0x0B],'A.sync':[0x80,0x09],'A.keylock':[0x80,0x0A],'mode:A:hc':[0x80,0x07],'mode:A:smp':[0x80,0x08],
    'A.hc1':[0x80,0x0D,'pad'],'A.hc2':[0x80,0x0E,'pad'],'A.hc3':[0x80,0x0F,'pad'],'A.hc4':[0x80,0x10,'pad'],
    'A.brake':[0x80,0x11,'pad'],'A.spin':[0x80,0x12,'pad'],'A.echoout':[0x80,0x13,'pad'],'A.roll4':[0x80,0x14,'pad'],
    'A.pfl':[0x80,0x1A],'A.censor':[0x80,0x01],'A.vinyl':[0x80,0x02],'A.vu':[0x80,'vu',[0x1C,0x1D,0x1E,0x1F,0x20],0x21],
    'B.play':[0x80,0x33],'B.cue':[0x80,0x32],'B.sync':[0x80,0x30],'B.keylock':[0x80,0x31],'mode:B:hc':[0x80,0x2E],'mode:B:smp':[0x80,0x2F],
    'B.hc1':[0x80,0x34,'pad'],'B.hc2':[0x80,0x35,'pad'],'B.hc3':[0x80,0x36,'pad'],'B.hc4':[0x80,0x37,'pad'],
    'B.brake':[0x80,0x38,'pad'],'B.spin':[0x80,0x39,'pad'],'B.echoout':[0x80,0x3A,'pad'],'B.roll4':[0x80,0x3B,'pad'],
    'B.pfl':[0x80,0x1B],'B.censor':[0x80,0x28],'B.vinyl':[0x80,0x29],'B.vu':[0x80,'vu',[0x22,0x23,0x24,0x25,0x26],0x27],
    'A.fx.on':[0x80,0x16],'B.fx.on':[0x80,0x17],
  },
},
{
  id:'traktor-s3',name:'Native Instruments Traktor Kontrol S3',vendorId:NI,productId:0x1900,rev:768,
  bright:{on:0x77,off:0x20},pad:{on:0x0f,off:0x2d,smp:0x1f},reports:{0x80:82,0x81:78},
  tips:'Se usan los canales 1 y 2 (decks A y B). HOT CUE: pads 1-4 = hot cues (SHIFT + pad = borrar), 5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL. SAMPLES: los pads tocan el sampler. FLUX = VINYL. REVERSE = censura. El knob FX de cada canal es el filtro; el botón FX enciende el efecto.',
  inputs:[
    ...deckMK3('A',{shift:[0x01,0x01],play:[0x03,0x01],cue:[0x02,0x80],sync:[0x02,0x08],kl:[0x02,0x10],hc:[0x02,0x20],smp:[0x02,0x40],
      pads:[[0x03,0x02],[0x03,0x04],[0x03,0x08],[0x03,0x10],[0x03,0x20],[0x03,0x40],[0x03,0x80],[0x04,0x01]],
      load:[0x09,0x01],loop:[0x09,0x04],bj:[0x09,0x02],rev:[0x01,0x04],flux:[0x01,0x02],touch:[0x0A,0x10],jog:0x0E,browse:[0x0B,0x0F]}),
    ...deckMK3('B',{shift:[0x04,0x02],play:[0x06,0x02],cue:[0x06,0x01],sync:[0x05,0x10],kl:[0x05,0x20],hc:[0x05,0x40],smp:[0x05,0x80],
      pads:[[0x06,0x04],[0x06,0x08],[0x06,0x10],[0x06,0x20],[0x06,0x40],[0x06,0x80],[0x07,0x01],[0x07,0x02]],
      load:[0x09,0x08],loop:[0x09,0x20],bj:[0x09,0x10],rev:[0x04,0x08],flux:[0x04,0x04],touch:[0x0A,0x20],jog:0x12,browse:[0x0C,0xF0]}),
    [1,0x08,'b',0x01,'A.pfl'],[1,0x08,'b',0x02,'B.pfl'],[1,0x07,'b',0x10,'A.fx.on'],[1,0x07,'b',0x20,'B.fx.on'],
    [1,0x08,'b',0x08,'A.fx.next'],[1,0x08,'b',0x10,'B.fx.next'],
    [2,0x01,'f',0,'A.tempo'],[2,0x0D,'f',0,'B.tempo'],[2,0x05,'f',0,'A.vol'],[2,0x07,'f',0,'B.vol'],
    [2,0x11,'k',0,'A.trim'],[2,0x13,'k',0,'B.trim'],
    [2,0x25,'k',0,'A.high'],[2,0x27,'k',0,'A.mid'],[2,0x29,'k',0,'A.low'],[2,0x2B,'k',0,'B.high'],[2,0x2D,'k',0,'B.mid'],[2,0x2F,'k',0,'B.low'],
    [2,0x39,'k',0,'A.filter'],[2,0x3B,'k',0,'B.filter'],
    [2,0x0B,'f',0,'xf'],[2,0x1D,'f',0,'hp.mix'],[2,0x1B,'f',0,'hp.vol'],
  ],
  outputs:{
    'A.vinyl':[0x80,0x02],'A.censor':[0x80,0x03],'A.sync':[0x80,0x0C],'A.keylock':[0x80,0x0D],'mode:A:hc':[0x80,0x0E],'mode:A:smp':[0x80,0x0F],'A.cue':[0x80,0x10],'A.play':[0x80,0x11],
    'A.hc1':[0x80,0x12,'pad'],'A.hc2':[0x80,0x13,'pad'],'A.hc3':[0x80,0x14,'pad'],'A.hc4':[0x80,0x15,'pad'],
    'A.brake':[0x80,0x16,'pad'],'A.spin':[0x80,0x17,'pad'],'A.echoout':[0x80,0x18,'pad'],'A.roll4':[0x80,0x19,'pad'],
    'B.vinyl':[0x80,0x1B],'B.censor':[0x80,0x1C],'B.sync':[0x80,0x25],'B.keylock':[0x80,0x26],'mode:B:hc':[0x80,0x27],'mode:B:smp':[0x80,0x28],'B.cue':[0x80,0x29],'B.play':[0x80,0x2A],
    'B.hc1':[0x80,0x2B,'pad'],'B.hc2':[0x80,0x2C,'pad'],'B.hc3':[0x80,0x2D,'pad'],'B.hc4':[0x80,0x2E,'pad'],
    'B.brake':[0x80,0x2F,'pad'],'B.spin':[0x80,0x30,'pad'],'B.echoout':[0x80,0x31,'pad'],'B.roll4':[0x80,0x32,'pad'],
    'A.pfl':[0x80,0x39],'B.pfl':[0x80,0x3A],'A.fx.on':[0x80,0x35],'B.fx.on':[0x80,0x36],'usb':[0x80,0x0A],'usb2':[0x80,0x23],
    'A.vu':[0x81,'vu',[0x10,0x11,0x12,0x13,0x14,0x15,0x16,0x17,0x18,0x19,0x1A,0x1B,0x1C,0x1D],0x1E],
    'B.vu':[0x81,'vu',[0x1F,0x20,0x21,0x22,0x23,0x24,0x25,0x26,0x27,0x28,0x29,0x2A,0x2B,0x2C],0x2D],
  },
},
{
  id:'traktor-s4-mk2',name:'Native Instruments Traktor Kontrol S4 MK2',vendorId:NI,productId:0x1310,rev:1024,
  bright:{on:0x7f,off:0x04},reports:{0x80:52,0x81:62,0x82:60},
  tips:'Se usan los decks A y B (canales 1 y 2; el botón de deck C/D no cambia nada). Pads HOT CUE 1-4 = hot cues (SHIFT + pad = borrar). Pads REMIX = BRAKE, BACKSPIN, ECHO OUT y ROLL (SHIFT: sampler 1-4). LOOP IN/OUT = loop de 4/8 tiempos (SHIFT: 1/2). SLIP = VINYL. RESET = key lock. Unidad FX 1 → deck A, unidad FX 2 → deck B.',
  inputs:[
    ...[['A',{b:0x0D,rx:0x0E,touch:0x01,jog:0x01,load:[0x0F,0x10],pfl:[0x0F,0x40]}],['B',{b:0x0C,rx:0x0B,touch:0x02,jog:0x05,load:[0x0A,0x10],pfl:[0x0A,0x40]}]].flatMap(([d,o])=>[
      [1,o.b,'b',0x08,'shift'],[1,o.b,'b',0x04,d+'.sync'],[1,o.b,'b',0x02,d+'.cue'],[1,o.b,'b',0x01,d+'.play'],
      [1,o.b,'b',0x80,d+'.hc1',d+'.hc1|clr'],[1,o.b,'b',0x40,d+'.hc2',d+'.hc2|clr'],[1,o.b,'b',0x20,d+'.hc3',d+'.hc3|clr'],[1,o.b,'b',0x10,d+'.hc4',d+'.hc4|clr'],
      [1,o.rx,'b',0x80,d+'.brake','S.1'],[1,o.rx,'b',0x40,d+'.spin','S.2'],[1,o.rx,'b',0x20,d+'.echoout','S.3'],[1,o.rx,'b',0x10,d+'.roll4','S.4'],
      [1,o.rx,'b',0x04,d+'.loop4',d+'.loop1'],[1,o.rx,'b',0x08,d+'.loop8',d+'.loop2'],[1,o.rx,'b',0x02,d+'.vinyl'],[1,o.rx,'b',0x01,d+'.keylock',d+'.key.reset'],
      [1,0x11,'b',o.touch,d+'.jogtouch'],[1,o.jog,'j',0,d+'.jog'],[1,o.load[0],'b',o.load[1],d+'.load'],[1,o.pfl[0],'b',o.pfl[1],d+'.pfl'],
    ]),
    [1,0x12,'b',0x80,'A.fx.on'],[1,0x12,'b',0x40,'A.fx.next'],[1,0x10,'b',0x08,'B.fx.on'],[1,0x10,'b',0x04,'B.fx.next'],
    [2,0x09,'f',0,'A.tempo'],[2,0x0B,'f',0,'B.tempo'],[2,0x37,'f',0,'A.vol'],[2,0x39,'f',0,'B.vol'],
    [2,0x17,'k',0,'A.high'],[2,0x19,'k',0,'A.mid'],[2,0x1B,'k',0,'A.low'],[2,0x1F,'k',0,'B.high'],[2,0x21,'k',0,'B.mid'],[2,0x23,'k',0,'B.low'],
    [2,0x1D,'k',0,'A.filter'],[2,0x25,'k',0,'B.filter'],[2,0x03,'e',0xF0,'A.trim|rel'],[2,0x04,'e',0x0F,'B.trim|rel'],
    [2,0x3F,'f',0,'A.fx.amt'],[2,0x41,'f',0,'A.fx.param'],[2,0x47,'f',0,'B.fx.amt'],[2,0x49,'f',0,'B.fx.param'],
    [2,0x07,'f',0,'xf'],[2,0x0D,'f',0,'hp.mix'],[2,0x02,'e',0x0F,'lib.scroll'],
  ],
  outputs:{
    'A.vu':[0x80,'vu',[0x09,0x0A,0x0B,0x0C,0x0D,0x0E],0x0F],'B.vu':[0x80,'vu',[0x11,0x12,0x13,0x14,0x15,0x16],0x17],'usb':[0x80,0x2A],
    'A.sync':[0x81,0x1E],'A.cue':[0x81,0x1F],'A.play':[0x81,0x20],'B.sync':[0x81,0x26],'B.cue':[0x81,0x27],'B.play':[0x81,0x28],
    'A.hc1':[0x81,0x01,0x02,0x03],'A.hc2':[0x81,0x04,0x05,0x06],'A.hc3':[0x81,0x07,0x08,0x09],'A.hc4':[0x81,0x0A,0x0B,0x0C],
    'B.hc1':[0x81,0x0D,0x0E,0x0F],'B.hc2':[0x81,0x10,0x11,0x12],'B.hc3':[0x81,0x13,0x14,0x15],'B.hc4':[0x81,0x16,0x17,0x18],
    'A.brake':[0x81,0x19],'A.spin':[0x81,0x1A],'A.echoout':[0x81,0x1B],'A.roll4':[0x81,0x1C],'B.brake':[0x81,0x21],'B.spin':[0x81,0x22],'B.echoout':[0x81,0x23],'B.roll4':[0x81,0x24],
    'A.loop4':[0x81,0x29],'A.loop8':[0x81,0x2A],'B.loop4':[0x81,0x2B],'B.loop8':[0x81,0x2C],'A.keylock':[0x81,0x2F],'B.keylock':[0x81,0x35],
    'A.vinyl':[0x81,0x39],'B.vinyl':[0x81,0x3B],'usbA':[0x81,0x2E],'usbB':[0x81,0x34],
    'A.pfl':[0x82,0x18],'B.pfl':[0x82,0x19],'A.fx.on':[0x82,0x02],'B.fx.on':[0x82,0x0E],'A.loaded':[0x82,0x14],'B.loaded':[0x82,0x15],'usbC':[0x82,0x13],'usbD':[0x82,0x16],
  },
},
{
  id:'traktor-z1',name:'Native Instruments Traktor Kontrol Z1',vendorId:NI,productId:0x1210,rev:1024,
  bright:{on:0x7f,off:0x0a},reports:{0x80:21},
  tips:'Mezclador de 2 canales: ganancia, EQ, filtro, volumen, crossfader, CUE de auriculares y mezcla de auriculares. El botón FX enciende el efecto del deck.',
  inputs:[
    [1,0x1D,'b',0x10,'A.pfl'],[1,0x1D,'b',0x01,'B.pfl'],[1,0x1D,'b',0x04,'A.fx.on'],[1,0x1D,'b',0x08,'B.fx.on'],
    [1,0x01,'k',0,'A.trim'],[1,0x03,'k',0,'A.high'],[1,0x05,'k',0,'A.mid'],[1,0x07,'k',0,'A.low'],[1,0x09,'k',0,'A.filter'],
    [1,0x0B,'k',0,'B.trim'],[1,0x0D,'k',0,'B.high'],[1,0x0F,'k',0,'B.mid'],[1,0x11,'k',0,'B.low'],[1,0x13,'k',0,'B.filter'],
    [1,0x15,'f',0,'hp.mix'],[1,0x17,'f',0,'A.vol'],[1,0x19,'f',0,'B.vol'],[1,0x1B,'f',0,'xf'],
  ],
  outputs:{
    'A.pfl':[0x80,0x0F],'B.pfl':[0x80,0x10],'A.play':[0x80,0x11],'B.play':[0x80,0x14],'A.fx.on':[0x80,0x12],'B.fx.on':[0x80,0x15],
    'A.vu':[0x80,'vu',[0x01,0x02,0x03,0x04,0x05,0x06],0x07],'B.vu':[0x80,'vu',[0x08,0x09,0x0A,0x0B,0x0C,0x0D],0x0E],
  },
},
];
for(const p of PERFILES_HID){p.map={};for(const e of p.inputs){const[r,o,t,m,c,s]=e,sub=`hid:${r}:${o}:${m}`;p.map[sub]=c;if(s)p.map[sub+'+s']=s;if(e.smp)p.map[sub+'+m']=e.smp}}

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
    if(t==='j'){if(i+3>=bytes.length)continue;const mod=1<<(prof.jogBits||8),tick=u16(bytes,i)&(mod-1);const p=st.prev[sub];st.prev[sub]=tick;if(p==null)continue;
      let d=tick-p;if(d>mod/2)d-=mod;else if(d<-mod/2)d+=mod; // da la vuelta (8 bits: 256; S2 MK3: 10 bits)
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
    if(p==null&&!(st.primed||{})[rid])continue; // el primer reporte solo fija la posición de reposo (evita saltos al conectar)
    let val=Math.min(1,Math.max(0,(raw-FADER_MIN)/(FADER_MAX-FADER_MIN)));if(t==='k'&&Math.abs(val-.5)<.025)val=.5;
    out.push({sub,kind:'cc',raw:Math.round(val*127),val});
  }
  (st.primed=st.primed||{})[rid]=true;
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
    if(o[1]==='vu'){ // medidor: nivel de pico 0…1 → -30…0 dB repartidos en las luces
      const lv=+s||0,db=lv>0?20*Math.log10(lv):-99,n=o[2].length,lit=Math.round(Math.min(1,Math.max(0,(db+30)/30))*n);
      o[2].forEach((x,k)=>put(x,k<lit?on:0));if(o[3])put(o[3],lv>=.99?on:0);continue}
    if(o[2]==='pad'){const P=prof.pad||{on,off,smp:on};put(o[1],s==='smp'?P.smp:s?P.on:P.off);continue}
    if(o.length===4){ // pad RGB: cue puesto = naranja (MK1: verde), vacío = azul tenue, modo sampler = verde
      if(s==='smp'){put(o[1],0);put(o[2],on);put(o[3],0)}
      else if(s){put(o[1],on);put(o[2],Math.round(on*.35));put(o[3],0)}else{put(o[1],0);put(o[2],0);put(o[3],off)}
      if(!o[1]&&s&&s!=='smp')put(o[2],on);
    }else put(o[1],s?on:off);
  }
  return rep;
}
window.CONTROLADORES_HID=PERFILES_HID;
window.FusionHID={decode,leds,parseJogCal,perfiles:PERFILES_HID};
})();
