# OneShotD: Autonomous Build Prompt

> Paste this whole file to Claude Code as a single prompt, with this repo attached and push access. Work autonomously from start to deployed game. Do not stop to ask questions. When a choice is ambiguous, pick the most likely reading, record it in `docs/DECISIONS.md`, and keep going.

## Mission

Build and deploy **OneShotD**, a Christmas-themed, hyper-realistic, open-world game about touring Christmas light displays. Each tour is based on a real-world display: a famous house, street, park, drive-through show or town square, recreated from public references. The target is AAA polish, with at least 45 minutes of gameplay per tour.

Ship a playable game on a public URL, with the source in this repo.

## Hard requirements

1. **Scope: 100 scenes.** The game has 100 distinct light-display scenes, each large and explorable, grouped into themed tours (for example neighborhoods, drive-throughs, town squares, botanical gardens, mega-displays, ice and snow settings). Every scene is an open area, not a corridor.
2. **Real-world basis.** Each scene is modeled on a real, publicly documented display. Record the real location, the display's name, what makes it distinctive, and your sources in `data/scenes.json`. Reproduce layout, light colors, animation patterns and music sync style from public descriptions and photos. Do not copy copyrighted art, music, logos or trademarked characters. Use original or properly licensed assets and original compositions or public-domain carols.
3. **Gameplay depth.** Each scene has at least 45 minutes of content: exploration, 4 or more distinct minigames, collectibles, a light-show sync event, and a scene-completion goal. Minigames must differ between scenes in theme and mechanics (examples: light-string untangling and wiring, snowball targets, sled runs, photo mode challenges, cookie and cocoa delivery, scavenger hunts, rhythm-based light sync, drive-through timing, ornament matching, puzzle switchboards). Track progress, stars and unlocks across all 100 scenes.
4. **Visual realism.** Physically based rendering, bloom and HDR, volumetric fog and snow, wet-ground reflections, believable light falloff, color-accurate LED and incandescent bulbs, dynamic day-to-night and weather. Light shows must run in sync with music. Use instancing and LOD so thousands of lights hold a stable frame rate.
5. **AAA polish.** Title screen, settings (graphics quality, audio, controls, accessibility), tutorial, save and load, achievements, smooth camera and character controls, UI animation, loading states, audio mix, controller and keyboard and touch support, and no crashes or soft-locks.
6. **Performance.** Target 60 fps on a mid-range laptop at a "Medium" preset, with Low and High presets. Stream scenes so initial load is fast. Budget memory and download size, and report both.
7. **Deployment.** Deploy a public build (GitHub Pages or a comparable static host reachable from this repo's CI). Put the live URL in `README.md`. Include a CI workflow that builds, tests and deploys on push to `main`.

## Technology

Choose the stack that best meets the requirements and still deploys as a web game. The default is **TypeScript + Three.js (or Babylon.js) + Vite**, with WebGL2 or WebGPU where available, running in the browser with no install. Use a procedural pipeline for scene generation: a scene is data (terrain, props, light rigs, minigames, music cues) interpreted by a shared engine, so 100 scenes stay maintainable. Use only licensed, original or generated assets. Track every asset's license in `ASSETS.md`.

## How to work

Work in phases, committing at each milestone. Keep a running `docs/PROGRESS.md`.

1. **Plan.** Write `docs/DESIGN.md` covering architecture, the scene data schema, the minigame framework, the 100-scene list with real-world references, the content budget (45 or more minutes per scene) and the performance budget.
2. **Engine vertical slice.** Build rendering, player controller, lighting and music-sync systems, UI shell, save system and the scene loader. Ship one fully polished scene end to end, with 4 minigames, and use it as the quality bar for the rest.
3. **Minigame framework.** Build reusable minigame modules and a difficulty and progression system.
4. **Content at scale.** Generate and author the remaining 99 scenes from data, with unique layouts, light rigs, music cues and minigame mixes. Vary them on purpose so no two scenes feel like re-skins.
5. **Polish pass.** Audio mix, accessibility, tutorials, balance, achievements, performance tuning, bug fixing.
6. **Test and verify.** Add automated tests for the engine, scene schema validation (all 100 scenes must validate) and save and load. Add smoke tests that load every scene headlessly. Run the game in a browser, play through the slice, and capture screenshots. Fix what you find.
7. **Deploy.** Set up CI/CD, deploy, open the live URL and verify it works. Add `README.md` with controls, features, credits, licenses and the live link.

## Definition of done

- All 100 scenes load, validate and are playable, each with 45 or more minutes of content and 4 or more minigames.
- Every scene cites its real-world basis in `data/scenes.json`.
- Performance and size budgets are measured and reported in `docs/PROGRESS.md`.
- CI is green, the game is deployed, and the live URL is in the README.
- Nothing is left as a TODO, placeholder or stub in shipped content.

## Honesty rules

- If any requirement cannot be met in full (for example total content hours, asset realism limits or hosting limits), say exactly what was delivered and what was not, in `docs/PROGRESS.md` and the final report. Do not claim 45 minutes per scene unless the content actually supports it, and say how you estimated it.
- Do not fabricate sources for real-world displays. If a display's details cannot be verified, mark it as "inspired by" and say so.
- Commit work in small, reviewable steps to a feature branch, and open a pull request to `main` when each phase is complete. Do not rewrite history.

## Final report

When finished, report: the live URL, scene count, estimated playtime per scene and how it was estimated, performance numbers, test results, known gaps, and a short list of the most impressive scenes to try first.
