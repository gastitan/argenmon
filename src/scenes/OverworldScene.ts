import Phaser from 'phaser';
import { PALETA_HEX, SCENE_KEYS, TILE_SIZE, FONT } from '@/config';
import { CANVAS, OVERWORLD_LAYOUT } from '@/config/layout';
import { Player } from '@/entities/Player';
import { getArboles, getMapaNumeros, getTileData } from '@/data/maps';
import { ASSETS_POR_BIOMA } from '@/data/loaders/loadBiomeAssets';
import type { Paso } from '@/data/schemas/biome.schema';
import { GameState } from '@/state/GameState';
import { ESPECIES } from '@/data/creatures';
import { DATOS_ENTRENADORES } from '@/data/trainers';
import type { BattleConfig, DatosEntrenador } from '@/data/trainers';
import { DATOS_CIVILES } from '@/data/loaders/loadCivilians';
import type { DatosCivil } from '@/data/loaders/loadCivilians';
import { TRAMPAS } from '@/data/items';
import { OBJETOS_MUNDO } from '@/data/loaders/loadWorldObjects';
import { tilesSolidos } from '@/utils/colisionMapa';
import { guardiasDe, pasoEn } from '@/systems/Pasos';
import { intentarEncuentro } from '@/systems/EncounterSystem';
import { crearRNG } from '@/utils/rng';
import type { RNG } from '@/utils/rng';
import { AudioManager } from '@/audio/AudioManager';

const TILE_AGUA = 3;
const FADE_OUT_MS = 225;
const FADE_IN_RETURN_MS = 250;

const COLOR_ENTRENADOR = 0x306230;

interface MarcadorEntrenador {
  datos: DatosEntrenador;
  visual: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle;
  derrotado: boolean;
}

interface MarcadorCivil {
  datos: DatosCivil;
  image: Phaser.GameObjects.Image;
}

export class OverworldScene extends Phaser.Scene {
  private player!: Player;
  private map!: Phaser.Tilemaps.Tilemap;
  private layer!: Phaser.Tilemaps.TilemapLayer;
  private debugText?: Phaser.GameObjects.Text; // solo en dev
  private rng!: RNG;
  private marcadores: MarcadorEntrenador[] = [];
  private marcadoresCiviles: MarcadorCivil[] = [];
  private solidos = new Set<string>();
  private biomaId = '';
  private pasosSinGuardar = 0;
  private dialogoActivo = false;
  private conFadeIn = false;

  constructor() {
    super(SCENE_KEYS.Overworld);
  }

  init(data?: { desdeBatalla?: boolean; conFadeIn?: boolean }): void {
    this.conFadeIn = data?.desdeBatalla === true || data?.conFadeIn === true;
  }

