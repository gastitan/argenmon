# Criollos

RPG 2D por turnos con vibe Game Boy y fauna autóctona argentina. Encarnás a **Joaquín**, un joven naturalista mochilero que recorre los biomas de la Argentina capturando, criando y combatiendo con animales nativos, y armando su libreta de campo a medida que avanza.

El proyecto prioriza **autenticidad cultural argentina por sobre la imitación literal de Pokémon**: cada bioma tiene su voz regional, las criaturas son fauna real, y el catálogo está escrito como el cuaderno de campo de Joaquín. Inspiración sí, copia no.

## Estado

La **Pampa** (primer bioma) está funcional y visualmente completa, publicada en itch.io. La arquitectura es multi-bioma: la Pampa es la base estructural sobre la que se construyen los cinco biomas restantes (Delta del Paraná, Chaco, Yungas, Cuyo, Patagonia).

## Stack

- **Motor:** Phaser 3
- **Lenguaje:** TypeScript (strict, sin `any`)
- **Build:** Vite (`base: './'` para itch.io)
- **Tests:** Vitest
- **Validación de datos:** Zod (fallo fuerte: si un JSON está malformado, el juego no arranca)
- **Canvas lógico:** 320×240 px, escalado ×3 → 960×720 en pantalla
- **Render:** pixel-perfect (`pixelArt: true`, `roundPixels: true`)
- **Fuente:** Press Start 2P (Google Fonts)
- **Guardado:** localStorage — clave `pampamon_save_v5`

## Instalación

```bash
npm install
npm run dev      # servidor de desarrollo en http://localhost:5173
npm run build    # build de producción
npm run balance  # simula combates 1 contra 1 para revisar el balance
npm test         # tests unitarios (Vitest)
```

## Estructura

```
src/
  scenes/    # BootScene, MenuScene, OverworldScene, BattleScene, CatalogScene
  entities/  # Criatura, Player
  systems/   # BattleSystem, CaptureSystem, EncounterSystem, Movepool, Progress
  data/      # json/ + schemas/ + loaders/ (criaturas, movimientos, tipos, items,
             #   entrenadores, civiles, encuentros, biomas, progresión)
  ui/        # BattleMenu, MoveMenu, TrampaMenu, EquipoMenu, OlvidarMenu, DialogBox, HpBar
  debug/     # DebugCommands (window.argendebug, solo dev)
  utils/     # formulas, rng
tests/       # tests unitarios de sistemas
public/
  assets/sprites/  # sprites de criaturas + jugador (PNG)
tools/
  map-editor.html  # editor de mapas browser-based (fuente de verdad de map_pampa.json)
```

## Criaturas de la Pampa

Fauna nativa e introducida del bioma pampeano. La **mara** queda registrada en datos pero fuera de las tablas de Pampa (reservada para Cuyo/Patagonia).

| Nombre | Tipo(s) | Rol | Nota |
|--------|---------|-----|------|
| Hornero | Aire | Inicial balanceado | Ave nacional, stats parejos |
| Liebre | Normal | Velocista frágil | Introducida (1888); reemplazó a la mara en Pampa |
| Vizcacha | Tierra | Defensor cavador | Defensa alta, evasión |
| Ñandú | Tierra/Aire | Atacante físico veloz | No vuela; corre y patea |
| Peludo | Tierra | Tanque | Defensa altísima, lento |
| Yarará | Veneno | Atacante especial con estados | Inflige veneno |
| Coipo | Agua | Defensor acuático | Roedor de ribera |
| Zorro | Normal | Versátil veloz | Oportunista |
| Jabalí | Tierra | Tanque ofensivo | Introducido, invasor |
| Sabueso | Normal | (acompaña al cazador) | No capturable con trampa |
| Venado | Normal | Especial narrativo | Venado de las pampas; se obtiene de un NPC |

## Controles

| Tecla | Acción |
|-------|--------|
| Flechas | Mover a Joaquín (animado, 4 direcciones) / navegar menús |
| Z | Confirmar / Interactuar con el NPC que se tiene **enfrente** |
| X | Cancelar / Volver |
| Z (combate) | Avanzar texto / saltar animación |
| C (overworld) | Abrir el catálogo de criaturas |

La interacción con NPCs es **direccional**: Z solo activa el diálogo del NPC ubicado en el tile que Joaquín está mirando, no de cualquiera adyacente.

## Pipeline de assets

- **Sprites de criatura:** generados con Nano Banana (Gemini 2.5 Flash Image), procesados con Python/Pillow — paleta master aplicada y downscale a 96×96 con **LANCZOS** (interpolación que produce el look "pixel art HD").
- **Personajes y tilesets:** pipeline **NEAREST**, paleta aplicada píxel a píxel, 16×16.
- **Animación del jugador:** spritesheet de caminata 4×4 (4 direcciones × 4 frames, celdas 16×16), idle direccional según última dirección caminada.
- **Deploy a itch.io:** empaquetado del ZIP con `shutil.make_archive` (Python). No usar `Compress-Archive` de PowerShell — genera paths con backslash que rompen en los servidores Linux de itch.io.

## Paleta master (20 colores)

Definida en `palette.json`, aplicada por cuantización de distancia euclidiana RGB.

| Grupo | Colores |
|-------|---------|
| Neutrales | `#1a1410` `#2d2419` `#f5e6c8` `#ffffff` |
| Marrones | `#4a3520` `#7a5a3a` `#a87b4f` `#c9a576` |
| Verdes | `#2d3d1f` `#4a6b3a` `#7a9b5a` `#b8c97a` |
| Ocres/amarillos | `#8a6a2a` `#c9a23a` `#e8c870` |
| Acentos | `#a8442a` `#3d5a7a` `#6a4a7a` |
| Grises | `#5a5a55` `#8a8a85` |

## Licencia

Proyecto privado. No afiliado a Nintendo ni Game Freak.