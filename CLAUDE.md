# CLAUDE.md — Criollos

> Contexto persistente del proyecto. Claude Code lo lee al inicio de cada sesión. Mantenerlo actualizado a medida que el proyecto evoluciona.

---

## 1. Visión del proyecto

**Criollos** es un RPG 2D por turnos con vibe Game Boy, donde el jugador explora ecosistemas argentinos capturando, criando y combatiendo con animales autóctonos. El protagonista es **Joaquín**, un joven naturalista mochilero que arma su libreta de campo recorriendo el país.

**Estética:** "moderno con vibe retro", inspirada en la era Game Boy Advance. Paleta master de 20 colores, sprites 16×16 (personajes/tiles) y 96×96 (criaturas en combate), resolución lógica 320×240.

**Filosofía de diseño:** autenticidad cultural argentina por encima de la imitación literal de Pokémon. Inspiración sí, copia no — no se usan nombres, sprites ni mecánicas idénticas a Nintendo. Cada bioma carga su propia voz regional (federal, no porteño-céntrica: "nacional y popular en sentido amplio").

**Alcance:** juego completo de 6 biomas, 6–10 horas de juego, apuntado a adultos argentinos 30+ con nostalgia por la era Game Boy. La Pampa es el primer bioma (completo) y la base estructural del resto.

**Modelo de negocio (decidido):** compra única premium con demo gratuita de la Pampa. F2P descartado por incompatible con la filosofía de diseño. El riesgo legal frente a Nintendo aumenta al monetizar — tenerlo presente.

---

## 2. Los 6 biomas

| Bioma | Estado |
|-------|--------|
| Pampa | ✅ Completo (funcional y visual), publicado en itch.io (página pública) |
| Delta del Paraná | En preparación: mapa mínimo provisorio y paso desde la Pampa. Venado de las pampas reasignado acá como encuentro raro |
| Chaco | Planeado |
| Yungas | Planeado |
| Cuyo | Planeado. Destino futuro de la mara |
| Patagonia | Planeado. Destino futuro de la mara |

La arquitectura es multi-bioma y data-driven: `biomes.json` es el registro central, la carga de mapas y las tablas de encuentro son por bioma, y `CatalogScene` escala por bioma.

**Contenido por bioma:** cada personaje, entrenador y objeto lleva `biomaId` y solo aparece en ese mapa. Los sprites de edificios y personajes se reutilizan en cualquier bioma. Los árboles de cada bioma se listan en `biome_assets.json`.

**Pasos entre biomas (`biomes.json` → `pasos`):** un casillero del borde que lleva a otro mapa. Puede tener un `guardia` que lo tapa hasta que se activa `flagApertura` (en la Pampa, vencer al Capataz); después se corre y el ida y vuelta queda abierto para siempre. El viaje rápido entre mapas queda para más adelante.

---

## 3. Prioridades de desarrollo (orden estricto)

1. **Mecánicas de combate sólidas** — el corazón del juego
2. **Estética visual auténtica** — paleta, animación limitada estilo retro
3. **Variedad y diseño de criaturas** — cada una distinta en combate
4. **Mundo y exploración** — da contexto al combate
5. **Historia y personajes** — mínima, "show don't tell"

Ante conflicto entre prioridades, gana la de número más bajo.

---

## 4. Stack técnico

- **Motor:** Phaser 3
- **Lenguaje:** TypeScript (`strict: true`, nada de `any`)
- **Build:** Vite (`base: './'` requerido para itch.io)
- **Tests:** Vitest (la matemática de daño y captura debe estar testeada; la suite se mantiene verde tras cada sprint)
- **Validación:** Zod con throws fuertes — JSON malformado = el juego no arranca, con error Zod completo y path al campo
- **Sprites generativos:** Nano Banana (Gemini 2.5 Flash Image)
- **Pixel art manual:** LibreSprite (tiles, character sheets)
- **Pipeline de sprites:** Python / Pillow (paleta, alpha, LANCZOS/NEAREST)
- **Walk-cycles:** PixelLab (generación de spritesheets de caminata)
- **Editor de mapas:** `tools/map-editor.html` (browser-based, fuente de verdad de todos los `map_*.json`; el bioma se elige arriba o con `?bioma=delta`)
- **Deploy:** itch.io (embed 960×720, página pública)

**No introducir librerías nuevas sin justificación.** Si algo se resuelve con Phaser puro, se hace con Phaser puro.

---

## 5. Estructura de carpetas

