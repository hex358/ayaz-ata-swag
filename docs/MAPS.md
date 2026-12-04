# MAPS — three real places as buildable levels (Shymbulak XL · Burabay · Karaganda)

Compiled 2026-12-05. **Extends `docs/RESEARCH.md`**: facts already there are cited as "R§x.y" and not repeated.
Markers as in RESEARCH: **[conflict]**, **[unverified]**, **[visual note]** (seen in a photo, not stated in text), **(?)** = check with a native kk speaker.
**Method.** Run/lift geometry is from OpenStreetMap (OSM way ids given). Elevations are SRTM 30 m via OpenTopoData: they smooth sharp peaks and are good to about ±15 m. Slopes are averaged over 40 m windows. Forest and rock beside runs come from OSM `natural=wood/scrub/scree` polygons tested 60 m and 150 m left and right of each run. Photos were inspected on Wikimedia Commons; **hex colours marked (m) are k-means measurements from those photos**, and (v) means eyeballed.
**Coordinates.** x = metres east, y = metres north, z = metres above sea level. Each map has its own origin. "Left/right" are as seen by a skier going downhill.
Sources (method): https://overpass-api.de · https://www.openstreetmap.org · https://www.opentopodata.org/datasets/srtm/ · https://commons.wikimedia.org

---

## A. Shymbulak XL — Талғар асуы → Medeu (real layout with forks)

### A.1 Node map (origin = Combi-2 top station on the Talgar Pass)
| id | node | x | y | z (SRTM) | what is there |
|---|---|---|---|---|---|
| N1 | Talgar Pass, Combi-2 top | 0 | 0 | 3,186 | start; Tenir Eco Hotel 100 m away at bearing 37° (behind-right); Ak Ulak snow park 250 m at 137°; Sol Talgar chair top 136 m at 188°; "Самая вышка" viewpoint; rescue house |
| N2 | Mid-station, Combi-1 top / Combi-2 bottom | −913 | 629 | 2,830 | S.N.e.G Hotel & Restaurant; sign "2850 метров"; info centre, café pavilion, rescue house, LED info screen |
| N3 | Konus, KKD-4 top | −1,269 | 524 | 2,830 | La Scala restaurant + viewpoint; top of the black forest runs |
| N4 | Fork: Поле чудес leaves Asiada | −1,141 | 761 | 2,741 | 263 m below N2, branch goes **left** |
| N5 | Fork: Труба (Pipe) leaves Asiada | −1,300 | 936 | 2,665 | 494 m below N2, branch goes **right** |
| N6 | Merge: Asiada + Поле чудес → Профессор | −1,898 | 1,338 | 2,453 | Pipe ends 139 m east of here (N7, 2,450 m) |
| N8 | Base "front de neige" | −2,422 | 1,626 | 2,296 | bottoms of KKD-4 and Combi-1; gondola top station 45 m away; Shymbulak Resort Hotel 113 m NE |
| N9 | Medeu gondola station | −4,824 | 5,516 | 1,620 | lower terminal |
| N10 | Medeu rink (approx. centre) | −4,249 | 4,937 | ~1,695 | finish; 200 m east of the gondola line |
- Overall heading of the front side is **WNW (≈303–307°)**, so the city glow and sunset sit ahead and to the right, and **Pik Talgar (R§1.6) is behind the start**. Turn the camera 180° at N1 for the reveal.
- Real totals for N1→N8→N10: about **8.1 km of descent and ~1,500 m of drop**. The 7-minute story clock (GDD) therefore needs an average of ~19 m/s, or compress the gondola section by 0.5×.
- Sources: OSM ways 167106523, 173568370, 255904920, 171467770, 472284895, 1320285396, 12218021830, 11665135761 via https://overpass-api.de · SRTM https://www.opentopodata.org/datasets/srtm/ · Forbes 2024/25 season (info centre, LED screens, rescue houses): https://forbes.kz/articles/chto-ozhidaet-v-novom-sezone-lyubiteley-zimnego-otdyha-na-kurorte-shymbulak

