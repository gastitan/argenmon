import Phaser from 'phaser';
import { FONT } from '@/config';
import type { EstadoAlterado } from '@/entities/Criatura';

const PAD = 2;

const ASPECTO: Record<EstadoAlterado, { texto: string; fondo: number }> = {
  envenenado: { texto: 'VENENO', fondo: 0x6a4a7a },
  embarrado: { texto: 'BARRO', fondo: 0x7a5a3a },
  espantado: { texto: 'SUSTO', fondo: 0xa8442a },
};

/** Etiqueta con el estado alterado de una criatura, al lado de su HP. */
export class EstadoBadge {
  private fondo: Phaser.GameObjects.Rectangle;
  private texto: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, estado: EstadoAlterado | null, depth = 150) {
    this.fondo = scene.add.rectangle(x, y - PAD, 1, 1, 0x000000)
      .setOrigin(0, 0).setScrollFactor(0).setDepth(depth);
    this.texto = scene.add.text(x + PAD, y, '', { fontFamily: FONT, fontSize: '8px', color: '#f5e6c8' })
      .setScrollFactor(0).setDepth(depth + 1);
    this.actualizar(estado);
  }

  actualizar(estado: EstadoAlterado | null): void {
    this.fondo.setVisible(estado !== null);
    this.texto.setVisible(estado !== null);
    if (!estado) return;
    const { texto, fondo } = ASPECTO[estado];
    this.texto.setText(texto);
    this.fondo.setFillStyle(fondo).setSize(this.texto.width + PAD * 2, this.texto.height + PAD * 2);
  }
}
