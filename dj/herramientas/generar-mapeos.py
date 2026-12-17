"""Genera dj/controladores.js a partir de los mapeos XML de Mixxx (solo números MIDI).
Uso: git clone --depth 1 https://github.com/mixxxdj/mixxx ~/mixxx && MIXXX=~/mixxx python3 generar-mapeos.py"""
import json, re, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conv

EXTRA_RULES = [
    (r'scratchToggle\.input$|vinylButton(\.input)?$|vinylModeToggle$|toggleJogMode$', 'vinyl'),
    (r'headphoneCueButton$', 'pfl'), (r'\.loadButton$|loadButton$', 'load'), (r'keyLockButton$', 'keylock'),
    (r'pitchFader\.inputMSB$|PitchFaderHighValue$|pitchFaderMSB$', 'tempo'), (r'volume\.inputMSB$', 'vol'),
]
conv.RULES[:0] = EXTRA_RULES

def n(ch, num): return f'note:{ch}:{num}'
def c(ch, num): return f'cc:{ch}:{num}'

P = []
# pasos del jog por vuelta (de los scripts de Mixxx: scratchEnable)
REV = {'ddj-400': 720, 'ddj-flx4': 720, 'ddj-sb3': 720, 'mixtrack-pro-3': 1200, 'mixtrack-platinum-fx': 1024, 'party-mix': 340,
       'inpulse-200': 248, 'inpulse-300': 248, 'inpulse-500': 720, 'mc7000': 894,
       'ddj-sb2': 720, 'mixtrack-pro-fx': 1024, 'starlight': 248, 'mc4000': 605,
       'ddj-200': 128, 'djcontrol-mix': 248,
       'mixage': 620, 'beatmix-mk2': 800, 'terminal-mix': 800, 'kaoss-dj': 128, 'jogvision': 400, 'rmx2': 256, 'djc-4': 128}
def perfil(id, name, match, fname, tips, deckbase=0, jog=None, tempo=None, drop=(), extra=None, pads8fx=None):
    m, _ = conv.convert(fname, deckbase)
    m = {k: v for k, v in m.items() if not any(re.fullmatch(d, v) for d in drop)}
    # ROLL/LOOP de Mixxx que no existen aquí ya se descartan en conv
    if extra: m.update(extra)
    # el sampler de FusiónDJ tiene 4 pads: S.5+ fuera
    m = {k: v for k, v in m.items() if not re.fullmatch(r'S\.[5-9]', v)}
    for k, v in list(m.items()):
        if v.endswith('.jog') and jog: m[k] = v + '|' + jog
        if v.endswith('.tempo') and tempo: m[k] = v + '|' + tempo
    if pads8fx:  # pads 5-8 del modo HOT CUE → efectos de deck
        for d, (ch, base) in pads8fx.items():
            for i, fx in enumerate(['brake', 'spin', 'echoout', 'roll4']):
                m[n(ch, base + 4 + i)] = f'{d}.{fx}'
    if not any(v.endswith('.jogtouch') for v in m.values()):  # jog sin sensor de toque: su botón SCRATCH activa el modo
        m = {k: (v.replace('.vinyl', '.scratchmode') if v.endswith('.vinyl') else v) for k, v in m.items()}
    P.append({'id': id, 'name': name, 'match': match, 'rev': REV.get(id, 720), 'tips': tips, 'map': dict(sorted(m.items(), key=lambda x: x[1]))})

J = 'Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.'
PIONEER_TIPS = ('Pads en modo HOT CUE: 1-4 = hot cues, 5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL ¼. '
                'Modo BEAT LOOP: pads 3-6 = loops de 1, 2, 4 y 8 beats. Modo SAMPLER: pads 1-4 = sampler. '
                'SHIFT + PLAY = CENSOR. Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.')
perfil('ddj-400', 'Pioneer DDJ-400', r'DDJ-?400', 'Pioneer-DDJ-400.midi.xml', PIONEER_TIPS, jog='c64',
       pads8fx={'A': (7, 0), 'B': (9, 0)})