### A.2 Run edges (build these as splines; numbers are real)
| edge | OSM way | from→to | length | drop | avg / max slope | width & surroundings |
|---|---|---|---|---|---|---|
| **Талгар** (red, lit LED) | 563096210 | N1→N2 | 1,548 m | 355 m | 12.9° / 24.9° | open bowl; piste area 16.3 ha ≈ **140 m wide** on average; scree fields 60–150 m to the left for 0–400 m, scree **both sides** for 400–1,100 m, then open snowfield |
| **Азиада** (red, night line) | 1469487545 | N2→N6 | 1,283 m | 378 m | 16.4° / 26.6° | open; juniper-type scrub 150 m to the right **[species unverified]**; lower lit piste area 52 ha ≈ 1.9 km × 270 m, shared with Поле чудес |
| Азиада upper variant (ungroomed) | 255904803 | N2→joins Поле чудес | 434 m | 119 m | 15.3° / 23.2° | "backcountry" grooming tag |
| **Поле чудес** (red) | 171508715 | N4→N6 | 1,359 m | 288 m | 12.0° / 26.7° | steep 19° start (0–230 m), 12–15° middle, **last 420 m nearly flat (2–6°): a tuck section**; scrub both sides, scree right at the bottom |
| **Труба / Pipe** (red) | 1086440102 | N5→N7 | 821 m | 215 m | 14.7° / 25.6° | two 19° pitches (0–480 m) then 6–12°; scrub and scree on the right |
| **Профессор** (blue, lit) | 1469487548 | N6→N8 | 623 m | 158 m | 14.2° / 21.8° | **spruce forest on the left** for the first 360 m; T-bar (new 2024) beside it |
| Black forest line (**Ёлки-палки**) | follows KKD-4, 255904920 | N3→N8 | ≈1,584 m | 532 m | 18.6° avg: **21–24° for the first 900 m**, a ~7° bench at 1.0–1.3 km, then 18° to the base | forest along the line from ~230 m to ~1,320 m below Konus (**≈2,750 → 2,385 m**); scree on the left near the top |
| Конус traverse (green) | 533564138 | N2↔N3 | 405 m | ±3 m | ~0° | flat cat-track linking the reds to the blacks |
| Beginner zone | 523585967 + others | around N8 | 560 × 170 m | — | — | Белый мишка 199 m, Змейка 200 m, Ак Барсик 92 m; T-bars 359/424 m; 4 travolators 98–132 m |
- **Fork logic for the game:** at N2 choose (a) Asiada straight on, (b) the flat Konus traverse to the black forest line, or (c) the ungroomed upper Asiada. On Asiada, Поле чудес splits **left** at 2,741 m and Труба splits **right** at 2,665 m. Asiada, Поле чудес and Труба all rejoin at N6/N7 (2,450 m). Профессор and the black line both end at the base N8.
- **Night line (inferred):** Talgar + Asiada + Professor = 3,454 m plus connectors, which matches the record 3,640 m lit run. OSM tags Talgar and Professor as lit; Asiada has no lit tag. It is lit with LED fittings. Lighting on the Combi-1 line was upgraded in 2024/25.
- Black runs: there are three; they are **not groomed**, and **only Ёлки-палки has real length** (the other two are very short). Sources give black at 6 of 20 km **[conflict]** with the "3 black runs". Asiada had anti-erosion work because **stones surfaced**, so place rocks poking through thin snow late in the run.
- Sources: OSM ways above · https://ru.sputnik.kz/20211207/novaya-trassa-nochnye-katania-shymbulak-18839528.html · https://www.powderhounds.com/other/kazakhstan/shymbulak/ski-resort.aspx · https://www.skiresort.com/en/ski-resort/shymbulak-chimbulak/slope-offering/ · https://forbes.kz/articles/chto-ozhidaet-v-novom-sezone-lyubiteley-zimnego-otdyha-na-kurorte-shymbulak

### A.3 Optional back bowl (makes the map "bigger"): Сол Талғар side, east of the pass, facing NE into the Left Talgar valley
| run (OSM) | length | z | avg / max |
|---|---|---|---|
| Зелёная поляна (easy) 1320330847 | 1,087 m | 3,211→3,020 | 10.0° / 17.4° |
| Солнечная долина / Күннің алқабы 1254864629 | 925 m | 3,185→3,020 | 10.1° / 18.6° |
| Дядя Богданович 1320330849 | 883 m | 3,177→3,016 | 10.3° / 24.3° |
- Chair Сол Талғар: 898 m. Nearby: Bogdanovich glacier, the Oktyabrskaya cave (3,300 m), Ak Ulak snow park (89 × 30 m).
- Source: OSM ways 557835515, 1469487543, 13131310674 via https://overpass-api.de

### A.4 Lifts overhead (silhouettes that sell "real resort")
- **Combi-1**: 1,817 m, 2,296→2,829 m, bearing 122°, avg 16.4°. **Combi-2**: 1,120 m, 2,828→3,186 m, runs right beside the Talgar run. **KKD-4**: 1,584 m, 2,298→2,830 m, avg 18.6°.
- **Gondola** N8→N9: 4,520 m, 2,289→1,620 m. OSM maps 18 of the 22 pylons. Pylon list counted downhill from the base (distance along / ground z / span): 0/2,289 · 89/2,277 · 177/2,267 · 522/2,203 · 752/2,157 · 1,002/2,081 · 1,338/2,010 · 1,456/1,975 · 1,718/1,990 · 1,849/1,977 · 2,195/1,987 · 2,315/2,000 · **2,944/1,891 (span 629 m)** · 3,256/1,834 · 3,480/1,844 · 3,563/1,825 · 3,819/1,758 · 4,107/1,673 · 4,261/1,637 · 4,438/1,622 · 4,520/1,620.
- There is a 506 m **zip line** by the Medeu station.
- Source: OSM ways 173568370, 167106523, 255904920, 171467770, 1092016911 · SRTM