  create(): void {
    this.marcadores = [];
    this.marcadoresCiviles = [];
    this.biomaId = GameState.datos.biomaActual;
    this.solidos = tilesSolidos(this.biomaId);
    this.pasosSinGuardar = 0;
    this.dialogoActivo = false;

    // No-op si ya suena el mismo track (ej. vuelta desde Catálogo o Libreta).
    // Crossfade automático desde batalla cuando desdeBatalla=true.
    AudioManager.playOverworld(this.biomaId);

    this.cameras.main.setBackgroundColor(PALETA_HEX.clarisimo);
    this.rng = crearRNG(Math.floor(Math.random() * 0xffffffff));

    this.map = this.make.tilemap({
      data: getMapaNumeros(this.biomaId),
      tileWidth: TILE_SIZE,
      tileHeight: TILE_SIZE,
    });
    const tiles = this.map.addTilesetImage('tileset', 'tileset', TILE_SIZE, TILE_SIZE, 0, 0);
    if (!tiles) throw new Error('No se pudo cargar el tileset');
    const layer = this.map.createLayer(0, tiles, 0, 0);
    if (!layer) throw new Error('No se pudo crear la layer del mapa');
    this.layer = layer;
    this.layer.setCollision([TILE_AGUA]);
    this.layer.setDepth(0);

    this.crearArboles();
    this.crearObjetosMundo();

    const { x: startTileX, y: startTileY } = GameState.datos.posicion;
    this.player = new Player(this, startTileX, startTileY, this.esBloqueado.bind(this));
    this.player.sprite.setDepth(this.player.sprite.y);

    this.cameras.main.startFollow(this.player.sprite, true, 1, 1);
    this.cameras.main.setBounds(0, 0, this.map.widthInPixels, this.map.heightInPixels);

    this.crearMarcadoresEntrenadores();
    this.crearMarcadoresCiviles();

    if (import.meta.env.DEV) {
      this.debugText = this.add
        .text(OVERWORLD_LAYOUT.DEBUG_TEXT_POS.x, OVERWORLD_LAYOUT.DEBUG_TEXT_POS.y, '', {
          fontFamily: FONT,
          fontSize: '8px',
          color: PALETA_HEX.oscurisimo,
          backgroundColor: PALETA_HEX.clarisimo,
        })
        .setScrollFactor(0)
        .setDepth(1000);

      this.input.keyboard?.on('keydown-B', () => {
        this.scene.start(SCENE_KEYS.Battle, { tipo: 'debug' });
      });
    }

    this.input.keyboard?.on('keydown-C', () => {
      if (!this.dialogoActivo) this.scene.start(SCENE_KEYS.Catalog);
    });

    this.input.keyboard?.on('keydown-L', () => {
      if (!this.dialogoActivo) this.scene.start(SCENE_KEYS.Libreta);
    });

    this.input.keyboard?.on('keydown-Z', () => {
      if (!this.dialogoActivo) this.intentarInteraccionEnfrente();
    });

    // Phaser no limpia los eventos propios de la escena al reiniciarla: sin esto, cada vuelta
    // al mapa suma otra suscripción y otra tirada de encuentro por paso.
    this.events.off('player-step');
    this.events.on('player-step', (tx: number, ty: number) => {
      this.alPisar(tx, ty);
    });

    if (this.conFadeIn) {
      const fadeIn = this.add
        .rectangle(0, 0, CANVAS.WIDTH, CANVAS.HEIGHT, 0x000000)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(2000)
        .setAlpha(1);
      this.tweens.add({
        targets: fadeIn,
        alpha: 0,
        duration: FADE_IN_RETURN_MS,
        ease: 'Linear',
        onComplete: () => fadeIn.destroy(),
      });
    }
  }

  update(_time: number, delta: number): void {
    if (!this.dialogoActivo) this.player.update(delta);
    this.player.sprite.setDepth(this.player.sprite.y);
  }

  // ── Árboles (pasada de objetos) ─────────────────────────────────────────────

  private crearArboles(): void {
    const ARBOL_BASELINE_OFFSET = 6;
    const variantes = ASSETS_POR_BIOMA[this.biomaId].arboles;
    for (const key of getArboles(this.biomaId)) {
      const [x, y] = key.split(',').map(Number);
      const idx = (x * 7 + y * 13) % variantes.length;
      const img = this.add
        .image(x * TILE_SIZE + TILE_SIZE / 2, y * TILE_SIZE + TILE_SIZE, variantes[idx].key)
        .setOrigin(0.5, 1);
      img.setDepth(img.y - ARBOL_BASELINE_OFFSET);
    }
  }

  // ── Objetos del mundo (ranchos, etc.) ──────────────────────────────────────

  private crearObjetosMundo(): void {
    for (const obj of OBJETOS_MUNDO) {
      if (obj.biomaId !== this.biomaId) continue;
      const px = obj.posicion.x * TILE_SIZE + TILE_SIZE / 2;
      const py = obj.posicion.y * TILE_SIZE + TILE_SIZE;
      const img = this.add.image(px, py, obj.spriteId).setOrigin(0.5, 1);
      img.setDepth(img.y);
    }
  }

  // ── Marcadores de entrenadores ──────────────────────────────────────────────

