# Changelog

## 0.15.3 - Renamed
- The game is now called Tis the Season (title, home screen name, notifications and start screen).

## 0.15.2 - Unlock all
- New Unlock all switch in Settings (Game section). It opens every character, effect and decoration even in Game mode, and it can be switched off again without losing progress.

## 0.15.1 - Walking and loading fixes
- Fixed all 21 market displays starting the player inside a stall, which blocked all movement. The start point now always moves to the nearest open spot, and a test checks that all 101 displays are walkable from the start.
- Wandering characters now walk in one at a time after the display appears instead of all being built during loading (full-detail characters take about 100 ms each), and only the first five use full detail.
- In the drone flyover, any movement key or touching the stick takes over the drone.

## 0.15.0 - Claymation look
- New Look in Settings: Claymation. Matte plasticine materials with thumbprint bump, strongly lumpy handmade shapes, saturated soft studio light and 10 fps stop-motion animation for characters, lights and scenery. This is real-time shading in the game engine, not pre-rendered Blender assets.

## 0.14.0 - Cozy look, play modes, thumbnails, drone flyover
- Cozy look (default): warm colour grade, vignette and film grain, handmade vertex wobble on trees, houses and snowmen, felt and wool bump textures, snow drifts at building bases, chimney smoke, cocoa steam, wreaths, warm window glows, twinkling ground sparkle, a near layer of big snowflakes, softly breathing lights, snow-crunch footsteps and fireplace crackle. Choose Cozy, Classic or Storybook (posterized tones and stop-motion animation) in Settings.
- Play mode: Unlocked (default) makes every character, effect and decoration available; Game mode uses candy canes to unlock them.
- Character select shows each character's sprite as a thumbnail, with Resume or Continue at the top.
- All dropdowns are iPhone-style rows that open a bottom sheet with a checkmark list.
- Drone view (V) is now an automatic flyover of the landmarks. Click, press E or tap the hand button to take over and fly it with WASD, Space and C, Shift to boost.

## 0.13.1
- Medium is now the default graphics mode, and existing saves move to Medium once (change it in Settings).

## 0.13.0 - Flagship displays, secrets, events, requests and abilities
- 10 flagship displays with hand-built set pieces and a scripted, repeatable light show you trigger by stepping into a glowing ring: Rockefeller (rink, angels, tree lighting), Dyker Heights (nutcracker parade), Longwood (fountain), Lincoln Park (glowing animals), Christkindlmarket (spinning pyramid), Denver (beacon tower), Blenheim (ice castle), Hong Kong (lantern pier), Busch Gardens (gingerbread house) and Callaway (tunnel of light). The rest are labelled quick visits.
- Every display hides a light switch near the edge of the map. A hum clue appears nearby; it triggers a big light show and 5 candy canes.
- Random events every 2 to 3 minutes: a sparkling bonus gift, a surprise light show, a shooting star wish, a snow flurry, and carolers.
- Three character requests per display (find a lost friend, bring gifts, photograph a landmark), given by characters marked with a golden gem.
- Each show's characters now have an ability: Glowing Nose, Wind-Up Dash, Jug-Band Groove, Spirit Sight, Lucky Break and Hometown Hero.

## 0.12.0 - Distinct minigames and the candy shop
- Mutators from round 2: thick fog, ice patches (-4s), drifting targets, 20% less time, low gravity.
- Rule changes: Ornament Hunt hides its arrow (Hot/Cold meter), Cocoa Run mugs wander with chain bonus time, Snowball Targets adds red decoys (-5s), Gift Delivery slows you while carrying.
- Two new minigames: Light Match (repeat a pattern of pylons) and Light Builder (plant light trees on pads). 10 minigames in total.
- Candy shop tab: spend candy canes on characters (10 each, first three per show are free), Sparkle Trail, Golden Aura, Finale Fireworks and placeable decorations (B place, N switch, Z undo; saved per display).
- Phone HUD rearranged so the objective card and buttons do not overlap.

## 0.11.0 - Player guidance and final polish
- Interactive 5-step tutorial (walk, look, collect a gift, switch view, start a minigame); Enter or a tap skips it, and it can be replayed from the help screen.
- Always-visible objective card with the next best thing to do, a blue arrow and minimap marker toward it, and contextual lines near Santa, the golden gift, gifts and landmarks.
- How-to-play card before each minigame's first run (goal, controls for keyboard or touch, scoring) with an unscored, extra-time practice round.
- Result dialog after every minigame with stars, time, candy canes, a tip on failure, and Retry / Next / Keep exploring.
- Balancing: a gentler very first game (+40% time), and +25% time per repeated failure of the same game (up to +75%).
- Candy-cane rewards for tutorial, gifts, stars, Santa and the golden gift, shown in the HUD.
- Help button (? on screen, H key) with goal, controls and every minigame's rules; idle nudges after 20 seconds of inactivity.