### A.5 Section-by-section descent (main line plus the gondola finale)
1. **Pass plateau (0–230 m, 3,186→3,160, 6°).** Wind-packed, no trees. Signpost column, Tenir cabins, Base Camp yurts (R§1.8). Rock peaks Chkalov 3,892 m and Assembly 4,068 m to the sides (R§1.6).
2. **Upper Talgar (230–460 m, 8°).** It widens to about 140 m. Grey scree slopes on the left, and the Combi-2 line on the right.
3. **Talgar steeps (460–1,170 m, 15–17°).** Scree bands squeeze in from both sides. This is the best place for mogul fields (R§1.4). The city haze is visible far ahead.
4. **Lower Talgar (1,170–1,548 m, 12–15°)** into N2. The station roofs and S.N.e.G appear ahead and left.
5. **N2 choice.** Signs: «Азиада» straight, «Конус → Ёлки-палки» left along the flat traverse.
6a. **Asiada (red).** 1 km at 15–19°, then 12°, wide and open. At 263 m the **left fork «Поле чудес»** (steeper start, long flat run-out). At 494 m the **right fork «Труба»** (two short steep pitches, narrow feel). Juniper-type scrub dots the right edge.
6b. **Ёлки-палки (black).** Leave the flat Konus traverse. Then 900 m at 21–24° **through Tian Shan spruce** from ~2,750 m, a short 7° bench, and 300 m at 18° to the base. It is narrow: 12–20 m suggested; real width **[unverified]**. Ungroomed: bumps, powder pockets, KKD-4 chairs passing overhead.
7. **N6 merge (2,450 m).** Red runs rejoin. The lit poles of the night line start here.
8. **Professor (blue, 623 m, 15° → 10°).** Spruce on the left, beginner meadow and T-bars on the right. The base roofs and the gondola station rise ahead.
9. **Base N8 (2,290 m).** Lift bottoms and the gondola station within 60 m, the hotel 113 m NE, restaurants in a row.
10. **Under the gondola (fictional line).** 0–1.4 km at 10–17° (2,289→2,010) through scrub and spruce. Then 1.4–2.4 km is a **flat bench ~1,980–2,000 m (glide, 0–3°)**. At ~2.4–2.9 km, the **629 m span crosses a gully**: the ground drops ~120 m at up to 32° (2.42–2.62 km), then climbs ~40 m out of the gully. This may be the "sharp break at P14" of R§1.2 **[unverified]**. Build it as a jump or a switchback. Then 2.9–3.5 km undulates at 1,830–1,890 m, and the last 1 km is **1,844→1,620 m at 12–19°**. Peel off east at ~3.7 km for the rink (200 m).
    The **road** alternative is 6.4 km on OSM (7 km officially, 40 km/h cameras), averages ~9%, and has at least 2 sharp hairpins on OSM.
11. **Medeu finish (R§2).**
- Sources: OSM + SRTM as above · https://kazpravda.kz/n/na-kakih-uchastkah-dorogi-medeu-shymbulak-ustanovili-kamery-sergek-karta/ · https://www.powderhounds.com/other/kazakhstan/shymbulak/ski-resort.aspx

### A.6 What the photos show
- **Medeu at dusk (Jan 2016).** The oval rink glows white-lavender under floodlights at the bottom of a deep-blue valley. Spruces stand as narrow, layered, drooping "candle" silhouettes. Snow in shadow is mid-blue. Far ridges are snow-streaked. https://commons.wikimedia.org/wiki/File:Winter_season_in_Almaty.jpg
- **Medeu from the gondola (Feb 2011).** White oval ice; grey concrete stands with **rows of multicoloured seats** (red/blue/yellow); dark spruce in front. In February the low valley slopes are **mostly brown with snow patches**, so thin snow below ~2,000 m is realistic. https://commons.wikimedia.org/wiki/File:Stadium_Medeo_from_Chimbulak_cable_car_height.jpg
- **Talgar Pass signpost.** A square timber post carries ~10 brown arrow boards and **one yellow arrow board** low down, beside a timber rail fence. Behind are dark grey, snow-streaked rock peaks. https://commons.wikimedia.org/wiki/File:A_column_of_direction_signs_at_the_Talgar_Pass.jpg
- **Lift station (Feb 2024).** An **orange sponsor canopy** (Jusan «Будь всегда на высоте») with **dark-red railings**, a steel frame and a crowd of skiers under a deep blue sky. https://commons.wikimedia.org/wiki/File:Shymbulak_cablecar_station.jpg
- **Base buildings** [visual note]. Chalets with dark-brown timber upper floors over stone bases, big glazed gables and pitched roofs. https://commons.wikimedia.org/wiki/File:Chimbulak_Ski_Resort_panoramic_view_-_panoramio.jpg

### A.7 Signature set pieces (Shymbulak)
1. Signpost column at N1: brown arrows, one yellow "3200" arrow, with Pik Talgar behind.
2. Combi lifts: 8-seat cabins **alternating** with 4-seat chairs on one rope (R§1.3), Combi-2 running beside the Talgar run.
3. The N2 cluster: S.N.e.G, an LED info screen, a "2850 метров" sign, and the flat Konus traverse with La Scala at its end.
4. Scree bands with dark rock on both sides of the Talgar steeps, plus mogul fields.
5. A line of LED light poles marking the night line (Talgar → Asiada → Professor).
6. Black forest corridor under the KKD-4 chairs (open quad chairs, R§1.3), with ungroomed bumps.
7. Orange sponsor canopies and red railings at the lift stations.
8. The gondola: 22 pylons, the 629 m span over the gully, and the glass-floor cabin (R§1.2).
9. The Medeu bowl: oval ice, striped seats, 8 floodlight masts and the dam (R§2.1–2.2).
10. A PistenBully groomer climbing up the run, and an Avalauncher gas cannon at the pass.