  private crearMarcadoresEntrenadores(): void {
    for (const datos of DATOS_ENTRENADORES) {
      if (datos.biomaId !== this.biomaId) continue;
      const x = datos.tileX * TILE_SIZE;
      const y = datos.tileY * TILE_SIZE;
      const visual = datos.spriteKey
        ? this.add.image(x, y, datos.spriteKey).setOrigin(0, 0).setDepth(y + TILE_SIZE)
        : this.add.rectangle(x, y, TILE_SIZE, TILE_SIZE, COLOR_ENTRENADOR).setOrigin(0, 0).setDepth(y + TILE_SIZE);

      const derrotado = !!(datos.flagDerrota && GameState.obtenerFlag(datos.flagDerrota));

      this.marcadores.push({ datos, visual, derrotado });
    }
  }

  // ── Marcadores de civiles ───────────────────────────────────────────────────

  private crearMarcadoresCiviles(): void {
    const civiles = DATOS_CIVILES.filter((c) => c.biomaId === this.biomaId);
    const guardias = guardiasDe(this.biomaId, (id) => GameState.obtenerFlag(id));
    for (const datos of [...civiles, ...guardias]) {
      const x = datos.tileX * TILE_SIZE;
      const y = datos.tileY * TILE_SIZE;
      const image = this.add
        .image(x, y, datos.spriteKey)
        .setOrigin(0, 0)
        .setDepth(y + TILE_SIZE);
      this.marcadoresCiviles.push({ datos, image });
    }
  }

  // ── Interacción adyacente (civiles y entrenadores modo diálogo) ────────────

  private intentarInteraccionEnfrente(): void {
    const { x: px, y: py } = this.player.posicionTile;
    const dir = this.player.direccion;
    const fx = dir === 'left' ? px - 1 : dir === 'right' ? px + 1 : px;
    const fy = dir === 'up'   ? py - 1 : dir === 'down'  ? py + 1 : py;

    for (const marcador of this.marcadoresCiviles) {
      if (marcador.datos.tileX !== fx || marcador.datos.tileY !== fy) continue;
      this.mostrarDialogoCivil(marcador.datos);
      return;
    }

    for (const marcador of this.marcadores) {
      if (marcador.datos.tileX !== fx || marcador.datos.tileY !== fy) continue;

      if (marcador.derrotado) {
        this.mostrarDialogoTrainerDerrotado(marcador.datos);
        return;
      }

      if (marcador.datos.modoActivacion !== 'dialogo') continue;

      if (marcador.datos.esVeterinario) {
        this.mostrarDialogoVeterinaria();
      } else {
        this.iniciarBatallaEntrenador(marcador.datos);
      }
      return;
    }
  }

  private mostrarDialogoCivil(datos: DatosCivil): void {
    this.dialogoActivo = true;
    const { DIALOG_BOX, DIALOG_TEXT_POS } = OVERWORLD_LAYOUT;

    const fondo = this.add
      .rectangle(DIALOG_BOX.x, DIALOG_BOX.y, DIALOG_BOX.w, DIALOG_BOX.h, 0x9bbc0f)
      .setOrigin(0).setScrollFactor(0).setDepth(1000);

    const texto = this.add.text(
      DIALOG_TEXT_POS.x,
      DIALOG_TEXT_POS.y,
      `${datos.nombre}: ${datos.dialogos[0]}`,
      {
        fontFamily: FONT,
        fontSize: '8px',
        color: PALETA_HEX.oscurisimo,
        wordWrap: { width: DIALOG_BOX.w - 16 },
      },
    ).setScrollFactor(0).setDepth(1001);

    const cerrar = () => {
      fondo.destroy();
      texto.destroy();
      this.input.keyboard?.off('keydown-Z', cerrar);
      this.input.keyboard?.off('keydown-X', cerrar);

      const regalo = datos.regaloTrampas;
      const yaRecibio = regalo && GameState.datos.mundo.eventosVistos.includes(regalo.flag);

      if (regalo && !yaRecibio) {
        GameState.datos.mundo.eventosVistos.push(regalo.flag);
        GameState.agregarTrampas(regalo.tipo, regalo.cantidad);
        GameState.guardar();
        const trampa = TRAMPAS[regalo.tipo];
        const msgRegalo = `${datos.nombre} te dio\n${regalo.cantidad} ${trampa.nombre}.`;
        const fondoRegalo = this.add
          .rectangle(DIALOG_BOX.x, DIALOG_BOX.y, DIALOG_BOX.w, DIALOG_BOX.h, 0x9bbc0f)
          .setOrigin(0).setScrollFactor(0).setDepth(1000);
        const textoRegalo = this.add.text(DIALOG_TEXT_POS.x, DIALOG_TEXT_POS.y, msgRegalo, {
          fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
          wordWrap: { width: DIALOG_BOX.w - 16 },
        }).setScrollFactor(0).setDepth(1001);
        const cerrarRegalo = () => {
          fondoRegalo.destroy();
          textoRegalo.destroy();
          this.dialogoActivo = false;
          this.input.keyboard?.off('keydown-Z', cerrarRegalo);
          this.input.keyboard?.off('keydown-X', cerrarRegalo);
        };
        this.input.keyboard?.once('keydown-Z', cerrarRegalo);
        this.input.keyboard?.once('keydown-X', cerrarRegalo);
      } else {
        this.dialogoActivo = false;
      }
    };

    this.input.keyboard?.once('keydown-Z', cerrar);
    this.input.keyboard?.once('keydown-X', cerrar);
  }

