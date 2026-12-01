// Copia los decodificadores de Draco y Basis (KTX2) de three.js a public/decoders.
// Así la app no los descarga de un CDN externo: todo se sirve desde el mismo sitio.
import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const libs = fileURLToPath(new URL('../node_modules/three/examples/jsm/libs/', import.meta.url));
const out = fileURLToPath(new URL('../public/decoders/', import.meta.url));
mkdirSync(out, { recursive: true });
for (const [from, files] of [
  ['draco/', ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']],
  ['basis/', ['basis_transcoder.js', 'basis_transcoder.wasm']],
]) {
  mkdirSync(out + from, { recursive: true });
  for (const f of files) cpSync(libs + from + f, out + from + f);
}
console.log('Decodificadores copiados a public/decoders');
