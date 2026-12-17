# FusiónDJ (prototipo)

Software de DJ en el navegador que junta lo mejor de **Serato**, **rekordbox** y **VirtualDJ**.
El análisis comparativo está en [ANALISIS.md](ANALISIS.md).

## Cómo usarlo
1. Abre `dj/index.html` en **Chrome, Edge u Opera** (Web MIDI no funciona en Firefox ni Safari).
   Para que se cargue el pack de ejemplo y los stems vayan rápido, sírvelo con `python3 servidor.py` dentro de `dj/` y entra en `http://localhost:8000`.
2. Arrastra tu música (MP3, WAV, FLAC…) o pulsa **+ Añadir música**. Se analizan BPM, tonalidad (Camelot) y energía **en tu ordenador**: no se sube nada.
3. Opcional: **Importar rekordbox / VirtualDJ (XML)** para reutilizar sus BPM y tonalidades. Las etiquetas que Serato escribe en los MP3, FLAC y M4A se leen solas.
4. Si tienes auriculares, elige el modo en **Salidas de audio** y pulsa **🎧 CUE** en el canal que quieras preescuchar.
5. Carga temas en los decks A y B y mezcla. El panel **¿Qué pongo ahora?** te propone los siguientes temas.

**Instalador todo en uno (recomendado):** descarga el de tu sistema en la página **Releases** del repositorio (o en **Actions** → «Instaladores» → **Artifacts**): `FusionDJ-Instalador-….exe` (Windows), `FusionDJ-…-mac-x64.dmg` (Mac con Intel) o `FusionDJ-…-mac-arm64.dmg` (Mac con Apple Silicon: M1, M2…) o `FusionDJ-….AppImage` (Linux). Trae FusiónDJ y el **Puente VST** dentro: al abrir la app se abre el puente minimizado y se conecta solo; al cerrarla, se cierra. Busca actualizaciones al arrancar: en Windows y Linux se descargan solas y se instalan al cerrar; en Mac avisa y abre la descarga. No está firmado: en Windows, si sale «Windows protegió su PC», pulsa «Más información» → «Ejecutar de todas formas»; en Mac, la primera vez clic derecho → «Abrir» (o en Terminal: `xattr -dr com.apple.quarantine /Applications/FusionDJ.app`). La app de Mac lleva firma «ad-hoc» (sin certificado), que es lo mínimo que exige Apple Silicon para abrirla.

Para publicar una versión nueva: sube `version` en `escritorio/package.json` (por ejemplo a 1.0.1) y luego `git tag v1.0.1 && git push origin v1.0.1`; GitHub crea los tres instaladores y los publica.

**Versión de escritorio (Windows, macOS y Linux):** la carpeta `escritorio/` convierte FusiónDJ en una aplicación con su propia ventana (Electron). Funciona sin servidor ni navegador, con los stems a toda velocidad, y no pide permiso cada vez para MIDI, las Traktor (HID) ni las entradas del DVS. «Conectar Traktor» elige sola la controladora y el proyector se abre en otra ventana.
```
cd dj/escritorio
npm install
npm start            # abrir la app
npm run dist         # crear el instalador del sistema donde lo ejecutes (.exe, .dmg o AppImage)
```
El instalador de Windows se crea en Windows y el de macOS en un Mac (`npm run dist:win`, `npm run dist:mac`). Para distribuir en Mac sin avisos hace falta firmar la app con una cuenta de desarrollador de Apple.