  // ── Lógica de cada paso ─────────────────────────────────────────────────────

  private alPisar(tx: number, ty: number): void {
    this.pasosSinGuardar++;
    GameState.incrementarContador('stats.steps_walked');
    GameState.actualizarPosicion(tx, ty);
    if (this.pasosSinGuardar >= 10) {
      this.pasosSinGuardar = 0;
      GameState.guardar();
    }

    const paso = pasoEn(this.biomaId, tx, ty);
    if (paso) {
      this.cruzarPaso(paso);
      return;
    }

    // Verificar línea de visión de entrenadores (tiene prioridad sobre encuentros)
    for (const marcador of this.marcadores) {
      if (marcador.derrotado) continue;
      if (marcador.datos.modoActivacion === 'dialogo') continue;
      if (this.enLineaDeVision(tx, ty, marcador.datos)) {
        this.iniciarBatallaEntrenador(marcador.datos);
        return;
      }
    }

    // Verificar encuentro wild según zoneId y tipo de tile
    const biomaActual = this.biomaId;
    const tileData = getTileData(tx, ty, biomaActual);
    if (tileData && (tileData.terreno === 'pasto_alto' || tileData.terreno === 'monte' || tileData.terreno === 'orilla' || tileData.terreno === 'orilla-2')) {
      const zoneId = (tileData.terreno === 'orilla' || tileData.terreno === 'orilla-2') ? `${biomaActual}_orilla` : tileData.zoneId;
      const tipoTileNorm = tileData.terreno === 'orilla-2' ? 'orilla' : tileData.terreno;
      const resultado = intentarEncuentro(biomaActual, zoneId, tipoTileNorm, this.rng);
      if (resultado) {
        this.irABatalla({ tipo: 'wild', ...resultado });
        return;
      }
      this.debugText?.setText(`${tileData.terreno} (${tx},${ty}) zona:${zoneId}`);
    } else if (import.meta.env.DEV) {
      const nomEspecie = GameState.datos.equipo[0]
        ? ESPECIES[GameState.datos.equipo[0].especieId].nombre
        : 'Hornero';
      this.debugText?.setText(`${nomEspecie} — B=debug`);
    }
  }

  private enLineaDeVision(playerTX: number, playerTY: number, datos: DatosEntrenador): boolean {
    const { tileX, tileY, direccion, visionTiles } = datos;
    for (let i = 1; i <= visionTiles; i++) {
      let vx = tileX;
      let vy = tileY;
      if (direccion === 'down')  vy += i;
      if (direccion === 'up')    vy -= i;
      if (direccion === 'right') vx += i;
      if (direccion === 'left')  vx -= i;

      if (vx === playerTX && vy === playerTY) return true;
      if (this.esBloqueado(vx, vy)) break;
    }
    return false;
  }