perfil('ddj-flx4', 'Pioneer DDJ-FLX4', r'FLX-?4', 'Pioneer-DDJ-FLX4.midi.xml', PIONEER_TIPS, jog='c64',
       pads8fx={'A': (7, 0), 'B': (9, 0)})
perfil('mixtrack-pro-3', 'Numark Mixtrack Pro 3', r'Mixtrack ?Pro ?3', 'Numark-Mixtrack-3.midi.xml',
       'Pads: HOT CUE 1-4 = hot cues, LOOP 1-4 = loops de 1, 2, 4 y 8 beats, SAMPLER 1-4 = sampler. Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.',
       extra={**{c(ch, 1): f'{d}.high' for d, ch in (('A', 1), ('B', 2))}, **{c(ch, 2): f'{d}.mid' for d, ch in (('A', 1), ('B', 2))},
              **{c(ch, 3): f'{d}.low' for d, ch in (('A', 1), ('B', 2))}, **{c(ch, 4): f'{d}.filter' for d, ch in (('A', 1), ('B', 2))},
              **{n(ch, 0x1B + i): f'{d}.hc{i+1}' for d, ch in (('A', 1), ('B', 2)) for i in range(4)},
              **{n(ch, 0x17 + i): f'{d}.loop{b}' for d, ch in (('A', 1), ('B', 2)) for i, b in enumerate((1, 2, 4, 8))},
              **{n(1, 0x20 + i): f'S.{i+1}' for i in range(4)}, **{n(2, 0x20 + i): f'S.{i+1}' for i in range(4)},
              c(0, 0x17): 'lib.scroll'})
PADS8 = ('Los 8 pads tienen función fija (los botones de modo no cambian nada): 1-4 = hot cues, '
         '5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL ¼. Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.')
perfil('mixtrack-platinum-fx', 'Numark Mixtrack Platinum FX', r'Platinum ?FX', 'Numark Mixtrack Platinum FX.midi.xml', PADS8,
       extra={**{n(ch, 0x14 + i): f'{d}.hc{i+1}' for d, ch in (('A', 4), ('B', 5)) for i in range(4)}}, pads8fx={'A': (4, 0x14), 'B': (5, 0x14)})
perfil('party-mix', 'Numark Party Mix', r'Party ?Mix(?! ?(MK|II|Live|Pro))', 'Numark-Party-Mix.midi.xml',
       'Los 4 pads tienen función fija: hot cues 1-4. Botón SCRATCH: el jog hace scratch; sin él, empuja el tema. Probado con el modelo original (no el MKII).',
       tempo='inv', extra={**{n(ch, 0x14 + i): f'{d}.hc{i+1}' for d, ch in (('A', 4), ('B', 5)) for i in range(4)}, c(15, 0): 'lib.scroll'})
perfil('inpulse-200', 'Hercules DJControl Inpulse 200', r'Inpulse ?200(?! ?MK)', 'Hercules_DJControl_Inpulse_200.midi.xml',
       'Pads en modo HOT CUE: hot cues 1-4. Modo SAMPLER: sampler 1-4. Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.', tempo='inv')
perfil('inpulse-300', 'Hercules DJControl Inpulse 300', r'Inpulse ?300(?! ?MK)', 'Hercules_DJControl_Inpulse_300.midi.xml',
       'Pads en modo HOT CUE: 1-4 = hot cues, 5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL ¼. Modo ROLL: rolls de ½, ¼ y ⅛. Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.',
       tempo='inv', pads8fx={'A': (6, 0), 'B': (7, 0)})
perfil('inpulse-500', 'Hercules DJControl Inpulse 500', r'Inpulse ?500', 'Hercules_DJControl_Inpulse_500.midi.xml',
       'Pads en modo HOT CUE: 1-4 = hot cues, 5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL ¼. Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.',
       tempo='inv', extra={c(0, 0): 'xf', c(0, 1): 'lib.scroll', **{n(ch, 8 + i): f'{d}.hc{i+1}|clr' for d, ch in (('A', 6), ('B', 7)) for i in range(4)}}, pads8fx={'A': (6, 0), 'B': (7, 0)})
