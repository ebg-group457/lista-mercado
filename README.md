# Mercar · lista del mercado de la casa

PWA (HTML/CSS/JS sin compilación) para hogares colombianos: una sola lista dividida por tienda
(D1, Ara, Éxito, Carulla, PriceSmart, Olímpica, Jumbo, Makro, Isimo, barrio, plaza, "donde sea").

- Vistas: «Toda la lista» (agrupada por tienda) y «Por tienda» (filtra a una sola: se entra tocando una insignia o el encabezado de una sección). Lo que se anota en esa vista queda en esa tienda.
- Unidades: junto a la cantidad se elige kg, g, lb, litros, docena, paquete, mano, etc. Entiende lo escrito («2 kg arroz»). Los ítems viejos (cantidad como texto) siguen viéndose igual.
- Varias listas con nombre (crear, guardar como, renombrar, borrar). La lista anterior migra a «Mi lista». Cada lista puede tener su propio código de familia; la memoria de tienda preferida es común.
- Basurero en la barra de abajo: vacía la lista (o solo la tienda, en la vista «Por tienda»), con confirmación y deshacer. Se sincroniza con la familia.
- Offline: `sw.js` + `localStorage`.
- Lista familiar: `sync.js` usa relés públicos de Nostr (sin cuenta, gratis). Código de familia → llaves (PBKDF2) → contenido cifrado AES-GCM. Relés en `config.js`.
- Las insignias de tiendas son diseños propios con colores de cada cadena; no son logos oficiales.
- Notas de investigación: `investigacion.md`.

Correr local: `python3 -m http.server 8787` y abrir http://localhost:8787
