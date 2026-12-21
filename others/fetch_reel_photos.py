"""Download the landing-page reel photos from Wikimedia Commons into frontend/reel/ so the hero works offline
(and loads faster at a demo venue). Run once on a machine with internet:

    python others/fetch_reel_photos.py

Without this the page loads the same photos straight from Wikimedia Commons; with neither, it draws a storm scene.
Every photo is credited in PHOTO_CREDITS.md and frontend/reel/CREDITS.md (licences are on each file's Commons page)."""
import json
import os
import sys
import urllib.parse
import urllib.request

FILES = [  # must match PHOTOS in frontend/reel.js (same order)
    ("Lightning_in_Dallas_2015.jpg", "Public domain"),
    ("Airbus_A220_on_final_approach_to_Runway_27_at_Boston_during_sunset.jpg", "CC BY 4.0"),
    ("İstanbul_Havalimanı_Airport_2019_16.jpg", "CC BY-SA 3.0 DE, Arne Müseler"),
    ("Departures_board_at_Miami_Airport_in_Florida,_US.jpg", "CC BY-SA 2.0"),
    ("Diamonds_Thudufushi_Beach_and_Water_Villas,_May_2017_-08.jpg", "CC BY-SA 4.0, Martin Falbisoner"),
    (None, "bundled: frontend/reel/dubai.jpg (team photo)"),
    ("Lightning_striking_the_Eiffel_Tower_-_NOAA.jpg", "Public domain, NOAA"),
    ("İstanbul_Yeni_Havalimanı_airport_Dec_2019.jpg", "CC BY-SA 4.0"),
    ("Palolem_sunset.jpg", "see Commons page"),
    ("Diamonds_Thudufushi_Beach_and_Water_Villas,_May_2017_-03.jpg", "CC BY-SA 4.0, Martin Falbisoner"),
    ("Canopy_bed_of_Amantaka_Suite_in_Amantaka_luxury_Resort_&_Hotel_in_Luang_Prabang_Laos.jpg", "see Commons page"),
    ("Port_and_lighthouse_overnight_storm_with_lightning_in_Port-la-Nouvelle.jpg", "see Commons page"),
    ("Sheet_Lightning_over_Mt_Wellington.jpg", "CC BY-SA, JJ Harrison"),
    ("Cappadocia_Balloon_Inflating_Wikimedia_Commons.JPG", "CC BY-SA 3.0, Benh Lieu Song"),
    ("Cappadocia_Aerial_View_Landscape.jpg", "see Commons page"),
    ("Coral_Reef.jpg", "Public domain, US Fish and Wildlife Service"),
]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "reel")
UA = "STOCKSHOCK-hackathon/14 (reel downloader; https://commons.wikimedia.org)"


def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    credits, ok = ["# Reel photo credits\n", "All photos from Wikimedia Commons. Licence details: open each link.\n"], 0
    for i, (name, lic) in enumerate(FILES, 1):
        if name is None:  # shipped with the app, nothing to download
            credits.append(f"- `dubai.jpg`: {lic}")
            continue
        url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(name) + "?width=2560"
        dest = os.path.join(OUT, f"{i:02d}.jpg")
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r, open(dest, "wb") as f:
                f.write(r.read())
            ok += 1
            print(f"  ok  {i:02d}.jpg  {name}")
        except Exception as e:  # keep going; the page falls back to the online copy for this one
            print(f"  --  {i:02d}.jpg  {name}  ({type(e).__name__}: {e})")
        credits.append(f"- `{i:02d}.jpg`: [{name.replace('_', ' ')}](https://commons.wikimedia.org/wiki/File:{urllib.parse.quote(name)}) · {lic}")
    # a real thunder recording for the ad (optional: without it the ad uses its physical thunder model)
    tname = "Thunder_crack_2B.ogg"
    try:
        req = urllib.request.Request("https://commons.wikimedia.org/wiki/Special:FilePath/" + tname, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r, open(os.path.join(OUT, "thunder.ogg"), "wb") as f:
            f.write(r.read())
        print(f"  ok  thunder.ogg  {tname}")
        credits.append(f"- `thunder.ogg`: [{tname.replace('_', ' ')}](https://commons.wikimedia.org/wiki/File:{tname}) · see Commons page")
    except Exception as e:
        print(f"  --  thunder.ogg  ({type(e).__name__}: {e}); the ad keeps its synthesised thunder")
    with open(os.path.join(OUT, "CREDITS.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(credits) + "\n")
    # the page reads this manifest (not CREDITS.md) to know which local files exist, so a fresh clone never asks for a missing file
    files = sorted(n for n in os.listdir(OUT) if n.endswith((".jpg", ".ogg", ".mp3")))
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"local": ok > 0, "files": files}, f)
    print(f"{ok}/{len(FILES)} photos saved to {OUT}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