## Funciones
**Mezcla**
- **Vista Serato** (la de inicio; selector «Vista Serato / Vista clásica» arriba, se recuerda): las formas de onda de todos los decks van en una franja arriba, a todo lo ancho, con colores por frecuencia como en Serato (graves rojo, medios verde, agudos azul), con título, BPM, tono y tiempo restante de cada deck; tonos grises neutros y el plato del deck gira con la música. Con 4 decks se ve abajo el deck activo de cada lado (se cambia con el botón DECK de la controladora o con un clic en la franja).
- **2 o 4 decks** (selector «2 decks / 4 decks» arriba, se recuerda): con 4, A y C van a la izquierda y B y D a la derecha, con 4 canales en el mezclador (orden C A B D, como en las mesas Pioneer) y en cada canal se elige el lado del crossfader (izquierda, sin crossfader o derecha). Al pasar a 2 decks, C y D se paran. SYNC y KEY SYNC se igualan con el deck que más suena.
- En cada deck: play, cue, sync con alineación de beat, 8 pads por deck con modos como en Serato (HOT CUE con 8 hot cues que se guardan por canción, ROLL, SALTOS, SLICER y SAMPLER), loops de 1/2/4/8 beats con AUTO, ½X, 2X, IN/OUT, RELOOP y SLIP, 3 efectos encadenados por deck (FX 1/2/3), tempo ±8/16/50 %, jog y forma de onda con beatgrid.
- **Key lock** con dos motores, key shift de ±6 semitonos y **KEY SYNC**. **Normal** (granos alineados) conserva la pegada de la batería; **HQ** (vocoder de fase con bloqueo de fase) deja voces y melodías mucho más limpias en cambios grandes: en las pruebas, un acorde desplazado sale con 38–45 dB de pureza frente a unos 6 dB del motor Normal. **Auto** usa HQ cuando el rango de tempo es ±16 % o ±50 %. HQ añade ~93 ms de retraso, que SYNC compensa; si el motor cambia con el tema sonando, se recupera solo con un empujón suave e inaudible para no descuadrar la mezcla.
- Mezclador: ganancia, EQ de 3 bandas, filtro LPF/HPF, faders con vúmetro, crossfader con 3 curvas y limitador en el master.
- **Pre-escucha con auriculares (🎧 CUE):** controlador de 4 salidas, otro dispositivo o split mono.

**Efectos (los más usados por los DJ)**
- Efectos de deck: **BRAKE**, **BACKSPIN**, **ECHO OUT**, **ROLL** ½ · ¼ · ⅛ y **CENSOR**. ROLL y CENSOR funcionan mientras mantienes pulsado y, al soltar, el tema sigue donde iba (modo *slip*).
- 13 efectos incluidos: eco, ping-pong, reverb, flanger, phaser, filtro automático, *noise* (subida), chorus, vinilo lo-fi, bitcrusher, distorsión y gate. Se pueden añadir packs `.json` o reverbs `.wav` desde un archivo o una URL.
- **Plugins VST3/AU de verdad (puente):** abre el programa **FusionDJ Puente VST** (carpeta `puente-vst/`, hecho con JUCE) y pulsa «🔌 Conectar puente» en «Packs de efectos». Tus plugins VST3 (y Audio Units en Mac) aparecen en el FX de los decks; «🎛️ Plugin» abre su ventana original. Sus ajustes se guardan en tu equipo y vuelven la próxima vez que lo cargas, aunque los hayas cambiado en su ventana. Bajo el FX salen 4 controles «Plugin»: eliges qué parámetro mueve cada uno y, con MIDI Learn, los asignas a los knobs de tu controlador. Añade unos 27 ms de latencia a ese deck mientras el efecto está activo, con el original y el procesado alineados. Funciona en el navegador y en la app de escritorio. Descarga o compilación en [puente-vst/LEEME.md](puente-vst/LEEME.md).
- **Plugins WAM 2.0 (WebAudioModules):** el formato abierto de plugins de audio para la web. Pega la URL del `index.js` de un plugin en «Packs de efectos» y pulsa «Descargar». Aparece en el FX de los decks; «Parámetro» mueve su primer control y **🎛️ Plugin** abre su interfaz. Los plugins añadidos se recuerdan. Se incluye uno de ejemplo, «Eco de cinta» (`plugins/eco-cinta/`), que sirve también de plantilla para hacer los tuyos. El sitio del plugin tiene que permitir cargarlo (CORS).

