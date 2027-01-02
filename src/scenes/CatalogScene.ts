import Phaser from 'phaser';
import { PALETA, PALETA_HEX, SCENE_KEYS, FONT, GAME_WIDTH } from '@/config';
import { CATALOG_LAYOUT } from '@/config/layout';
import { ESPECIES } from '@/data/creatures';
import { GameState } from '@/state/GameState';
import { BIOMES } from '@/data/loaders/loadBiomes';
import {
  MAPA_ESPECIES_POR_BIOMA, biomasDesbloqueados, textoHabitat, calcularScrollOffset,
  formaSello, contarCapturasPorBioma,
} from '@/data/loaders/catalogHelpers';

const {
  TITLE_Y, LIST_Y0, LIST_ITEM_H, VIEWPORT_ROWS, CURSOR_X, SELLO_X, NOMBRE_X, TIPO_X, TEXT_X, FOOTER_Y,
  SELLO_SIZE, SELLO_OFFSET_Y,
  SCROLL_ARROW_UP_X, SCROLL_ARROW_UP_Y, SCROLL_ARROW_DOWN_X, SCROLL_ARROW_DOWN_Y,
  SCROLL_ARROW_H, SCROLL_BLINK_DURATION, SCROLL_BLINK_ALPHA_MIN,
  FICHA_SPRITE_CX, FICHA_SPRITE_CY, FICHA_SPRITE_SIZE,
  FICHA_INFO_X, FICHA_ESTADO_Y, FICHA_ESTADO_TEXT_DX, FICHA_SEP_Y, FICHA_DESC_Y,
} = CATALOG_LAYOUT;

const TEXTO_VISTO_GENERICO =
  'Se dejó ver un momento, nada más. Para llenar esta página voy a necesitar mas interacción.';

type FilaLista =
  | { kind: 'sep'; biomaId: string; nombreBioma: string; capturados: number; total: number }
  | { kind: 'especie'; especieId: string; estado: 'visto' | 'capturado' | undefined };

export class CatalogScene extends Phaser.Scene {
  private vista: 'indice' | 'ficha' = 'indice';
  private filas: FilaLista[] = [];
  private cursorFilaIdx = -1;
  private scrollOffset = 0;
  private fichaEspecieId: string | null = null;

  private keyUp!: Phaser.Input.Keyboard.Key;
  private keyDown!: Phaser.Input.Keyboard.Key;
  private keyZ!: Phaser.Input.Keyboard.Key;
  private keyX!: Phaser.Input.Keyboard.Key;

  private contenedor!: Phaser.GameObjects.Container;
  private flechaArriba!: Phaser.GameObjects.Graphics;
  private flechaAbajo!: Phaser.GameObjects.Graphics;

  constructor() {
    super(SCENE_KEYS.Catalog);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(PALETA_HEX.clarisimo);

    const kb = this.input.keyboard!;
    this.keyUp = kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
    this.keyDown = kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
    this.keyZ = kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.keyX = kb.addKey(Phaser.Input.Keyboard.KeyCodes.X);

    this.contenedor = this.add.container(0, 0);

    this.flechaArriba = this.crearFlecha(SCROLL_ARROW_UP_X, SCROLL_ARROW_UP_Y, 'arriba');
    this.tweens.add({
      targets: this.flechaArriba,
      alpha: SCROLL_BLINK_ALPHA_MIN,
      duration: SCROLL_BLINK_DURATION,
      yoyo: true,
      repeat: -1,
    });

    this.flechaAbajo = this.crearFlecha(SCROLL_ARROW_DOWN_X, SCROLL_ARROW_DOWN_Y - SCROLL_ARROW_H, 'abajo');
    this.tweens.add({
      targets: this.flechaAbajo,
      alpha: SCROLL_BLINK_ALPHA_MIN,
      duration: SCROLL_BLINK_DURATION,
      yoyo: true,
      repeat: -1,
    });

    this.vista = 'indice';
    this.fichaEspecieId = null;
    this.filas = this.construirLista();
    this.cursorFilaIdx = this.primerSeleccionable();
    this.scrollOffset = 0;
    this.ajustarScroll();

    this.render();
  }

  update(): void {
    if (this.vista === 'indice') {
      this.updateIndice();
    } else {
      this.updateFicha();
    }
  }

  // ── Vista índice — input ────────────────────────────────────────────────────

