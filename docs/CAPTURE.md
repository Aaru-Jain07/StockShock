# Measuring smoothness and recapturing the README in 3D

The README's tour and screens were captured in a cloud browser that has no graphics card, so the landing shows its 2D fallback there (the page says "3D unavailable · everything else works"). On a laptop with a normal browser the landing plays the real Three.js film. These two jobs need that real browser.

## 1. Frame rate on your machine (2 minutes)

1. Open the site in Chrome, Edge or Firefox with `?fps=1` on the address, for example `https://stockshock.onrender.com/?fps=1`.
2. Skip the ad (Esc). A small yellow box sits bottom-left: live frames per second, the 1% low, long frames, and which graphics card WebGL is using. If it says "none (2D fallback)", hardware acceleration is off in the browser settings.
3. Press **Scroll test**. The page scrolls from top to bottom in 12 seconds and prints the result, for example `58.9 fps average, 41.2 fps 1% low, 0 long frames of 707 → smooth`.
4. Do the same on `console.html?fps=1` (the command centre scrolls as one page too).
5. The same line is printed to the browser console (F12 → Console) as `[STOCKSHOCK fps]`, so you can copy it into the README's capability matrix.

"Smooth" means at least 50 fps on average with a 1% low of 25 or more. `?fps=0` turns the box off again.

## 2. Recapture the README tour with the 3D film (about 10 minutes)

1. Make a folder `docs/capture/screens/` and a folder `docs/capture/gif/` in your copy of the repo (both are ignored by git).
2. Open `https://stockshock.onrender.com/` in a browser window about 1400 × 840 and take screenshots (Windows: Win+Shift+S, Mac: Cmd+Shift+4):
   - the landing hero, each act as you scroll (01 to 06), the live demo, sign-in, and the command centre tabs you want in the GIF. Save them into `docs/capture/gif/` as `01.png`, `02.png`, … in the order they should play.
   - the act with the globe as `docs/capture/screens/05-landing-globe.png` (and any other screen you want to replace, using the names in `docs/screens/`).
3. Run:

   ```bash
   pip install pillow
   python others/make_readme_media.py
   ```

   It rebuilds `docs/demo.gif` (1.3 s a frame, looping) and replaces the matching JPGs in `docs/screens/`.
4. In the README, change the caption "Landing globe: the 2D fallback" back to "Landing globe (3D)", then commit and push.
