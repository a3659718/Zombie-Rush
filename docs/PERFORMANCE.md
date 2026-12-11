# Performance

## Budgets

| Item                        | Budget                                                                                                                                    |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Frame (60 Hz)               | 16.7 ms total; simulation + render target < 8 ms on a mid-range phone at 300 enemies                                                      |
| Fixed steps per frame       | ≤ 5 (after that, time is dropped rather than spiralling)                                                                                  |
| JS bundle                   | 433 KB raw / **139 KB gzip** main chunk (React included); dev tools load on demand (Benchmark 1.6 KB, Balance Lab 2.8 KB gzip); CSS 17 KB |
| Allocations in the hot loop | none for entities and effects (pools + FX ring buffer)                                                                                    |

## Techniques

- **Object pools** for enemies (≥700), projectiles (≥1200), enemy projectiles, pickups and hazards;
  peak usage is shown in the debug overlay.
- **Spatial hash grid**, 64 px cells over typed arrays, rebuilt each step in O(n). Collision checks
  per step are counted and shown in the overlay.
- **Batched events:** kills, XP and weapon fire are aggregated once per step.
- **FX ring buffer** (4096 records) between simulation and renderer; particle and damage-number
  caps depend on quality (700 / 380 / 150 particles).
- **Sprite cache:** every enemy, boss and pickup look is drawn once to an offscreen canvas and then
  blitted. Off-screen entities are culled.
- **DPR cap** of 2 / 1.5 / 1 for high / medium / low quality.
- **Adaptive quality** (Auto): every 2 s, sustained slow frames step quality down, and good frames
  step it back up. This only changes visuals, never simulation rules.
- **Gem merging:** the gem cap (350) merges overflow so the pickup pool never grows.
- **React** HUD updates at 10 Hz from a snapshot; the canvas is not managed by React.
- **Visibility:** the loop stops when the tab is hidden, and the match is paused.

## How to measure

1. **Debug overlay:** open `/?debug`. It shows FPS, frame / sim / render ms, entities, pool usage,
   collision checks, grid buckets, spawn budget, quality, DPR, draw count, and memory (Chromium only).
2. **Benchmark Mode:** Settings → Benchmark, or `/?bench&enemies=500`. It fills the arena with
   immortal enemies (and optionally 300 / 800 projectiles), warms up for 2 s, records for
   5 / 10 / 20 s, then reports average FPS, average / p95 / p99 frame ms, sim and render ms, peaks and
   memory. Results export as JSON or CSV. Memory shows `unavailable` where the browser does not
   expose it.
3. **Headless:** `npm run bench`. Simulation only, no rendering; writes `perf-results/headless.json`.
4. **Browser (automated):** `BENCH=1 npx playwright test benchmark --project=desktop` writes
   `perf-results/browser-desktop.json`.

## Measured results

All numbers below were measured on 2026-12-05 on the development machine (Windows 11, desktop
CPU, Node 26). **No phone has been measured yet.** Mobile performance is unverified, and
measuring it is the top item in the roadmap.

### Headless simulation (`npm run bench`, 600 measured steps after 120 warm-up steps)

Each run uses N enemies plus N/2 piercing projectiles and 5 Lv 5 weapons. Two runs are shown
because the machine was under different background load:

| Enemies | avg ms/step (run 1) | p95 (run 1) | avg ms/step (run 2) | p95 (run 2) | p99 (run 2) | collision checks/step |
| ------- | ------------------- | ----------- | ------------------- | ----------- | ----------- | --------------------- |
| 100     | 0.13                | 0.33        | 0.30                | 0.72        | 1.73        | 79                    |
| 300     | 0.24                | 0.52        | 0.44                | 0.85        | 1.23        | 392                   |
| 500     | 0.32                | 0.51        | 0.82                | 1.35        | 2.18        | 914                   |
| 1000    | 0.83                | 1.42        | 2.55                | 5.33        | 9.19        | 3232                  |

Even the slower run leaves most of the 16.7 ms frame for rendering at 1000 enemies.
The real game caps normal enemies at 240.

### Browser, Benchmark Mode, 10 s, no extra projectiles

**Headless Chromium 159 via Playwright** (1280×720, DPR 1, software rendering):

| Enemies | avg FPS | avg frame ms | p95 ms | sim ms/frame | render ms/frame | memory  |
| ------- | ------- | ------------ | ------ | ------------ | --------------- | ------- |
| 100     | 39.2    | 25.5         | 33.4   | 0.67         | 2.57            | 11.3 MB |
| 300     | 36.5    | 27.4         | 49.9   | 1.19         | 4.58            | 11.3 MB |
| 500     | 32.1    | 31.2         | 50.0   | 1.74         | 5.74            | 11.3 MB |
| 1000    | 21.3    | 46.9         | 66.7   | 5.27         | 8.45            | 11.3 MB |

**Claude desktop app's embedded Chromium 156** (1024×768, DPR 2):

| Enemies | avg FPS | sim ms/frame | render ms/frame | memory |
| ------- | ------- | ------------ | --------------- | ------ |
| 100     | 17.6    | 0.85         | 1.35            | 6.7 MB |
| 300     | 17.1    | 1.43         | 2.00            | 6.5 MB |
| 500     | 18.0    | 1.91         | 2.69            | 6.1 MB |
| 1000    | 17.6    | 4.41         | 4.91            | 6.3 MB |

**How to read these honestly.** In both environments the FPS is limited by the host, not by the
game. Sim + render take only 2–14 ms per frame, but frames are delivered every 25–57 ms (headless
software compositing; an embedded, throttled pane). In those environments `sim ms/frame` also
includes several catch-up steps per frame. These FPS figures therefore do **not** describe a real
browser window or a phone. The per-frame CPU cost (sim + render) is the meaningful number, and it
stays under 10 ms up to 1000 enemies on this machine. To get real FPS, run `/?bench` in a normal
Chrome / Safari window and on target phones, then add the exported JSON here.

## Known limits and next steps

- No measurements on iOS Safari or Android yet.
- Canvas2D draw calls grow with on-screen enemies. If phones struggle above ~300 on screen, the
  next step is batching by sprite into a single `drawImage` atlas pass, or a WebGL renderer behind
  the same `Renderer` interface.
- The developer tools (Benchmark, Balance Lab) are already split out (saves ~2 KB gzip for players). Splitting menus from the engine has not been needed at 139 KB gzip.