### A.8 Palette (Shymbulak at dusk)
`#a5d0fb` dusk sky near horizon (m) · `#7fa7ec` dusk sky high (m) · `#5b7ab2` snow in shadow (m) · `#212e58` deep valley shadow (m) · `#101933` spruce at dusk (m) · `#343743` Talgar rock (m) · `#6c574c` signpost timber (m) · `#e0692b` sponsor canopy orange (v). Use the existing warm window light `#ffc56b` (GDD).
Sources: Commons files in A.6.

### A.9 NPCs and easter eggs (Shymbulak)
1. **«Дядя Богданович»**: a bearded old mountaineer who stands at the top of the run named after him (A.3). He says "Ледник Богдановича — мой тёзка!" and points to shortcuts.
2. **Sauna escapee at Tenir**: every Tenir cabin has its own Finnish sauna (R§1.8), so a man in a towel runs out, flops into a drift and runs back. You get a combo for passing between him and the door.
3. **Groomer driver** (Forbes mentions extra PistenBullys). He honks a two-note horn and gives a thermos boost if you ski in his track.
4. **Spruce planter «Шыршалы»**: Shymbulak planted >1,000 Tian Shan spruce saplings in two years. Hidden tiny saplings are collectibles worth "+1 ель", and planting one on the finish lawn is the final easter egg.
5. **Stair counter at Medeu**: «842… нет, 856!» The official count is 842, but a 2023 count found 856 up and 847 down (R§2.2).
- Sources: https://forbes.kz/articles/shyrshaly-kak-shymbulak-zabotitsya-o-budushem-gornogo-lesa-3c0771 · https://forbes.kz/articles/chto-ozhidaet-v-novom-sezone-lyubiteley-zimnego-otdyha-na-kurorte-shymbulak · OSM node 13131310674

### A.10 Names (kk / ru / en). kk run names are from OSM name:kk.
| key | kk | ru | en |
|---|---|---|---|
| map | Шымбұлақ: асудан Медеуге (?) | Шымбулак: с перевала на Медеу | Shymbulak: Pass to Medeu |
| N1 | Талғар асуы | Талгарский перевал | Talgar Pass |
| N2 | Орта станция (?) | Средняя станция | Mid-station |
| N3 | Конус | Конус | Konus |
| runs | Талғар · Азиада · Ғажайыптар өрісі · Құбыр · Профессор | Талгар · Азиада · Поле чудес · Труба · Профессор | Talgar · Asiada · Field of Miracles · The Pipe · Professor |
| black | «Ёлки-палки» (keep as a proper name) | Ёлки-палки | Yolki-Palki |
| back bowl | Сол Талғар · Күннің алқабы | Левый Талгар · Солнечная долина | Left Talgar · Sunny Valley |
| gondola line | Аспалы жол астымен (?) | Под канаткой | Under the Gondola |
| finish | Медеу мұз айдыны | Каток Медеу | Medeu Rink |
Source: OSM name:kk tags on the ways in A.2/A.3.

---

## B. Burabay — Көкше → Көгілдір шығанақ (pine and granite, finish on the lake ice)

### B.1 Real ski slopes in the Burabay / Kokshetau area (use for scale and feel)
| base | where | slope | drop | lift | notes |
|---|---|---|---|---|---|
| **Akzhelken** | Shchuchinsk–Borovoe zone, 500 m from Lake Shchuchye | 300 m | 39 m | old T-bar, board at 3+ points | **a clearing through pines; trunks wrapped in foam mats**; lake view; wind-sheltered |
| **Nurtau** | 17 km from Shchuchinsk, 18 km from the national park | 600–800 m **[conflict]** | 102 m | T-bar (also called a "600 m cable car") | ~100 m wide in the middle, ~50 m at the top; snow park; wooden cabins, hotel; windy with **icy patches at the bottom** |
| **Elikti / Еликти** | 25 km from Kokshetau city | 5 runs: red 500 / 700 m, black 400 / 500 m | 200 m | T-bar 1,200–1,300 m **[conflict]** | steep runs **in forest clearings with jumps, sharp turns and drops**; 3-star hotel |
- Takeaway: the real runs are short (100–200 m drop). The "Burabay" map is therefore a composite: real terrain (B.2) at real heights, but no real piste on it.
- Sources: https://kolesa.kz/content/articles-archive/gde-pokatatsya-na-gornyh-lyzhah-vblizi-astany/ · https://www.weproject.media/articles/detail/gornolyzhnye-kurorty-i-bazy-otdykha-v-vostochno-kazakhstanskoy-i-akmolinskoy-oblastyakh/ · https://informburo.kz/novosti/populiarnye-gornolyznye-marsruty-kazaxstana-nazvali-v-minturizma

