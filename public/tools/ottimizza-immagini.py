#!/usr/bin/env python3
"""Prepara le copertine per il sito (si lancia dalla radice del repository).

    pip install pillow
    python tools/ottimizza-immagini.py              # crea le miniature in <cartella>/thumbs/
    python tools/ottimizza-immagini.py --max 1200   # in più rimpicciolisce gli originali più grandi di 1200 px

I NOMI DEI FILE NON CAMBIANO, quindi il database resta valido.
Dopo aver creato le miniature metti  USE_THUMBS = true  in public/js/main.js.
Con --max gli originali vengono sovrascritti: tieni una copia di sicurezza.
"""
import argparse
import os
import sys

from PIL import Image, ImageOps

# le cartelle stanno in public/ (se esiste), altrimenti accanto a index.html
BASE = "public" if os.path.exists(os.path.join("public", "index.html")) else "."
CARTELLE = [os.path.join(BASE, c) for c in ["img_libri", "img_album", "img_disegni"]]
ESTENSIONI = {".jpg", ".jpeg", ".png", ".webp"}


def salva(img, percorso, qualita):
    ext = os.path.splitext(percorso)[1].lower()
    if ext in (".jpg", ".jpeg"):
        img.convert("RGB").save(percorso, "JPEG", quality=qualita, optimize=True, progressive=True)
    elif ext == ".webp":
        img.save(percorso, "WEBP", quality=qualita, method=6)
    else:
        img.save(percorso, "PNG", optimize=True)


def main():
    ap = argparse.ArgumentParser(description="Miniature e ridimensionamento delle copertine")
    ap.add_argument("--thumb", type=int, default=240, help="larghezza delle miniature (default 240)")
    ap.add_argument("--max", type=int, default=0, help="lato massimo degli originali (0 = non toccarli)")
    args = ap.parse_args()

    fatti = 0
    for cartella in CARTELLE:
        if not os.path.isdir(cartella):
            continue
        thumbs = os.path.join(cartella, "thumbs")
        os.makedirs(thumbs, exist_ok=True)
        for nome in sorted(os.listdir(cartella)):
            percorso = os.path.join(cartella, nome)
            if not os.path.isfile(percorso) or os.path.splitext(nome)[1].lower() not in ESTENSIONI:
                continue
            with Image.open(percorso) as img:
                img = ImageOps.exif_transpose(img)
                img.load()
            peso_prima = os.path.getsize(percorso)
            if args.max and max(img.size) > args.max:
                grande = img.copy()
                grande.thumbnail((args.max, args.max), Image.LANCZOS)
                salva(grande, percorso, 82)
                print(f"{percorso}: {peso_prima // 1024} KB -> {os.path.getsize(percorso) // 1024} KB (ridimensionata)")
            piccola = img.copy()
            piccola.thumbnail((args.thumb, args.thumb * 3), Image.LANCZOS)
            destinazione = os.path.join(thumbs, nome)
            salva(piccola, destinazione, 72)
            print(f"{destinazione}: {os.path.getsize(destinazione) // 1024} KB")
            fatti += 1
    if not fatti:
        print("Nessuna immagine trovata: metti le copertine in public/img_libri, public/img_album o public/img_disegni.")
        sys.exit(1)
    print(f"\nFatto: {fatti} immagini. Ora metti USE_THUMBS = true in public/js/main.js.")


if __name__ == "__main__":
    main()