## 0.2.0: 100 improvements
Each item below is implemented in the code. Many are small. Items 18 to 22 were fixes found by running the game in headless Chrome.

1. Moon with a soft halo in the sky
2. Animated aurora in cool-palette and some other scenes
3. Sky and fog tint chosen per scene from its palette and seed
4. Snow caps on every roof
5. Icicle light strings hanging from eaves
6. Candy-cane striped lamp posts
7. Snowmen scattered around each scene and beside houses
8. Wrapped gift boxes under large trees
9. Glowing star on top of large trees
10. Bushes wrapped in net lights
11. Light-chase fence around the scene perimeter
12. Distant mountain silhouettes ringing the horizon
13. Wreaths on market stalls
14. Santa's sleigh flying across the sky
15. Wind drift on falling snow
16. Benches around plazas
17. Lane markings on streets and drive-throughs
18. Brighter lighting and softly lit snow so scenes read clearly (found in a headless-Chrome playtest)
19. Brighter water surfaces
20. Fixed the waterfront layout so the sea no longer covers the spawn area
21. Per-archetype spawn points (water and castle scenes no longer start inside a tree)
22. Brighter building walls and tree foliage
23. 20 collectible gifts in every scene, saved between sessions
24. One golden secret gift in every scene
25. Minimap with obstacles, gifts and objectives
26. Objective arrow with distance in meters
27. Hint line for each minigame
28. Press R to retry a minigame
29. Hold-to-charge snowball throws with a charge bar
30. Rhythm combo that doubles points from 5 in a row
31. On-screen beat ring for Light Sync
32. Easy, normal and hard difficulty
33. Best time saved for every minigame
34. Timer turns red when under 10 seconds
35. Sound effects for pickups, hits and misses
36. Win fanfare
37. Fail buzz
38. Footstep sound
39. Snowball throw sound
40. Gate-pass tick in Sled Run
41. Photo mode (F) saves a PNG
42. Sprint field-of-view kick
43. 13 achievements with toasts
44. Lifetime stats (play time, wins, gifts, throws, photos)
45. Gift progress shown per scene
46. Three public-domain carols (Jingle Bells, We Wish You a Merry Christmas, Deck the Halls)
47. Each scene picks its carol and a tempo from its data
48. Sleigh-bell tick layered over the music
49. Wind ambience
50. M key mutes everything
51. Volume slider applies to music, effects and wind
52. Title screen that unlocks audio and shows the deep-linked display
53. Continue-last-tour button
54. Random display button
55. Filter by complete, incomplete or favorites
56. Sort by tour order, name, stars or country
57. Favorite displays
58. Per-region completion in the menu header
59. Overall progress bar
60. Palette color swatch on every card
61. Each card lists its minigames
62. Each card shows gifts found and golden status
63. Each card links to a Wikipedia search for the real display
64. Card tooltips show the scene description
65. In-game help overlay (H)
66. First-run tutorial hints
67. Mouse sensitivity setting
68. Field-of-view setting
69. Invert-Y setting
70. Reduced-motion setting (no camera bob, no finale flashing, no FOV kick)
71. Large-text setting
72. FPS counter with light count (F3 or settings)
73. Automatic quality lowering when frame rate drops
74. Save export as a copyable code
75. Save import from a code
76. Reset progress with confirmation
77. Loading overlay between scenes
78. Deep links: #scene-id opens that display
79. Fatal-error overlay with reload instead of a blank page
80. WebGL-unavailable message
81. Auto-pause when the window loses focus
82. Touch: virtual stick
83. Touch: drag to look
84. Touch: jump, act and menu buttons
85. Gamepad support (move, look, jump, run, act)
86. Keyboard-focusable menu cards, Enter to start
87. ARIA labels on menu controls
88. Old world geometry and materials are disposed when changing scenes
89. Post-processing composer is disposed on scene change
90. Snow update throttled on Low quality
91. Three.js split into its own cached chunk
92. Save-file migration so new fields never break old saves
93. Favicon, web manifest, description and social meta tags
94. CI now type-checks before testing
95. 6 new tests: save migration, import/export, achievements, scene data fields, gifts, disposal
96. New per-scene data: description, reference link, carol, tempo, difficulty
97. Scene difficulty tier (1 to 5) shown on cards
98. Minigame timers scale with the difficulty setting
99. Reference to the real display is a search link, clearly not a verified source
100. Browser tab title shows the current display