```
src/
  scenes/    # BootScene, MenuScene, OverworldScene, BattleScene, CatalogScene
  entities/  # Criatura, Player
  systems/   # BattleSystem, CaptureSystem, EncounterSystem, Movepool, Progress
  data/      # json/ + schemas/ + loaders/
  ui/        # BattleMenu, MoveMenu, TrampaMenu, EquipoMenu, OlvidarMenu, DialogBox, HpBar
  debug/     # DebugCommands (window.argendebug, solo dev)
  utils/     # formulas, rng
tests/
public/
  assets/sprites/
tools/
  map-editor.html
```

---

## 6. Estética visual

**Paleta master (20 colores — `palette.json`):** paleta guía, no restricción estricta. Aplicada por cuantización de distancia euclidiana RGB en `scripts/process_sprites.py`.

| Grupo | Colores |
|-------|---------|
| Neutrales | `#1a1410` `#2d2419` `#f5e6c8` `#ffffff` |
| Marrones | `#4a3520` `#7a5a3a` `#a87b4f` `#c9a576` |
| Verdes | `#2d3d1f` `#4a6b3a` `#7a9b5a` `#b8c97a` |
| Ocres/amarillos | `#8a6a2a` `#c9a23a` `#e8c870` |
| Acentos | `#a8442a` `#3d5a7a` `#6a4a7a` |
| Grises | `#5a5a55` `#8a8a85` |

**Pipelines de sprite:**
- **Criaturas (96×96):** Nano Banana → Pillow con paleta master + downscale LANCZOS. La interpolación produce variantes intermedias de los colores guía — esperado y deseado para el look "pixel art HD".
- **Personajes y tilesets (16×16):** pipeline NEAREST, paleta aplicada píxel a píxel sin interpolación. **Los sprites de personaje son 16×16, NO 32×48** (handovers viejos lo registraban mal; no regresar a eso).

**Render:** resolución base 320×240, escalado ×3 → 960×720. `pixelArt: true`, `roundPixels: true`. Nunca `FilterMode.LINEAR`.

**Fuente:** Press Start 2P.

**Animación:** frames limitados, estilo retro.
- **Jugador:** spritesheet de caminata 4×4 (4 direcciones × 4 frames, celdas 16×16), ciclo idle/paso/idle/paso horneado en las columnas. Idle direccional según `lastDir`. `frameRate` calibrado al `MOVE_DURATION_MS` del tween por tile.
- **Combate:** 1–2 frames de ataque. Tweens permitidos solo para HP bar (500 ms) y desmayo (600 ms).

**Tiles:** los tiles que comparten color base producen transiciones suaves entre zonas; la diferenciación viene de la vegetación encima, no del color de fondo.

---

## 7. Criaturas

Todas en `src/data/json/creatures.json`, validadas con Zod. Stats balanceados para que ninguna domine.

**Criaturas de la Pampa:**

| Nombre | Tipo(s) | Rol |
|--------|---------|-----|
| Hornero | Aire | Inicial balanceado |
| Liebre | Normal | Velocista frágil (introducida 1888) |
| Vizcacha | Tierra | Defensor cavador |
| Ñandú | Tierra/Aire | Atacante físico veloz |
| Peludo | Tierra | Tanque |
| Yarará | Veneno | Atacante especial con estados |
| Coipo | Agua | Defensor de ribera |
| Zorro | Normal | Versátil oportunista |
| Jabalí | Tierra | Tanque ofensivo (introducido, invasor) |
| Sabueso | Normal | Acompaña al cazador (no capturable con trampa) |
| Venado | Normal | Especial narrativo — se obtiene de un NPC |

**Mara** (Tierra): registrada en `creatures.json` pero **fuera de las tablas de Pampa**. Reservada para Cuyo/Patagonia, donde sí corresponde a su distribución real. La liebre la reemplazó en Pampa con stats idénticos pero movepool Normal propio (`pisada_veloz`, `coz`, `patada_voladora`) para tener STAB.

**Stats:** HP, Ataque, Defensa, Ataque Especial, Defensa Especial, Velocidad. Cada criatura aprende movimientos por nivel vía su `movepool`.

**Movimientos propios (`propio: true` en el movepool):** definen a la especie y siempre están en su set inicial, desde el nivel 5 o antes. Al sumar una criatura, darle uno basado en su comportamiento real.

