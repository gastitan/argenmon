import Phaser from 'phaser';
import { PALETA_HEX, SCENE_KEYS, FONT } from '@/config';
import { BATTLE_LAYOUT, CANVAS } from '@/config/layout';
import { Criatura } from '@/entities/Criatura';
import type { EstadoAlterado } from '@/entities/Criatura';
import { ESPECIES, calcularHP } from '@/data/creatures';
import type { EspecieId } from '@/data/creatures';
import { MOVIMIENTOS } from '@/data/moves';
import { TRAMPAS } from '@/data/items';
import { GameState, crearCriaturaGuardada, calcularExpParaSiguienteNivel } from '@/state/GameState';
import type { CriaturaGuardada } from '@/state/GameState';
import { BattleSystem } from '@/systems/BattleSystem';
import type { AccionJugador, EventoBatalla } from '@/systems/BattleSystem';
import { nuevosMovimientosAlSubir } from '@/systems/Movepool';
import { hayAlgunaViva, primeraVivaIdx, restaurarCriatura } from '@/state/equipoUtils';
import { DialogBox } from '@/ui/DialogBox';
import { BattleMenu, type OpcionBattle } from '@/ui/BattleMenu';
import { MoveMenu } from '@/ui/MoveMenu';
import { TrampaMenu } from '@/ui/TrampaMenu';
import { EquipoMenu } from '@/ui/EquipoMenu';
import { OlvidarMenu } from '@/ui/OlvidarMenu';
import { HpBar } from '@/ui/HpBar';
import { EstadoBadge } from '@/ui/EstadoBadge';
import type { BattleConfig } from '@/data/trainers';
import { encontrarEntrenador } from '@/data/trainers';
import { AudioManager } from '@/audio/AudioManager';

const FADE_IN_MS = 250;
const FADE_OUT_MS = 225;
const DEPTH_DERROTA = 400;
const DEPTH_FADE_OUT = 500;

const LUNGE_PX = 8;
const LUNGE_MS = 120;
const FLASH_MS = 80;
const SHAKE_MS = 120;
const SHAKE_INTENSITY = 0.006;
const SKIP_COOLDOWN_MS = 150;
const WIGGLE_PX = 3;
const WIGGLE_MS = 110;
const FALLO_PX = 6;
const FALLO_MS = 70;
const EXITO_MS = 400;

type FaseUI = 'animando' | 'menu' | 'movimientos' | 'trampa' | 'equipo' | 'olvidar' | 'idle';

export class BattleScene extends Phaser.Scene {
  private config!: BattleConfig;
  private sistema!: BattleSystem;
  private equipoJugador!: Criatura[];

  private hpBarRival!: HpBar;
  private hpBarAliado!: HpBar;
  private hpTextRival!: Phaser.GameObjects.Text;
  private hpTextAliado!: Phaser.GameObjects.Text;
  private estadoRival!: EstadoBadge;
  private estadoAliado!: EstadoBadge;
  private nomRival!: Phaser.GameObjects.Text;
  private nomAliado!: Phaser.GameObjects.Text;

  private hpMaxRivalDisplay = 1;
  private hpMaxJugadorDisplay = 1;

  private dialogo!: DialogBox;
  private menu!: BattleMenu;
  private moveMenu!: MoveMenu;
  private trampaMenu!: TrampaMenu;
  private equipoMenu!: EquipoMenu;
  private olvidarMenu!: OlvidarMenu;

  private faseUI: FaseUI = 'idle';
  private animandoGolpe = false;
  private flashTimer?: Phaser.Time.TimerEvent;
  private ultimoSkipMs = 0;
  private keyZ!: Phaser.Input.Keyboard.Key;
  private spriteJugador: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | null = null;
  private spriteRival: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | null = null;

  constructor() {
    super(SCENE_KEYS.Battle);
  }

  init(data: BattleConfig): void {
    this.config = data ?? { tipo: 'debug' };
  }

  create(): void {
    // Crossfade al tema de batalla en paralelo con el fade visual de entrada.
    AudioManager.playBattle(GameState.datos.biomaActual);

    this.cameras.main.setBackgroundColor(PALETA_HEX.clarisimo);
    this.keyZ = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.Z);

    const guardados = GameState.datos.equipo;
    let equipo = guardados.map(restaurarCriatura);
    if (equipo.length === 0) equipo = [new Criatura(ESPECIES.hornero, 5)];
    this.equipoJugador = equipo;

    if (!hayAlgunaViva(this.equipoJugador)) {
      this.mostrarOverlayDerrota();
      return;
    }

    const iniciarDesde = primeraVivaIdx(this.equipoJugador);
    const equipoRival = this.construirEquipoRival();
    const esWild = this.config.tipo !== 'entrenador';
    const entrenadorNombre = this.config.tipo === 'entrenador'
      ? (encontrarEntrenador(this.config.entrenadorId)?.nombre ?? 'El rival')
      : undefined;