perfil('mc7000', 'Denon DJ MC7000', r'MC ?7000', 'Denon-MC7000.midi.xml',
       'Los 8 pads tienen función fija: 1-4 = hot cues, 5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL ¼. Usa las cubiertas 1 y 2. Jog: tocar arriba y girar = scratch (con VINYL encendido); girar el borde = empujar el tema.',
       extra={**{n(ch, 0x14 + i): f'{d}.hc{i+1}' for d, ch in (('A', 4), ('B', 5)) for i in range(4)}, n(15, 2): 'A.load', n(15, 3): 'B.load'},
       pads8fx={'A': (4, 0x14), 'B': (5, 0x14)})

perfil('ddj-sb2', 'Pioneer DDJ-SB2', r'SB-?2', 'Pioneer-DDJ-SB2.midi.xml',
       'Pads en modo HOT CUE: 1-4 = hot cues (SHIFT + pad = borrar). Usa las cubiertas 1 y 2. ' + J,
       deckbase=1, jog='c64', extra={**{n(ch, i): f'{d}.hc{i+1}' for d, ch in (('A', 7), ('B', 8)) for i in range(4)},
                                     **{n(ch, 8 + i): f'{d}.hc{i+1}|clr' for d, ch in (('A', 7), ('B', 8)) for i in range(4)}, c(6, 64): 'lib.scroll'})
perfil('mixtrack-pro-fx', 'Numark Mixtrack Pro FX', r'Mixtrack ?Pro ?FX', 'Numark Mixtrack Pro FX.midi.xml', PADS8,
       extra={**{n(ch, 0x14 + i): f'{d}.hc{i+1}' for d, ch in (('A', 4), ('B', 5)) for i in range(4)}}, pads8fx={'A': (4, 0x14), 'B': (5, 0x14)})
perfil('starlight', 'Hercules DJControl Starlight', r'Starlight', 'Hercules DJControl Starlight.midi.xml',
       'Pads en modo HOT CUE: hot cues 1-4. EQ de graves y filtro. ' + J, tempo='inv')
perfil('mc4000', 'Denon DJ MC4000', r'MC ?4000', 'Denon MC4000.midi.xml',
       'Pads en modo HOT CUE: hot cues 1-4 (SHIFT + pad = borrar). ' + J, tempo='inv')

# Pioneer DDJ-200 (controlador para el móvil, sin navegador ni botones LOAD): pads por MIDI en los canales 8-11.
perfil('ddj-200', 'Pioneer DDJ-200', r'DDJ-?200', 'Pioneer DDJ-200.midi.xml',
       'Pads: 1-4 = hot cues (SHIFT + pad = borrar), 5-8 = BRAKE, BACKSPIN, ECHO OUT y ROLL ¼. El knob de cada canal es el filtro. '
       'No tiene botones LOAD: carga los temas con el ratón o el teclado. ' + J,
       jog='c64', extra={**{n(ch, i): f'{d}.hc{i+1}' for d, ch in (('A', 7), ('B', 9)) for i in range(4)},
                         **{n(ch, i): f'{d}.hc{i+1}|clr' for d, ch in (('A', 8), ('B', 10)) for i in range(4)},
                         **{c(ch, 0x22): f'{d}.jog' for d, ch in (('A', 0), ('B', 1))},
                         **{c(ch, x): f'{d}.{k}' for d, ch in (('A', 0), ('B', 1)) for x, k in ((7, 'high'), (11, 'mid'), (15, 'low'))}},
       pads8fx={'A': (7, 0), 'B': (9, 0)})
perfil('djcontrol-mix', 'Hercules DJControl MIX', r'DJControl ?MIX(?! ?Ultra)', 'Hercules DJControl MIX.midi.xml',
       'Pads en modo HOT CUE: hot cues 1-4 (SHIFT + pad = borrar). Modo LOOP: loops de 1, 2, 4 y 8 beats. Modo SAMPLER: sampler 1-4. ' + J,
       tempo='inv')