| Criatura | Movimiento propio | Efecto |
|----------|-------------------|--------|
| Hornero | Nido de Barro | +1 Defensa y Defensa Especial, acumulable |
| Liebre | Gambeta | Golpe con prioridad, +1 evasión (máximo 1) |
| Vizcacha | Vizcachera | Recibe 1/4 del daño ese turno y cura 1/6; no dos turnos seguidos |
| Ñandú | Patada de Padre | Poder ×2 con menos de media vida |
| Peludo | Acorazarse | +2 Defensa (no protege de ataques especiales) |
| Yarará | Emboscada / Colmillo Venenoso | Poder ×2 en su primer turno / envenena |
| Coipo | Barrial | Daña y embarra |
| Zorro | Amague / Oportunista | −1 Defensa / ×1,7 si el rival tiene un estado o una stat bajada |
| Jabalí | Hozar | Daña y embarra |
| Sabueso | Aullido / Rastreo | Espanta (75%) / nunca falla |
| Venado | Alerta | +1 Ataque y Velocidad |

### Fichas de catálogo (voz de Joaquín)

Cada criatura tiene `descripcionCatalogo` y `habitatManual`:
- **`descripcionCatalogo`:** primera persona, libreta de campo de Joaquín. Nostálgico y esperanzado, 2–4 frases, 1–2 datos biológicos verificados, lengua oral argentina. Nunca tercera persona, nunca listas expositivas. El encuentro vivido ("lo seguí", "me la crucé") abre la ficha.
- **`habitatManual`:** una sola línea-epígrafe con punch (lugar + matiz), no un párrafo. Ej.: "Toda la pampa — aunque no debería".
- **Especies introducidas** (jabalí, liebre): melancolía contenida, no celebración.
- **El venado de las pampas** es la criatura emocional del juego: su ficha rompe el formato, abre con el contexto de adquisición inusual y centra la pérdida de hábitat.

---

## 8. Sistema de tipos

5 tipos. Tabla de efectividad (fila = atacante, columna = defensor):

|        | Tierra | Aire | Agua | Veneno | Normal |
|--------|--------|------|------|--------|--------|
| Tierra |   1×   | 0.5× |  1×  |   2×   |   1×   |
| Aire   |   2×   |  1×  |  1×  |   1×   |   1×   |
| Agua   |   2×   |  1×  | 0.5× |   1×   |   1×   |
| Veneno |   1×   |  1×  |  1×  |  0.5×  |   1×   |
| Normal |   1×   |  1×  |  1×  |   1×   |   1×   |

Definida en `src/data/json/types.json`. **No hay tipo Acero** (el peludo es Tierra puro). Normal no tiene interacciones especiales: toda su fila y columna es ×1.

---

## 9. Fórmula de daño

```
daño = ((((2 × nivel / 5 + 2) × poder × atk / def) / 50) + 2) × modificadores

modificadores:
  - STAB: ×1.5 si el tipo del movimiento coincide con el del atacante
  - Efectividad del tipo: ×0.5, ×1, ×2 según tabla
  - Crítico: ×1.5 (probabilidad base 1/16)
  - Aleatorio: ×(0.85 a 1.0)
  - Ritmo: ×0.8 fijo (`FACTOR_RITMO`), para que los combates duren unos 4 turnos
```

Vive en `src/utils/formulas.ts` (la usa `BattleSystem.ts`). **Cualquier cambio a la fórmula requiere actualizar los tests.**

---

## 10. Sistema de captura

En lugar de "Pokébola" se usa **"Trampa"** (más coherente con la ambientación gauchesca/naturalista):
- **Trampa común** — captura básica
- **Trampa de monte** — más efectiva en zonas boscosas
- **Trampa fina** — alta tasa, cara

```
prob_captura = ((3 × hp_max - 2 × hp_actual) × tasa_base × bonus_trampa) / (3 × hp_max)
estado alterado (envenenada, embarrada o espantada): bonus ×1.5
```

---

## 11. Convenciones de código

- **TypeScript estricto.** Nada de `any`.
- **Español para el dominio del juego** (`Criatura`, `Movimiento`, `Trampa`, `Entrenador`), inglés para conceptos técnicos (`Scene`, `System`, `Manager`).
- **Datos en JSON** (`src/data/json/`), validados con Zod (`src/data/schemas/`), cargados por loaders (`src/data/loaders/`). No hardcodear datos en TypeScript.
- **Una clase/sistema por archivo.** Archivos chicos.
- **Comentarios solo cuando el código no se explica solo.**
- **Sin estado global mutable fuera de los sistemas.**
- **Press Start 2P no tiene mayúsculas acentuadas (Á/É/Í/Ó/Ú) ni símbolos fuera de Latin-1.** Nunca aplicar `.toUpperCase()` a strings de contenido en español. Para iconografía de UI usar formas dibujadas con Graphics, no caracteres Unicode.

