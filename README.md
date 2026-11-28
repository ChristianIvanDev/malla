# Malla

**Inspector de modelos 3D en el navegador.** Abre un GLB, glTF, OBJ, FBX o STL y descubre qué tiene dentro y qué lo hace pesado. Tus archivos no salen de tu equipo.

🔗 **Demo:** https://christianivandev.github.io/malla/

> 🚧 En construcción: las funciones se irán activando una a una.

## Qué hará

- Ver el modelo con iluminación, cámara orbital y encuadre automático
- Estadísticas: triángulos, vértices, materiales, texturas, medidas
- Árbol de la escena, modos de vista (alambre, normales, UV) y animaciones
- Inspector de texturas con la memoria que ocupan en la GPU
- Informe de optimización y exportación de un GLB más ligero

## Desarrollo

```bash
npm install
npm run dev
npm test
npm run build
```

## Stack

React 18 · TypeScript (estricto) · Vite · Vitest · GitHub Actions · GitHub Pages

---

Hecho por [Christian Ivan Espinoza Gaytan](https://github.com/ChristianIvanDev). Licencia MIT.