### B.2 Real geography (origin = Zhumbaktas rock)
| feature | x | y | height | notes |
|---|---|---|---|---|
| Жұмбақтас (Sphinx) | 0 | 0 | **18–20 m above water** | rocky **mushroom-shaped** island near the NW cape; in winter you can walk to it on the ice and touch its granite sides |
| Оқжетпес peak | −345 | −64 | **[conflict]** OSM 480 m a.s.l. · SRTM 407 · "300 m" · "380 m" | locals call it **«Слоник» (Little Elephant)**; the name means "the arrow will not reach" |
| Lake Burabay (Borovoe) surface | — | — | 320.6 m | 11 km², 4.5 × 3.9 km, avg depth 3.4 m, max 7 m; **southern shores rocky, eastern shores sandy, W/NW shores reedy**; pine-covered shores |
| Көкшетау / Синюха / «Синяя гора» | −4,221 | −820 | **947 m** | highest point; start of the run |
| Abylai Khan glade: stele (1991) + **granite «throne»** | −1,137 / −1,233 | −415 / −317 | — | legend: walk round the throne **7 times clockwise** to make a wish; "warm, windless" glade |
| «Три сестры» rocks (Старшая 573 m, Средняя, Младшая) | −645…−1,070 | 207…368 | — | rock towers north of the route |
| Болектау viewpoint | 499 | 212 | 147 m (OSM; must be relative, since the lake is at 320 m) | across the bay; ideal finish camera spot |
| Бурабай / «Верблюжья» mountain | −4,938 | −3,390 | 690 m | **the camel is this mountain, not Okzhetpes**: the white camel Bura became a hill shaped like a lying two-humped camel |
- Sources: OSM nodes 3054462312, 915453717, 2488088897, 2489399901, 1551209419, 506869218, 494779360, 2488087623 and relation 2293176 via https://overpass-api.de · https://en.wikipedia.org/wiki/Lake_Burabay · https://eurasia.travel/kazakhstan/borovoe/mount-okzhetpes/ · https://eurasia.travel/kazakhstan/borovoe/rock-of-zhumbaktas/ · https://www.lonelyplanet.com/points-of-interest/zhumbaktas/1550811 · https://www.advantour.com/rus/kazakhstan/landmarks-and-attractions/burabai.htm · https://weproject.media/articles/detail/chto-skryvaet-burabay-samye-izvestnye-legendy-kurorta/ · https://informburo.kz/stati/gde-samye-krasivye-zimy-v-kazahstane-borovoe-i-okrestnosti.html

### B.3 Route (SRTM profile Kokshe → Abylai glade → north foot of Okzhetpes → Blue Bay): **4.5 km, ~600 m drop**
1. **Kokshe summit (0–300 m, 918→838 m SRTM, 15°).** Granite tors poke through the snow, with wind-bent pines growing straight out of rock. All the lakes are visible below. Start gate.
2. **Pine face (300–1,230 m, 838→544 m, avg 17.5°, 18–21° pitches).** The steepest section: dense Scots pine, rock steps and boulder "pillows". Use Elikti-style clearings with jumps, about 25–40 m wide.
3. **Lower slope (1,230–1,550 m, 544→449 m, 16°).** Pines with the first **white birches** at the edges.
4. **Glade traverse (1,550–2,900 m, 449→~345 m, ~4°).** A glide into **Abylai Khan glade**: a tall stele with a gold top and the stone throne 100 m apart. Bonus: loop the throne 7 times.
5. **Okzhetpes foot (2,900–4,150 m, 338→364→356 m).** A **slight uphill** of ~25 m, so the player needs momentum or a skate. The Three Sisters are on the left (north); the Okzhetpes tower looms ahead and right.
6. **Drop to the bay (4,150–4,520 m, 356→315 m, ~6°).** Shoot out between pines onto **Blue Bay ice**. Zhumbaktas stands 350 m east of the Okzhetpes summit. Finish arch on the ice beside the Sphinx.
- **Compressed option** (recommended): sections 2 + 3 + 6 joined directly gives **~1.6 km and ~250 m drop**, still more than twice Nurtau's 102 m drop.
- Sources: SRTM https://www.opentopodata.org/datasets/srtm/ · OSM nodes in B.2 · https://www.sputnik8.com/ru/astana/activities/78733-borovoe-zhemchuzhina-kazahstana-den-sredi-ozyor-lesov-i-legend (stele 1991)

