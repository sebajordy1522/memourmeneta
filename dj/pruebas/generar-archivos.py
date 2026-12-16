"""Genera los archivos de prueba de FusiónDJ en pruebas/archivos/ (requiere numpy y ffmpeg)."""
import numpy as np, wave, struct, subprocess, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'archivos'); os.makedirs(D, exist_ok=True)
sr = 44100
def track(name, bpm, root, minor, dur=70):
    t = np.arange(int(sr*dur))/sr; y = np.zeros_like(t); beat = 60/bpm
    for k in np.arange(0, dur, beat):
        i = int(k*sr); tt = np.arange(min(int(.25*sr), len(t)-i))/sr
        y[i:i+len(tt)] += .9*np.sin(2*np.pi*(50+80*np.exp(-tt*30))*tt)*np.exp(-tt*12)
    third = 2**((3 if minor else 4)/12); fifth = 2**(7/12)
    for f in [root, root*third, root*fifth, root*2, root*2*third]: y += .08*np.sin(2*np.pi*f*t)
    y += .15*np.sin(2*np.pi*root/2*t); y /= np.max(np.abs(y))*1.1
    with wave.open(os.path.join(D, name), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.stack([y, y], 1)*32767).astype('<i2').tobytes())
track('Prueba - A menor 124.wav', 124, 220, True); track('Prueba - C mayor 128.wav', 128, 261.63, False)
track('Prueba - E menor 126.wav', 126, 164.81, True); track('Prueba - F mayor 95.wav', 95, 174.61, False)
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30', '-i', os.path.join(D, 'Prueba - C mayor 128.wav'),
                '-t', '20', '-c:v', 'libvpx', '-b:v', '800k', '-c:a', 'libopus', '-shortest', os.path.join(D, 'Video - Club 128.webm')], check=True)
tag = lambda t, d: t.encode()+struct.pack('>I', len(d))+d; u = lambda s: s.encode('utf-16-be')
crate = tag('vrsn', u('1.0/Serato ScratchLive Crate'))
for f in ['Music/Prueba - A menor 124.wav', 'Music/Prueba - E menor 126.wav']: crate += tag('otrk', tag('ptrk', u(f)))
open(os.path.join(D, 'House%%Deep.crate'), 'wb').write(crate)
open(os.path.join(D, 'Warmup.m3u'), 'w').write('#EXTM3U\nC:\\Music\\Prueba - F mayor 95.wav\nC:\\Music\\Prueba - C mayor 128.wav\n')
open(os.path.join(D, 'rekordbox.xml'), 'w').write('''<?xml version="1.0" encoding="UTF-8"?><DJ_PLAYLISTS Version="1.0.0"><COLLECTION Entries="2">
<TRACK TrackID="11" Name="A menor 124" Artist="Prueba" AverageBpm="124.00" Tonality="Am" Location="file://localhost/Users/dj/Music/Prueba%20-%20A%20menor%20124.wav"/>
<TRACK TrackID="12" Name="C mayor 128" Artist="Prueba" AverageBpm="128.00" Tonality="C" Location="file://localhost/Users/dj/Music/Prueba%20-%20C%20mayor%20128.wav"/>
</COLLECTION><PLAYLISTS><NODE Type="0" Name="ROOT" Count="1"><NODE Name="Sábado pico" Type="1" KeyType="0" Entries="2"><TRACK Key="12"/><TRACK Key="11"/></NODE></NODE></PLAYLISTS></DJ_PLAYLISTS>''')
print('Archivos de prueba en', D)

# --- hot cues y beatgrid: rekordbox (POSITION_MARK/TEMPO), VirtualDJ (Poi) y Serato (GEOB en MP3) ---
open(os.path.join(D, 'rekordbox-cues.xml'), 'w').write('''<?xml version="1.0" encoding="UTF-8"?><DJ_PLAYLISTS Version="1.0.0"><COLLECTION Entries="1">
<TRACK TrackID="21" Name="F mayor 95" Artist="Prueba" AverageBpm="95.00" Tonality="F" Location="file://localhost/Users/dj/Music/Prueba%20-%20F%20mayor%2095.wav">
<TEMPO Inizio="0.123" Bpm="95.00" Metro="4/4" Battito="1"/>
<POSITION_MARK Name="" Type="0" Start="1.250" Num="-1"/>
<POSITION_MARK Name="Drop" Type="0" Start="4.000" Num="0" Red="230" Green="40" Blue="40"/>
<POSITION_MARK Name="Break" Type="0" Start="8.500" Num="1" Red="40" Green="200" Blue="40"/>
<POSITION_MARK Name="Final" Type="0" Start="30.000" Num="5"/>
<POSITION_MARK Name="Vocal" Type="4" Start="12.000" End="14.526" Num="2" Red="40" Green="40" Blue="230"/>
<POSITION_MARK Name="Outro" Type="4" Start="40.000" End="45.053" Num="-1"/>
</TRACK></COLLECTION><PLAYLISTS><NODE Type="0" Name="ROOT" Count="0"/></PLAYLISTS></DJ_PLAYLISTS>''')
open(os.path.join(D, 'database.xml'), 'w').write('''<?xml version="1.0" encoding="UTF-8"?><VirtualDJ_Database Version="2023">
<Song FilePath="C:\\\\Music\\\\Prueba - E menor 126.wav" FileSize="1"><Tags Author="Prueba" Title="E menor 126"/><Scan Bpm="0.476190" Key="Em"/>
<Poi Pos="0.200" Type="beatgrid"/><Poi Name="Intro" Pos="3.300" Num="1" Type="cue"/><Poi Name="Subida" Pos="12.000" Num="3" Type="cue"/><Poi Name="Bucle" Pos="20.000" Size="1.905" Type="loop"/></Song></VirtualDJ_Database>''')
import base64
mp3 = os.path.join(D, 'Serato - A menor 124.mp3')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(D, 'Prueba - A menor 124.wav'), '-t', '30', '-id3v2_version', '0', '-write_id3v1', '0', '-b:a', '128k', mp3], check=True)
def ss(n): return bytes([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127])
def frame(fid, data): return fid.encode() + ss(len(data)) + b'\0\0' + data
def geob(desc, payload): return frame('GEOB', b'\0application/octet-stream\0\0' + desc.encode() + b'\0' + payload)
def cue(idx, ms, rgb, name):
    d = b'\0' + bytes([idx]) + struct.pack('>I', ms) + b'\0' + bytes(rgb) + b'\0\0' + name.encode() + b'\0'
    return b'CUE\0' + struct.pack('>I', len(d)) + d
