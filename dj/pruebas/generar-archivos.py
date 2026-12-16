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
</TRACK></COLLECTION><PLAYLISTS><NODE Type="0" Name="ROOT" Count="0"/></PLAYLISTS></DJ_PLAYLISTS>''')
open(os.path.join(D, 'database.xml'), 'w').write('''<?xml version="1.0" encoding="UTF-8"?><VirtualDJ_Database Version="2023">
<Song FilePath="C:\\\\Music\\\\Prueba - E menor 126.wav" FileSize="1"><Tags Author="Prueba" Title="E menor 126"/><Scan Bpm="0.476190" Key="Em"/>
<Poi Pos="0.200" Type="beatgrid"/><Poi Name="Intro" Pos="3.300" Num="1" Type="cue"/><Poi Name="Subida" Pos="12.000" Num="3" Type="cue"/></Song></VirtualDJ_Database>''')
import base64
mp3 = os.path.join(D, 'Serato - A menor 124.mp3')
subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(D, 'Prueba - A menor 124.wav'), '-t', '30', '-id3v2_version', '0', '-write_id3v1', '0', '-b:a', '128k', mp3], check=True)
def ss(n): return bytes([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127])
def frame(fid, data): return fid.encode() + ss(len(data)) + b'\0\0' + data
def geob(desc, payload): return frame('GEOB', b'\0application/octet-stream\0\0' + desc.encode() + b'\0' + payload)
def cue(idx, ms, rgb, name):
    d = b'\0' + bytes([idx]) + struct.pack('>I', ms) + b'\0' + bytes(rgb) + b'\0\0' + name.encode() + b'\0'
    return b'CUE\0' + struct.pack('>I', len(d)) + d
inner = b'\x01\x01' + cue(0, 2000, (0xcc, 0, 0), 'Verso') + cue(2, 6500, (0, 0x88, 0xcc), 'Estribillo') + b'\0'
b64 = base64.b64encode(inner).rstrip(b'=')
b64 = b'\n'.join(b64[i:i + 72] for i in range(0, len(b64), 72))
grid = b'\x01\x00' + struct.pack('>I', 1) + struct.pack('>ff', 0.05, 124.0) + b'\0'
frames = frame('TIT2', b'\x03A menor 124\0') + frame('TPE1', b'\x03Serato\0') + geob('Serato Markers2', b'\x01\x01' + b64 + b'\0') + geob('Serato BeatGrid', grid)
data = open(mp3, 'rb').read()
open(mp3, 'wb').write(b'ID3\x04\x00\x00' + ss(len(frames)) + frames + data)
