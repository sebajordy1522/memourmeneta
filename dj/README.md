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
- 2 decks: play, cue, sync con alineación de beat, 4 hot cues, loops de 1/2/4/8 beats, tempo ±8/16/50 %, jog, forma de onda con beatgrid.
- **Pre-escucha con auriculares (🎧 CUE):** oye un deck antes de que suene en la pista, con mezcla Cue↔Master, volumen y vúmetro propios. Tres modos: controlador de 4 salidas (auriculares por las salidas 3-4), otro dispositivo de audio, o split mono con cable divisor (izq. = cue, der. = master). La configuración se guarda.
- Mezclador: ganancia, EQ de 3 bandas, filtro LPF/HPF, faders con vúmetro, crossfader con 3 curvas, limitador en el master.
- **MIDI universal:** conecta todos los controladores a la vez, **MIDI Learn** en cualquier control, mapeo exportable e importable (JSON) para compartir.
- **Packs de efectos:** 9 efectos incluidos, más packs `.json` o reverbs `.wav` (respuestas de impulso) descargados de la web, desde archivo o URL.
- **Sugerencias:** puntúa BPM (con mitad/doble), compatibilidad armónica Camelot y energía, con modos para mantener, subir o bajar energía. Baja la nota de los temas ya tocados.
- Sampler de 4 pads (bocina, sirena, láser, explosión, o tus propios sonidos con Mayús+clic).
- Grabación de la mezcla a archivo.
- **Key lock (🔒):** cambia el tempo sin cambiar el tono. **Key shift** de ±6 semitonos y **KEY SYNC**, que busca el ajuste mínimo para que un tema case armónicamente con el otro deck. La tonalidad mostrada y las sugerencias tienen en cuenta el tempo, el key lock y el key shift.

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
