# Comparar un canto con otra versión — diseño

Fecha: 2026-12-25 · Estado: aprobado por el dueño (solo admin; primera entrega solo muestra diferencias)

## Problema

El coro canta un canto «a su manera» y en internet circula otra versión (otro tono, otro acorde en el estribillo, una estrofa más). Hoy el director compara a ojo, con dos pantallas. La vigilancia semanal ya encuentra versiones nuevas en AcordesWeb y Cifra Club, pero no hay forma de ver qué cambia.

## Restricciones que mandan

- **§16 del PRD:** la app no busca cifrados en internet ni tiene IA para eso. Nada de scraping desde el producto.
- **§18-1:** obras de terceros; no se guarda la versión ajena.
- **Solo el dueño o el director autorizan** que un canto cambie.

## Propuesta (acotada)

1. En un canto, el **admin** abre **«Comparar con otra versión»** (en el «⋯» de la barra C). Solo lo ve y lo usa el rol global `admin` (`perfiles.rol`): capacidad nueva `comparar_version` en `lib/permisos.ts`, y la ruta vuelve a comprobarla en el servidor. Ni directores ni músicos.
2. **Pega** el texto de la otra versión (acordes sobre letra, ChordPro o latina: entra por `desdeElCancionero`, el mismo motor del importador).
3. La app muestra **las diferencias, verso a verso**, sin guardar nada:
   - el tono de cada una, y la comparación **en el mismo tono** (la otra se transpone a la nuestra con `transponer`);
   - versos con **acordes distintos** (marcados), versos **que faltan o sobran**, y cambios de letra;
   - un resumen arriba: «3 acordes distintos · 1 estrofa más en la otra».
4. ~~Tomar un acorde puntual~~ — fuera de la primera entrega (decidido 2026-12-25): solo se VEN las diferencias. Para cambiar algo, el admin usa después «Editar acordes» como siempre.
5. Al salir, el texto pegado **se descarta**: no queda en la base ni en el navegador.

## Fuera de alcance

- Traer la versión automáticamente desde una URL (choca con §16 y con los términos de esos sitios).
- Reemplazar el canto entero con un botón, o traer acordes de la otra versión (primera entrega: solo ver).
- Guardar versiones ajenas.

## Piezas

- Motor puro `lib/motores/comparar-versiones.ts`: alinea estrofas y versos (por letra normalizada), compara acordes en el mismo tono; con tests.
- Pantalla `app/repertorio/[cantoId]/comparar/page.tsx` (cliente para el pegado, sin acción de servidor de escritura).
- Entrada en el «⋯» de la barra C.

## Preguntas para el dueño

1. ~~¿Lo usa solo el director, o también los músicos?~~ **Decidido 2026-12-25: solo admin.**
2. ~~¿Tomar acordes o solo ver?~~ **Decidido 2026-12-25: solo ver las diferencias.**
