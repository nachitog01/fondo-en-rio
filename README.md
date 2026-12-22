# La Calesita Awards 🌴

Web de votación: los admins cargan categorías con entre 2 y 6 opciones, todos votan y, cuando votó el último, se muestran los resultados. Gana la opción más votada y fondean los que eligieron otra. Si hay empate en el primer puesto, fondean todos.

En vivo: https://fondo-en-rio.vercel.app

## Cómo está armada

- `index.html` — toda la web (diseño, fondo de Río, stickers y lógica del cliente). Para cambiar algo visual, es acá.
- `api/state.js` — `GET /api/state`: devuelve categorías, jugadores y resultados.
- `api/action.js` — `POST /api/action`: entrar, votar y acciones de admin (agregar/borrar categoría, revelar, reiniciar, sacar jugador).
- `lib/store.js` — guarda todo en Vercel Blob (cada jugador, categoría y voto es un archivo vacío con los datos en el nombre).

## Publicar cambios

Cada push a `main` se publica solo en Vercel. Las variables `ADMIN_PIN` y `BLOB_READ_WRITE_TOKEN` están configuradas en Vercel, no en el código.

## Probar en local

```
npm i -g vercel
vercel link   # elegir el proyecto fondo-en-rio
vercel env pull
vercel dev
```
