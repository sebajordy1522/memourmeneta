import xml.etree.ElementTree as ET, re, json, sys, os
import os
D = os.environ.get("MIXXX", os.path.expanduser("~/mixxx")) + "/res/controllers/"

def deck_of(group, key):
    m = re.search(r'\[Channel([12])\]', group or '')
    if m: return 'AB'[int(m.group(1)) - 1]
    m = re.search(r'deck\[(\d)\]', key)
    if m:
        i = int(m.group(1))
        # components scripts are 0-based or 1-based depending on file; caller fixes via base
        return ('idx', i)
    m = re.search(r'deck([AB])\b', key)
    if m: return m.group(1)
    return None

RULES = [
    (r'(^|\.)(play|PlayButton|playButton\.input|play)$', 'play'),
    (r'^(cue_default|cue_gotoandplay)$|cueButton\.input$|CueButton$|cueDefault$', 'cue'),
    (r'^(sync_enabled|beatsync)$|syncButton\.input$|SyncButton$|syncPressed$|syncEnabled$', 'sync'),
    (r'^pfl$|pflButton\.input$|PFLButton$|headphoneButton\.input$|\.pfl$', 'pfl'),
    (r'^LoadSelectedTrack$|loadButton\.input$|LoadButton$', 'load'),
    (r'^volume$|volume\.input$|volumeMSB$|deckFaderMSB$|\.volume$', 'vol'),
    (r'^pregain$|\.gain\.input$|gainKnob\.inputMSB$', 'trim'),
    (r'^super1$|filter\.input$|FilterKnob$|quickEffectKnob\.inputMSB$|filterKnob\.input$|\.super1$', 'filter'),
    (r'^(rate|rateMSB)$|tempoSliderMSB$|tempoFader\.inputMSB$|pitch\.inputMSB$|pitch\.input$|pitchFaderMSB$|rateMSB$', 'tempo'),
    (r'^keylock$', 'keylock'),
    (r'^reverseroll$', 'censor'),
]
EQ = {'parameter1': 'low', 'parameter2': 'mid', 'parameter3': 'high'}

def convert(fname, deckbase=0, chan_deck=None):
    t = ET.parse(D + fname)
    out, unknown = {}, []
    for c in t.iter('control'):
        g = c.findtext('group') or ''; k = c.findtext('key') or ''
        try: st = int((c.findtext('status') or '').strip(), 0); no = int((c.findtext('midino') or '').strip(), 0)
        except ValueError: continue   # sin número MIDI (algunos mapeos dejan controles a medias)
        opts = [o.tag.lower() for o in (c.find('options') if c.find('options') is not None else [])]
        if 'fourteen-bit-lsb' in opts or re.search(r'LSB$|LowValue$|Shift$|ShiftPressed$',k): continue
        typ = st & 0xF0; ch = st & 0x0F
        kind = 'note' if typ in (0x80, 0x90) else 'cc' if typ == 0xB0 else 'pb' if typ == 0xE0 else None
        if not kind: continue
        mk = f"{kind}:{ch}:{0 if kind=='pb' else no}"
        if kind == 'note' and typ == 0x80: continue
        d = deck_of(g, k)
        if isinstance(d, tuple): d = 'AB'[d[1] - deckbase] if 0 <= d[1] - deckbase < 2 else None
        if d is None and chan_deck: d = chan_deck.get(ch)
        ctl = None
        mm = re.match(r'EqualizerRack1_\[Channel([12])\]_Effect1', g.strip('[]'))
        if mm and k in EQ: ctl = 'AB'[int(mm.group(1)) - 1] + '.' + EQ[k]
        mm = re.match(r'QuickEffectRack1_\[Channel([12])\]', g.strip('[]'))
        if mm and k == 'super1': ctl = 'AB'[int(mm.group(1)) - 1] + '.filter'
        if not ctl and g == '[Master]':
            ctl = {'crossfader': 'xf', 'headMix': 'hp.mix', 'headGain': 'hp.vol', 'gain': 'master'}.get(k)
        if not ctl and re.search(r'eqKnob\[(\d)\]\.inputMSB$|eqKnob\[(\d)\]\.input$', k) and d:
            n = int(re.search(r'eqKnob\[(\d)\]', k).group(1)); ctl = d + '.' + ['low', 'mid', 'high'][n - 1]
        if not ctl and d:
            for kk, v in (('bass', 'low'), ('mid', 'mid'), ('treble', 'high')):
                if re.search(r'\.' + kk + r'\.input$', k): ctl = d + '.' + v
        if not ctl and d:
            m = re.match(r'hotcue_([1-4])_activate$', k) or re.search(r'hotcueButtons\[([1-4])\]\.input$', k)
            if m: ctl = f'{d}.hc{m.group(1)}'
            m2 = re.match(r'hotcue_([1-4])_clear$', k)
            if m2: ctl = f'{d}.hc{m2.group(1)}|clr'
            m = re.match(r'beatloop_(1|2|4|8)_(toggle|activate)$', k)
            if m: ctl = f'{d}.loop{m.group(1)}'
            elif ctl and ctl.endswith('|clr'): pass
            m = re.match(r'beatlooproll_(0\.5|0\.25|0\.125)_activate$', k)
            if m: ctl = f"{d}.roll{ {'0.5':2,'0.25':4,'0.125':8}[m.group(1)] }"
            if not ctl:
                for pat, v in RULES:
                    if re.search(pat, k): ctl = f'{d}.{v}'; break
        m = re.match(r'\[Sampler(\d+)\]', g)
        if not ctl and m and 'Shift' not in k and k not in ('pfl',):
            n = int(m.group(1));
            if n in (1, 2, 3, 4, 9, 10, 11, 12) and ('Pad' in k or k in ('cue_gotoandplay', 'start_play')):
                ctl = f'S.{(n - 1) % 8 + 1}'
        if not ctl and g == '[Library]' and k == 'MoveVertical': ctl = 'lib.scroll'
        if not ctl and g == '[Playlist]' and k in ('SelectTrackKnob',): ctl = 'lib.scroll'
        if not ctl and re.search(r'BrowseKnob$|browse\.knob\.input$', k): ctl = 'lib.scroll'
        if not ctl and d and re.search(r'platterTouch|jogTouch|wheelTouch|WheelTouch|inputTouch|\.touch$|touch\.input$', k, re.I) and 'Shift' not in k:
            ctl = f'{d}.jogtouch'
        if not ctl and d and re.search(r'jogTurn|WheelMove|jogPlatterTick|jogRingTick|wheelTurn|jogWheel$|scratchWheel|bendWheel|\.jog$|inputWheel|wheelTurn\.input', k):
            ctl = f'{d}.jog'
        if ctl:
            if mk in out and out[mk] != ctl: unknown.append(f'DUP {mk} {out[mk]} vs {ctl}')
            out.setdefault(mk, ctl)
        else:
            unknown.append(f'{mk} {g} {k}')
    return out, unknown

if __name__ == '__main__':
    o, u = convert(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 0)
    need = ['play', 'cue', 'sync', 'pfl', 'load', 'vol', 'trim', 'high', 'mid', 'low', 'filter', 'tempo', 'jog', 'hc1']
    have = set(o.values())
    print(len(o), 'mapped; missing:', [f'{d}.{n}' for d in 'AB' for n in need if f'{d}.{n}' not in have], [x for x in ('xf', 'lib.scroll', 'hp.mix', 'hp.vol', 'master') if x not in have])
    if '-v' in sys.argv:
        for k, v in sorted(o.items(), key=lambda x: x[1]): print(' ', v, k)
        for x in u: print('  ?', x)