## 0.3.0: visual overhaul
- Procedural textures: tiled snow, brick facades with lit windows (emissive), asphalt, wood, pine needles
- Soft glowing halo on every bulb (additive sprites synced to the light patterns)
- Real-time sun shadows on Medium and High (shadow camera follows the player)
- Sky dome with horizon glow and twinkling shader stars
- Taller layered pine trees with snow on each tier, buildings with window grids, snow-capped roofs
- Textured plazas and roads that read as surfaces instead of flat color
- Minigame objects redesigned: glass ornaments with gold caps, cocoa mugs, glowing target rings, power nodes, photo diamonds, gift-box beacons
- Particle bursts on every pickup, hit, gift and golden gift
- HUD restyled with glass panels, timer bar, vignette and pill-shaped toasts
- Menu cards tinted by palette with hover lift, gradient title, snowfall on the title screen

## 0.4.0: automated tour mode
- Every one of the 100 maps has an automated cinematic tour: an intro overview, then 4 to 11 landmark stops (centerpiece trees, spires, light tunnels, sculptures, ponds, plazas, houses, market stalls, grand halls), ordered into a route from the spawn point
- Cinematic camera: smooth fly-to between stops, slow orbit at each stop, letterbox bars, captions with the stop name, number and description
- "🎥 Auto tour" button on every map's card, "Tour this display" in the pause menu, T key in game, a touch button, and Prev / Next / Exit controls (arrow keys, T or Esc to exit)
- Routes are validated by tests: all 100 scenes get 5+ stops inside the map with cameras clear of buildings, and a tour plays through to the end
- The first stop shows the display's own description; later captions describe how each landmark is depicted in this recreation (they are generic per landmark type, not facts about the real site)

## 0.5.0: iOS-style UI, 1000 bulb types, richer displays
- UI redesigned in an iOS style (SF system font, large title, frosted nav bar, segmented control, grouped list rows with chevrons, toggle switches, blue text actions, notification-style toasts). Every corner on every button, panel, toggle, minimap, joystick and touch control is square by request (`border-radius: 0` everywhere)
- Bulb catalog of exactly 1000 types: 25 shapes (mini, C7, C9, raspberry, globe, pear, flame, icicle, snowflake, 5-point star, teardrop, bell, heart, diamond, cube, tube, lantern, cone, ring, capsule, dodecahedron, 4-point star, crescent, pinecone, pearl) x 10 finishes (clear, frosted, ceramic, glitter, flame flicker, color cycle, neon, pastel, vintage amber, iridescent) x 4 sizes. All 1000 appear somewhere in the game
- 15 light animation patterns (was 5); every string cycles through 3 of them as the song moves through sections, so displays change character over time
- About 2.4x more bulbs per display (average 7,900 to 18,900 before quality thinning) from window frames, corner wraps, roof hips, door wreaths, porch rails, light curtains, ornament clusters and trunk wraps on trees, path lights, ground stakes, lamp rings, denser fences
- 6 sculpture designs (reindeer, double ring, tree, snowflake, starburst, gift box with bow), giant candy canes, giant ornaments with light rings, sweeping searchlight beams
- Tests cover the catalog (1000 unique types, all 25 geometries), 15 patterns, 900+ types used across scenes, and 10,000+ bulbs per scene before thinning

## 0.6.0: graphics modes, real night sky, map detail
- Six graphics modes: Potato, Low, Medium, High, Ultra, Supercomputer (Medium is now the default). They scale resolution, bloom, shadow-map size (off to 8192), bulb cap, soft bulb glow, snowfall (500 to 40,000 flakes), map clutter, searchlights, terrain resolution, star and Milky Way count, fog distance and bulb density per string. Saves from before this version are moved to Ultra once; after that your choice is kept. The auto-lower-quality option now steps down one mode at a time
- Real night sky: 5,044 real stars (magnitude 6 and brighter, from the d3-celestial catalog, itself derived from Hipparcos/Tycho data) are placed at their true positions for each display's own latitude and longitude, on Christmas Eve at 9 pm local solar time, with star colors from their B-V index and twinkling. No constellation lines are drawn: constellations are just where the stars really are. Southern-hemisphere displays (Sydney, Rio) show the southern sky
- A Milky Way band placed along the galactic plane, denser toward the galactic center
- The moon is computed, not decorative: on Christmas Eve 2026 it is a full moon (a "Cold Moon"), shown in its computed position and phase
- Map overhaul: terrain now extends to hills beyond the playable square, with dense instanced forests (on the hills and in a thick belt around the edge, with collisions), snow drifts, rocks and grass tufts, plus longer fade-out searchlight beams. Amount scales with the mode: Supercomputer has about 3,600 forest trees, 2,000 drifts, 1,000 rocks and 6,400 tufts per map
- Bulb counts per display (average of 10 sampled maps, before thinning): original 7,900; Potato 12,700 (draws 2,500); Medium 20,300; High 25,500; Ultra 39,600; Supercomputer 80,300, about 10x the original
- Tests check star positions against known facts (Polaris altitude equals latitude, Orion and Sirius from New York on Christmas Eve, Polaris below the horizon in Sydney, full moon on 2026-12-24), a valid sky for all 100 displays, and the modes scaling up