# Reloop: jog y navegador centrados en 64; pitch por «pitch bend» de 14 bits.
DK = (('A', 0), ('B', 1))
perfil('mixage', 'Reloop Mixage', r'Mixage', 'Reloop-Mixage.midi.xml',
       'Pads: hot cues 1-4. El knob FILTER de cada canal es el filtro. El encoder TRAX mueve la lista. ' + J,
       jog='c64', extra={**{n(0, x): f'{d}.play' for d, x in (('A', 0x0C), ('B', 0x1A))}, **{n(0, x): f'{d}.load' for d, x in (('A', 0x0D), ('B', 0x1B))},
                         **{c(0, x): f'{d}.filter' for d, x in (('A', 0x73), ('B', 0x79))}, **{f'pb:{ch}:0': f'{d}.tempo' for d, ch in DK},
                         c(0, 0x1F): 'lib.scroll|c64'})
perfil('beatmix-mk2', 'Reloop Beatmix 2/4 MK2', r'Beatmix.*MK ?(2|II)', 'Reloop-Beatmix-2-4-MK2.midi.xml',
       'Pads: modo CUE = hot cues 1-4 (SHIFT + pad = borrar), modo LOOP = loops de 1, 2, 4 y 8 beats, modo SAMPLER = sampler 1-4. '
       'Usa las cubiertas 1 y 2. ' + J,
       deckbase=0, jog='c64', extra={**{c(ch, 0x60): f'{d}.jog' for d, ch in (('A', 1), ('B', 2))}, **{f'pb:{ch}:0': f'{d}.tempo|inv' for d, ch in (('A', 1), ('B', 2))},
                                     c(5, 0x60): 'lib.scroll|c64'})
perfil('terminal-mix', 'Reloop Terminal Mix 2/4', r'Terminal ?Mix(?! ?8)', 'Reloop Terminal Mix 2-4.midi.xml',
       'Pads: hot cues 1-4 (SHIFT + pad = borrar); en modo SAMPLER, sampler 1-4. El knob FILTER de cada canal es el filtro. Usa las cubiertas 1 y 2. ' + J,
       jog='c64', extra={**{c(ch, x): f'{d}.{k}' for d, ch in DK for x, k in ((0x2C, 'high'), (0x2D, 'mid'), (0x2E, 'low'), (0x31, 'vol'))},
                         **{f'pb:{ch}:0': f'{d}.tempo|inv' for d, ch in DK}, c(0, 0x3A): 'xf', c(0, 0x39): 'lib.scroll|c64'})
perfil('kaoss-dj', 'Korg KAOSS DJ', r'KAOSS ?DJ', 'Korg-KAOSS-DJ.midi.xml',
       'Pads: hot cues 1-3 (SHIFT + pad = borrar). La pantalla táctil KAOSS no se usa. El encoder BROWSE mueve la lista. ' + J,
       extra={**{n(ch, 14): f'{d}.load' for d, ch in (('A', 7), ('B', 8))}, c(6, 30): 'lib.scroll|c64i'})
perfil('jogvision', 'Hercules DJControl Jogvision', r'Jogvision', 'Hercules_DJControl_Jogvision.midi.xml',
       'Pads en modo HOT CUE: hot cues 1-4 (SHIFT + pad = borrar). Modo SAMPLER: sampler 1-4. El knob de filtro de cada canal es el filtro. ' + J,
       tempo='inv', extra={**{n(ch, 0x51): f'{d}.load' for d, ch in DK}, **{c(ch, 0x0F): f'{d}.filter' for d, ch in DK}, c(0, 0x4E): 'lib.scroll'})
perfil('rmx2', 'Hercules DJ Console RMX2', r'RMX ?2', 'Hercules DJ Console RMX 2.midi.xml',
       'Pads: hot cues 1-4. Botones de loop: 1, 2 y 4 beats. ' + J,
       tempo='inv', extra={n(0, 0x2F): 'A.jogtouch', n(0, 0x40): 'B.jogtouch', n(0, 0x45): 'lib.up', n(0, 0x46): 'lib.down'})
perfil('djc-4', 'Stanton DJC.4', r'DJC\.? ?4', 'Stanton-DJC-4.midi.xml',
       'Pads: hot cues 1-4 (SHIFT + pad = borrar). El knob FILTER de cada canal es el filtro. Usa las cubiertas 1 y 2. ' + J,
       jog='c64', extra={**{f'pb:{ch}:0': f'{d}.tempo' for d, ch in DK}, c(0, 0x0E): 'lib.scroll|c64'})

