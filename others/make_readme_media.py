"""Rebuild the README's tour GIF and screenshots from screenshots you take yourself.

    pip install pillow
    python others/make_readme_media.py            # reads docs/capture/, writes docs/demo.gif and docs/screens/*.jpg

docs/capture/gif/      any PNG or JPG files; they become the GIF's frames in file-name order (01.png, 02.png, ...)
docs/capture/screens/  files named like the README's screens (05-landing-globe.png, ...); each replaces the JPG of the
                       same name in docs/screens/. Screens you don't supply are left as they are.

Every image is centre-cropped to the README's 880×526 frame (5:3), so any window size works.
See docs/CAPTURE.md for what to capture and how.
"""
from __future__ import annotations

import os
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow is needed: pip install pillow")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAP = os.path.join(ROOT, "docs", "capture")
OUT = os.path.join(ROOT, "docs")
W, H = 880, 526
IMG = (".png", ".jpg", ".jpeg", ".webp")


def fit(im: Image.Image) -> Image.Image:
    w, h = im.size
    a = W / H
    if w / h > a:
        nw = int(h * a)
        im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
    elif w / h < a:
        im = im.crop((0, 0, w, int(w / a)))
    return im.resize((W, H), Image.LANCZOS)


def images(folder: str) -> list[str]:
    if not os.path.isdir(folder):
        return []
    return sorted(os.path.join(folder, f) for f in os.listdir(folder) if f.lower().endswith(IMG))


def main() -> None:
    frames = images(os.path.join(CAP, "gif"))
    if frames:
        pics = [fit(Image.open(p).convert("RGB")) for p in frames]
        pal = [p.quantize(colors=160, method=Image.MEDIANCUT) for p in pics]
        dest = os.path.join(OUT, "demo.gif")
        pal[0].save(dest, save_all=True, append_images=pal[1:], duration=1300, loop=0, optimize=True, disposal=1)
        print(f"demo.gif: {len(pal)} frames, {os.path.getsize(dest) / 1e6:.1f} MB")
    screens = images(os.path.join(CAP, "screens"))
    os.makedirs(os.path.join(OUT, "screens"), exist_ok=True)
    for p in screens:
        name = os.path.splitext(os.path.basename(p))[0] + ".jpg"
        fit(Image.open(p).convert("RGB")).save(os.path.join(OUT, "screens", name), quality=82, optimize=True, progressive=True)
        print("screens/" + name)
    if not frames and not screens:
        print(f"Nothing to do: put screenshots in {os.path.join(CAP, 'gif')} or {os.path.join(CAP, 'screens')} first.")


if __name__ == "__main__":
    main()