### B.4 What the photos show
- **Blue Bay in winter (Mar 2021).** Zhumbaktas is a stack of **horizontal pancake-like granite slabs**, each ledge capped with snow, warm grey-buff rock in the sun and dark brown-grey in shade. Behind it, Okzhetpes is a **steep pyramid of blocky, snow-dusted granite**, with dark pine forest covering its lower half to two-thirds. Kokshe's white ridges are beyond. The snow-covered lake ice is almost pure white. https://commons.wikimedia.org/wiki/File:Зимний_Голубой_залив._Жумбактас,_Окжетпес,_Кокшетау._Бурабай.jpg
- **Okzhetpes at dusk from the lake (Mar 2023).** A black pyramid silhouette, a strip of pale sky low down and blue ice. https://commons.wikimedia.org/wiki/File:View_of_the_Okzhetpes_from_Burabay_lake_in_winter.jpg
- **Pine forest.** Tall straight Scots pines, bare trunks with crowns only at the top, and a bright sky between them. https://commons.wikimedia.org/wiki/File:Forest_of_the_Burabay.jpg
- **Granite** [visual note]: rounded grey-brown boulders with pines rooted in the cracks. No text source gives the rock colour. https://commons.wikimedia.org/wiki/File:Jumbaqtas.jpg
- **Winter scenes in text.** Lake ice **"polished by the wind"** and clear enough to see fish; ice-fishers sit under **polyethylene shelters** over holes; kids sled on a hill; snowy pines line the Baikal road. Winter is usually no colder than −20 °C. There is a **Santa Claus residence on Lake Shchuchye**.
- Sources: https://informburo.kz/stati/gde-samye-krasivye-zimy-v-kazahstane-borovoe-i-okrestnosti.html · https://www.tutu.ru/geo/kazahstan/article/ozero-borovoe/

### B.5 Signature set pieces (Burabay)
1. Zhumbaktas: 5–7 stacked flat slabs, each with a snow cap, rising 18–20 m out of the ice.
2. Okzhetpes: a blocky granite pyramid 120–160 m above the ice, with pines up to two-thirds of its height.
3. Granite tors on Kokshe summit, with lone pines growing out of the cracks.
4. Scots-pine corridors (tall bare trunks, umbrella crowns) and birch groves at the forest edges.
5. Abylai Khan glade: a stele with a gold top and a stone throne (wish loop).
6. Ice-fishing shelters (polyethylene tents) and holes on the bay; wind-polished blue-black clear ice patches.
7. Three Sisters rock towers as a skyline to the left.
8. Wooden sanatorium cottages and T-bar posts with foam-padded trees (the Akzhelken detail).
9. Finish arch on the ice, with the Bolektau viewpoint across the bay for the final camera shot.

### B.6 Palette (Burabay)
`#e8e7ee` sunlit snow on ice (m) · `#85a4cf` blue snow shadow (m) · `#867f7b` granite in sun (m) · `#4f4b46` granite in shade (m) · `#383831` pine crowns (m) · `#868575` lit pine trunks (m) · `#6888af` lake ice at dusk (m) · `#060d12` forest silhouette at night (m).
Sources: Commons files in B.4.

### B.7 NPCs and easter eggs (Burabay)
1. **Ice-fisher «Балықшы ата»**: he sits on a bucket under his polyethylene tent and gives you a perch for a gift. Bonus: skid past without waking his float.
2. **Archer at Okzhetpes**: he shoots at the peak and his arrows always fall short, because the name means "the arrow won't reach". Land a big jump near him and he shouts «Жетті!» (it reached!).
3. **White camel Bura**: a snowy hill near the route that slowly stands up, two humps and all, and kneels down again as you pass.
4. **Wish throne**: circle the Abylai throne 7 times clockwise to get +10 s on the clock.
5. **Santa's cousin**: a sign «Санта-Клаус — көрші көлде (Щучье)» ("Santa lives on the next lake"), and Ayaz Ata snorts at it.
- Sources: https://eurasia.travel/kazakhstan/borovoe/mount-okzhetpes/ · https://weproject.media/articles/detail/chto-skryvaet-burabay-samye-izvestnye-legendy-kurorta/ · https://www.tutu.ru/geo/kazahstan/article/ozero-borovoe/ · https://informburo.kz/stati/gde-samye-krasivye-zimy-v-kazahstane-borovoe-i-okrestnosti.html

### B.8 Names (kk / ru / en)
| key | kk | ru | en |
|---|---|---|---|
| map | Бурабай: Көкшеден Жұмбақтасқа (?) | Бурабай: с Кокше к Жумбактасу | Burabay: Kokshe to the Sphinx |
| 1 | Көкше шыңы | Вершина Кокше (Синюха) | Kokshe Summit |
| 2–3 | Қарағайлы беткей (?) | Сосновый склон | Pine Face |
| 4 | Абылай хан алаңы (?) | Поляна Абылай хана | Abylai Khan Glade |
| 5 | Оқжетпес етегі (?) | Подножие Окжетпес | Okzhetpes Foot |
| 6 | Көгілдір шығанақ (?) | Голубой залив | Blue Bay |
| rock | Жұмбақтас | Жумбактас (Сфинкс) | Zhumbaktas (Sphinx) |
| lake | Бурабай көлі | озеро Боровое | Lake Burabay |
Source: OSM relation 2293176 (Бурабай көлі) and node 2488088897 (Көкшетау).

---

## C. Karaganda — «Террикон» (fun and safe downhill on a spoil heap)