    this.sistema = new BattleSystem(this.equipoJugador, equipoRival, { esWild, entrenadorNombre, iniciarDesde });

    this.crearLayout();

    this.dialogo = new DialogBox(this);
    this.menu = new BattleMenu(this);
    this.moveMenu = new MoveMenu(this);
    this.trampaMenu = new TrampaMenu(this);
    this.equipoMenu = new EquipoMenu(this);
    this.olvidarMenu = new OlvidarMenu(this);

    GameState.marcarVisto(this.sistema.estado.rival.especie.id as EspecieId);

    const eventos = this.sistema.iniciar();
    this.procesarEventos(eventos, () => this.mostrarMenu());

    // Fade-in corre en paralelo con procesarEventos — sin pausa muerta.
    const fadeOverlay = this.add
      .rectangle(0, 0, CANVAS.WIDTH, CANVAS.HEIGHT, 0x000000)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(300)
      .setAlpha(1);
    this.tweens.add({
      targets: fadeOverlay,
      alpha: 0,
      duration: FADE_IN_MS,
      ease: 'Linear',
      onComplete: () => fadeOverlay.destroy(),
    });
  }

  update(): void {
    if (
      this.faseUI === 'animando' &&
      !this.animandoGolpe &&
      this.dialogo &&
      Phaser.Input.Keyboard.JustDown(this.keyZ)
    ) {
      const ahora = this.time.now;
      if (ahora - this.ultimoSkipMs >= SKIP_COOLDOWN_MS) {
        this.ultimoSkipMs = ahora;
        this.dialogo.skip();
      }
    }
    if (!this.menu) return;
    this.menu.update();
    this.moveMenu.update();
    this.trampaMenu.update();
    this.equipoMenu.update();
    this.olvidarMenu.update();
  }

  // ── Construcción de equipos ─────────────────────────────────────────────────

  private construirEquipoRival(): Criatura[] {
    if (this.config.tipo === 'wild') {
      return [new Criatura(ESPECIES[this.config.especieId], this.config.nivel)];
    }
    if (this.config.tipo === 'entrenador') {
      const datos = encontrarEntrenador(this.config.entrenadorId);
      if (datos) return datos.equipo.map((e) => new Criatura(ESPECIES[e.especieId], e.nivel));
    }
    return [new Criatura(ESPECIES.yarara, 5)];
  }

  // ── Layout ──────────────────────────────────────────────────────────────────

  private crearLayout(): void {
    const { COMBAT_ZONE, GROUND_STRIP, UI_PANEL, RIVAL, ALLY } = BATTLE_LAYOUT;
    const jugador = this.sistema.estado.jugador;
    const rival = this.sistema.estado.rival;

    this.add.rectangle(COMBAT_ZONE.x, COMBAT_ZONE.y, COMBAT_ZONE.w, COMBAT_ZONE.h, 0x8bac0f).setOrigin(0, 0);
    this.add.rectangle(GROUND_STRIP.x, GROUND_STRIP.y, GROUND_STRIP.w, GROUND_STRIP.h, 0x306230).setOrigin(0, 0);
    this.add.rectangle(UI_PANEL.x, UI_PANEL.y, UI_PANEL.w, UI_PANEL.h, 0x9bbc0f).setOrigin(0, 0);

    this.actualizarSpriteRival(rival);
    this.actualizarSpriteJugador(jugador);

    this.nomRival = this.add.text(RIVAL.INFO_POS.x, RIVAL.INFO_POS.y, `${rival.especie.nombre} Lv${rival.nivel}`, {
      fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
    }).setScrollFactor(0).setDepth(150);
    this.hpMaxRivalDisplay = rival.hpMax;
    this.hpBarRival = new HpBar(this, RIVAL.INFO_POS.x, RIVAL.INFO_POS.y + RIVAL.HP_BAR_OFFSET_Y, rival.hpMax);
    this.hpBarRival.reiniciar(rival.hpMax, rival.hpActual);
    this.hpTextRival = this.add.text(RIVAL.INFO_POS.x, RIVAL.INFO_POS.y + RIVAL.HP_TEXT_OFFSET_Y, `${rival.hpActual}/${rival.hpMax}`, {
      fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
    }).setScrollFactor(0).setDepth(150);
    this.estadoRival = new EstadoBadge(
      this, RIVAL.INFO_POS.x + RIVAL.ESTADO_OFFSET_X, RIVAL.INFO_POS.y + RIVAL.HP_TEXT_OFFSET_Y, rival.estadoAlterado,
    );

    this.nomAliado = this.add.text(ALLY.INFO_POS.x, ALLY.INFO_POS.y, `${jugador.especie.nombre} Lv${jugador.nivel}`, {
      fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
    }).setScrollFactor(0).setDepth(150);
    this.hpMaxJugadorDisplay = jugador.hpMax;
    this.hpBarAliado = new HpBar(this, ALLY.INFO_POS.x, ALLY.INFO_POS.y + ALLY.HP_BAR_OFFSET_Y, jugador.hpMax);
    this.hpBarAliado.reiniciar(jugador.hpMax, jugador.hpActual);
    this.hpTextAliado = this.add.text(ALLY.INFO_POS.x, ALLY.INFO_POS.y + ALLY.HP_TEXT_OFFSET_Y, `${jugador.hpActual}/${jugador.hpMax}`, {
      fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo,
    }).setScrollFactor(0).setDepth(150);
    this.estadoAliado = new EstadoBadge(
      this, ALLY.INFO_POS.x + ALLY.ESTADO_OFFSET_X, ALLY.INFO_POS.y + ALLY.HP_TEXT_OFFSET_Y, jugador.estadoAlterado,
    );
  }

  // ── Actualizar HUD ──────────────────────────────────────────────────────────

  // HP y estado llegan por parámetro: el turno ya está resuelto y los de la criatura son los finales.
  private actualizarUIJugador(jugador: Criatura, hp: number, estado: EstadoAlterado | null): void {
    this.nomAliado.setText(`${jugador.especie.nombre} Lv${jugador.nivel}`);
    this.hpMaxJugadorDisplay = jugador.hpMax;
    this.hpBarAliado.reiniciar(jugador.hpMax, hp);
    this.hpTextAliado.setText(`${hp}/${jugador.hpMax}`);
    this.estadoAliado.actualizar(estado);
    this.actualizarSpriteJugador(jugador);
  }

  private actualizarUIRival(rival: Criatura, hp: number, estado: EstadoAlterado | null): void {
    this.nomRival.setText(`${rival.especie.nombre} Lv${rival.nivel}`);
    this.hpMaxRivalDisplay = rival.hpMax;
    this.hpBarRival.reiniciar(rival.hpMax, hp);
    this.hpTextRival.setText(`${hp}/${rival.hpMax}`);
    this.estadoRival.actualizar(estado);
    this.actualizarSpriteRival(rival);
  }

  private actualizarSpriteJugador(criatura: Criatura): void {
    const { ALLY } = BATTLE_LAYOUT;
    if (this.spriteJugador) {
      this.tweens.killTweensOf(this.spriteJugador);
      this.spriteJugador.destroy();
    }
    const key = criatura.especie.spriteKey;
    if (this.textures.exists(key)) {
      this.spriteJugador = this.add.image(ALLY.SPRITE_POS.x, ALLY.SPRITE_POS.y, key)
        .setOrigin(0, 0)
        .setDepth(50);
    } else {
      this.spriteJugador = this.add.rectangle(ALLY.SPRITE_POS.x, ALLY.SPRITE_POS.y, ALLY.SPRITE_SIZE, ALLY.SPRITE_SIZE, 0x0f380f)
        .setOrigin(0, 0)
        .setDepth(50);
    }
  }

  private actualizarSpriteRival(criatura: Criatura): void {
    const { RIVAL } = BATTLE_LAYOUT;
    if (this.spriteRival) {
      this.tweens.killTweensOf(this.spriteRival);
      this.spriteRival.destroy();
    }
    const key = criatura.especie.spriteKey;
    if (this.textures.exists(key)) {
      this.spriteRival = this.add.image(RIVAL.SPRITE_POS.x, RIVAL.SPRITE_POS.y, key)
        .setOrigin(0, 0)
        .setFlipX(true)
        .setDepth(50);
    } else {
      this.spriteRival = this.add.rectangle(RIVAL.SPRITE_POS.x, RIVAL.SPRITE_POS.y, RIVAL.SPRITE_SIZE, RIVAL.SPRITE_SIZE, 0x306230)
        .setOrigin(0, 0)
        .setDepth(50);
    }
  }

  // ── Procesamiento secuencial de eventos ─────────────────────────────────────

  private procesarEventos(eventos: EventoBatalla[], onFin: () => void): void {
    if (eventos.length === 0) {
      onFin();
      return;
    }
    const [ev, ...resto] = eventos;
    const continuar = () => this.procesarEventos(resto, onFin);

    switch (ev.tipo) {
      case 'mensaje':
      case 'evasion_sube':
      case 'cambio_stat':
        this.faseUI = 'animando';
        if (ev.mensaje) {
          this.dialogo.mostrar(ev.mensaje, continuar);
        } else {
          continuar();
        }
        break;

      case 'captura_sacudida': {
        this.faseUI = 'animando';
        this.animarSacudida(continuar);
        break;
      }

      case 'captura_exito': {
        this.faseUI = 'animando';
        this.animarCapturaExito(() => {
          if (ev.mensaje) this.dialogo.mostrar(ev.mensaje, continuar);
          else continuar();
        });
        break;
      }

      case 'captura_fallo': {
        this.faseUI = 'animando';
        this.animarCapturaFallo(() => {
          if (ev.mensaje) this.dialogo.mostrar(ev.mensaje, continuar);
          else continuar();
        });
        break;
      }

      case 'danio_rival': {
        const nuevoHp = ev.nuevoHp ?? 0;
        const hpMax = this.hpMaxRivalDisplay;
        const procesarMensaje = () => {
          this.hpTextRival.setText(`${nuevoHp}/${hpMax}`);
          if (ev.mensaje) {
            this.faseUI = 'animando';
            this.dialogo.mostrar(ev.mensaje, continuar);
          } else {
            continuar();
          }
        };
        this.animarGolpe('jugador', () => {
          this.hpBarRival.actualizar(this, nuevoHp, 500, procesarMensaje);
        });
        break;
      }

      case 'danio_veneno_rival': {
        const nuevoHp = ev.nuevoHp ?? 0;
        const hpMax = this.hpMaxRivalDisplay;
        const procesarMensaje = () => {
          this.hpTextRival.setText(`${nuevoHp}/${hpMax}`);
          if (ev.mensaje) {
            this.faseUI = 'animando';
            this.dialogo.mostrar(ev.mensaje, continuar);
          } else {
            continuar();
          }
        };
        this.hpBarRival.actualizar(this, nuevoHp, 500, procesarMensaje);
        break;
      }

      case 'danio_jugador': {
        const nuevoHp = ev.nuevoHp ?? 0;
        const hpMax = this.hpMaxJugadorDisplay;
        const procesarMensaje = () => {
          this.hpTextAliado.setText(`${nuevoHp}/${hpMax}`);
          if (ev.mensaje) {
            this.faseUI = 'animando';
            this.dialogo.mostrar(ev.mensaje, continuar);
          } else {
            continuar();
          }
        };
        this.animarGolpe('rival', () => {
          this.hpBarAliado.actualizar(this, nuevoHp, 500, procesarMensaje);
        });
        break;
      }

      case 'danio_veneno_jugador': {
        const nuevoHp = ev.nuevoHp ?? 0;
        const hpMax = this.hpMaxJugadorDisplay;
        const procesarMensaje = () => {
          this.hpTextAliado.setText(`${nuevoHp}/${hpMax}`);
          if (ev.mensaje) {
            this.faseUI = 'animando';
            this.dialogo.mostrar(ev.mensaje, continuar);
          } else {
            continuar();
          }
        };
        this.hpBarAliado.actualizar(this, nuevoHp, 500, procesarMensaje);
        break;
      }

      case 'desmayo_rival':
        this.faseUI = 'animando';
        if (ev.mensaje) {
          this.dialogo.mostrar(ev.mensaje, () => this.animarDesmayo(this.spriteRival, continuar));
        } else {
          this.animarDesmayo(this.spriteRival, continuar);
        }
        break;

      case 'desmayo_jugador':
        this.faseUI = 'animando';
        if (ev.mensaje) {
          this.dialogo.mostrar(ev.mensaje, () => this.animarDesmayo(this.spriteJugador, continuar));
        } else {
          this.animarDesmayo(this.spriteJugador, continuar);
        }
        break;

      case 'cambio_estado':
        this.faseUI = 'animando';
        (ev.esJugador ? this.estadoAliado : this.estadoRival).actualizar(ev.estado ?? null);
        this.dialogo.mostrar(ev.mensaje ?? '', continuar);
        break;

      case 'cura_jugador':
      case 'cura_rival': {
        const deJugador = ev.tipo === 'cura_jugador';
        const hp = ev.nuevoHp ?? 0;
        this.faseUI = 'animando';
        (deJugador ? this.hpBarAliado : this.hpBarRival).actualizar(this, hp, 500, () => {
          (deJugador ? this.hpTextAliado : this.hpTextRival)
            .setText(`${hp}/${deJugador ? this.hpMaxJugadorDisplay : this.hpMaxRivalDisplay}`);
          this.dialogo.mostrar(ev.mensaje ?? '', continuar);
        });
        break;
      }

      case 'cambio_jugador':
      case 'cambio_rival': {
        const entra = ev.criatura;
        if (!entra) { continuar(); break; }
        const mostrarEntrada = () => {
          const hp = ev.nuevoHp ?? entra.hpActual;
          if (ev.tipo === 'cambio_jugador') {
            this.actualizarUIJugador(entra, hp, ev.estado ?? null);
          } else {
            GameState.marcarVisto(entra.especie.id as EspecieId);
            this.actualizarUIRival(entra, hp, ev.estado ?? null);
          }
          continuar();
        };
        this.faseUI = 'animando';
        if (ev.mensaje) this.dialogo.mostrar(ev.mensaje, mostrarEntrada);
        else mostrarEntrada();
        break;
      }

      case 'batalla_fin':
        continuar();
        break;

      default:
        continuar();
    }
  }

  private animarGolpe(atacante: 'jugador' | 'rival', onImpacto: () => void): void {
    const spriteAtacante = atacante === 'jugador' ? this.spriteJugador : this.spriteRival;
    const spriteDefensor = atacante === 'jugador' ? this.spriteRival : this.spriteJugador;
    const dir = atacante === 'jugador' ? 1 : -1;

    if (!spriteAtacante) { onImpacto(); return; }

    this.animandoGolpe = true;
    const xBase = spriteAtacante.x;
    this.tweens.add({
      targets: spriteAtacante,
      x: xBase + dir * LUNGE_PX,
      duration: LUNGE_MS,
      ease: 'Quad.easeOut',
      yoyo: true,
      onYoyo: () => {
        this.flashSprite(spriteDefensor);
        this.cameras.main.shake(SHAKE_MS, SHAKE_INTENSITY);
        this.animandoGolpe = false;
        onImpacto();
      },
    });
  }

  private flashSprite(
    sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | null,
  ): void {
    if (!sprite || !(sprite instanceof Phaser.GameObjects.Image)) return;
    this.flashTimer?.remove();
    sprite.setTintFill(0xffffff);
    this.flashTimer = this.time.delayedCall(FLASH_MS, () => {
      if (sprite.active) sprite.clearTint();
    });
  }

  private animarDesmayo(
    sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | null,
    onFin: () => void,
  ): void {
    if (!sprite) { onFin(); return; }
    this.tweens.add({
      targets: sprite,
      alpha: 0,
      y: sprite.y + 8,
      duration: 600,
      ease: 'Linear',
      onComplete: onFin,
    });
  }

  private animarSacudida(onFin: () => void): void {
    const sprite = this.spriteRival;
    if (!sprite) { onFin(); return; }

    const { RIVAL } = BATTLE_LAYOUT;
    const puntos = this.add.text(
      RIVAL.SPRITE_POS.x + RIVAL.SPRITE_SIZE / 2,
      RIVAL.SPRITE_POS.y - 6,
      '…',
      { fontFamily: FONT, fontSize: '8px', color: PALETA_HEX.oscurisimo },
    ).setOrigin(0.5, 1).setDepth(160).setScrollFactor(0);

    const xBase = sprite.x;
    this.tweens.add({
      targets: sprite,
      x: xBase + WIGGLE_PX,
      duration: WIGGLE_MS,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: 1,
      onComplete: () => {
        sprite.x = xBase;
        puntos.destroy();
        onFin();
      },
    });
  }

  private animarCapturaExito(onFin: () => void): void {
    const sprite = this.spriteRival;
    if (!sprite) { onFin(); return; }
    this.tweens.add({
      targets: sprite,
      alpha: 0,
      scaleX: 0.7,
      scaleY: 0.7,
      duration: EXITO_MS,
      ease: 'Quad.easeIn',
      onComplete: onFin,
    });
  }

  private animarCapturaFallo(onFin: () => void): void {
    const sprite = this.spriteRival;
    if (!sprite) { onFin(); return; }
    const xBase = sprite.x;
    this.tweens.add({
      targets: sprite,
      x: xBase + FALLO_PX,
      duration: FALLO_MS,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        sprite.x = xBase;
        sprite.setAlpha(1);
        sprite.setScale(1);
        onFin();
      },
    });
  }

  // ── Flujo de mensajes simples ───────────────────────────────────────────────

  private mostrarMensajesSecuenciales(mensajes: string[], onFin: () => void): void {
    if (mensajes.length === 0) { onFin(); return; }
    this.faseUI = 'animando';
    const [primero, ...resto] = mensajes;
    this.dialogo.mostrar(primero, () => this.mostrarMensajesSecuenciales(resto, onFin));
  }

  // ── Menú principal ──────────────────────────────────────────────────────────

  private mostrarMenu(): void {
    if (this.sistema.estado.fase === 'fin') return;
    this.faseUI = 'menu';
    this.dialogo.setVisible(false);

    const deshabilitadas = new Set<OpcionBattle>();
    if (this.config.tipo === 'wild' && GameState.tieneCriaturaEspecie(this.config.especieId as EspecieId)) {
      deshabilitadas.add('Trampa');
    }
    if (this.config.tipo !== 'wild') {
      deshabilitadas.add('Trampa');
    }

    this.menu.mostrar((opcion) => {
      if (opcion === 'Atacar') {
        this.mostrarMovimientos();
      } else if (opcion === 'Trampa') {
        this.mostrarTrampas();
      } else if (opcion === 'Cambiar') {
        this.mostrarEquipo();
      } else {
        this.ejecutarTurno({ tipo: 'huir' });
      }
    }, deshabilitadas);
  }

  private mostrarMovimientos(): void {
    const jugador = this.sistema.estado.jugador;
    if (jugador.sinPP) {
      this.mostrarMensajesSecuenciales(
        [`¡A ${jugador.especie.nombre} no le quedan PP!`],
        () => this.ejecutarTurno({ tipo: 'atacar', movimientoIdx: 0 }),
      );
      return;
    }
    this.faseUI = 'movimientos';
    this.moveMenu.mostrar(
      jugador.movimientos,
      (idx) => this.ejecutarTurno({ tipo: 'atacar', movimientoIdx: idx }),
      () => this.mostrarMenu(),
    );
  }

  private mostrarTrampas(): void {
    const inv = GameState.datos.inventario;
    const hayTrampas = (Object.values(inv) as number[]).some((n) => n > 0);
    if (!hayTrampas) {
      this.mostrarMensajesSecuenciales(['¡No tenés trampas!'], () => this.mostrarMenu());
      return;
    }
    this.faseUI = 'trampa';
    this.trampaMenu.mostrar(
      inv,
      (trampaId) => {
        GameState.usarTrampa(trampaId);
        this.ejecutarTurno({ tipo: 'trampa', trampa: TRAMPAS[trampaId] });
      },
      () => this.mostrarMenu(),
    );
  }

  private mostrarEquipo(): void {
    this.faseUI = 'equipo';
    const estado = this.sistema.estado;
    const activoIdx = estado.equipoJugador.indexOf(estado.jugador);
    this.equipoMenu.mostrar(
      this.equipoJugador,
      activoIdx,
      (idx) => {
        const criatura = this.equipoJugador[idx];
        if (!criatura || !criatura.estaVivo) {
          this.mostrarMensajesSecuenciales(['¡Esta criatura no puede pelear!'], () => this.mostrarMenu());
          return;
        }
        this.ejecutarTurno({ tipo: 'cambiar', idx });
      },
      () => this.mostrarMenu(),
    );
  }

  // ── Resolución de turno ─────────────────────────────────────────────────────

  private ejecutarTurno(accion: AccionJugador): void {
    const eventos = this.sistema.ejecutarTurno(accion);
    const esFin = this.sistema.estado.fase === 'fin';
    this.procesarEventos(eventos, () => {
      if (esFin) this.mostrarFinBatalla();
      else this.mostrarMenu();
    });
  }

  // ── Fin de batalla ──────────────────────────────────────────────────────────

  private mostrarFinBatalla(): void {
    const resultado = this.sistema.estado.resultado;

    // El mensaje de huida ya fue mostrado por el evento 'mensaje' de BattleSystem
    if (resultado === 'huida') {
      this.guardarYSalir(resultado);
      return;
    }

    if (resultado === 'derrota') {
      this.mostrarOverlayDerrota();
      return;
    }

    const rival = this.sistema.estado.rival;

    let mensajeCaptura = `¡${rival.especie.nombre} fue capturado!`;
    if (resultado === 'captura') {
      const id = rival.especie.id as EspecieId;
      const nuevaCriatura = crearCriaturaGuardada(id, rival.nivel);
      if (GameState.datos.equipo.length < 3) {
        GameState.agregarAlEquipo(nuevaCriatura);
      } else {
        GameState.agregarAlDeposito(nuevaCriatura);
        mensajeCaptura = `¡${rival.especie.nombre} fue al depósito!`;
      }
    }

    let datosEntrenadorFin: ReturnType<typeof encontrarEntrenador> = undefined;
    if (resultado === 'victoria' && this.config.tipo === 'entrenador') {
      datosEntrenadorFin = encontrarEntrenador(this.config.entrenadorId);
      if (datosEntrenadorFin?.flagDerrota) {
        GameState.setearFlag(datosEntrenadorFin.flagDerrota, true);
      }
    }

    const msgs: Record<string, string> = {
      victoria: '¡Ganaste la batalla!',
      derrota: '¡Te quedaste sin animales!',
      huida: 'Huiste de la batalla.',
      captura: mensajeCaptura,
    };
    const msg = (resultado && msgs[resultado]) ?? 'Fin de la batalla.';

    this.faseUI = 'animando';
    this.dialogo.mostrar(msg, () => {
      if (resultado === 'victoria') {
        const postDerrota = datosEntrenadorFin?.dialogoPostDerrota;
        const nombre = datosEntrenadorFin?.nombre;
        const continuar = () => this.procesarXpYNiveles(() => this.guardarYSalir(resultado));

        // Encadenar en orden inverso al de ejecución (el último en envolverse corre primero).
        // Orden de ejecución: postDerrota → trampas → criatura → XP
        let siguiente = continuar;

        const recompensaCriatura = datosEntrenadorFin?.recompensaCriatura;
        if (recompensaCriatura && datosEntrenadorFin) {
          const nuevaCriatura = crearCriaturaGuardada(
            recompensaCriatura.especieId as Parameters<typeof crearCriaturaGuardada>[0],
            recompensaCriatura.nivel,
          );
          const fuePalEquipo = GameState.agregarAlEquipo(nuevaCriatura);
          if (!fuePalEquipo) GameState.agregarAlDeposito(nuevaCriatura);
          const nombreEspecie = ESPECIES[recompensaCriatura.especieId as EspecieId].nombre;
          const destino = fuePalEquipo ? 'a tu equipo' : 'al depósito';
          const msgCriatura = `¡${datosEntrenadorFin.nombre} te entregó un ${nombreEspecie}! Fue enviado ${destino}.`;
          const prev = siguiente;
          siguiente = () => this.dialogo.mostrar(msgCriatura, prev);
        }

        const recompensa = datosEntrenadorFin?.recompensaTrampas;
        if (recompensa && datosEntrenadorFin) {
          GameState.agregarTrampas(recompensa.tipo, recompensa.cantidad);
          const trampa = TRAMPAS[recompensa.tipo];
          const msgRecompensa = `${datosEntrenadorFin.nombre} te dio ${recompensa.cantidad} ${trampa.nombre}.`;
          const prev = siguiente;
          siguiente = () => this.dialogo.mostrar(msgRecompensa, prev);
        }

        if (postDerrota && nombre) {
          const prev = siguiente;
          siguiente = () => this.dialogo.mostrar(`${nombre}: ${postDerrota}`, prev);
        }

        siguiente();
      } else {
        this.guardarYSalir(resultado);
      }
    });
  }

  private mostrarOverlayDerrota(): void {
    this.faseUI = 'animando';
    this.add
      .rectangle(0, 0, CANVAS.WIDTH, CANVAS.HEIGHT, 0x000000)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH_DERROTA);
    this.add
      .text(CANVAS.WIDTH / 2, CANVAS.HEIGHT / 2, 'Te quedaste sin criaturas.\nVolvés con la bióloga.', {
        fontFamily: FONT,
        fontSize: '8px',
        color: PALETA_HEX.clarisimo,
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH_DERROTA + 1);
    this.input.keyboard!.once('keydown-Z', () => {
      this.guardarYSalir('derrota');
    });
  }

  // ── XP y aprendizaje de movimientos post-batalla ────────────────────────────

  private procesarXpYNiveles(onFin: () => void): void {
    const jugador = this.sistema.estado.jugador;
    const rival = this.sistema.estado.rival;
    const guardados = GameState.datos.equipo;
    const idx = this.equipoJugador.indexOf(jugador);
    const guardada = idx !== -1 ? guardados[idx] : null;

    if (!guardada) { onFin(); return; }

    const xpGanada = rival.nivel * 10;
    guardada.expActual += xpGanada;

    // Calcular level-ups y movimientos nuevos antes de mostrar nada
    const subidas: { nivelAnterior: number; nivelNuevo: number }[] = [];
    while (guardada.nivel < 100 && guardada.expActual >= guardada.expParaSiguienteNivel) {
      const nivelAnterior = guardada.nivel;
      guardada.expActual -= guardada.expParaSiguienteNivel;
      guardada.nivel++;
      guardada.expParaSiguienteNivel = calcularExpParaSiguienteNivel(guardada.nivel);
      guardada.hpMaxCacheado = calcularHP(jugador.especie.hpBase, guardada.nivel);
      subidas.push({ nivelAnterior, nivelNuevo: guardada.nivel });
    }

    const subidasMsgs = subidas.map(({ nivelNuevo }) =>
      `¡${jugador.especie.nombre} subió al nivel ${nivelNuevo}!`,
    );
    const introMsgs = [`¡${jugador.especie.nombre} ganó ${xpGanada} de experiencia!`, ...subidasMsgs];

    // Construir lista ordenada de movimientos nuevos
    const aprendizajes: string[] = [];
    for (const { nivelAnterior, nivelNuevo } of subidas) {
      aprendizajes.push(...nuevosMovimientosAlSubir(jugador.especie.id, nivelAnterior, nivelNuevo));
    }

    this.mostrarMensajesSecuenciales(introMsgs, () => {
      this.procesarAprendizajes(jugador, guardada, aprendizajes, onFin);
    });
  }

  private procesarAprendizajes(
    criatura: Criatura,
    guardada: CriaturaGuardada,
    aprendizajes: string[],
    onFin: () => void,
  ): void {
    if (aprendizajes.length === 0) { onFin(); return; }

    const [movId, ...resto] = aprendizajes;
    const mov = MOVIMIENTOS[movId];
    const continuar = () => this.procesarAprendizajes(criatura, guardada, resto, onFin);

    if (criatura.movimientos.length < 4) {
      // Slot libre — aprendizaje automático
      criatura.movimientos.push({ movimiento: mov, ppActual: mov.pp });
      if (!criatura.movimientosAprendidos.includes(movId)) criatura.movimientosAprendidos.push(movId);
      guardada.movimientosActuales.push(movId);
      if (!guardada.movimientosAprendidos.includes(movId)) guardada.movimientosAprendidos.push(movId);
      this.faseUI = 'animando';
      this.dialogo.mostrar(`¡${criatura.especie.nombre} aprendió ${mov.nombre}!`, continuar);
    } else {
      // 4 movimientos llenos — mostrar popup
      this.faseUI = 'animando';
      this.dialogo.mostrar(`¡${criatura.especie.nombre} quiere aprender ${mov.nombre}!`, () => {
        this.dialogo.setVisible(false);
        this.faseUI = 'olvidar';
        this.olvidarMenu.mostrar(
          criatura.movimientos,
          mov,
          (slotAOlvidar: number | null) => {
            if (slotAOlvidar !== null) {
              const movAntiguo = criatura.movimientos[slotAOlvidar];
              criatura.movimientos[slotAOlvidar] = { movimiento: mov, ppActual: mov.pp };
              if (!criatura.movimientosAprendidos.includes(movId)) criatura.movimientosAprendidos.push(movId);
              guardada.movimientosActuales[slotAOlvidar] = movId;
              if (!guardada.movimientosAprendidos.includes(movId)) guardada.movimientosAprendidos.push(movId);
              this.faseUI = 'animando';
              this.dialogo.mostrar(
                `¡${criatura.especie.nombre} aprendió ${mov.nombre}!`,
                () => this.dialogo.mostrar(
                  `${criatura.especie.nombre} olvidó ${movAntiguo.movimiento.nombre}.`,
                  continuar,
                ),
              );
            } else {
              this.faseUI = 'animando';
              this.dialogo.mostrar(`${criatura.especie.nombre} no aprendió ${mov.nombre}.`, continuar);
            }
          },
        );
      });
    }
  }

  // ── Guardar estado y salir ──────────────────────────────────────────────────

  private guardarYSalir(resultado: string | undefined): void {
    const guardados = GameState.datos.equipo;
    this.equipoJugador.forEach((criatura, i) => {
      if (!guardados[i]) return;
      GameState.actualizarCriatura(guardados[i].uid, {
        hpActual: criatura.hpActual,
        ppActuales: [
          criatura.movimientos[0]?.ppActual ?? 0,
          criatura.movimientos[1]?.ppActual ?? 0,
          criatura.movimientos[2]?.ppActual ?? 0,
          criatura.movimientos[3]?.ppActual ?? 0,
        ],
        movimientosActuales: criatura.movimientos.map((m) => m.movimiento.id),
        movimientosAprendidos: [...criatura.movimientosAprendidos],
        estadoAlterado: criatura.estadoAlterado === 'envenenado' ? 'envenenado' : 'ninguno',
        nivel: guardados[i].nivel,
        expActual: guardados[i].expActual,
        expParaSiguienteNivel: guardados[i].expParaSiguienteNivel,
        hpMaxCacheado: guardados[i].hpMaxCacheado,
      });
    });
    GameState.resetearModificadoresCombate();
    if (resultado === 'derrota') {
      GameState.respawnTrasDerrota();
    }
    if (resultado === 'victoria') {
      GameState.incrementarContador('stats.battles_won');
    } else if (resultado === 'captura') {
      GameState.incrementarContador('stats.captures_total');
    }
    GameState.guardar();
    if (resultado === 'victoria' && this.config.tipo === 'entrenador') {
      const datos = encontrarEntrenador(this.config.entrenadorId);
      if (datos?.esJefeFinal) {
        this.scene.start(SCENE_KEYS.Catalog);
        return;
      }
    }
    const fadeOut = this.add
      .rectangle(0, 0, CANVAS.WIDTH, CANVAS.HEIGHT, 0x000000)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH_FADE_OUT)
      .setAlpha(0);
    this.tweens.add({
      targets: fadeOut,
      alpha: 1,
      duration: FADE_OUT_MS,
      ease: 'Linear',
      onComplete: () => {
        this.scene.start(SCENE_KEYS.Overworld, { desdeBatalla: true });
      },
    });
  }
}
