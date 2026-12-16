# FusiónDJ (prototipo)

Software de DJ en el navegador que junta lo mejor de **Serato**, **rekordbox** y **VirtualDJ**.
El análisis comparativo está en [ANALISIS.md](ANALISIS.md).

## Cómo usarlo
1. Abre `dj/index.html` en **Chrome, Edge u Opera** (Web MIDI no funciona en Firefox ni Safari).
   Para que se cargue el pack de ejemplo automáticamente, sírvelo por HTTP: `python3 -m http.server` dentro de `dj/` y entra en `http://localhost:8000`.
2. Arrastra tu música (MP3, WAV, FLAC…) o pulsa **+ Añadir música**. Se analizan BPM, tonalidad (Camelot) y energía **en tu ordenador**: no se sube nada.
3. Opcional: **Importar rekordbox / VirtualDJ (XML)** para reutilizar sus BPM y tonalidades. Las etiquetas que Serato escribe en los MP3 se leen solas.
4. Si tienes auriculares, elige el modo en **Salidas de audio** y pulsa **🎧 CUE** en el canal que quieras preescuchar.
5. Carga temas en los decks A y B y mezcla. El panel **¿Qué pongo ahora?** te propone los siguientes temas.

## Funciones
**Mezcla**
- 2 decks: play, cue, sync con alineación de beat, 4 hot cues (se guardan por canción), loops de 1/2/4/8 beats, tempo ±8/16/50 %, jog y forma de onda con beatgrid.
- **Key lock**, key shift de ±6 semitonos y **KEY SYNC**.
- Mezclador: ganancia, EQ de 3 bandas, filtro LPF/HPF, faders con vúmetro, crossfader con 3 curvas y limitador en el master.
- **Pre-escucha con auriculares (🎧 CUE):** controlador de 4 salidas, otro dispositivo o split mono.

**Efectos (los más usados por los DJ)**
- Efectos de deck: **BRAKE**, **BACKSPIN**, **ECHO OUT**, **ROLL** ½ · ¼ · ⅛ y **CENSOR**. ROLL y CENSOR funcionan mientras mantienes pulsado y, al soltar, el tema sigue donde iba (modo *slip*).
- 13 efectos incluidos: eco, ping-pong, reverb, flanger, phaser, filtro automático, *noise* (subida), chorus, vinilo lo-fi, bitcrusher, distorsión y gate. Se pueden añadir packs `.json` o reverbs `.wav` desde un archivo o una URL.

**Vídeo**
- Añade vídeos (MP4/WebM/MOV) como si fueran canciones: el vídeo sigue al deck (tempo, cues, loops, efectos).
- Mezclador de vídeo: sigue al crossfader, va automático o fija un deck. Si un deck no tiene vídeo, muestra visuales que reaccionan al audio (barras o círculo). Título en pantalla opcional.
- **📺 Proyectar** abre una ventana para el proyector o una segunda pantalla (doble clic = pantalla completa).

**Biblioteca y sugerencias**
- Analiza BPM, tonalidad (Camelot) y energía en segundo plano (*Web Worker*), sin subir nada a internet.
- Importa de **rekordbox** (XML con colección y playlists), **Serato** (crates `.crate` y etiquetas BPM/tonalidad de los MP3) y **VirtualDJ** (`database.xml` y listas `.m3u`).
- Panel **¿Qué pongo ahora?**: BPM, armonía y energía, con modos para mantener, subir o bajar energía.
- Exporta el historial de la sesión (setlist).

**Controladores**
- **MIDI universal:** todos los controladores a la vez, **MIDI Learn** en cualquier control, botones momentáneos, mapeos exportables.
- **Luces LED:** los botones asignados se encienden en el controlador (play, cues, loops, CUE de auriculares, FX…) si el controlador acepta MIDI de vuelta por la misma nota.

**Seguridad en vivo**
- 🛡️ **Protección de deck en vivo:** cargar un tema en un deck que está sonando pide pulsar «Cargar» dos veces en 3 s.
- Cargar o analizar un tema no detiene el otro deck: el tema sigue sonando mientras el nuevo se decodifica.
- Aviso al cerrar la pestaña si hay algo sonando.
- Marca **EN VIVO** en el deck que se oye en la pista.

**Fácil de usar**
- Guía de bienvenida (❓ Guía), **modo sencillo** que oculta lo avanzado, ayudas al pasar el ratón y panel de **compatibilidad** del navegador.
- Sampler de 4 pads, grabación de la mezcla, atajos de teclado.

## Safari
| Función | Safari (Mac) | Safari (iPhone/iPad) |
|---|---|---|
| Mezclar, efectos, key lock, vídeo, proyección, grabar | ✅ | ✅ (pantalla pequeña) |
| Controladores MIDI | ❌ Safari no trae MIDI web. **Solución:** extensión «Web MIDI for Safari» (Safari 18.4 o posterior); FusiónDJ la usa sin cambios | ❌ |
| Elegir salida de audio (otro dispositivo) | ❌ Usa un controlador de 4 salidas (modo «salidas 3-4») o «split mono» | ❌ |

Para tener MIDI de serie en Mac, usa **Chrome** o **Edge**. Otra opción a futuro: empaquetar FusiónDJ como **app de escritorio** (Tauri o Electron), que trae MIDI propio y también permitiría plugins VST.

**Ajustes que ya hice para Safari:** faders verticales compatibles, sesión de audio en modo reproducción (para que suene con el iPhone en silencio, Safari 16.4+), grabación en formato `.m4a`, pantalla completa con prefijo `webkit` y avisos claros cuando algo no está disponible.

## Pruebas
`pruebas/prueba-general.js` comprueba 33 puntos: análisis, listas, protección, sync, loops, los 20 efectos, efectos de deck, key lock, auriculares, MIDI (con LED), vídeo y proyector, grabación, modo sencillo y Safari simulado.
```
cd dj && python3 -m http.server 8765 &
python3 pruebas/generar-archivos.py && node pruebas/prueba-general.js
```

## Formato de pack de efectos
```json
{ "name": "Mi pack", "author": "yo",
  "effects": [ { "name": "Eco", "type": "delay", "params": { "beats": 0.75, "feedback": 0.5 } },
               { "name": "Iglesia", "type": "reverb", "ir": "iglesia.wav" } ] }
```
Tipos: `delay`, `reverb`, `flanger`, `phaser`, `autofilter`, `crush`, `dist`, `gate`.
Las rutas `ir` se resuelven respecto al `.json`. Al descargar por URL, el servidor tiene que permitir CORS.

## Hoja de ruta (siguiente fase)
- Key lock de mayor calidad para cambios grandes de tempo (más de ±16 %): vocoder de fase o la librería Rubber Band compilada a WebAssembly.
- Stems (separar voz y batería) con un modelo de IA en ONNX/WebGPU.
- Leer crates de Serato (`_Serato_/Subcrates/*.crate`) y cues/beatgrids de rekordbox.
- Salida MIDI para encender los LED de los controladores; mapeos predefinidos de controladores populares.
- Versión de escritorio (JUCE o Electron) para cargar plugins **VST3/AU** de verdad.
