<img src="public/favicon.svg" width="72" height="72" alt="">

# Malla

**Inspector de modelos 3D en el navegador.** Abre un GLB, glTF, OBJ, FBX o STL, descubre qué lo hace pesado y exporta una versión optimizada. Tus archivos no salen de tu equipo.

🔗 **Demo:** https://christianivandev.github.io/malla/ (pulsa «Probar con un ejemplo»)

<a href="https://christianivandev.github.io/malla/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/informe-oscuro.png">
    <img alt="Malla mostrando un faro en una isla con el informe de optimización: nota 58 de 100 y sugerencias como «Lámpara tiene 97,792 triángulos» y «Franjas_4K mide 4096×1024»." src="docs/informe-claro.png">
  </picture>
</a>

## Qué hace

- **Visor 3D** con iluminación de estudio, cámara orbital con inercia y encuadre automático.
- **Formatos**: GLB y glTF (también comprimidos con Draco, Meshopt o KTX2), OBJ con sus materiales `.mtl`, FBX con animaciones y STL. Si sueltas el modelo con sus texturas, se encuentran aunque vengan de otra computadora con rutas distintas.
- **Informe de optimización** con una nota de 0 a 100: piezas demasiado densas para su tamaño, texturas enormes o que no son potencia de dos, materiales idénticos duplicados, llamadas de dibujo, piezas que se podrían unir, normales y UVs. Cada hallazgo explica el problema, cómo arreglarlo y cuánto se ahorraría, y permite seleccionar las piezas afectadas.
- **Estadísticas**: triángulos, vértices, llamadas de dibujo, memoria estimada en la GPU, medidas reales y los meshes más pesados.
- **Árbol de la escena** con búsqueda, selección (también haciendo clic en el modelo) y visibilidad.
- **Modos de vista**: alambre, normales, UV con un patrón de ajedrez numerado y sin luz.
- **Vista de UVs** de la pieza seleccionada, sobre su textura, con el porcentaje de espacio aprovechado.
- **Inspector de texturas** con la memoria que ocupa cada una.
- **Reproductor de animaciones** con línea de tiempo, velocidad y bucle.
- **Exportar un GLB optimizado** y volver a abrirlo para comprobar la mejora.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/exportar-oscuro.png">
  <img alt="Panel de exportación con la tabla de antes y después: archivo de unos 2.3 MB a unos 210 KB, triángulos de 99,477 a 5,937 y llamadas de dibujo de 26 a 10." src="docs/exportar-claro.png">
</picture>

**El modelo de ejemplo**, optimizado con las opciones por defecto:

| | Antes | Después |
|---|---|---|
| Archivo | ~2.3 MB | ~210 KB |
| Triángulos | 99,477 | 5,937 |
| Llamadas de dibujo | 26 | 10 |
| Texturas en la GPU | 24.4 MB | 8.4 MB |
| Nota del informe | 58 | 97 |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/uv-oscuro.png">
  <img alt="Modo de vista UV con el patrón de ajedrez sobre el faro y, en el panel, el despliegue de UVs de la torre dibujado sobre su textura de franjas." src="docs/uv-claro.png">
</picture>

## Decisiones técnicas

### Un ejemplo generado por código
El faro se construye con three.js y se exporta a GLB dentro del navegador, así que el ejemplo pasa por el mismo camino que un archivo real y no depende de modelos de terceros con licencia. Tiene, a propósito, los problemas típicos de un asset sin optimizar para que el informe tenga algo que encontrar.

### El visor fuera de React
`src/viewer/Viewer.ts` es una clase imperativa: React solo le dice qué mostrar. El contexto WebGL no se recrea en cada render y **solo se dibuja cuando algo cambia** (la cámara, una animación, el modo de vista). Con el modelo quieto, la GPU descansa.

### Archivos sueltos resueltos en memoria
Un glTF o un OBJ se refiere a sus texturas por nombre («./texturas/Madera%20Base.png»). Un `LoadingManager` intercepta esas peticiones y las sirve desde los archivos soltados con URLs `blob:`, comparando solo el nombre del archivo. Funciona aunque el modelo se exportara con rutas de Windows y nunca sale nada a la red.

### Optimización en el navegador
`src/lib/optimize.ts` usa glTF Transform en este orden:
1. Une los materiales repetidos, porque el paso de unir piezas solo junta las que comparten material.
2. Suelda los vértices.
3. Simplifica con meshoptimizer, con un error máximo del 0.1 % del tamaño de cada pieza.
4. Une las piezas estáticas sin tocar los nodos animados.
5. Quita lo que quedó sin usar.

Las texturas se reducen y recomprimen con `OffscreenCanvas`. Solo se reemplazan si de verdad pesan menos, y las que tienen transparencia se quedan en PNG.

### Carga bajo demanda
glTF Transform, meshoptimizer, el generador del ejemplo y los lectores de FBX, Draco y KTX2 solo se descargan cuando hacen falta. Para saber si hacen falta decodificadores, se leen las extensiones del JSON del GLB antes de cargarlo.

### Análisis como funciones puras
Las estadísticas, el informe, las UVs y la optimización trabajan sobre la escena o el documento glTF sin tocar la pantalla, así que se prueban con Vitest en Node usando escenas construidas en los propios tests.

## Estructura

```
src/
├── viewer/        # Escena 3D, carga de formatos, modos de vista, animaciones, exportación
├── lib/           # Análisis, informe, UVs, texturas y optimización (con tests)
├── components/    # Panel lateral y sus pestañas
└── demo/          # Modelo de ejemplo generado por código
```

## Desarrollo

```bash
npm install
npm run dev          # servidor local
npm test             # tests con Vitest
npm run typecheck    # TypeScript estricto
npm run build        # build de producción
npm run screenshots  # regenera las capturas del README (con npm run dev activo)
```

Cada push a `main` pasa por GitHub Actions (tipos, tests y build) y se publica en GitHub Pages.

## Stack

React 18 · TypeScript (estricto) · Vite · three.js · glTF Transform · meshoptimizer · Vitest · GitHub Actions

---

Hecho por [Christian Ivan Espinoza Gaytan](https://github.com/ChristianIvanDev). Licencia MIT.