# Pioneer DDJ-SB3, como en Serato DJ Lite: la controladora cambia los números de los pads según el modo (HOT CUE, ROLL…);
# FX FADE, PAD SCRATCH y TRANS los hace ella sola. SHIFT suma 0x3C a los botones del deck. Números del mapeo de Mixxx.
SB3 = {c(6, 0x40): 'lib.scroll', c(6, 0x64): 'lib.scroll', c(6, 0x1F): 'xf', c(6, 0x08): 'master', c(6, 0x0D): 'hp.vol'}
# Botón DECK: la controladora pasa a los canales de la cubierta 3 (izquierda) o 4 (derecha) y manda 0x72 en el canal nuevo.
# Las unidades FX (canales 4 y 5) van al deck que está activo en cada lado (L = 1/3, R = 2/4).
for d, ch, pc, fx, filt, load in (('A', 0, 7, 'L', 0x17, 0x46), ('B', 1, 8, 'R', 0x18, 0x47), ('C', 2, 9, 'L', 0x19, 0x48), ('D', 3, 10, 'R', 0x1A, 0x49)):
    SB3.update({n(ch, 0x0B): f'{d}.play', n(ch, 0x47): f'{d}.reverse', n(ch, 0x0C): f'{d}.cue', n(ch, 0x48): f'{d}.start',
                n(ch, 0x58): f'{d}.sync', n(ch, 0x1A): f'{d}.keylock', n(ch, 0x60): f'{d}.range',
                n(ch, 0x17): f'{d}.vinyl', n(ch, 0x40): f'{d}.slip', n(ch, 0x54): f'{d}.pfl', n(6, load): f'{d}.load',
                n(ch, 0x14): f'{d}.loop.auto', n(ch, 0x50): f'{d}.loop.re', n(ch, 0x12): f'{d}.loop.half', n(ch, 0x61): f'{d}.loop.in',
                n(ch, 0x13): f'{d}.loop.double', n(ch, 0x62): f'{d}.loop.out',
                n(ch, 0x1B): f'{d}.mode.hotcue', n(ch, 0x1E): f'{d}.mode.fxfade', n(ch, 0x20): f'{d}.mode.scratch', n(ch, 0x22): f'{d}.mode.sampler',
                n(ch, 0x69): f'{d}.mode.jump', n(ch, 0x6B): f'{d}.mode.roll', n(ch, 0x6D): f'{d}.mode.slicer', n(ch, 0x6E): f'{d}.mode.trans',
                n(ch, 0x36): f'{d}.jogtouch', n(ch, 0x35): f'{d}.jogtouch', c(ch, 0x22): f'{d}.jog|c64', c(ch, 0x23): f'{d}.jog|c64', c(ch, 0x21): f'{d}.jog|c64',
                c(ch, 0x1F): f'{d}.jog|c64', c(ch, 0x26): f'{d}.jog|c64',
                c(ch, 0x00): f'{d}.tempo', c(ch, 0x05): f'{d}.tempo', c(ch, 0x13): f'{d}.vol', c(ch, 0x04): f'{d}.trim',
                c(ch, 0x07): f'{d}.high', c(ch, 0x0B): f'{d}.mid', c(ch, 0x0F): f'{d}.low', c(6, filt): f'{d}.filter',
                n(ch, 0x72): f'{d}.focus', n(ch, 0x3F): f'{d}.shift'})
    fc = 4 if fx == 'L' else 5
    SB3.update({n(fc, 0x47): f'{fx}.fx.on', n(fc, 0x48): f'{fx}.fx2.on', n(fc, 0x49): f'{fx}.fx3.on',
                n(fc, 0x63): f'{fx}.fx.next', n(fc, 0x64): f'{fx}.fx2.next', n(fc, 0x65): f'{fx}.fx3.next',
                c(fc, 0x06): f'{fx}.fx.amt', c(fc, 0x12): f'{fx}.fx.param'})
    for i in range(8):
        SB3.update({n(pc, i): f'{d}.hc{i+1}', n(pc, 0x08 + i): f'{d}.hc{i+1}|clr', n(pc, 0x50 + i): f'{d}.rs{i+1}',
                    n(pc, 0x40 + i): f'{d}.bj{i+1}', n(pc, 0x60 + i): f'{d}.slice{i+1}',
                    n(pc, 0x30 + i): f'S.{i+1}', n(pc, 0x38 + i): f'S.stop{i+1}'})