### C.1 Ground truth
- **Real Karaganda terrikons are small.** The cone dumps were **no higher than 25–26 m**, and modern "flat" dumps are **≤12 m**. Locals called them «горки» or «сопочки». The article calls them once **silvery** and also mentions **orange** dumps. They **still smoulder inside** after 40–70 years: you can smell CO, and smoke rises in places.
- Only three dumps remained in 2017: two partly dismantled, and one on the road from Prishakhtinsk to Maikuduk. **Officials keep people off them.**
- Old memories: kids collected coal with buckets and **rode the winch cable that hauled wagons up the dump, "like a rope swing"** (dangerous).
- **No source found of people sledding or skiing on Karaganda terrikons**; the city's winter fun is in its parks.
- Real precedent: **Loisinord (Nœux-les-Mines, France)** is a ski slope on a spoil heap with a 70 m drop, 0.5 km of slopes and a 273 m J-bar.
- Burning spoil turns **reddish**; inside it reaches 800–1,000 °C.
- Terrain: conical terrikons are the most common landform in the industrial part of the city. The city sits at ~550 m, with a highest point of 620 m, on flat dry steppe.
- Sources: https://nv.kz/2017/07/31/164787/ · http://www.rusnauka.com/27_NII_2008/Geographia/35362.doc.htm · https://ru.wikipedia.org/wiki/Террикон · https://www.skiresort.info/ski-resort/loisinord-noeux-les-mines/ · https://znanierussia.ru/articles/Караганда
- **Central Park (finish).** About **150 ha** with a big lake in the middle. In winter a **linear rink of more than 1 km** is flooded through the park, crossed by a **wooden elevated walkway**, with cafés along it. A second rink is on the lake. There are **ice sculptures**, ~10 tubing slides, and snowmobiles pulling tube trains across the frozen lake. In 2024/25 an **11 m "New Year ship" made of garlands** stood in the park. The city also runs five free outdoor rinks.
- Sources: https://www.ixbt.com/live/comments/2721015 · https://24.kz/ru/news/social/688258-karagandintsev-raduet-novogodnee-oformlenie-goroda · https://www.inform.kz/ru/gde-pokatatsya-i-otdohnut-zimnie-razvlecheniya-v-karagande-28d135
- **«Где-где? В Караганде!»** stands at OSM node 4038457695 (49.806, 73.100). Its location is given as **[conflict]** Nurken Abdirov Ave or Central Park. See R§3.1 for the composition.
- **Sensitivity rule.** The **Kostenko mine fire of 28 Oct 2023 killed 46 miners**. Never name or depict a real mine; use a fictional «Шахта №31-Жаңа жыл». Mining humour stays affectionate: helmets, lamps, coal turning into gifts.
- Sources: https://www.komandirovka.ru/sights/karaganda/pamyatnik-fraze-gde-gde-v-karagande/ · https://en.wikipedia.org/wiki/Kostenko_mine_disaster · https://tengrinews.kz/article/lyudi-spuskayutsya-tuda-gibnut-ne-s-shahtoy-imeni-kostenko-2216/

### C.2 What the photos show
- **Mine in frost (Feb 2016)** [visual note]. A **flat white steppe** under an **overcast white-grey sky**, almost monochrome. A tall thin chimney with a **steam plume** bending in the wind, a **steel lattice tower**, low brick industrial sheds, power pylons with sagging lines, a railway embankment, and leafless shrubs and trees. https://commons.wikimedia.org/wiki/File:Шахта_Кировская_в_мороз.jpg
- **City in winter (Feb 2019).** 3–5-storey Stalin-era blocks painted **ochre/yellow with white trim**, red-brown brick, a tower with a spire, packed brown-grey snow, bare poplars and steel lamp posts. https://commons.wikimedia.org/wiki/File:Karaganda_-_190216_DSC_3094.jpg
- **Miners' Palace of Culture at night (Jan 2024).** A white classical colonnade, warm-lit, with **statues along the roof parapet**, a red-tinted paved square and a near-black sky. https://commons.wikimedia.org/wiki/File:Караганда,ДК_Горняков.jpg
- **Terrikon in winter** (Horlivka, Donbas, used as a shape reference). A big taupe-grey cone with snow only in streaks and patches on the lower slopes, and dry grass in front. https://commons.wikimedia.org/wiki/File:Шахтный_террикон_и_руины_шахты_№19-20,_Горловка,_Украина_(13_февраля_2013).jpg
- **Headframes with red stars: [unverified] for Karaganda.** No photo or text found. A red star on top of a two-wheel steel headframe is a generic Soviet motif; keep it, but on the fictional mine.

### C.3 Route: «Үш террикон» (Three Terrikons). Fictional, scaled 2.4× up from the real 25 m.
1. **Summit platform (z 0 at 60 m above the steppe).** The end of the skip-car rail incline with a winch hut and a two-wheel headframe with a red star 150 m behind. City lights 3–5 km ahead, flat horizon all round.
2. **Cone face (0–130 m, 60 m drop, 25–28°).** A straight schuss. Snow is white with **dark rust streaks where wind strips it**. Hazards: **warm vents** (steam wisps, a bare patch = slow, never damage).
3. **Bench spiral (130–450 m, 8–10°).** A haul bench (a 6–8 m wide ledge) circles the cone a quarter-turn, banked like a velodrome. Coal-cart (вагонетка) props on rails along the inside.
4. **Kicker line (450–600 m).** Three snow-covered skip cars as jumps, landing on the saddle between the big and middle cones.
5. **Middle terrikon (40 m, then 25 m).** A wind-scoured **gully between the cones = a natural half-pipe**, 120 m long.
6. **Steppe run-out (≈700 m, 2–4°).** Snow fences, power pylons, **yellow-flowered caragana bushes** poking through (R§3.1), and a level crossing with a little shunting loco.
7. **City edge → Central Park.** Ski past the Miners' Glory monument (R§3.1), duck under the **wooden walkway** and glide onto the **>1 km linear rink**. Finish under the **11 m garland ship**.
- **Safety framing (keep it):** a sign at the start, «Бұл террикон тек ойында! Нағыз террикондар қауіпті (?)» / «Этот террикон — только в игре! Настоящие опасны» / "Game-only terrikon: real ones are dangerous". Remove smoke and fire; use steam only.

