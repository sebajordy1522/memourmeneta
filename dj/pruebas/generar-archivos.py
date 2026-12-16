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