## 0.7.0: mobile mode for iPhone
- Mobile mode (Settings: Auto, On, Off). Auto turns on for iPhone, iPad and other touch phones. First run on a phone starts at Medium graphics and caps bulbs drawn per frame.
- Touch controls: left stick (push to the edge to run), drag anywhere to look, tap to act, Jump, Run, Act (hold to charge), Menu, Minigames (iOS style action sheet), Tour, Photo, Retry. All targets are 48 px or larger and respect the safe area.
- iOS handling: audio unlock, no pointer lock, screen wake lock, pause on app switch and save on page hide, WebGL context loss recovery, zoom and double tap prevention, dynamic viewport height, share sheet for photos, Add to Home Screen banner and icons, rotate hint in portrait.
- Fixes found by phone emulation: touch pointer capture error, minigame sheet taller than a landscape screen, HUD and button overlap.
- Verified only in Chrome iPhone emulation with software GL. Not tested on a real iPhone or WebKit.

## 0.8.0: Kermit Tyree's Christmas Farm (new default map)
- New featured map, shown first and used by the Play button on a first launch: Kermit Tyree's family farm near Elkview, WV (public descriptions say 500,000+ lights). It is a stylized recreation, not surveyed.
- A country lane of 12 light arches with fence lights, neighbour houses, a cozy house with a Santa handing out candy canes (walk up for a candy cane greeting), a glowing garage, a lit red barn, a mega tree and light sculptures.
- 56 glowing inflatables in 8 designs (Santa, snowman, penguin, reindeer, tree, snow globe, gift stack, elf), lit hillsides on three sides (contour rows of lights, 46 light trees, a giant tree outline with star) that you can see but not climb.
- Tour landmarks for Santa, garage, barn, inflatables and the hillside. Sky computed for Elkview, WV. 37,000+ bulbs on Medium before thinning.
- Data: the generator adds the farm as scene 101 listed first; the 100 world displays are unchanged.

## 0.9.0: choose your character, third person and drone view
- Pick who you walk as: 100+ characters from Rudolph the Red-Nosed Reindeer (1964), The Christmas Toy, Emmet Otter's Jug-Band Christmas, The Muppet Christmas Carol and A Christmas Story, plus the Santa from the farm. Menu: Your character.
- V key (or the eye button on phones) cycles first person (still the default), third person and drone view. The camera orbits with the look controls.
- Characters have a walking, idle and jumping animation (swinging legs and arms, head turns, tail wag, wheels that spin, floating ghosts) and always stand on the map floor. Other characters wander each display (0 on Potato up to 24 on Supercomputer, max 6 on phones).
- Characters are procedural low-poly tributes built from public descriptions, not copies of the original puppets or art.

## 0.10.0: iPhone-style menus and 100 UI improvements
- Tabbed menu with bottom tab bar, collapsing large titles, chips, search with clear and cancel, cards, stat grid, grouped settings with footers, iOS alerts and sheets, compass, notification toasts, loading spinner and more. See docs/UI_IMPROVEMENTS.md for the numbered list.
- Settings added: minimap, compass, crosshair, HUD size, reduce transparency, bold text, starting camera, haptics.
- Square corners everywhere, verified by a computed-style check of every element in the menu, dialogs and HUD.

## 0.10.1: characters with about 18x the detail
- Average triangles per character went from about 3,300 to about 60,000 at full detail (measured over all 140). Draw calls per character went from about 24 to about 10 because every limb's parts are merged into one vertex-coloured mesh.
- New: five-piece eyes (sclera, iris, pupil, highlight, eyelid) with brows, cheeks, nose, mouth and tongue, five-finger hands with claws on beasts, shoes with soles, toe caps and laces, rounded shoulders, chest and hips, buttons, collars, cuffs, belts with buckles, trouser creases, plush stitching, hair strands, fur or plush texture, tail fur, hooves, manes and rivets on toys.
- Detail follows the graphics mode (Potato 15% up to Ultra 100%) and is capped on phones. The player's own character stays at full detail on desktop.