P.append({'id': 'ddj-sb3', 'name': 'Pioneer DDJ-SB3', 'match': r'SB-?3', 'rev': 720,
          'tips': 'Como en Serato: HOT CUE = 8 hot cues (SHIFT + pad = borrar) · SHIFT+HOT CUE = SALTOS (atrás/adelante 1-8 beats) · '
                  'SHIFT+FX FADE = ROLL (1/16 a 8 beats) · SHIFT+PAD SCRATCH = SLICER · SAMPLER = 8 sonidos (SHIFT + pad = parar) · '
                  'FX FADE, PAD SCRATCH y TRANS los hace la controladora. FX: botones 1/2/3 = efectos 1, 2 y 3 del deck, SHIFT + botón = cambiar efecto, '
                  'LEVEL/DEPTH = cantidad. SHIFT+VINYL = SLIP · SHIFT+KEY LOCK = rango de tempo · SHIFT+CUE = al inicio · SHIFT+PLAY = al revés (censor) · '
                  'AUTO LOOP, ½X, 2X y con SHIFT: RELOOP, IN y OUT. SHIFT + fader del canal = fader start (subirlo desde 0 arranca, bajarlo a 0 para y vuelve) · Botón DECK = cubiertas 3 y 4 (activa los 4 decks); los efectos van al deck activo de cada lado.',
          'map': dict(sorted(SB3.items(), key=lambda x: x[1]))})

# Numark DJ2GO2 Touch: el mapeo de Mixxx va todo por script; números tomados de su XML (Numark_DJ2GO2_Touch.midi.xml).
DJ2GO2 = {c(15, 8): 'xf', c(15, 10): 'master', c(15, 12): 'hp.vol', c(15, 0): 'lib.scroll'}
for d, ch, pads in (('A', 0, 4), ('B', 1, 5)):
    DJ2GO2.update({n(ch, 0): f'{d}.play', n(ch, 1): f'{d}.cue', n(ch, 2): f'{d}.sync', n(ch, 0x1B): f'{d}.pfl',
                   n(ch, 6): f'{d}.jogtouch', c(ch, 6): f'{d}.jog', c(ch, 9): f'{d}.tempo', c(ch, 0x16): f'{d}.filter',
                   n(15, 2 + ch): f'{d}.load'})
    DJ2GO2.update({n(pads, 1 + i): f'{d}.hc{i+1}' for i in range(4)})
    DJ2GO2.update({n(pads, 9 + i): f'{d}.hc{i+1}|clr' for i in range(4)})
    DJ2GO2.update({n(pads, 0x11 + i): f'{d}.loop{b}' for i, b in enumerate((1, 2, 4, 8))})
    DJ2GO2.update({n(pads, 0x31 + i): f'S.{i+1}' for i in range(4)})
P.append({'id': 'dj2go2-touch', 'name': 'Numark DJ2GO2 Touch', 'match': r'DJ2GO2', 'rev': 236,
          'tips': 'Pads: modo CUES = hot cues 1-4 (SHIFT + pad = borrar), modo AUTO LOOP = loops de 1, 2, 4 y 8 beats, modo SAMPLER = sampler 1-4. '
                  'El knob de cada deck es el filtro. El encoder mueve la lista y LOAD carga en cada deck. ' + J,
          'map': dict(sorted(DJ2GO2.items(), key=lambda x: x[1]))})

