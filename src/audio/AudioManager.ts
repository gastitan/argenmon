import Phaser from 'phaser';
import { MUSICA } from '@/data/loaders/loadMusic';

const CROSSFADE_MS = 450;
const BASE_VOLUME = 0.4;

class AudioManagerClass {
  private game: Phaser.Game | null = null;
  private sounds = new Map<string, Phaser.Sound.WebAudioSound>();

  private currentKey = '';
  private outgoing: Phaser.Sound.WebAudioSound | null = null;
  private incoming: Phaser.Sound.WebAudioSound | null = null;
  private fadeElapsed = 0;
  private fading = false;

  init(game: Phaser.Game): void {
    this.game = game;
    // game.events persiste a través de scene.start() — nunca se destruye.
    game.events.on(Phaser.Core.Events.STEP, (_time: number, delta: number) => {
      this.tick(delta);
    });
  }

  playOverworld(biomaId: string): void {
    const config = MUSICA[biomaId];
    if (!config) {
      console.warn(`[AudioManager] Sin config de música para bioma "${biomaId}"`);
      return;
    }
    this.crossfadeTo(config.overworldTrack);
  }

  playBattle(): void {
    // Toma el battleTrack del primer bioma disponible (compartido globalmente por ahora).
    const config = Object.values(MUSICA)[0];
    if (!config) {
      console.warn('[AudioManager] Sin config de música cargada');
      return;
    }
    this.crossfadeTo(config.battleTrack);
  }

  stop(): void {
    if (this.fading) this.finalizeFade();
    const current = this.currentKey ? this.sounds.get(this.currentKey) : null;
    if (current?.isPlaying) current.stop();
    this.currentKey = '';
  }

  setVolume(v: number): void {
    const current = this.currentKey ? this.sounds.get(this.currentKey) ?? null : null;
    if (current?.isPlaying) current.setVolume(v);
  }

  // ── Internos ──────────────────────────────────────────────────────────────

  private crossfadeTo(key: string): void {
    if (!this.game) return;
    // No-op si ya es el mismo track (cubre caso Overworld↔Catalog/Libreta).
    if (key === this.currentKey) return;

    const sound = this.getOrCreate(key);
    if (!sound) return;

    // Si hay un crossfade en curso, lo cerramos instantáneamente.
    if (this.fading) this.finalizeFade();

    this.outgoing = this.currentKey ? (this.sounds.get(this.currentKey) ?? null) : null;

    this.incoming = sound;
    sound.setVolume(0);
    sound.setLoop(true);
    if (!sound.isPlaying) sound.play();

    this.currentKey = key;
    this.fadeElapsed = 0;
    this.fading = true;
  }

  private getOrCreate(key: string): Phaser.Sound.WebAudioSound | null {
    if (!this.game) return null;

    if (!this.game.cache.audio.exists(key)) {
      console.warn(`[AudioManager] Track no cargado: "${key}". Corriendo en silencio.`);
      return null;
    }

    if (!this.sounds.has(key)) {
      this.sounds.set(key, this.game.sound.add(key) as Phaser.Sound.WebAudioSound);
    }

    return this.sounds.get(key)!;
  }

  private tick(delta: number): void {
    if (!this.fading) return;

    this.fadeElapsed += delta;
    const t = Math.min(1, this.fadeElapsed / CROSSFADE_MS);

    this.outgoing?.setVolume(BASE_VOLUME * (1 - t));
    this.incoming?.setVolume(BASE_VOLUME * t);

    if (t >= 1) this.finalizeFade();
  }

  private finalizeFade(): void {
    if (this.outgoing?.isPlaying) this.outgoing.stop();
    this.outgoing = null;
    this.incoming?.setVolume(BASE_VOLUME);
    this.incoming = null;
    this.fading = false;
    this.fadeElapsed = 0;
  }
}

export const AudioManager = new AudioManagerClass();
