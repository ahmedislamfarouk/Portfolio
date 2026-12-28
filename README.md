# Portfolio

Personal site of Ahmed Badr. Next.js static export, plain CSS, and Three.js. The whole page is one film: scrolling flies the camera from
the sea, up through the clouds, into space and back.

```bash
npm install
npm run dev     # http://localhost:3000
npm run lint
npm run build   # static site in out/
```

| Path | What it holds |
|---|---|
| `src/data/content.ts` | Every fact on the site and the CV. Edit this first |
| `src/film/timeline.ts` | Camera shots, caption times, menu positions and sky colours, all on one scroll clock |
| `src/film/world.ts` | The 3D scene: drone, sea, clouds, medals, film look |
| `src/film/skyline.ts` | The city on the shore and above the clouds |
| `src/film/signs.ts` | Languages and a game of Snake in the lit windows of the towers |
| `src/film/codetowers.ts` | The Code chapter: a tower for each language, then one for each tool |
| `src/film/marina.ts` | The boats, their wakes and reflections, and the detection boxes on them |
| `src/film/shaders.ts` | Sky, cloud, water, light, Earth and lens-look shaders |
| `src/film/formations.ts` | Shapes the light swarm draws |
| `src/film/screens.ts` | Video screens carried by drones |
| `src/film/citymap.ts` | The neighbourhood the five drones map, drawn as points from `public/media/neighbourhood.bin` |
| `src/film/globe.ts` | The Earth and the flights between places |
| `src/film/exhibits.ts` | What stands at each Experience stop: posters, diagram search, golf cart, videos |
| `src/film/adwall.ts` | The SOUP Growth ad archive. Every ad on it is made up |
| `src/components/Film.tsx` | Scroll driver, captions, lens footage, pause button, reduced motion and no-WebGL page |
| `src/app/page.tsx` | The words in each scene |
| `models/build.py` | Blender script that makes the drone, medal and golf cart in `public/models/` |
| `src/app/cv/page.tsx` | Printable CV, built from the same content |

Rebuild the models after editing the script:

```bash
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf blender -b -P models/build.py -- /tmp
for m in drone mini medal cart; do npx gltfpack -i /tmp/$m.glb -o public/models/$m.glb -cc -kn -km -vp 14; done
```

Pushing to `main` builds the site and publishes `out/` to the `gh-pages` branch. GitHub Pages must be switched on once,
in Settings, Pages, with `gh-pages` as the source. Set `NEXT_PUBLIC_BASE_PATH` only when the site lives under a subpath.

## Footage

The SkyVision clips and the point map were filmed for this site in Microsoft AirSim's Neighborhood scene, the simulator the project
used. They show the setting, not a recording of the project's own runs. Boxes on the pilot's view are real YOLOv8n detections, and the depth view and
the point map come from the simulator's depth camera.

## Credits

Sunset sky: `belfast_sunset_puresky` from Poly Haven (CC0). Neighbourhood footage: Microsoft AirSim (MIT). Earth at night: NASA Black Marble (public domain).
