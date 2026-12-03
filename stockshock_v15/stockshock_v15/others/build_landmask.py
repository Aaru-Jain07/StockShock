"""Rasterise Natural Earth 1:50m land polygons into an equirectangular land mask for the landing-page globe.
Usage: python others/build_landmask.py path/to/ne_50m_land.geojson   ->  frontend/data/land.png (2048x1024, grayscale)"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFilter

W, H = 2048, 1024
src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "data", "land.png")
img = Image.new("L", (W, H), 0); d = ImageDraw.Draw(img)
xy = lambda lon, lat: ((lon + 180) / 360 * W, (90 - lat) / 180 * H)
for f in json.load(open(src))["features"]:
    g = f["geometry"]; polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    for poly in polys:
        d.polygon([xy(*p[:2]) for p in poly[0]], fill=255)
        for hole in poly[1:]: d.polygon([xy(*p[:2]) for p in hole], fill=0)
# red = crisp land, green = soft coast glow (blurred), packed in one RGB PNG
soft = img.filter(ImageFilter.GaussianBlur(6))
Image.merge("RGB", (img, soft, Image.new("L", (W, H), 0))).save(out, optimize=True)
print(out, os.path.getsize(out) // 1024, "KB")
