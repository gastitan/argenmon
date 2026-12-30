import Phaser from 'phaser';
import { SCENE_KEYS, PALETA, TILE_SIZE } from '@/config';
import { CHARACTER_SPRITES } from '@/data/loaders/loadCharacterSprites';
import { BIOMES } from '@/data/loaders/loadBiomes';
import { ASSETS_POR_BIOMA, derivarEspeciesDelBioma } from '@/data/loaders/loadBiomeAssets';
import { ESPECIES } from '@/data/loaders/loadCreatures';
import { MUSICA } from '@/data/loaders/loadMusic';
import { AudioManager } from '@/audio/AudioManager';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.Boot);
  }

  preload(): void {
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.error(`[BootScene] Error cargando asset: key="${file.key}" url="${file.url}"`);
    });

    // GLOBAL — transversal a todos los biomas
    this.load.image('title_bg', 'assets/ui/title_bg.png');
    this.load.image('player_sprite', 'assets/sprites/characters/player.png');
    this.load.spritesheet('joaquin_walk', 'assets/sprites/characters/player_walk.png', { frameWidth: 16, frameHeight: 16 });
    for (const sprite of CHARACTER_SPRITES) {
      this.load.image(sprite.spriteKey, `assets/raw_sprites/characters/${sprite.spriteKey}.png`);
    }

    // POR BIOMA — recorre todos los biomas declarados (hoy solo Pampa).
    // Para agregar lazy load en el futuro: reemplazar Object.keys(BIOMES) por [biomaActual].
    // Phaser deduplica por key internamente, no hace falta un Set manual.
    for (const biomaId of Object.keys(BIOMES)) {
      const assets = ASSETS_POR_BIOMA[biomaId];
      if (!assets) continue;

      for (const a of assets.tiles)        this.load.image(a.key, a.path);
      for (const a of assets.arboles)      this.load.image(a.key, a.path);
      for (const a of assets.worldObjects) this.load.image(a.key, a.path);
      for (const a of assets.customs)      this.load.image(a.key, a.path);

      for (const especieId of derivarEspeciesDelBioma(biomaId)) {
        const especie = ESPECIES[especieId];
        if (!especie) {
          throw new Error(
            `[BootScene] especie derivada sin datos en ESPECIES: "${especieId}" (bioma: ${biomaId})`,
          );
        }
        const { spriteKey } = especie;
        this.load.image(spriteKey, `assets/sprites/creatures/${spriteKey.replace('sprite_', '')}.png`);
      }
    }

    // Tracks de música — recorre MUSICA para no hardcodear keys.
    // Los .ogg pueden no existir aún; el loaderror de arriba los logea sin crashear.
    const tracksCargados = new Set<string>();
    for (const config of Object.values(MUSICA)) {
      for (const key of [config.overworldTrack, config.battleTrack]) {
        if (!tracksCargados.has(key)) {
          tracksCargados.add(key);
          this.load.audio(key, `assets/audio/${key}.ogg`);
        }
      }
    }

    this.crearTileset();
  }

  create(): void {
    // Render en dos pasadas: terreno + objetos. Ver mini-sprint árboles.
    // Tile ID=0 y tile ID=2 muestran pasto en la pasada de terreno (Tilemap).
    // Los sprites de árbol se superponen en crearArboles() de OverworldScene.
    const tilesetTex = this.textures.get('tileset');
    const canvas = tilesetTex.getSourceImage() as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const pastoImg = this.textures.get('tile_pasto_bajo').getSourceImage() as HTMLImageElement;

    ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(pastoImg, 0, 0, TILE_SIZE, TILE_SIZE);

    const pastoAltoImg = this.textures.get('tile_pasto_alto').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(pastoAltoImg, TILE_SIZE, 0, TILE_SIZE, TILE_SIZE);

    ctx.clearRect(TILE_SIZE * 2, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(pastoImg, TILE_SIZE * 2, 0, TILE_SIZE, TILE_SIZE);

    const aguaImg = this.textures.get('tile_agua').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE * 3, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(aguaImg, TILE_SIZE * 3, 0, TILE_SIZE, TILE_SIZE);

    const veredaImg = this.textures.get('tile_vereda').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE * 4, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(veredaImg, TILE_SIZE * 4, 0, TILE_SIZE, TILE_SIZE);

    const monteImg = this.textures.get('tile_monte').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE * 5, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(monteImg, TILE_SIZE * 5, 0, TILE_SIZE, TILE_SIZE);

    const tierraImg = this.textures.get('tile_tierra_pelada').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE * 6, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(tierraImg, TILE_SIZE * 6, 0, TILE_SIZE, TILE_SIZE);

    const caminoImg = this.textures.get('tile_camino').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE * 7, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(caminoImg, TILE_SIZE * 7, 0, TILE_SIZE, TILE_SIZE);

    const orillaImg = this.textures.get('tile_orilla').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE * 8, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(orillaImg, TILE_SIZE * 8, 0, TILE_SIZE, TILE_SIZE);

    const orilla2Img = this.textures.get('tile_orilla_2').getSourceImage() as HTMLImageElement;
    ctx.clearRect(TILE_SIZE * 9, 0, TILE_SIZE, TILE_SIZE);
    ctx.drawImage(orilla2Img, TILE_SIZE * 9, 0, TILE_SIZE, TILE_SIZE);

    tilesetTex.source[0].update();

    AudioManager.init(this.game);
    this.scene.start(SCENE_KEYS.Menu);
  }

  private crearTileset(): void {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    const TILES = 10;
    const W = TILE_SIZE * TILES;
    const H = TILE_SIZE;

    g.fillStyle(PALETA.clarisimo, 1).fillRect(0, 0, TILE_SIZE, H);
    for (let i = 0; i < 6; i++) {
      const x = (i * 7) % TILE_SIZE;
      const y = (i * 5) % TILE_SIZE;
      g.fillStyle(PALETA.claro, 1).fillRect(x, y, 1, 1);
    }

    const passOff = TILE_SIZE;
    g.fillStyle(PALETA.claro, 1).fillRect(passOff, 0, TILE_SIZE, H);
    for (let i = 0; i < 4; i++) {
      const x = passOff + (i * 5 + 2) % TILE_SIZE;
      const y = (i * 3 + 1) % TILE_SIZE;
      g.fillStyle(PALETA.oscuro, 1).fillRect(x, y, 2, 2);
      g.fillStyle(PALETA.oscurisimo, 1).fillRect(x, y, 1, 1);
    }

    const treeOff = TILE_SIZE * 2;
    g.fillStyle(PALETA.clarisimo, 1).fillRect(treeOff, 0, TILE_SIZE, H);
    g.fillStyle(PALETA.oscurisimo, 1).fillRect(treeOff + 7, 11, 2, 5);
    g.fillStyle(PALETA.oscuro, 1).fillRect(treeOff + 3, 1, 10, 11);
    g.fillStyle(PALETA.oscurisimo, 1).fillRect(treeOff + 4, 2, 1, 1);
    g.fillStyle(PALETA.oscurisimo, 1).fillRect(treeOff + 11, 3, 1, 1);
    g.fillStyle(PALETA.oscurisimo, 1).fillRect(treeOff + 7, 8, 1, 1);

    const waterOff = TILE_SIZE * 3;
    g.fillStyle(PALETA.oscuro, 1).fillRect(waterOff, 0, TILE_SIZE, H);
    g.fillStyle(PALETA.claro, 1).fillRect(waterOff + 2, 4, 6, 1);
    g.fillStyle(PALETA.claro, 1).fillRect(waterOff + 8, 11, 6, 1);
    g.fillStyle(PALETA.oscurisimo, 1).fillRect(waterOff + 1, 9, 4, 1);

    const veredaOff = TILE_SIZE * 4;
    g.fillStyle(0x8a8a85, 1).fillRect(veredaOff, 0, TILE_SIZE, H);

    const monteOff = TILE_SIZE * 5;
    g.fillStyle(0x4a6b3a, 1).fillRect(monteOff, 0, TILE_SIZE, H);

    const tierraOff = TILE_SIZE * 6;
    g.fillStyle(0xa87b4f, 1).fillRect(tierraOff, 0, TILE_SIZE, H);

    const caminoOff = TILE_SIZE * 7;
    g.fillStyle(0xc9a576, 1).fillRect(caminoOff, 0, TILE_SIZE, H);

    const orillaOff = TILE_SIZE * 8;
    g.fillStyle(0x5a8a6a, 1).fillRect(orillaOff, 0, TILE_SIZE, H);

    const orilla2Off = TILE_SIZE * 9;
    g.fillStyle(0x4a7a60, 1).fillRect(orilla2Off, 0, TILE_SIZE, H);

    g.generateTexture('tileset', W, H);
    g.destroy();
  }
}