---

## 12. Arquitectura de datos

Todos los datos (criaturas, movimientos, tipos, NPCs, encuentros, items, biomas) en JSON, validados con Zod, cargados al inicio por loaders tipados.

**Para agregar contenido:**
- Criatura: editar `creatures.json` + generar sprite + dropear PNG.
- Movimiento: editar `moves.json`.
- Entrenador: editar `trainers.json`. Civil: `civilians.json`.
- Encuentro wild: editar `encounters.json`.
- Bioma: editar `biomes.json` (zonas, pasos, respawn) + entradas en `biome_assets.json`, `biome_intros.json`, `music.json` y la flag `biome.<id>_completed` en `progress.json`. Si falta el mapa, el dev server crea uno vacío. `tests/pasos.test.ts` verifica que no falte nada y que se pueda llegar caminando a cada paso.

**Lógica vs datos:** funciones puras (`calcularStat`, `efectividad`, `encontrarEntrenador`) en TypeScript; JSON describe datos. Los `.ts` en `src/data/` son stubs de re-exportación que preservan la API pública (`ESPECIES`, `MOVIMIENTOS`, `TRAMPAS`, etc.).

**Posición del jugador (fuente de verdad):** `GameState.datos.posicion` se actualiza en memoria en **cada paso** (mutación barata), mientras la persistencia a disco (`localStorage`) corre cada 10 pasos. Esto desacopla "posición actual en memoria" de "snapshot en disco" y evita que el jugador reaparezca en una posición vieja tras una batalla (las escenas se destruyen con `scene.start`, así que la posición debe estar siempre sincronizada en memoria). El mismo patrón cubre cualquier transición que recree `OverworldScene` (edificios, viaje entre biomas).

---

## 13. Estado implementado (junio 2026)

**Combate:**
- BattleSystem completo: daño, STAB, efectividad, críticos, captura con trampas.
- Tres estados, uno a la vez por criatura, con etiqueta al lado de la vida (`EstadoBadge`): **envenenada** (1/8 por turno, persiste entre combates hasta curarse con la bióloga), **embarrada** (velocidad a la mitad, 3 turnos) y **espantada** (pierde su próxima acción, una vez por combate). "Dormida" descartado.
- Modificadores en las cinco stats, tope de ±2 etapas. Al cambiar de criatura se borra todo salvo el veneno.
- Entrenadores: `IAEntrenador.ts` puntúa daño, remate y utilidad del efecto. Las salvajes eligen al azar.
- Balance: `npm run balance` simula todos los cruces 1 contra 1 con el motor real. Correrlo al tocar stats, movimientos o fórmula; objetivo: cada criatura entre 35% y 65% de victorias y unos 4 turnos.
- Sin PP en ningún movimiento se usa `esfuerzo_final` (`moves.json`). Un movimiento con 0 PP no se puede elegir.
- Eventos de batalla tipados, procesados secuencialmente (mensaje → animación HP 500 ms → siguiente).
- Invariantes de equipo (primera viva al iniciar; desmayadas no seleccionables).
- Animaciones de desmayo (600 ms).
- Aprendizaje de movimientos por nivel (`Movepool.ts`) con popup `OlvidarMenu`.
- BattleMenu con opciones deshabilitables (TRAMPA off con equipo lleno).

**Mundo / overworld:**
- Mapa de la Pampa con colisiones, pasto alto, NPCs entrenadores, boss (Capataz).
- **Jugador animado:** caminata en 4 direcciones, idle direccional.
- **Interacción direccional con NPCs:** Z activa solo el NPC en el tile de enfrente (`get direccion()` en Player + `tileEnfrente` computado), no cualquiera adyacente.
- **Posición post-batalla corregida** (ver sección 12).

**Datos y sistemas:**
- Criaturas, movimientos, tipos, entrenadores, civiles, encuentros, biomas, progresión en JSON con Zod.
- Sistema de progresión (`Progress.ts`): flags, contadores, variables, validados contra `progress.json`.
- Arquitectura multi-bioma (`biomes.json` registro central, carga data-driven, CatalogScene escalable).

**Catálogo:**
- `CatalogScene` accesible con tecla C. Fichas (`descripcionCatalogo` + `habitatManual`) escritas para toda la fauna de Pampa.
- Índice con header "Catálogo de Joaquín", contador de capturas por bioma en el separador (`— Pampa húmeda · 9/11 —`), sellos de estado y flechas de scroll dibujados con Graphics (no glifos). Test guardrail de largo de nombre derivado de `CATALOG_LAYOUT`.

