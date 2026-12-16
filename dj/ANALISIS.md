# Análisis: Serato DJ Pro vs rekordbox vs VirtualDJ

Repaso de lo que hace cada programa, sus pros y contras, y qué toma **FusiónDJ** de cada uno.
Las funciones y precios cambian entre versiones; esto refleja el panorama general a finales de 2026.

---

## 1. Serato DJ Pro (Serato)

**Qué es:** software de actuación en vivo, muy usado en hip-hop, open format y scratch (viene de Serato Scratch Live).

**Funciones destacadas**
- Hot cues, loops, saved loops, slicer, roll.
- **Serato Stems**: separa voz, melodía, bajo y batería en tiempo real.
- DVS (vinilo/CD de control) muy sólido para scratch.
- FX de iZotope incluidos; sampler de 4 slots por banco.
- Escribe BPM, tonalidad y cues **dentro del propio archivo** de audio (etiquetas ID3).
- Versión gratuita **Serato DJ Lite**.

| Pros | Contras |
|---|---|
| Muy estable, baja latencia | Funciona sobre todo con **hardware certificado**; el mapeo MIDI libre es limitado |
| Interfaz limpia, curva de aprendizaje suave | Gestión de biblioteca más básica que rekordbox |
| Plug-and-play con controladores oficiales | Expansiones de pago (DVS, Pitch 'n Time, packs de FX) o suscripción |
| Referente en scratch/DVS | Poca personalización (sin scripting ni skins) |

---

## 2. rekordbox (AlphaTheta / Pioneer DJ)

**Qué es:** gestor de biblioteca + software de actuación. Es el **estándar de club** porque prepara los USB para los CDJ.

**Funciones destacadas**
- Biblioteca muy potente: playlists inteligentes, **My Tag**, historial, búsqueda avanzada.
- **Related Tracks / Track Suggestion**: propone el siguiente tema por BPM, tonalidad, género o etiquetas.
- **Análisis de frases** (intro, verso, estribillo, outro) y modo de iluminación.
- Exportación a USB para CDJ/XDJ; sincronización en la nube.
- Stems, sampler, secuenciador, FX de Pioneer (Beat FX, Color FX).
- Exporta la colección a **XML** (FusiónDJ lo importa).

| Pros | Contras |
|---|---|
| Estándar en cabinas profesionales | Modo actuación con muchos controladores exige **suscripción** |
| La mejor gestión de biblioteca y sugerencias | Consume más recursos; algunas actualizaciones han dado problemas de base de datos |
| Análisis de frases y beatgrid muy preciso | Pensado para hardware de AlphaTheta |
| Exportación a USB/CDJ | Personalización de mapeos MIDI limitada frente a VirtualDJ |

---

## 3. VirtualDJ (Atomix Productions)

**Qué es:** el programa más **abierto y personalizable**, compatible con casi cualquier hardware. Muy usado en eventos, bodas, bares y videoDJ.

**Funciones destacadas**
- Compatible con **cientos de controladores** y mapeador MIDI completo.
- **VDJScript**: cualquier botón puede hacer cualquier acción; skins personalizables.
- Stems en tiempo real, mezcla de vídeo, karaoke, streaming.
- **Plugins de efectos** de terceros (SDK propio); comunidad enorme de mapeos y skins.
- Gratis para uso doméstico **sin controlador**.
- Base de datos en **XML** (`database.xml`, FusiónDJ la importa).

| Pros | Contras |
|---|---|
| Funciona con prácticamente cualquier controlador MIDI | Interfaz recargada; abruma al principio |
| Máxima personalización (scripts, skins, plugins) | Licencia de pago para usar controladores no incluidos |
| Vídeo, karaoke, stems | Menos presencia en clubes "serios" |
| Comunidad grande de mapeos y FX | Tanta opción hace que configurar lleve tiempo |

---

## 4. Tabla comparativa rápida

| Característica | Serato | rekordbox | VirtualDJ | **FusiónDJ (prototipo)** |
|---|---|---|---|---|
| Cualquier controlador MIDI | ⚠️ Limitado | ⚠️ Limitado | ✅ | ✅ Varios a la vez + MIDI Learn + 15 mapeos listos + 6 Traktor por HID |
| Sugerencia del siguiente tema | ⚠️ Básica | ✅ | ⚠️ | ✅ BPM + tonalidad (Camelot) + energía |
| Packs de efectos externos | 💲 Packs de pago | ❌ | ✅ Plugins | ✅ Packs JSON + respuestas de impulso (.wav) |
| Leer datos de otros programas | — | — | — | ✅ XML rekordbox, XML VirtualDJ, etiquetas de Serato |
| Pre-escucha con auriculares | ✅ | ✅ | ✅ | ✅ 4 salidas, otro dispositivo o split mono |
| Grabar la mezcla | ✅ | ✅ | ✅ | ✅ |
| Sampler | ✅ | ✅ | ✅ | ✅ 4 pads |
| Efectos de deck (brake, backspin, roll, echo out, censor) | ✅ | ✅ | ✅ | ✅ |
| Vídeo y proyección | 💲 Serato Video (expansión) | ✅ Función de vídeo (según plan) | ✅ | ✅ Vídeo, visuales y ventana de proyector |
| Protección de deck en vivo | ✅ | ✅ | ✅ | ✅ |
| Luces LED del controlador | ✅ (hardware oficial) | ✅ (hardware oficial) | ✅ | ✅ (vía MIDI Learn) |
| Importar listas de otros programas | ⚠️ | ⚠️ | ⚠️ | ✅ Crates, XML y m3u, con hot cues y beatgrid |
| Stems | ✅ | ✅ | ✅ | ✅ (separa antes de tocar; se guardan) |
| Key lock / Master tempo | ✅ | ✅ | ✅ | ✅ + key shift y KEY SYNC |
| Precio | Gratis/pago | Gratis/suscripción | Gratis/pago | Gratis, en el navegador |

---

## 5. Qué toma FusiónDJ de cada uno

- **De VirtualDJ:** conectar *cualquier* controlador (y varios a la vez), MIDI Learn, mapeos exportables para compartir, efectos externos cargables.
- **De rekordbox:** biblioteca con análisis de BPM/tonalidad/energía y un panel de **sugerencias del siguiente tema** con modos (mantener, subir o bajar energía).
- **De Serato:** interfaz sencilla y directa, hot cues, loops por beats y sampler.
- **Puente entre los tres:** importa la colección de rekordbox (XML), la de VirtualDJ (`database.xml`) y lee las etiquetas BPM/tonalidad que Serato escribe en los MP3. Así no hace falta volver a analizar la música.

## 6. Límites legales y técnicos

- **No se copia código ni recursos** de esos programas (son software propietario). Se replican *ideas* y se leen **formatos de exportación** del propio usuario.
- Los **plugins VST/AU** no pueden cargarse en un navegador. Por eso hay un **puente** aparte (`puente-vst/`, C++ con JUCE) que carga los VST3/AU en el computador y procesa el audio del FX del deck con unos 27 ms de latencia. Además se pueden usar packs abiertos (JSON + reverbs .wav) y plugins **WAM 2.0**, el estándar abierto de plugins para la web.
- Los stems usan HTDemucs (código abierto, MIT) en el navegador. Se separan «al vuelo» por tramos desde donde suena el tema y se usan en cuanto cada tramo está listo; no es instantáneo como en Serato o VirtualDJ, pero no hay que esperar al tema entero. Quedan guardados para la próxima vez.
- El **DVS** funciona en modo absoluto (lee la posición de la aguja: Serato, Traktor Scratch, Pioneer, MixVibes y djay) y relativo (también Traktor MK2), con velocidad, sentido y scratch desde el vinilo de control.