  private iniciarBatallaEntrenador(datos: DatosEntrenador): void {
    const comenzar = () => {
      this.irABatalla({ tipo: 'entrenador', entrenadorId: datos.id });
    };

    if (datos.dialogoPreBatalla) {
      this.dialogoActivo = true;
      const { DIALOG_BOX, DIALOG_TEXT_POS } = OVERWORLD_LAYOUT;
      const fondo = this.add
        .rectangle(DIALOG_BOX.x, DIALOG_BOX.y, DIALOG_BOX.w, DIALOG_BOX.h, 0x9bbc0f)
        .setOrigin(0).setScrollFactor(0).setDepth(1000);
      const texto = this.add.text(
        DIALOG_TEXT_POS.x, DIALOG_TEXT_POS.y,
        `${datos.nombre}: ${datos.dialogoPreBatalla}`,
        { fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo, wordWrap: { width: DIALOG_BOX.w - 16 } },
      ).setScrollFactor(0).setDepth(1001);

      const cerrar = () => {
        fondo.destroy();
        texto.destroy();
        this.dialogoActivo = false;
        this.input.keyboard?.off('keydown-Z', cerrar);
        this.input.keyboard?.off('keydown-X', cerrar);
        comenzar();
      };
      this.input.keyboard?.once('keydown-Z', cerrar);
      this.input.keyboard?.once('keydown-X', cerrar);
    } else {
      comenzar();
    }
  }

  // ── Diálogo trainer derrotado ───────────────────────────────────────────────

  private mostrarDialogoTrainerDerrotado(datos: DatosEntrenador): void {
    this.dialogoActivo = true;
    const { DIALOG_BOX, DIALOG_TEXT_POS } = OVERWORLD_LAYOUT;

    const linea = datos.dialogoPostDerrota ?? '...';
    const fondo = this.add
      .rectangle(DIALOG_BOX.x, DIALOG_BOX.y, DIALOG_BOX.w, DIALOG_BOX.h, 0x9bbc0f)
      .setOrigin(0).setScrollFactor(0).setDepth(1000);
    const texto = this.add.text(
      DIALOG_TEXT_POS.x, DIALOG_TEXT_POS.y,
      `${datos.nombre}: ${linea}`,
      { fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo, wordWrap: { width: DIALOG_BOX.w - 16 } },
    ).setScrollFactor(0).setDepth(1001);

    const cerrar = () => {
      fondo.destroy();
      texto.destroy();
      this.input.keyboard?.off('keydown-Z', cerrar);
      this.input.keyboard?.off('keydown-X', cerrar);
      this.dialogoActivo = false;
    };
    this.input.keyboard?.once('keydown-Z', cerrar);
    this.input.keyboard?.once('keydown-X', cerrar);
  }

  // ── Diálogo Veterinaria ─────────────────────────────────────────────────────

  private mostrarDialogoVeterinaria(): void {
    this.dialogoActivo = true;
    const { DIALOG_BOX, DIALOG_TEXT_POS } = OVERWORLD_LAYOUT;

    // Socorro: si el jugador no tiene ninguna trampa, la bióloga da 3 Comunes antes de curar
    if (GameState.totalTrampas() === 0) {
      GameState.agregarTrampas('trampaComun', 3);
      GameState.guardar();
      const fondo = this.add
        .rectangle(DIALOG_BOX.x, DIALOG_BOX.y, DIALOG_BOX.w, DIALOG_BOX.h, 0x9bbc0f)
        .setOrigin(0).setScrollFactor(0).setDepth(1000);
      const texto = this.add.text(
        DIALOG_TEXT_POS.x, DIALOG_TEXT_POS.y,
        'Veo que te quedaste sin trampas.\nTomá unas para que sigas estudiando la fauna.',
        { fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo, wordWrap: { width: DIALOG_BOX.w - 16 } },
      ).setScrollFactor(0).setDepth(1001);
      const cerrar = () => {
        fondo.destroy();
        texto.destroy();
        this.input.keyboard?.off('keydown-Z', cerrar);
        this.input.keyboard?.off('keydown-X', cerrar);
        this.mostrarMenuCuracion();
      };
      this.input.keyboard?.once('keydown-Z', cerrar);
      this.input.keyboard?.once('keydown-X', cerrar);
      return;
    }

    this.mostrarMenuCuracion();
  }