### C.4 Signature set pieces (Karaganda)
1. Snow-covered cones with rust-brown wind streaks on a dead-flat white horizon.
2. A two-wheel steel headframe (fictional mine) with a red star and one blinking aircraft light.
3. A skip-car rail incline up the cone with a winch hut.
4. A tall chimney with a slow steam plume, and a lattice tower.
5. Ochre Stalinka blocks with white trim and warm windows.
6. The Miners' Palace of Culture colonnade with roof statues, warm-lit.
7. The «Где-где?» signpost with the fat marmot (R§3.1).
8. Central Park: the linear rink, the wooden walkway, ice sculptures, tube trains and the 11 m garland ship.
9. Caragana bushes with yellow flowers in the snow (the city's name, R§3.1).

### C.5 Palette (Karaganda, overcast to night)
`#d3d4d9` overcast sky (m) · `#d5d3d6` steppe snow (m) · `#a89d91` thin-snow terrikon slope (m) · `#51412f` spoil rock showing through (m) · `#9a4a2e` burnt "reddish" spoil (v) · `#c79f5e` Stalinka ochre, lit (v; overcast measures `#74614e`) · `#bdb9a7` Palace facade at night (m) · `#0d121a` night sky (m). Accent: Shakhter orange `#f07a1a` (v) for scarves and flags.
Sources: Commons files in C.2.

### C.6 NPCs and easter eggs (Karaganda)
1. **Retired miner «Кенші ата»** with a helmet lamp. He says «Біз балалық шақта тросқа асылатынбыз… сен асылма!» (?) / «Мы в детстве на тросе катались… ты не вздумай!» (the real winch memory, turned into a safety joke).
2. **Marmot dispatcher** at the summit holds a «0 км» board and pops back into its burrow when you jump (R§3.1 legend).
3. **Tube-train driver**: a snowmobile pulls 6 tubes of kids across the lake. Wave and the kids wave back, for +combo.
4. **Ice-sculpture carver** in Central Park who is making Ayaz Ata out of ice. Deliver the gift and the sculpture's eyes light up.
5. **Linear-rink grandma** with skates over her shoulder. She sells nothing and gives baursak (R§4.2).
- Sources: https://nv.kz/2017/07/31/164787/ · https://www.ixbt.com/live/comments/2721015

### C.7 Names (kk / ru / en)
| key | kk | ru | en |
|---|---|---|---|
| map | Қарағанды: Үш террикон (?) | Караганда: Три террикона | Karaganda: Three Terrikons |
| 1 | Копёр алаңы (?) | Площадка копра | Headframe Deck |
| 2 | Террикон беткейі (?) | Склон террикона | Cone Face |
| 3 | Вагонетка жолы (?) | Вагонеточная спираль | Skip-car Spiral |
| 5 | Терриконаралық науа (?) | Жёлоб между терриконами | Terrikon Pipe |
| 6 | Дала | Степь | Steppe Run-out |
| 7 | Орталық саябақ | Центральный парк | Central Park |

---

## Build list (ordered by wow per hour)
1. Shymbulak: rebuild the centre-line from the A.2 table (Talgar → N2 → Asiada → N6 → Professor → N8), using the real slopes and the ~140 m wide upper bowl.
2. The N2 fork: Asiada straight, the flat Konus traverse to the black spruce corridor (21–24°), and both branches merging again at the base.
3. Asiada's mini-forks: Поле чудес branching left at 2,741 m with its flat tuck run-out, Труба branching right at 2,665 m, all rejoining at 2,450 m.
4. Combi-1/Combi-2 lines with alternating cabins and chairs, plus KKD-4 chairs over the black run.
5. LED night-line poles plus the Pik Talgar reveal behind the start.
6. The gondola finale: 22 pylons, the 2 km glide bench and the 629 m-span gully jump down to Medeu.
7. Burabay hero shot: the Zhumbaktas slab stack plus the Okzhetpes pyramid on white lake ice (a finish arch on the ice).
8. Burabay compressed run: Kokshe tors → pine face (18–21°) → bay, with Scots pine (tall bare trunks) and a birch-edge instancer.
9. Karaganda cone face plus bench spiral plus skip-car kickers on a dead-flat steppe skybox.
10. Karaganda finish: the >1 km linear rink with the wooden walkway and the 11 m garland ship.
11. Palettes A.8 / B.6 / C.5 as three palette presets in `palette.js`.
12. NPC pass: Дядя Богданович, the Tenir sauna runner, the ice-fisher, the archer, the white camel, Кенші ата and the marmot dispatcher.