**Narrativa:**
- `BiomeIntroScene` (página de libreta al iniciar partida nueva, data-driven en `biome_intros.json`) muestra la leyenda "Propiedad de Joaquín…": así el jugador se entera del nombre del protagonista sin romper la convención del protagonista silencioso. El header del catálogo ("Catálogo de Joaquín") lo refuerza.

**Otros:**
- Guardado: localStorage, clave `pampamon_save_v5`. Bumpear la versión en cambios estructurales del estado. Al cargar, `ponerAlDia` adapta cada criatura a los datos actuales (HP máximo y movimientos propios) sin bumpear.
- Debug: `window.argendebug` (solo dev, eliminado del bundle por tree-shaking).
- Suite Vitest verde.

---

## 14. Deuda técnica conocida

- **CatalogScene:** flechas de scroll sin verificar in-vivo (el scroll no se dispara con 12 filas en un viewport de 14). La flecha inferior (x=160) cae dentro de la última fila visible: un nombre de más de ~20 caracteres la pisaría.
- **Distribución de XP (bloqueada):** solo la criatura activa al final del combate recibe XP. Postergado a un sprint de balance post-multi-bioma.
- **Sistema de objetos del mundo:** agregar un sprite de edificio nuevo todavía requiere tocar BootScene, map-editor.html y SPRITE_PATHS a mano (a diferencia del sistema de sprites del catálogo, que es una edición de JSON).
- **zoneId de tiles de orilla (deuda 12.2-C2):** los tiles `orilla`/`orilla-2` se resuelven con override de runtime en `OverworldScene`; la solución correcta es guardar `zoneId` como campo del tile en `map_pampa.json`. Revisar al integrar Tiled o al sumar bioma con orilla.
- **Chunk JS > 500 KB** (warning Vite preexistente, no urgente).

---

## 15. Aguará guazú (pendiente)

Criatura rara firma de la Pampa (lobo de crin): 3–5% de encuentro, nocturna, stats orientados a velocidad/evasión. Diseñada, no implementada.

---

## 16. Workflow con Claude Code

- **FASE 0 → aprobación → FASE 1**, no negociable: Claude inspecciona el código existente sin cambios, reporta hallazgos, Gastón aprueba, recién entonces Claude Code implementa.
- **Sub-sprints de 2–4 h**, verificados jugando antes de continuar.
- **Razonamiento fuerte en Claude.ai (Opus)** para diseño/planeo; **Claude Code** para ejecutar.
- **Prompts de Claude Code** con estructura consistente: contexto, paths y tamaños de assets, mapeos explícitos, pasos sugeridos, checklist de verificación, criterios de aceptación (tests verdes, render NEAREST pixel-perfect).
- **Tests primero** para todo lo que toque daño o captura.
- **Tradeoff directo sobre validación:** se quiere pushback cuando un enfoque tiene costos reales.
- **"Show don't tell":** ningún NPC nombra a un villano ni moraliza; el jugador conecta los puntos.
- **Handover al cierre de cada sesión mayor**, formato establecido (numerado por season).
- **Mantener este CLAUDE.md actualizado** cuando se tomen decisiones nuevas.

---

## 17. Comandos de Debug

`window.argendebug` disponible en `npm run dev`. No existe en producción (tree-shaking).

| Comando | Descripción |
|---------|-------------|
| `argendebug.fillTraps()` | Llena las 3 trampas a 10 c/u |
| `argendebug.dumpState()` | Imprime el estado completo (solo lectura) |
| `argendebug.levelUp(indice?, cant?)` | Sube de nivel la criatura en `indice` `cant` veces |
| `argendebug.removeCreature(indice)` | Elimina la criatura en `indice` (mínimo 1) |
| `argendebug.resetGame()` | Borra el save y recarga; vuelve al estado inicial |

Para agregar comandos: editar `src/debug/DebugCommands.ts` y actualizar `src/debug/index.ts`.

---

*Última actualización: junio 2026 — Pampa completa y desplegada en itch.io. Arquitectura multi-bioma. Jugador animado (caminata 4 direcciones, idle direccional), interacción direccional con NPCs, posición post-batalla corregida. Fauna de Pampa con fichas de catálogo completas. Modelo premium decidido. Save key `pampamon_save_v5`. Suite Vitest verde.*