# FusiónDJ · Puente VST3/AU

Programa pequeño que carga tus plugins **VST3** (y **Audio Unit** en Mac) y los pone a disposición de FusiónDJ como efectos de deck.

## Cómo se usa
Con el **instalador todo en uno** de FusiónDJ no hay que hacer nada: la app abre el puente sola y se conecta. Lo de abajo es para usarlo con FusiónDJ en el navegador.

1. Abre **FusionDJ Puente VST** y deja su ventana abierta mientras pinchas.
2. En FusiónDJ, en «Packs de efectos» → **🔌 Plugins VST3/AU**, pulsa **Conectar puente**. La próxima vez se conecta solo.
3. Pulsa **Buscar plugins** la primera vez y cada vez que instales plugins nuevos. Busca en las carpetas habituales:
   - Windows: `C:\Program Files\Common Files\VST3`
   - Mac: `/Library/Audio/Plug-Ins/VST3`, `~/Library/Audio/Plug-Ins/VST3` y Audio Units (`Components`)
   - Linux: `~/.vst3`, `/usr/lib/vst3`, `/usr/local/lib/vst3`
   Para otra carpeta: abre el puente con `--carpeta "D:\Mis plugins"`.
4. Elige el plugin en el FX del deck (aparece como «Nombre (VST3)»). **ON** lo activa, **Mezcla** mezcla el original con el procesado, **Parámetro** mueve su primer control y **🎛️ Plugin** abre su ventana.

## Cómo funciona
FusiónDJ manda el audio del deck al puente por una conexión local (`ws://127.0.0.1:47800`, solo este computador), el puente lo pasa por el plugin y lo devuelve. Añade una latencia fija de unos **27 ms** a ese deck mientras el efecto está activado; el original y el procesado van alineados, así que la mezcla suena limpia. Si cierras el puente, el deck sigue sonando sin procesar.

Seguridad: solo escucha en 127.0.0.1 y solo acepta a FusiónDJ (`localhost`, la app de escritorio o `index.html` abierto como archivo); las páginas de otros sitios web son rechazadas.

Solo aparecen los efectos (los instrumentos/sintetizadores no tienen entrada de audio). Si un plugin hace que el puente se cierre al buscarlos, queda anotado y la próxima búsqueda lo deja para el final.

## Descargar o compilar
- **Ya compilado:** en GitHub, pestaña **Actions** → «Puente VST» → la última ejecución → **Artifacts** (Windows, macOS o Linux).
  En Mac, la primera vez: clic derecho sobre la app → **Abrir** (no está firmada por Apple).
- **Compilarlo tú** (necesitas CMake 3.22+ y un compilador de C++17: Visual Studio 2022, Xcode o g++):
  ```
  cd dj/puente-vst
  cmake -B build -DCMAKE_BUILD_TYPE=Release
  cmake --build build --config Release
  ```
  JUCE se descarga solo. El programa queda en `build/FusionVSTBridge_artefacts/Release/`.
  En Linux hacen falta antes: `libasound2-dev libx11-dev libxrandr-dev libxinerama-dev libxcursor-dev libxext-dev libxcomposite-dev libfreetype-dev libfontconfig1-dev`.

## Pruebas
`-DFUSION_PLUGIN_PRUEBA=ON` compila además un VST3 de prueba («Fusion Ganancia Prueba»). Con él, `pruebas/prueba-puente.js` comprueba 22 puntos: el protocolo, la búsqueda, la carga, el audio exacto, los parámetros, el rendimiento, la ventana, la seguridad y el uso desde FusiónDJ (alineación del seco, sin cortes, «Mezcla», «Parámetro», liberar el plugin y cierre del puente).
```
cmake -B build -DFUSION_PLUGIN_PRUEBA=ON && cmake --build build
PUENTE="build/FusionVSTBridge_artefacts/Release/FusionDJ Puente VST" PLUGINS="build/prueba-plugin/FusionGananciaPrueba_artefacts/Release/VST3" node ../pruebas/prueba-puente.js
```

## Licencia
El puente usa **JUCE 8**, que se distribuye con licencia **AGPLv3** (o licencia comercial de JUCE). Si publicas el puente, su código tiene que estar disponible bajo AGPLv3; para venderlo cerrado hace falta una licencia comercial de JUCE.

## Protocolo (para desarrolladores)
Texto (JSON): `hello`, `list`, `scan`, `load {id, sampleRate, block}`, `unload {slot}`, `param {slot, index, value 0..1}`, `getParams {slot}` (valores 0..1 y su texto), `getState {slot}` / `setState {slot, data}` (estado completo del plugin en base64, como el que guarda un DAW), `editor {slot, title}`. Con `req` la respuesta lo devuelve.
Audio (binario): `u32 ranura · u32 muestras · float32 izquierda × n · float32 derecha × n` (little-endian); vuelve igual, procesado.
