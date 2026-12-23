// Genera los íconos de CantaCenit desde los SVG de public/marca/.
// Uso: npm run marca:iconos
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const salidas = [
  ['public/marca/cantacenit.svg', 'public/iconos/icono-192.png', 192],
  ['public/marca/cantacenit.svg', 'public/iconos/icono-512.png', 512],
  ['public/marca/cantacenit-maskable.svg', 'public/iconos/icono-maskable-512.png', 512],
  ['public/marca/cantacenit.svg', 'app/apple-icon.png', 180],
  ['public/marca/cantacenit.svg', 'app/icon.png', 64],
]

for (const [fuente, destino, lado] of salidas) {
  const svg = await readFile(fuente)
  await sharp(svg, { density: 384 }).resize(lado, lado).png().toFile(destino)
  console.log(`${destino} (${lado}×${lado})`)
}