  private updateIndice(): void {
    if (Phaser.Input.Keyboard.JustDown(this.keyUp)) {
      this.moverCursor(-1);
      this.render();
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyDown)) {
      this.moverCursor(1);
      this.render();
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyZ)) {
      const fila = this.filas[this.cursorFilaIdx];
      if (fila?.kind === 'especie' && this.filaSeleccionable(fila)) {
        this.fichaEspecieId = fila.especieId;
        this.vista = 'ficha';
        this.render();
      }
    }
    if (Phaser.Input.Keyboard.JustDown(this.keyX)) {
      this.scene.start(SCENE_KEYS.Overworld);
    }
  }

  // ── Vista ficha — input ─────────────────────────────────────────────────────

  private updateFicha(): void {
    if (Phaser.Input.Keyboard.JustDown(this.keyX)) {
      this.vista = 'indice';
      this.fichaEspecieId = null;
      this.render();
    }
  }

  // ── Construcción de la lista ────────────────────────────────────────────────

  private construirLista(): FilaLista[] {
    const desbloqueados = biomasDesbloqueados(
      GameState.datos.biomaActual,
      (id) => GameState.obtenerFlag(id),
      BIOMES,
      (id) => GameState.visitoBioma(id),
    );

    const porBioma = MAPA_ESPECIES_POR_BIOMA;

    const filas: FilaLista[] = [];
    for (const biomaId of desbloqueados) {
      const especies = porBioma.get(biomaId) ?? [];
      if (especies.length === 0) continue;
      const { capturados, total } = contarCapturasPorBioma(GameState.datos.catalogo, biomaId);
      filas.push({ kind: 'sep', biomaId, nombreBioma: BIOMES[biomaId].nombre, capturados, total });
      for (const especieId of especies) {
        filas.push({
          kind: 'especie',
          especieId,
          estado: GameState.datos.catalogo[especieId],
        });
      }
    }
    return filas;
  }

  private filaSeleccionable(fila: FilaLista): boolean {
    return fila.kind === 'especie' && fila.estado !== undefined;
  }

  private primerSeleccionable(): number {
    return this.filas.findIndex((f) => this.filaSeleccionable(f));
  }

  // ── Scroll ──────────────────────────────────────────────────────────────────
  // Lógica de scroll auto-contenida: scrollOffset + VIEWPORT_ROWS definen la
  // ventana visible. El cursor siempre se mantiene dentro del viewport.

  private moverCursor(dir: 1 | -1): void {
    if (this.cursorFilaIdx === -1) return;
    let next = this.cursorFilaIdx + dir;
    while (next >= 0 && next < this.filas.length && !this.filaSeleccionable(this.filas[next])) {
      next += dir;
    }
    if (next < 0 || next >= this.filas.length) return;
    this.cursorFilaIdx = next;
    this.ajustarScroll();
  }

  private ajustarScroll(): void {
    this.scrollOffset = calcularScrollOffset(
      this.cursorFilaIdx,
      this.scrollOffset,
      VIEWPORT_ROWS,
      this.filas.length,
    );
  }

  private actualizarFlechas(): void {
    const enIndice = this.vista === 'indice';
    this.flechaArriba.setVisible(enIndice && this.scrollOffset > 0);
    const maxOffset = Math.max(0, this.filas.length - VIEWPORT_ROWS);
    this.flechaAbajo.setVisible(enIndice && this.scrollOffset < maxOffset);
  }

  // Triángulo pixel-perfect armado con franjas de 1px (ancho 1, 3, 5…), centrado
  // en x. `y` es el top del triángulo.
  private crearFlecha(x: number, y: number, dir: 'arriba' | 'abajo'): Phaser.GameObjects.Graphics {
    const g = this.add.graphics({ x, y }).setVisible(false);
    g.fillStyle(PALETA.oscurisimo);
    for (let fila = 0; fila < SCROLL_ARROW_H; fila++) {
      const mitad = dir === 'arriba' ? fila : SCROLL_ARROW_H - 1 - fila;
      g.fillRect(-mitad, fila, 2 * mitad + 1, 1);
    }
    return g;
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  private render(): void {
    this.contenedor.removeAll(true);

    if (this.vista === 'indice') {
      this.renderIndice();
    } else if (this.fichaEspecieId) {
      this.renderFicha(this.fichaEspecieId);
    }

    this.actualizarFlechas();
  }

  private ui<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.contenedor.add(obj);
    return obj;
  }

  // `yTexto` es el top de la línea de texto de 7px junto a la que va el sello.
  private dibujarSello(x: number, yTexto: number, estado: 'visto' | 'capturado'): void {
    const g = this.ui(this.add.graphics({ x, y: yTexto + SELLO_OFFSET_Y }));
    g.fillStyle(PALETA.oscurisimo);
    if (formaSello(estado) === 'relleno') {
      g.fillRect(0, 0, SELLO_SIZE, SELLO_SIZE);
    } else {
      g.fillRect(0, 0, SELLO_SIZE, 1);
      g.fillRect(0, SELLO_SIZE - 1, SELLO_SIZE, 1);
      g.fillRect(0, 1, 1, SELLO_SIZE - 2);
      g.fillRect(SELLO_SIZE - 1, 1, 1, SELLO_SIZE - 2);
    }
  }

  // ── Vista índice — render ───────────────────────────────────────────────────

  private renderIndice(): void {
    this.ui(
      this.add.text(GAME_WIDTH / 2, TITLE_Y, 'Catálogo de Joaquín', {
        fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
      }).setOrigin(0.5, 0),
    );

    this.ui(this.add.rectangle(0, 18, GAME_WIDTH, 1, PALETA.oscurisimo).setOrigin(0, 0));

    const visible = this.filas.slice(this.scrollOffset, this.scrollOffset + VIEWPORT_ROWS);

    visible.forEach((fila, i) => {
      const y = LIST_Y0 + i * LIST_ITEM_H;
      const filaIdx = this.scrollOffset + i;
      const isSelected = filaIdx === this.cursorFilaIdx;

      if (fila.kind === 'sep') {
        this.ui(
          this.add.text(GAME_WIDTH / 2, y + 2, `— ${fila.nombreBioma} · ${fila.capturados}/${fila.total} —`, {
            fontFamily: FONT, fontSize: '6px', color: PALETA_HEX.oscuro,
          }).setOrigin(0.5, 0),
        );
        return;
      }

      const especie = ESPECIES[fila.especieId];

      if (fila.estado === undefined) {
        this.ui(
          this.add.text(TEXT_X, y, '???', {
            fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscuro,
          }),
        );
        return;
      }

      const prefix = isSelected ? '>' : ' ';

      this.ui(
        this.add.text(CURSOR_X, y, prefix, {
          fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscurisimo,
        }),
      );
      this.dibujarSello(SELLO_X, y, fila.estado);
      this.ui(
        this.add.text(NOMBRE_X, y, especie.nombre, {
          fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscurisimo,
        }),
      );
      this.ui(
        this.add.text(TIPO_X, y, especie.tipos.join('/'), {
          fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscuro,
        }).setOrigin(1, 0),
      );
    });

    this.ui(this.add.rectangle(0, FOOTER_Y - 12, GAME_WIDTH, 1, PALETA.oscurisimo).setOrigin(0, 0));
    this.ui(
      this.add.text(GAME_WIDTH / 2, FOOTER_Y, '[Z] Ver ficha  [X] Cerrar', {
        fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscuro,
      }).setOrigin(0.5, 0),
    );
  }

  // ── Vista ficha — render ────────────────────────────────────────────────────

  private renderFicha(especieId: string): void {
    const especie = ESPECIES[especieId];
    const estado = GameState.datos.catalogo[especieId];

    // Título
    this.ui(
      this.add.text(GAME_WIDTH / 2, TITLE_Y, especie.nombre, {
        fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
      }).setOrigin(0.5, 0),
    );
    this.ui(this.add.rectangle(0, 18, GAME_WIDTH, 1, PALETA.oscurisimo).setOrigin(0, 0));

    // Sprite
    this.ui(
      this.add.image(FICHA_SPRITE_CX, FICHA_SPRITE_CY, especie.spriteKey)
        .setDisplaySize(FICHA_SPRITE_SIZE, FICHA_SPRITE_SIZE)
        .setOrigin(0.5, 0.5),
    );

    // Info a la derecha del sprite
    this.ui(
      this.add.text(FICHA_INFO_X, 24, especie.tipos.join(' / '), {
        fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscuro,
      }),
    );
    const estadoVistoOCapturado: 'visto' | 'capturado' = estado === 'capturado' ? 'capturado' : 'visto';
    this.dibujarSello(FICHA_INFO_X, FICHA_ESTADO_Y, estadoVistoOCapturado);
    this.ui(
      this.add.text(FICHA_INFO_X + FICHA_ESTADO_TEXT_DX, FICHA_ESTADO_Y, estado === 'capturado' ? 'Capturado' : 'Visto', {
        fontFamily: FONT, fontSize: '7px',
        color: estado === 'capturado' ? PALETA_HEX.oscurisimo : PALETA_HEX.oscuro,
      }),
    );
    this.ui(
      this.add.text(FICHA_INFO_X, 54, textoHabitat(especieId), {
        fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscuro,
        wordWrap: { width: GAME_WIDTH - FICHA_INFO_X - 8 },
      }),
    );

    // Separador y bloque de texto
    this.ui(this.add.rectangle(0, FICHA_SEP_Y, GAME_WIDTH, 1, PALETA.oscuro).setOrigin(0, 0));

    let textoCuerpo = '';
    let colorCuerpo: string = PALETA_HEX.oscurisimo;

    if (estado === 'capturado') {
      if (especie.descripcionCatalogo) {
        textoCuerpo = especie.descripcionCatalogo;
      } else {
        textoCuerpo = '(Sin notas todavía.)';
        colorCuerpo = PALETA_HEX.oscuro;
      }
    } else if (estado === 'visto') {
      textoCuerpo = especie.notaVistoSinCapturar ?? TEXTO_VISTO_GENERICO;
    }

    if (textoCuerpo) {
      this.ui(
        this.add.text(8, FICHA_DESC_Y, textoCuerpo, {
          fontFamily: FONT, fontSize: '7px', color: colorCuerpo,
          wordWrap: { width: GAME_WIDTH - 16 },
        }),
      );
    }

    // Footer
    this.ui(this.add.rectangle(0, FOOTER_Y - 12, GAME_WIDTH, 1, PALETA.oscurisimo).setOrigin(0, 0));
    this.ui(
      this.add.text(GAME_WIDTH / 2, FOOTER_Y, '[X] Volver', {
        fontFamily: FONT, fontSize: '7px', color: PALETA_HEX.oscuro,
      }).setOrigin(0.5, 0),
    );
  }
}
