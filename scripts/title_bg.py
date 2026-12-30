#!/usr/bin/env python3
"""
title_bg.py — Procesa el arte de Nano Banana para la title screen de Criollos.

Pipeline:
  1. Recorta la imagen cuadrada a 4:3 (relacion del canvas 320x240).
  2. Baja a 320x240 con LANCZOS.
  3. Reduce la paleta a N colores (default 20) con dithering opcional.
  4. Exporta el resultado + una preview escalada x3 (960x720) para ver como
     se ve en pantalla real sin abrir el juego.

Uso:
  python3 title_bg.py INPUT.png [opciones]

Ejemplos:
  python3 title_bg.py nano.png
  python3 title_bg.py nano.png --colors 24 --crop-bias 0.35 --dither
  python3 title_bg.py nano.png --palette paleta_criollos.png

La title screen es splash art, no gameplay: podes permitirte 20-32 colores
sin traicionar la regla de 20 del overworld. Empeza en 20 y subi si se
rompe el degrade del papel.
"""

import argparse
import sys
from pathlib import Path

from PIL import Image

# Canvas logico de Criollos
CANVAS_W = 320
CANVAS_H = 240
PREVIEW_SCALE = 3  # x3 = 960x720, como lo ve el jugador


def crop_to_aspect(img: Image.Image, target_w: int, target_h: int, bias: float) -> Image.Image:
    """
    Recorta img al aspect ratio target (target_w:target_h) sin deformar.
    bias: 0.0 = recorta pegado arriba, 0.5 = centrado, 1.0 = pegado abajo.
    Para la title screen queremos conservar el espacio muerto de abajo
    (donde va el menu), asi que un bias < 0.5 baja el recorte y protege
    esa zona inferior.
    """
    w, h = img.size
    target_ratio = target_w / target_h
    src_ratio = w / h

    if src_ratio > target_ratio:
        # Fuente mas ancha: recorto los lados
        new_w = int(round(h * target_ratio))
        new_h = h
        max_x = w - new_w
        x0 = int(round(max_x * bias))
        y0 = 0
    else:
        # Fuente mas alta (o cuadrada): recorto arriba/abajo
        new_w = w
        new_h = int(round(w / target_ratio))
        max_y = h - new_h
        y0 = int(round(max_y * bias))
        x0 = 0

    return img.crop((x0, y0, x0 + new_w, y0 + new_h))


def load_palette_image(path: str) -> Image.Image:
    """
    Carga una imagen-paleta (una tira/grid con los colores exactos) y devuelve
    una imagen en modo 'P' usable como paleta destino para quantize().
    Cada pixel unico de la imagen se toma como un color de la paleta.
    """
    pal_src = Image.open(path).convert("RGB")
    colors = list({pal_src.getpixel((x, y))
                   for y in range(pal_src.height)
                   for x in range(pal_src.width)})
    if len(colors) > 256:
        raise ValueError(f"La imagen-paleta tiene {len(colors)} colores (max 256).")

    flat = []
    for c in colors:
        flat.extend(c)
    flat.extend([0, 0, 0] * (256 - len(colors)))  # relleno

    pal_img = Image.new("P", (1, 1))
    pal_img.putpalette(flat)
    return pal_img, len(colors)


def process(args):
    src = Image.open(args.input).convert("RGB")

    # 1. Recorte a 4:3
    cropped = crop_to_aspect(src, CANVAS_W, CANVAS_H, args.crop_bias)

    # 2. Downscale a canvas logico
    small = cropped.resize((CANVAS_W, CANVAS_H), Image.LANCZOS)

    # 3. Reduccion de paleta
    dither = Image.Dither.FLOYDSTEINBERG if args.dither else Image.Dither.NONE

    if args.palette:
        pal_img, ncolors = load_palette_image(args.palette)
        quant = small.quantize(palette=pal_img, dither=dither)
        used = ncolors
    else:
        quant = small.quantize(colors=args.colors, method=Image.Quantize.MEDIANCUT,
                               dither=dither)
        used = args.colors

    result = quant.convert("RGB")

    # 4. Exportar
    out = Path(args.output)
    result.save(out)

    preview = result.resize((CANVAS_W * PREVIEW_SCALE, CANVAS_H * PREVIEW_SCALE),
                            Image.NEAREST)
    prev_path = out.with_name(out.stem + "_preview_x3.png")
    preview.save(prev_path)

    # Reporte
    actual_colors = len(result.getcolors(maxcolors=100000) or [])
    print(f"OK")
    print(f"  entrada      : {args.input} ({src.width}x{src.height})")
    print(f"  recorte 4:3  : {cropped.width}x{cropped.height} (bias={args.crop_bias})")
    print(f"  salida       : {out} ({CANVAS_W}x{CANVAS_H})")
    print(f"  dithering    : {'si' if args.dither else 'no'}")
    print(f"  paleta pedida: {used} colores")
    print(f"  paleta real  : {actual_colors} colores en el resultado")
    print(f"  preview x3   : {prev_path} ({CANVAS_W*PREVIEW_SCALE}x{CANVAS_H*PREVIEW_SCALE})")


def main():
    p = argparse.ArgumentParser(description="Procesa arte de title screen para Criollos.")
    p.add_argument("input", help="PNG de entrada (Nano Banana)")
    p.add_argument("-o", "--output", default="title_bg.png",
                   help="PNG de salida (default: title_bg.png)")
    p.add_argument("-c", "--colors", type=int, default=20,
                   help="Cantidad de colores si no se pasa --palette (default: 20)")
    p.add_argument("--palette", default=None,
                   help="Imagen-paleta con los colores exactos a usar")
    p.add_argument("--crop-bias", type=float, default=0.4,
                   help="0.0=recorte arriba, 0.5=centro, 1.0=abajo (default: 0.4)")
    p.add_argument("--dither", action="store_true",
                   help="Activa dithering Floyd-Steinberg (util para el degrade del papel)")
    args = p.parse_args()

    if not Path(args.input).exists():
        print(f"No existe: {args.input}", file=sys.stderr)
        sys.exit(1)
    if not (2 <= args.colors <= 256):
        print("--colors debe estar entre 2 y 256", file=sys.stderr)
        sys.exit(1)

    process(args)


if __name__ == "__main__":
    main()