**Vídeo**
- Añade vídeos (MP4/WebM/MOV) como si fueran canciones: el vídeo sigue al deck (tempo, cues, loops, efectos).
- Mezclador de vídeo: sigue al crossfader, va automático o fija un deck. Si un deck no tiene vídeo, muestra visuales que reaccionan al audio (barras o círculo). Título en pantalla opcional.
- **📺 Proyectar** abre una ventana para el proyector o una segunda pantalla (doble clic = pantalla completa).

**Biblioteca y sugerencias**
- Analiza BPM, tonalidad (Camelot) y energía en segundo plano (*Web Worker*), sin subir nada a internet.
- Importa de **rekordbox** (XML con colección y playlists), **Serato** (crates `.crate` y etiquetas BPM/tonalidad de los MP3, FLAC y M4A) y **VirtualDJ** (`database.xml` y listas `.m3u`).
- Panel **¿Qué pongo ahora?**: BPM, armonía y energía, con modos para mantener, subir o bajar energía.
- Exporta el historial de la sesión (setlist).
- **Listas inteligentes** (como las Smart Crates de Serato o las Intelligent Playlists de rekordbox): se rellenan solas. Ya vienen «⚡ Encaja con lo que suena» (BPM a ±6 % y tono compatible con el deck que más suena, ordenada por lo que mejor encaja y al día mientras mezclas), «🕘 Tocadas en esta sesión», «🆕 Sin tocar todavía» y «📍 Con hot cues o loops importados». Con «＋ Inteligente» creas las tuyas con reglas de BPM, tonos Camelot, energía, texto, dentro de una lista importada, solo sin tocar o solo con cues; se guardan para la próxima vez.

