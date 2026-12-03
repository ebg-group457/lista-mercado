# Mercar · lista del mercado de la casa

PWA (HTML/CSS/JS sin compilación) para hogares colombianos: una sola lista dividida por tienda
(D1, Ara, Éxito, Carulla, PriceSmart, Olímpica, Jumbo, Makro, Isimo, barrio, plaza, "donde sea").

- Offline: `sw.js` + `localStorage`.
- Lista familiar: `sync.js` usa relés públicos de Nostr (sin cuenta, gratis). Código de familia → llaves (PBKDF2) → contenido cifrado AES-GCM. Relés en `config.js`.
- Las insignias de tiendas son diseños propios con colores de cada cadena; no son logos oficiales.
- Notas de investigación: `investigacion.md`.

Correr local: `python3 -m http.server 8787` y abrir http://localhost:8787