def loop(idx, a, z, rgb, name):
    d = b'\0' + bytes([idx]) + struct.pack('>II', a, z) + b'\xff\xff\xff\xff\0' + bytes(rgb) + b'\0\0' + name.encode() + b'\0'
    return b'LOOP\0' + struct.pack('>I', len(d)) + d
def markers2(*entries):
    """contenido del GEOB «Serato Markers2»: 01 01 + base64 (líneas de 72) de 01 01 + entradas"""
    b64 = base64.b64encode(b'\x01\x01' + b''.join(entries) + b'\0').rstrip(b'=')
    return b'\x01\x01' + b'\n'.join(b64[i:i + 72] for i in range(0, len(b64), 72)) + b'\0'
def beatgrid(first, bpm): return b'\x01\x00' + struct.pack('>I', 1) + struct.pack('>ff', first, bpm) + b'\0'
def serato_b64(desc, payload):
    """FLAC / M4A: base64 de «application/octet-stream\\0\\0<desc>\\0» + el contenido del GEOB"""
    return base64.b64encode(b'application/octet-stream\0\0' + desc.encode() + b'\0' + payload).decode()
inner_m2 = markers2(cue(0, 2000, (0xcc, 0, 0), 'Verso'), cue(2, 6500, (0, 0x88, 0xcc), 'Estribillo'), loop(0, 8000, 9935, (0x27, 0xaa, 0xe1), 'Bucle 4'))
grid = beatgrid(0.05, 124.0)
frames = frame('TIT2', b'\x03A menor 124\0') + frame('TPE1', b'\x03Serato\0') + geob('Serato Markers2', inner_m2) + geob('Serato BeatGrid', grid)
data = open(mp3, 'rb').read()
open(mp3, 'wb').write(b'ID3\x04\x00\x00' + ss(len(frames)) + frames + data)

# --- Serato en FLAC (comentarios VORBIS) y M4A (átomos ----:com.serato.dj:*) ---
src = os.path.join(D, 'Prueba - C mayor 128.wav')
m2 = markers2(cue(1, 3000, (0xcc, 0x88, 0), 'Entrada'), loop(0, 10000, 11875, (0xe1, 0x27, 0xaa), 'Groove'))
flac = os.path.join(D, 'Serato - C mayor 128.flac')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-t', '30', '-metadata', 'TITLE=C mayor 128', '-metadata', 'ARTIST=Serato FLAC',
                '-metadata', 'SERATO_MARKERS_V2=' + serato_b64('Serato Markers2', m2), '-metadata', 'SERATO_BEATGRID=' + serato_b64('Serato BeatGrid', beatgrid(0.07, 128.0)), flac], check=True)
m4a = os.path.join(D, 'Serato - F mayor 95.m4a')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(D, 'Prueba - F mayor 95.wav'), '-t', '30', '-map_metadata', '-1', '-c:a', 'aac', '-b:a', '96k', m4a], check=True)
def box(t, d): return struct.pack('>I', 8 + len(d)) + t.encode('latin-1') + d
def text(t, v): return box(t, box('data', struct.pack('>II', 1, 0) + v.encode()))
def free(name, v): return box('----', box('mean', b'\0\0\0\0com.serato.dj') + box('name', b'\0\0\0\0' + name.encode()) + box('data', struct.pack('>II', 1, 0) + v.encode()))
m2b = markers2(cue(0, 5000, (0, 0xcc, 0), 'Golpe'), loop(1, 15000, 17526, (0x88, 0, 0xcc), 'Coro'))
ilst = box('ilst', text('\xa9nam', 'F mayor 95') + text('\xa9ART', 'Serato M4A') + free('markersv2', serato_b64('Serato Markers2', m2b)) + free('beatgrid', serato_b64('Serato BeatGrid', beatgrid(0.11, 95.0))))
udta = box('udta', box('meta', b'\0\0\0\0' + box('hdlr', b'\0' * 8 + b'mdirappl' + b'\0' * 9) + ilst))
data = open(m4a, 'rb').read(); out = b''; p = 0
while p < len(data):  # moov (normalmente al final) sin su udta, más la nuestra: no mueve mdat
    n, t = struct.unpack('>I4s', data[p:p + 8])
    if t == b'moov':
        body, q, kids = data[p + 8:p + n], 0, b''
        while q < len(body):
            m, u = struct.unpack('>I4s', body[q:q + 8]); kids += b'' if u == b'udta' else body[q:q + m]; q += m
        assert p + n == len(data) or data.find(b'mdat') < p, 'moov antes de mdat'
        out += box('moov', kids + udta)
    else: out += data[p:p + n]
    p += n
open(m4a, 'wb').write(out)