**Controladores**
- **MIDI universal:** todos los controladores a la vez, **MIDI Learn** en cualquier control, botones momentáneos, mapeos exportables.
- **Hot cues y beatgrid importados:** trae los hot cues A-D (con nombre y color), el memory cue y la rejilla de beats de **rekordbox** (XML), **VirtualDJ** (`database.xml`) y **Serato** (guardados dentro de los MP3, FLAC y M4A/AAC). Los temas con datos importados llevan 📍; si ya pusiste cues propios, se respetan.
- **Loops guardados importados:** los loops de Serato (dentro del archivo), los hot loops y memory loops de rekordbox (XML) y los loops guardados de VirtualDJ (`database.xml`) aparecen en la fila «Loops guardados» del deck (hasta 8, con su nombre y color) y como una franja en la forma de onda. Un clic activa el loop (si estás fuera, salta a su inicio) y otro clic lo suelta. En rekordbox, el hot cue que era un hot loop también activa su loop. Se pueden asignar a un controlador con MIDI Learn. En algunos MP3 puede haber un desfase de unos milisegundos según el decodificador.
- **Scratch:** con **VINYL** encendido, tocar el jog del controlador y girarlo mueve el tema como un disco (también hacia atrás); al soltar sigue sonando desde ahí. Con el ratón: arrastra el JOG de la pantalla. Cada mapeo listo conoce la resolución de su jog.
- **Mapeos listos (se reconocen solos):** Pioneer DDJ-200, DDJ-400, DDJ-FLX4, DDJ-SB2 y DDJ-SB3 · Native Instruments Traktor Kontrol X1 (MIDI) · Numark Mixtrack Pro 3, Mixtrack Pro FX, Mixtrack Platinum FX, Party Mix y DJ2GO2 Touch · Hercules DJControl Inpulse 200, 300 y 500, Starlight, MIX y Jogvision, DJ Console RMX2 · Denon DJ MC4000 y MC7000 · Reloop Mixage, Beatmix 2/4 MK2 y Terminal Mix 2/4 · Korg KAOSS DJ · Stanton DJC.4. La **DDJ-SB3** funciona como en Serato DJ Lite: los botones de modo (HOT CUE, ROLL, SLICER, SAMPLER; con SHIFT: SALTOS, ROLL, SLICER) cambian los 8 pads, FX 1/2/3 encienden los tres efectos del deck (SHIFT + botón = siguiente efecto, perilla LEVEL/DEPTH), AUTO LOOP, ½X/2X, SHIFT + ½X/2X = IN/OUT, SHIFT + AUTO LOOP = RELOOP, SHIFT + VINYL = SLIP, SHIFT + KEY LOCK = rango de tempo, SHIFT + CUE = al inicio, SHIFT + PLAY = al revés y SHIFT + fader del canal = fader start (subirlo desde 0 arranca, bajarlo a 0 para y vuelve); FX FADE, PAD SCRATCH y TRANS los hace la propia controladora. El botón **DECK** pasa a las cubiertas 3 y 4 (activa los 4 decks solo); los botones de efectos manejan el deck activo de cada lado (también se elige con un clic en la letra del deck). Incluyen play, cue, sync, CUE de auriculares, cargar, volumen, EQ, filtro, tempo, jog (scratch y pitch bend), hot cues (y borrarlos con SHIFT), loops, sampler, navegador y crossfader. En los controladores con 8 pads, los pads 5-8 del modo HOT CUE hacen BRAKE, BACKSPIN, ECHO OUT y ROLL. El selector «🎛️» permite elegir el modelo a mano o desactivarlo; lo que asignes con MIDI Learn tiene prioridad. Los mapeos están en `controladores.js` (números MIDI tomados de los mapeos libres de [Mixxx](https://github.com/mixxxdj/mixxx)).
- **Native Instruments Traktor Kontrol S2 MK1, S2 MK2, S2 MK3, S3, S4 MK2 y Z1 (HID, no MIDI):** pulsa «🎚️ Conectar Traktor» y elige la controladora; la próxima vez se conecta sola. Funciona en Chrome, Edge u Opera de computador (WebHID); Safari y los móviles no tienen WebHID. Cierra Traktor Pro antes, porque solo un programa puede usarla a la vez. Mapeo: play, cue, sync (SHIFT + SYNC = key lock), pads 1-4 = hot cues (SHIFT + pad = borrar), LOOP IN/OUT = loop de 4/8 tiempos (con SHIFT: 1/2), FLUX (MK2) o RESET (MK1) = VINYL, REMIX/SAMPLES = roll ¼ (con SHIFT: censura), CUE de auriculares, LOAD, volumen, EQ, ganancia, pitch, crossfader, mezcla de auriculares, volumen del sampler, encoder de navegación y la unidad FX 1 para el deck A y la 2 para el deck B. Jog: en la MK2 tocar arriba y girar = scratch (con VINYL), girar el borde = empujar el tema; en la MK1 se pisa el jog (sensor de presión, calibrado con los datos de fábrica del aparato). Las luces de botones y pads se encienden, los medidores VU del aparato muestran el nivel de cada deck y la luz SYNC queda encendida mientras los dos decks van al mismo tempo. En la S2 MK3 y la S3 los botones HOT CUE / SAMPLES cambian los pads: hot cues 1-4 y BRAKE, BACKSPIN, ECHO OUT y ROLL en 5-8, o el sampler. En la S3 y la S4 MK2 se usan los canales 1 y 2 (decks A y B). La Z1 es solo mezclador (ganancia, EQ, filtro, volumen, crossfader y auriculares). MIDI Learn también funciona con sus botones. El mapeo está en `controladores-hid.js` (posiciones de los bytes tomadas de los scripts HID de Mixxx).
- **DVS (vinilos o CD con código de tiempo):** en el panel «💿 DVS» eliges para cada deck la tarjeta de sonido, las entradas (1-2, 3-4…), el tipo de vinilo de control (**Serato** CV02.5/CD a 1 kHz, **Traktor Scratch** a 2 kHz, **Traktor Scratch MK2** (vinilo a 2,5 kHz y CD a 3 kHz), **Pioneer rekordbox DVS**, **MixVibes** y **Algoriddim djay**), 33 o 45 rpm y el modo. El plato manda: velocidad, sentido, scratch, paradas y aguja levantada.
  - **Absoluto** (por defecto, como ABS en Serato): lee la posición de la aguja en el disco, con precisión de milisegundos. Soltar la aguja en otra parte del disco salta a ese punto del tema, y el deck se mantiene pegado al vinilo aunque el plato no vaya exacto. Reconoce solo la cara del disco (Serato A/B/CD, Traktor A/B, Traktor MK2 A/B, Pioneer A/B, djay A/B). Al pulsar un hot cue, un loop o la forma de onda pasa a relativo, como en Serato (vuelves con el selector).
  - **Relativo** (como REL en Serato): solo cuenta el movimiento; la aguja no manda la posición y los hot cues y loops funcionan siempre.
  - Si los cables están cruzados se corrige solo al empezar (o con «⇄»). Para usar entradas 3-4 hace falta una tarjeta de 4 canales y Chrome o Edge; Safari suele dar solo 2 canales. Los datos de cada formato (semillas y taps de la secuencia) son los del proyecto libre xwax; el código es propio.
- **Luces LED:** los botones asignados se encienden en el controlador (play, cues, loops, CUE de auriculares, FX…) si el controlador acepta MIDI de vuelta por la misma nota.

**Seguridad en vivo**
- 🛡️ **Protección de deck en vivo:** cargar un tema en un deck que está sonando pide pulsar «Cargar» dos veces en 3 s.
- Cargar o analizar un tema no detiene el otro deck: el tema sigue sonando mientras el nuevo se decodifica.
- Aviso al cerrar la pestaña si hay algo sonando.
- Marca **EN VIVO** en el deck que se oye en la pista.

**Fácil de usar**
- Guía de bienvenida (❓ Guía), **modo sencillo** que oculta lo avanzado, ayudas al pasar el ratón y panel de **compatibilidad** del navegador.
- **Al terminar la canción** (selector en la barra de arriba, se recuerda): «⏹ parar» (auto stop, el deck se detiene) o «▶ Autoplay» (como en Serato: carga y toca en el mismo deck la siguiente canción de la lista que ves en la biblioteca, saltándose la que ya está en el otro deck).
- Sampler de 8 sonidos: vienen 8 de fábrica y cada uno se puede cambiar por uno tuyo (clic derecho en el pad o arrastrar un archivo); se guardan para la próxima vez. Grabación de la mezcla, atajos de teclado.

## Stems (separar voz, batería, bajo y melodía)
Cada deck tiene la fila **STEMS**: pulsa **Separar** y, en segundo plano, un modelo de IA (HTDemucs, licencia MIT) divide el tema en **VOZ**, **BATERÍA**, **BAJO** y **MELODÍA**. Luego puedes silenciar cada parte, o usar **ACAPELLA** (solo voz) e **INSTRUMENTAL** (sin voz). El cambio ocurre sin cortar la música.
- Todo pasa **en tu ordenador**: la canción no se sube a ningún sitio.
- La **primera vez** se descargan el motor (onnxruntime-web, de cdn.jsdelivr.net) y el modelo (de huggingface.co). Quedan guardados en el navegador.
- **Dos modelos**, en el selector junto a «Preparar motor»: **Completo** (HTDemucs, ~180 MB, lo mejor con GPU) y **Ligero** (el mismo HTDemucs cuantizado a 8 bits, ~84 MB, más rápido en CPU y casi igual de limpio). En **Auto** se usa el ligero en equipos sin GPU o con 4 GB de memoria o menos.
- Tiempo: con **tarjeta gráfica (WebGPU)** es mucho más rápido; solo con procesador tarda unas **2–3 veces lo que dura el tema** (12 s de música ≈ 25–30 s). Mientras tanto puedes seguir mezclando.
- **Stems al vuelo:** no hace falta esperar. Se separa por tramos de 15 s empezando **donde está sonando** (si mueves la aguja, salta a separar desde ahí), y cada tramo se puede usar en cuanto está listo (el deck muestra «Stems al vuelo · 40 % separado»). Lo que aún no está separado suena con la mezcla original, así que quitar la voz ahí todavía no tiene efecto. En Chrome y Edge cada tramo se escribe directamente en el audio que suena; en Safari y Firefox se cambia de búfer sin cortar (usa más memoria con temas largos).
- Los stems de cada tema se guardan: la próxima vez se cargan al instante (en la biblioteca aparece 🎚️). **Separar todo** prepara la lista entera y **Borrar stems** libera espacio.
- Memoria: un tema de 5 minutos con stems ocupa unos 400 MB mientras está en el deck.
- Sirve la app con `python3 servidor.py` (y no con `http.server`): activa los encabezados que permiten usar varios núcleos del procesador.
- Safari: funciona con WebGPU desde Safari 26; en versiones anteriores usa el procesador y es más lento. En iPhone puede quedarse sin memoria con temas largos.

## Safari
| Función | Safari (Mac) | Safari (iPhone/iPad) |
|---|---|---|
| Mezclar, efectos, key lock, vídeo, proyección, grabar | ✅ | ✅ (pantalla pequeña) |
| Controladores MIDI | ❌ Safari no trae MIDI web. **Solución:** extensión «Web MIDI for Safari» (Safari 18.4 o posterior); FusiónDJ la usa sin cambios | ❌ |
| Elegir salida de audio (otro dispositivo) | ❌ Usa un controlador de 4 salidas (modo «salidas 3-4») o «split mono» | ❌ |

Para tener MIDI de serie en Mac, usa **Chrome** o **Edge**. Otra opción a futuro: empaquetar FusiónDJ como **app de escritorio** (Tauri o Electron), que trae MIDI propio y también permitiría plugins VST.

**Ajustes que ya hice para Safari:** faders verticales compatibles, sesión de audio en modo reproducción (para que suene con el iPhone en silencio, Safari 16.4+), grabación en formato `.m4a`, pantalla completa con prefijo `webkit` y avisos claros cuando algo no está disponible.

## Pruebas
`pruebas/prueba-listas.js` comprueba las listas inteligentes (16 puntos): las ya hechas, «Encaja» al cambiar lo que suena, crear, editar, reglas de BPM/tono/texto/sin tocar, guardarlas y borrarlas.

`pruebas/prueba-general.js` comprueba 33 puntos: análisis, listas, protección, sync, loops, los 20 efectos, efectos de deck, key lock, auriculares, MIDI (con LED), vídeo y proyector, grabación, modo sencillo y Safari simulado.
`pruebas/prueba-keylock.js` mide los dos motores de key lock (pureza, golpes, latencia, tono) y prueba Auto/Normal/HQ, el cambio sin cortes ni descuadre y SYNC (13 puntos).
`pruebas/prueba-cues.js` comprueba la importación de hot cues, loops guardados, memory cue y beatgrid de los tres programas, también de FLAC y M4A con datos de Serato (22 puntos).
`pruebas/prueba-hid.js` simula seis Traktor por WebHID (35 puntos): S2 MK1, MK2 y MK3, S3, S4 MK2 y Z1, con medidores VU, luz SYNC y modo SAMPLES: reconexión automática, botones y luces, largo de los reportes, faders sin ruido, EQ, pitch, pads con SHIFT, jog (empujar y scratch, presión calibrada en la MK1), encoders, FX, MIDI Learn y uso junto a un controlador MIDI.

`pruebas/prueba-sb3.js` simula la DDJ-SB3 botón por botón (19 puntos): modos de pads con su luz, 8 hot cues, roll, saltos, slicer, sampler (también tu propio sonido guardado), FX 1/2/3, loops, slip, botones con SHIFT, mezclador, auto stop / Autoplay y los decks 3 y 4 (botón DECK, efectos del deck activo, crossfader, SYNC y modo 2/4).

`pruebas/prueba-controladores.js` comprueba los 25 mapeos MIDI listos y el scratch (41 puntos): reconocimiento por nombre, play, LED, jog, volumen, EQ, tempo, hot cues, navegador, crossfader, pads de efectos y prioridad de MIDI Learn.
```
cd dj && python3 servidor.py 8765 &
python3 pruebas/generar-archivos.py && node pruebas/prueba-general.js
```
`pruebas/prueba-dvs.js` comprueba el DVS con un vinilo simulado (14 puntos): velocidad, pitch, al revés, aguja levantada, hot cues y loops, entradas 3-4, cables cruzados, Traktor y 45 rpm, y estabilidad con ruido.

`pruebas/prueba-dvs-absoluto.js` genera la señal real de cada vinilo de control (tono en cuadratura con los bits de posición) y comprueba el modo absoluto (18 puntos): encontrar la posición de la aguja, seguir pegado al disco, soltar la aguja en otro sitio, pitch +8 %, al revés, plato parado, cables cruzados con ruido y zumbido, hot cue (pasa a relativo), Traktor Scratch cara B, 45 rpm, Pioneer, MixVibes, Traktor MK2 (caras A y B, CD y hacia atrás) y modo relativo.

`pruebas/prueba-plugins.js` comprueba los plugins WAM (10 puntos): carga, sonido, interfaz, control «Parámetro», URL, recordar tras recargar y limpieza.

`pruebas/prueba-escritorio.js` abre la app de escritorio (13 puntos): ventana, aislamiento entre orígenes, análisis y reproducción, FLAC de Serato, key lock, permisos de MIDI, HID y entradas de audio sin preguntar, plugins WAM, proyector y enlaces externos. En Linux sin pantalla: `xvfb-run -a -s '-screen 0 1920x1080x24' node pruebas/prueba-escritorio.js`.

`pruebas/prueba-puente.js` comprueba el puente VST3 compilado con un VST3 de prueba (28 puntos): protocolo, búsqueda, carga, audio exacto, parámetros, estado del plugin, rendimiento, ventana del plugin, seguridad y el uso desde FusiónDJ (ajustes guardados, controles «Plugin» con MIDI Learn) (ver `puente-vst/LEEME.md`).

`pruebas/prueba-instalador.js` abre el instalador de Linux ya generado (9 puntos): arranca el puente solo, se conecta, encuentra los VST3 instalados, suena un VST, cierra el puente al salir y reutiliza uno que ya estuviera abierto.

`pruebas/prueba-stems.js` comprueba 14 puntos de los stems: separación, cambio sin cortes, ACAPELLA, brake/backspin/key lock/loops con stems, caché y borrado.

## Formato de pack de efectos
```json
{ "name": "Mi pack", "author": "yo",
  "effects": [ { "name": "Eco", "type": "delay", "params": { "beats": 0.75, "feedback": 0.5 } },
               { "name": "Iglesia", "type": "reverb", "ir": "iglesia.wav" } ] }
```
Tipos: `delay`, `reverb`, `flanger`, `phaser`, `autofilter`, `crush`, `dist`, `gate`, `pingpong`, `chorus`, `noise`, `vinyl` y `wam` (plugin WAM 2.0: `{ "name": "Mi plugin", "type": "wam", "url": "https://…/index.js" }`).
Las rutas `ir` se resuelven respecto al `.json`. Al descargar por URL, el servidor tiene que permitir CORS.

## Hoja de ruta (siguiente fase)
- Mapeos de controladoras que en Mixxx van casi todo por script (Pioneer DDJ-SX/SR, Numark NS4FX, Denon MC6000MK2…): hay que traducir su lógica a mano y conviene probarlas con el aparato.
- Firmar los instaladores (Apple Developer y certificado de Windows) para que no salgan avisos y la actualización automática funcione también en Mac.