  private mostrarMenuCuracion(): void {
    const { DIALOG_BOX, DIALOG_TEXT_POS, SHOP_OPTION_SI, SHOP_OPTION_NO } = OVERWORLD_LAYOUT;

    const fondo = this.add
      .rectangle(DIALOG_BOX.x, DIALOG_BOX.y, DIALOG_BOX.w, DIALOG_BOX.h, 0x9bbc0f)
      .setOrigin(0).setScrollFactor(0).setDepth(1000);

    const texto = this.add.text(DIALOG_TEXT_POS.x, DIALOG_TEXT_POS.y, '¡Hola! Soy la bióloga del pueblo.\n¿Quieres que cure a tus animales?', {
      fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
      wordWrap: { width: DIALOG_BOX.w - 16 },
    }).setScrollFactor(0).setDepth(1001);

    let seleccion = 0;

    const opSi = this.add.text(SHOP_OPTION_SI.x, SHOP_OPTION_SI.y, '>Sí', {
      fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
    }).setScrollFactor(0).setDepth(1001);

    const opNo = this.add.text(SHOP_OPTION_NO.x, SHOP_OPTION_NO.y, ' No', {
      fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
    }).setScrollFactor(0).setDepth(1001);

    const destruir = () => {
      fondo.destroy();
      texto.destroy();
      opSi.destroy();
      opNo.destroy();
      this.dialogoActivo = false;
    };

    const mostrarRespuesta = (msg: string) => {
      opSi.setVisible(false);
      opNo.setVisible(false);
      texto.setText(msg);
      this.input.keyboard?.once('keydown-Z', destruir);
    };

    const limpiarListeners = () => {
      this.input.keyboard?.off('keydown-LEFT', navHandler);
      this.input.keyboard?.off('keydown-RIGHT', navHandler);
      this.input.keyboard?.off('keydown-Z', confirmarHandler);
      this.input.keyboard?.off('keydown-X', cancelarHandler);
    };

    const navHandler = () => {
      seleccion = seleccion === 0 ? 1 : 0;
      opSi.setText(seleccion === 0 ? '>Sí' : ' Sí');
      opNo.setText(seleccion === 1 ? '>No' : ' No');
    };

    const confirmarHandler = () => {
      limpiarListeners();
      if (seleccion === 0) {
        GameState.curarEquipoCompleto();
        GameState.guardar();
        mostrarRespuesta('¡Listo! Tus animales\nestán en perfecto estado.');
      } else {
        mostrarRespuesta('¡Volvé cuando los necesites!');
      }
    };

    const cancelarHandler = () => {
      limpiarListeners();
      mostrarRespuesta('¡Volvé cuando los necesites!');
    };

    this.input.keyboard?.on('keydown-LEFT', navHandler);
    this.input.keyboard?.on('keydown-RIGHT', navHandler);
    this.input.keyboard?.on('keydown-Z', confirmarHandler);
    this.input.keyboard?.on('keydown-X', cancelarHandler);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  private irABatalla(data: BattleConfig): void {
    this.fundirANegro(() => this.scene.start(SCENE_KEYS.Battle, data));
  }

  private cruzarPaso(paso: Paso): void {
    const primeraVez = GameState.viajarABioma(paso.destino);
    this.fundirANegro(() => {
      if (primeraVez) this.scene.start(SCENE_KEYS.BiomeIntro);
      else this.scene.start(SCENE_KEYS.Overworld, { conFadeIn: true });
    });
  }

  private fundirANegro(alTerminar: () => void): void {
    this.dialogoActivo = true;
    const overlay = this.add
      .rectangle(0, 0, CANVAS.WIDTH, CANVAS.HEIGHT, 0x000000)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(2000)
      .setAlpha(0);
    this.tweens.add({
      targets: overlay,
      alpha: 1,
      duration: FADE_OUT_MS,
      ease: 'Linear',
      onComplete: alTerminar,
    });
  }

  private esBloqueado(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.map.width || ty >= this.map.height) return true;
    if (this.marcadoresCiviles.some((m) => m.datos.tileX === tx && m.datos.tileY === ty)) return true;
    if (this.marcadores.some((m) => m.datos.tileX === tx && m.datos.tileY === ty)) return true;
    if (this.solidos.has(`${tx},${ty}`)) return true;
    const tile = this.layer.getTileAt(tx, ty);
    if (!tile) return true;
    return tile.index === TILE_AGUA;
  }
}
