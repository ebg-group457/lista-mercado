# Investigación — apps de lista de mercado (2 dic 2026)

Fuentes: spreesync.com/blog/best-shared-grocery-list-apps (revisado 13-nov-2026), thescullery.app/articles/best-grocery-list-apps (6-oct-2026), thedroidguy.com/shared-grocery-list-apps-1295926, priceit.com.co, superprecios.app, priceo.co, elcompa.co, merkao.co.

## Lo que hacen bien las líderes
| App | Fuerte | Débil para un hogar colombiano |
|---|---|---|
| **Bring!** | Lista visual con íconos, sincroniza en tiempo real, avisa cuando alguien agrega/compra, listas separadas por tienda, folletos de ofertas | Las tiendas son listas *separadas* (no una lista con secciones); folletos centrados en Europa; anuncios en Android |
| **AnyList** | Orden por pasillo, recetas, precios y comparación entre tiendas; "ítems por tienda" | Lo de tiendas es de pago (Complete); solo inglés y alemán |
| **OurGroceries** | Lo más simple: una cuenta por hogar, cambios en segundos | Anuncios; nada local; se comparte con el mismo correo |
| **Listonic** | Sin cuenta, offline, voz con varios ítems, totales de gasto | Categorías por pasillo, no por cadena; anuncios |
| **Google Keep / Out of Milk** | Rápidas, gratis, compartibles | Lista plana sin tiendas, sin sugerencias locales |

## Qué hay en Colombia
- **Comparadores de precio**: Price It, SuperPrecios, Priceo, El Compa (WhatsApp/Telegram), Merkao. Te dicen *dónde sale más barato* (D1, Éxito, Carulla, Jumbo, Ara, Olímpica…). Merkao tiene "modo tienda" agrupado por tienda y tachado sin señal, pero el foco es precios y la división la decide el algoritmo, no tus costumbres.
- **Nadie** está construido alrededor de la costumbre real: "los bananos en el D1, la carne en la plaza, el aseo en PriceSmart", con la familia escribiendo en la misma lista.

## Ideas para diferenciarnos (implementadas en v1 salvo donde se indica)
1. **Una sola lista con secciones por cadena** (D1, Ara, Éxito, Carulla, PriceSmart, Olímpica, Jumbo, Makro, Isimo, barrio, plaza, "cualquiera") en vez de listas separadas. Cada ítem lleva la insignia de su tienda.
2. **Memoria de costumbre por producto**: si "bananos" fue a D1, la próxima vez sugiere D1 solo. Aprende de la familia, no de un algoritmo de precios.
3. **Vocabulario colombiano**: sugerencias de arepas, panela, plátano maduro/verde, queso campesino, bocadillo, chocolate de mesa, cilantro, yuca… con la tienda típica por defecto (plaza para frutas/verduras, barrio para pan).
4. **Ruta del día**: vista por tienda con conteo de pendientes, para ir tienda por tienda y ver qué falta en cada una; "todo junto" cuando se hace un solo mercado.
5. **Tachado de esfero**: marcar raya el ítem con trazo de tinta y lo baja a "Comprados"; lo pendiente siempre arriba; deshacer.
6. **Lista familiar sin cuentas ni correos**: un código de familia (o enlace por WhatsApp) basta para unirse; funciona sin señal y se sincroniza al volver.
7. **Compartir por WhatsApp como texto** agrupado por tienda (para quien no tiene la app) — v1.
8. *(Futuro)* Precio de referencia por tienda (integrar Priceo/SuperPrecios) y "¿me sale mejor en otra tienda?"; dictado por voz de varios ítems; lista de despensa fija ("lo de siempre").