# Traktor Kontrol X1 (MK1, modo MIDI de fábrica): todo va por CC en el canal 1; las luces responden al mismo CC.
# Números tomados del script de Mixxx (Traktor-Kontrol-X1.js). No tiene jog: su encoder empuja el tema.
X1 = {c(0, 0): 'A.high', c(0, 1): 'B.high', c(0, 2): 'A.mid', c(0, 3): 'B.mid', c(0, 4): 'A.low', c(0, 5): 'B.low',
      c(0, 6): 'A.fx.amt', c(0, 7): 'B.fx.amt', c(0, 0x0e): 'A.pfl', c(0, 0x0f): 'B.pfl',
      c(0, 0x11): 'lib.scroll', c(0, 0x13): 'A.load', c(0, 0x1a): 'A.jog', c(0, 0x1b): 'B.jog',
      c(0, 0x16): 'A.keylock', c(0, 0x17): 'B.keylock', c(0, 0x42): 'A.vinyl', c(0, 0x43): 'B.vinyl',
      c(0, 0x1c): 'A.loop4', c(0, 0x1d): 'B.loop4', c(0, 0x1e): 'A.loop8', c(0, 0x1f): 'B.loop8',
      c(0, 0x24): 'A.cue', c(0, 0x25): 'B.cue', c(0, 0x28): 'A.play', c(0, 0x29): 'B.play', c(0, 0x2a): 'A.sync', c(0, 0x2b): 'B.sync',
      c(0, 0x08): 'A.fx.on', c(0, 0x09): 'B.fx.on', c(0, 0x0a): 'A.fx.next', c(0, 0x0b): 'B.fx.next',
      c(0, 0x48): 'A.loop1', c(0, 0x49): 'B.loop1', c(0, 0x4a): 'A.loop2', c(0, 0x4b): 'B.loop2',
      c(0, 0x50): 'A.roll4', c(0, 0x51): 'B.roll4', c(0, 0x52): 'A.roll2', c(0, 0x53): 'B.roll2',
      c(0, 0x54): 'A.censor', c(0, 0x55): 'B.censor', c(0, 0x56): 'A.brake', c(0, 0x57): 'B.brake'}
P.append({'id': 'traktor-x1', 'name': 'Native Instruments Traktor Kontrol X1', 'match': r'Kontrol ?X1(?! ?MK ?[23])', 'rev': 64,
          'tips': 'Controlador de efectos y loops para 2 decks (columna izquierda = A, derecha = B). Knobs 1-3 = agudos, medios y graves; '
                  'knob 4 = mezcla del FX. Botones de knob 1-2 = FX encendido y siguiente efecto; botón 4 = CUE de auriculares. '
                  'IN/OUT = loop de 4/8 tiempos; los botones de abajo: loops de 1 y 2, roll ¼ y ½, censura y BRAKE. '
                  'El encoder del deck empuja el tema; el de navegación mueve la lista y su botón carga en el deck A.',
          'map': dict(sorted(X1.items(), key=lambda x: x[1]))})

need = ['play', 'cue', 'sync', 'pfl', 'load', 'vol', 'tempo', 'jog', 'jogtouch', 'hc1', 'hc4']
for p in P:
    vals = {v.split('|')[0] for v in p['map'].values() if not v.endswith('|clr')}
    miss = [f'{d}.{x}' for d in 'AB' for x in need if f'{d}.{x}' not in vals]
    print(f"{p['name']:34} {len(p['map']):3} entradas  faltan: {miss}  extras: {[x for x in ('xf','lib.scroll') if x not in vals]}")

hdr = ('/* Mapeos listos para controladores populares de FusiónDJ.\n'
       '   Los números MIDI salen de los mapeos libres del proyecto Mixxx (github.com/mixxxdj/mixxx,\n'
       '   res/controllers, licencia GPL), generados con herramientas/generar-mapeos.py. Clave: "tipo:canal:número".\n'
       '   Sufijos: |c64 = jog centrado en 64, |inv = fader invertido, |clr = borrar hot cue.\n   Se puede editar a mano: añade un objeto con id, name, match (expresión regular del nombre del puerto MIDI), tips y map. */\n')
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'controladores.js'), 'w').write(hdr + 'window.CONTROLADORES=' + json.dumps(P, ensure_ascii=False, indent=1) + ';\n')
