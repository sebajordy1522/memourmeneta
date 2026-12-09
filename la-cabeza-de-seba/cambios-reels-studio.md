# Cambios pedidos a Reels Studio (para La Cabeza de Seba)

Revisión de la rama `mejoras-herramienta` (commit 83572de), hecha después de producir el episodio 1 (Flow) y el episodio 2 (cuento con imágenes de Gemini).

## Mensaje para pegar en el chat de Reels Studio

```
Después de producir los episodios 1 y 2 de La Cabeza de Seba aprendimos varias cosas. Necesito estos cambios en el Modo Serie (rama mejoras-herramienta):

1. NO usar claves en MAYÚSCULAS (SEBA, MOM…) dentro de los prompts de Flow ni de imágenes: Veo las dibuja como etiquetas con el nombre. En promptClip y prompt_imagen, reemplazar cada clave por una descripción corta ("the 8-year-old boy", "the mother", "the father", "the teenage sister", "the dog"). Cambiar también la instrucción al guionista ("nombra a los personajes por su clave") para que la acción en inglés use esas descripciones.

2. Agregar siempre al final de cada prompt: "No on-screen text, no name labels, no words on clothes or objects. The boy's jersey is plain with only the number 10: no brand logos, no crest, no badge, no stripes on the shoulders." Y en clips con varios personajes: "ONE continuous shot, no cuts, fixed camera, nobody changes sides", con posición fija LEFT/CENTER/RIGHT de cada uno y a quién mira quien habla. Si aparece Bonita: "only ONE dog".

3. Actualizar las fichas de la serie (serie.json) con las definitivas:
   - SEBA: very dark brown messy hair, warm tan skin, big brown eyes, plain sky-blue jersey with navy collar and navy sleeve cuffs and only the number 10 (no stripes, no logos), black shorts with a single thin white side stripe, white socks (no shoes indoors unless the scene says so), often holding a toy microphone.
   - MOM (Bárbara): medium brown wavy shoulder-length hair (not red), light-blue long-sleeve blouse, slim black pants, dark gray flats. Quitar la taza de café fija.
   - DAD (Alejandro): short black hair, short black beard, black rectangular glasses, tan skin, gray sweater, black pants, brown shoes.
   - AYI: revisar contra su ficha de Gemini (ayi.jpg).
   Y cargar las 5 fichas aprobadas (seba.jpg, ayi.jpg, bonita.jpg, mama.jpg, papa.jpg, del repo memourmeneta en la-cabeza-de-seba/referencias/fichas/) en refs/, mostrando en cada escena cuáles adjuntar (máximo 3 en Flow). Ojo: la serie se copia una sola vez a ~/.reels-studio, así que hace falta un botón "Actualizar fichas desde la versión base" o una migración.

4. Nuevo formato "Cuento animado" en el Modo Serie (además de Flow): cada escena es una imagen fija hecha en la app Gemini con las fichas adjuntas; la herramienta le pone zoom/paneo, la voz fija de cada personaje en cada línea, narrador y subtítulos. Cada escena con su propia duración en segundos (3 a 12 s) en vez de 8 s fijos. Prompt de imagen = estilo + descripciones + acción + reglas del punto 2 + "vertical 9:16". Cero créditos de Flow.

5. Poder pegar un episodio ya escrito en el Modo Serie (sin IA): escenas con líneas "SEBA: texto", "DAD: texto", "NARRADOR: texto", "TEXTO: …", "DUR: 7", "MOV: zoom_in", y que cada línea salga con la voz de ese personaje. Hoy "Mi propio guion" solo tiene una voz.

6. En cada escena con clip de Flow, un campo "empezar en el segundo X" (y opcional "terminar en"): el motor ya soporta `desde`/`hasta`, falta en la interfaz. En el episodio 1 lo necesitamos para el clip 6 (desde 2,5 s) y el clip 7 (desde 1,1 s).

7. Tarjeta final de tips como escena propia al cierre (6–8 s, los 5 tips + frase de cierre del narrador), además de la opción actual de mostrarlos durante una escena. El aviso "Contenido educativo. No reemplaza la evaluación de un profesional de la salud." en letra chica en esa tarjeta.

8. Por escena, opción de silenciar el audio del clip de Flow solo en un tramo, para reemplazar una voz de Veo que no sirve por la voz fija del personaje.
```

## Qué está bien y no hay que tocar
- Voces fijas distintas por personaje (Puck, Leda, Kore, Orus) y narrador aparte.
- Reglas del canal y aviso en la descripción.
- Contador de créditos de Flow y subida de todos los clips de una vez.
- Zoom y paneo de imágenes (sirve para el cuento animado).
