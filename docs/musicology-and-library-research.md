# Brazilian Zouk & Lambada: Musicology & Library Research

Reference study compiled for **Passo** (2026-11-28) from two sources:
1. **Musicology & dance pedagogy research** (counting systems, terminology, phrasing, move prep windows, groove presets, and extensible style schema).
2. **Acoustic analysis of Farzad's local music libraries** (313 tracks across 3 collections: 109 DJ Vini non-Bachata Zouk remixes, 99 FarzadZouk crate tracks, and 105 FarzadLamba tracks; 90 tracks scanned for BPM distribution and 30 representative tracks deeply analyzed on 90-second mid-track slices at 24 kHz).

---

## Part 1: Musicology, Counting & Dance Pedagogy

### 1.1 The Mathematical Bridge: 4/4 Bar vs. Dance Counts

All Zouk and Lambada music is in **4/4 time** (1 bar = 4 quarter-note beats = 16 sixteenth-note steps).

A key bridge between DJ/producer BPM and dancer counts: **one 2-beat half-bar at the kick pulse (8 sixteenth-notes) equals one complete 4-count "boom-chick-chick" basic step** (counted double-time as `1-(2)-3-4`). Two bars at double-time (1 bar at kick-pulse BPM) = an **8-count**; 2 kick-pulse bars = **16 counts**; 4 kick-pulse bars = **32 counts** (one full musical phrase).

Because Zouk evolved from faster Lambada onto slower Caribbean Zouk, Pop, and R&B tracks, teachers use four valid counting mappings over the same 4/4 grid (using 1-based step indices `1..16` where beats 1, 2, 3, 4 are `1, 5, 9, 13`):

| Mode | Step Rhythm | Mapping on 16-Step 4/4 Bar | Spoken Count | Typical Context |
| :--- | :--- | :--- | :--- | :--- |
| **Zouk Standard (Half-Bar Cycle)** | `Slow - Quick - Quick` (`2 : 1 : 1` over 2 beats; 2 cycles/bar) | Cycle 1: `1` (Boom, 1 beat), `5` (Chick, 1/2 beat), `7` (Chick, 1/2 beat). Cycle 2: `9`, `13`, `15` | `"Boom, chick-chick"` / `"Tum, tchi-tchi"` / `"1, 2&, 3, 4&"` | Club, R&B, Lyrical Zouk (70-98 BPM) |
| **Zouk Full-Bar / Double-Time** | `Slow - Quick - Quick` (`2 : 1 : 1` over 4 beats; 1 cycle/bar) | `1` (Slow, beats 1-2), `9` (Quick, beat 3), `13` (Quick, beat 4) | `"1 (2), 3, 4 / 5 (6), 7, 8"` or `"1, 2, 3"` | Faster Zouk / Lambazouk (100-128 BPM) or beginners learning slowly |
| **Tresillo / Elastic Zouk** | `3 + 3 + 2` syncopated (over half-bar or full-bar) | Half-bar: `1, 4, 7` and `9, 12, 15`. Full-bar: `1, 7, 13` (beats `1, 2&, 4`) | `"Tum - tchi - tchi"` (stretched 2nd step) | Caribbean Zouk, Ghetto/Urban Zouk, Dembow remixes |
| **Lambada Traditional** | `Quick - Quick - Slow` (`1 : 1 : 2` over 4 beats; phase-shifted from Zouk) | `1` (Quick, beat 1), `5` (Quick, beat 2), `9` (Slow, beats 3-4) | `"1, 2, 3 (4) / 5, 6, 7 (8)"` or `"quick-quick-SLOW"` | Classic Lambada & Lambazouk (112-135 BPM) |

**Key pedagogy insight:** In Caribbean/Remix Zouk drums, the kick anchors `1` (and often `5, 9, 13`) while the iconic rimshot/snare hits the **tresillo/dembow** positions `4, 7, 12, 15` (`1a, 2&, 3a, 4&`, or `3, 6, 11, 14` zero-indexed). That `1 -> 4 -> 7` auditory contour is the `"TUM - tchi - tchi"` dancers latch onto, even when their feet step strict `S-Q-Q` or elastically ride the tresillo.

### 1.2 Essential Dance & Musicality Terminology

- **Phrases:** `8-count` (mini-phrase), `16-count` (half-phrase / A-B turn), `32-count` (major musical section where instruments enter, drop, or switch).
- **Buildup / Riser:** Final 4 or 8 counts of a phrase (`13-16` or `25-32`) signaling an imminent drop or break (snare rolls, hi-hat acceleration, rising filter/noise sweep, drum fill).
- **Break / Stop:** Rhythm strips out or freezes (2, 4, or 8 counts) for stillness, breath, poses, or slow isolations.
- **Hit / Accent:** Sharp staccato impact (often count `1` after a riser, or syncopated hit on `4&`/`1`) for freezes, sharp body accents, or directional redirects.
- **Drop:** Heavy sub-bass and full drum kit slam back in on count `1` of the new 32-count phrase.
- **Half-Time / Slow-Down:** Perceived pulse halves (snare moves from beats `2 & 4` to beat `3` only); dancers shift from footwork to spacious body rolls, chest isolations, and slow head movements.
- **Contratempo / Double-Time:** Stepping between main beats (`&` offbeats) or doubling footwork speed for playful syncopation or high-energy Lambada drive.
- **Flow (Cremosidade) vs. Staccato:** Continuous, elastic, wave-like momentum vs. crisp, punctuated stops/hits.
- **Move Phrasing Windows:**
  - **Basic / Lateral / Soltinho / Viradinha:** 4-beat or 8-beat modular patterns; drill keeping the `"1"` grounded through transitions.
  - **Boneca / Cambré / Chicote / Head Movements:** Typically **prepped on the end of a phrase (counts `7-8` or `15-16` / during the buildup)** so the apex, arch, whip release, or circular head movement lands cleanly on **count `1` of the drop or break**.

### 1.3 Standard 32-Count Phrase Lifecycle

- **First half (Counts 1-16) - Groove A:** Core beat + bass + chords; establish clear `"1"` and steady pocket.
- **Third quarter (Counts 17-24) - Groove B / Lift:** Add subtle upper percussion (open hat/shaker density, chord variation, or extra bass pickup) to signal the second half of the phrase.
- **Final quarter (Counts 25-32) - Build / Telegraph:** Filter sweep opens + subtle noise riser + percussion roll (`29-32`). This is the dancer's **prep window**.
- **Next Count 1 - Event Resolution:**
  1. **Hard Drop:** Brief 1-2 beat cutout right before count `1`, then heavy sub-bass boom + crash + dense drums slam in on `1`.
  2. **Hesitation Cut:** 1-3 beat bass/drum mute right before `1`, snapping straight back with no long riser.
  3. **Breath / Silence Break:** Drums and bass mute on count `1` while a warm chord pad floats for 4 counts, returning on count `5`.
  4. **Hit & Hold (Staccato Stop):** Sharp accent hit (kick + clap + stab) on count `1`, silence for remaining counts, then groove resumes on `5`.
  5. **Half-Time / Breakdown:** Kick/snare switch to half-time and filter warms for 8-16 counts before returning to normal time.

### 1.4 What Dancers & Teachers Drill

- **Finding and trusting the "1":** Isolating kick/count cues so dancers stop flipping onto beat 3 or losing the phrase.
- **Prepping on 7-8 / 29-32:** Hearing a 4-count buildup and starting prep early enough to land a hit, freeze, or head movement on `1`.
- **Hitting breaks cleanly:** Stopping momentum on a dime during a `Hit & Hold` or `Breath` without rushing back early.
- **Quality switching:** Shifting from crisp footwork -> slow body rolls in `Half-Time` -> exploding cleanly on the `Drop`.
- **Progressive tempo training:** Starting a drill at 75-80% speed and ramping up (+2 to +4 BPM per phrase) toward social speed.
- **Rhythm switching over one beat:** Practicing `Slow-Quick-Quick`, `Contratempo`, and `Half-Time` over the same track.

---

## Part 2: Acoustic Analysis of Farzad's Music Libraries

Analyzed three collections (without modifying any audio files):
- **DJ Vini Zouk Remixes:** `/home/farzad/Music/Dj Vini _  Zouk Remix Bootleg ( BrazilianZouk ) 8 Cds  2020 a 2023` (109 non-Bachata Zouk tracks; 84 with ID3 BPM tags)
- **FarzadZouk Crate:** `/home/farzad/Music/DJLibrary/crates/FarzadZouk 🪩` (99 tracks)
- **FarzadLamba:** `/home/farzad/Music/FarzadLamba/` (105 tracks)

### 2.1 Tempo (BPM) Distribution & Half-Time vs. Double-Time

DJ Vini's ID3 tags directly confirm the half-time/double-time duality: 52 of 84 tagged tracks are tagged `130-155 BPM` (double-time) and 21 are tagged `75-84 BPM` (kick-pulse) for the exact same groove.

| Folder | N Scanned | Kick-Pulse BPM (min / IQR / med / max) | Double-Time Dance Count (med / core) | Main Clusters (kick-pulse BPM) |
| :--- | :--- | :--- | :--- | :--- |
| **DJ Vini Zouk Remixes** | 30 acoustic (+84 tags) | **65.0** / 71.1-77.0 / **73.0** / 94.5 | **146 BPM** (142-154) | Core `70-79 BPM` (63%), slow lyrical `65-69` (20%), faster `80-95` (17%). |
| **FarzadZouk Crate** | 30 acoustic | **63.5** / 72.6-89.5 / **81.5** / 116.5 | **163 BPM** (wide mix) | Trimodal: slow lyrical/R&B `63-75` (30%), social Zouk/Cabo `78-90` (47%), reggaeton/R&B crossover `95-117` (23%). |
| **FarzadLamba** | 30 acoustic | **79.0** / 85.0-91.0 / **87.5** / 119.5 | **175 BPM** (170-182) | Tight driving cluster `85-89 BPM` (53% of tracks), `80-94 BPM` covers 83%. Outliers `102-120` (Kiz/house/fast lamba). |

**Representative track flavor:**
- **DJ Vini:** *Adele - Easy On Me (Zouk Remix)*, *Giveon - Heartbreak Anniversary (Zouk Remix)*, *Bruno Mars & Anderson .Paak - Leave The Door Open (Zouk Remix)*, *Liniker e os Caramelows - Calmô*, *Xamã & Marília Mendonça - Leão*, *Luísa Sonza & Xamã - MAMA.CITA*, *Dilsinho - 12 Horas*, *Baco Exu do Blues & Luísa Sonza - Hotel Caro*, *Gloria Groove - Era Uma Vez*, *IZA - Dona de Mim*, *Vintage Culture - Cante Por Nós*, *Sum Of Us - Canjelae*. (Pop/MPB/R&B ballads remixed onto deep 70-75 BPM Zouk 808 + tresillo + R&B clap.)
- **FarzadZouk Crate:** *DJ Kakah - Miles Away*, *DJ Kakah - Chasing Shadows*, *DJ Kakah - Azoukar*, *DJ Kakah - Bosnian Sunset*, *Archie & Sizzle - Kill Jill (feat. DJ Kakah)*, *Studio Creola - Cabo Flow*, *Ir Sais - Dream Girl*, *MC Zaac - Sensualize*, *Shakira - Chantaje*, *Chris Brown - Under The Influence*, *Gilsons - Love Love*, *Bad Bunny & ROSALÍA - LA NOCHE DE ANOCHE*, *Ya Levis - Nakati*. (Eclectic social Zouk set: DJ Kakah bass Zouk, Cabo Zouk, Latin/reggaeton, sensual R&B.)
- **FarzadLamba:** *Criola*, *Tabater (Me Tarracha Bem)*, *Bem Conchem (feat. Lil Star)*, *Chocolate*, *Saia Branka*, *Obsessão*, *Gadé mwen*, *Esse Teu Dançar*, *Coisa Doida*, *Corazon*, *Ficar Em Êxtase*, *Ka Nu Sipara*, *Dans La Peau*, *Vou-te Assumir*. (Cabo Zouk, Antillean/French Zouk, Tarraxinha/Kiz-Lamba, and upbeat Lambazouk tightly centered at 85-90 BPM.)

### 2.2 16th-Note Rhythmic Fingerprints (Zero-Indexed Steps `0..15`)

Beats 1, 2, 3, 4 are steps `0, 4, 8, 12`. Steps **`0, 3, 6`** and **`8, 11, 14`** are the **3-3-2 tresillo**.

#### DJ Vini Zouk Remixes (average of 10 tracks)
```text
Step:   0    1    2    3  |  4    5    6    7  |  8    9   10   11  | 12   13   14   15
LOW : 0.99 0.28 0.18 0.21 | 0.66 0.10 0.42 0.23 | 0.83 0.13 0.32 0.13 | 0.61 0.19 0.33 0.24
MID : 0.71 0.25 0.14 0.73 | 0.77 0.24 0.82 0.25 | 0.65 0.28 0.21 0.70 | 0.76 0.26 0.69 0.22
HIGH: 0.41 0.15 0.25 0.67 | 0.59 0.19 0.71 0.32 | 0.45 0.22 0.24 0.66 | 0.62 0.27 0.78 0.27
```
- **Signature: Hybrid Zouk Tresillo + Pop/R&B Backbeat.**
- Strong kick on `0, 8`, secondary kick on `4, 12`, subtle sub/ghost push on `6, 14`.
- Mid & High hit BOTH the Zouk tresillo (`3, 6, 11, 14`) AND a heavy pop/R&B clap/snare backbeat on `4, 12`.

#### FarzadLamba (average of 10 tracks)
```text
Step:   0    1    2    3  |  4    5    6    7  |  8    9   10   11  | 12   13   14   15
LOW : 0.99 0.44 0.38 0.24 | 0.70 0.11 0.60 0.20 | 0.75 0.25 0.15 0.25 | 0.82 0.18 0.56 0.27
MID : 0.72 0.33 0.33 0.83 | 0.52 0.22 0.81 0.33 | 0.55 0.28 0.34 0.80 | 0.58 0.32 0.75 0.35
HIGH: 0.64 0.17 0.32 0.79 | 0.30 0.19 0.83 0.20 | 0.62 0.25 0.29 0.73 | 0.38 0.22 0.89 0.31
```
- **Signature: Pure 3-3-2 Caribbean/Lambada Tresillo (`0, 3, 6` and `8, 11, 14`).**
- **Critical distinguishing feature:** Beats 2 and 4 (`4` and `12`) stay **quiet** in High (`0.30 / 0.38`) with no R&B clap covering the groove, so the 3-3-2 bounce pops.
- Strong syncopated bass/kick pickup on **`6` (0.60)** and **`14` (0.56)** driving into the next downbeat.

#### FarzadZouk Crate (average of 10 tracks)
```text
Step:   0    1    2    3  |  4    5    6    7  |  8    9   10   11  | 12   13   14   15
LOW : 0.94 0.37 0.31 0.38 | 0.77 0.31 0.44 0.14 | 0.69 0.27 0.29 0.27 | 0.62 0.14 0.37 0.13
MID : 0.71 0.25 0.27 0.68 | 0.45 0.23 0.77 0.29 | 0.64 0.24 0.39 0.46 | 0.50 0.09 0.77 0.20
HIGH: 0.41 0.13 0.22 0.62 | 0.27 0.14 0.73 0.26 | 0.50 0.20 0.30 0.50 | 0.36 0.13 0.74 0.20
```
- **Signature: Dembow/Zouk-Tresillo + Modern R&B/Trap-Zouk mix.**
- Cabo/Zouk tracks lock onto `0, 4, 8, 12` Low + `3, 6, 11, 14` Mid/High with clean `4, 12` Highs (`0.27 / 0.36`).
- R&B/Trap-Zouk tracks (*Under The Influence*, *Miles Away*, *Love Love*) strip down to sparse sub-kicks with a half-time snare/clap on beat 3 (`8`) or beat 4 (`12`).

### 2.3 Structural Dynamics (Breaks, Drops & Rises)

Measured per-beat Low (35-140 Hz) and Full-mix RMS across 90-second slices (low break = Low RMS drops >= 8 dB below the track's 75th-percentile groove level):

| Folder | Low Dyn Range (p90-p10) | Full Dyn Range | Break Duration Buckets (kick beats) | Median / Max Low Drop | Median / Max Slam-Back | Pre-Drop High Rise |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **DJ Vini** | **10.3 dB** (max 29.9) | 4.2 dB | 1-2b: 24, 3-4b: 5, 5-8b: 2, **9-16b (32 counts): 5**, >16b: 1 | **-19.9 dB** / -53.1 dB | **+9.9 dB** / +37.8 dB | 5/37 (mostly on 4-bar drops) |
| **FarzadZouk** | **9.1 dB** (max 34.2) | 4.8 dB | 1-2b: 35, 3-4b: 7, 5-8b (16 counts): 5, 9-16b: 3, >16b: 3 | **-11.7 dB** / -54.2 dB | **+12.0 dB** / +40.1 dB | 3/53 |
| **FarzadLamba** | **1.8 dB** (max 22.5) | 1.6 dB | **1-2b: 25 (74%)**, 3-4b: 5, 5-8b: 1, 9-16b: 3 | **-14.1 dB** / -46.7 dB | **+13.6 dB** / +41.7 dB | 2/34 |

**Observed real-track patterns:**
1. **32-count dramatic vocal/pad breakdowns (DJ Vini & DJ Kakah):** Low end vanishes (`-26 to -54 dB`), full mix drops `-12 to -18 dB` while vocals/pads float, high-band riser builds in the final bar, then bass slams back `+19 to +39 dB` on Beat 1 (e.g., *Easy On Me* 16b break `-26.6 dB` -> `+22.8 dB`; *Leão* 16b `-34.9 dB` -> `+19.1 dB`; *Miles Away* 16-18b `-27.5/-54.2 dB` -> `+26.6 dB`; *Kill Jill* 8b `-42.2 dB` -> `+38.9 dB`).
2. **1-to-3 beat hesitation cuts (all 3 folders, dominant in FarzadLamba):** Low end drops `-20 to -46 dB` for 1-3 beats before a phrase turn and snaps right back `+18 to +41 dB` with no long riser (e.g., *Chocolate*, *Bem Conchem*, *12 Horas*, *Gadé mwen*).
3. **Continuous Lambada drive:** FarzadLamba maintains `< 2 dB` overall dynamic drift punctuated by short 1-3 beat percussion fills every 4 or 8 bars rather than long 4-bar pauses.

### 2.4 Timbral & Spectral Profile

| Feature | DJ Vini (Zouk Remix) | FarzadZouk Crate | FarzadLamba |
| :--- | :--- | :--- | :--- |
| **Kick fundamental** | **58.6 Hz** (IQR 59-69 Hz; deep 53-65 Hz on modern remixes) | **58.6 Hz** (IQR 54-64 Hz; subbiest at 41-59 Hz) | **55.7 Hz** (IQR 53-72 Hz; punchier upper-bass) |
| **Kick sub share (32-65 Hz)** | **76%** (very sub-heavy 808/Zouk kick) | **72%** (deep warm sub) | **60%** (tighter, more 65-120 Hz punch) |
| **Kick decay (-10 dB)** | **85 ms** (65-160 ms; longer 808 tail on slow tracks) | **98 ms** (75-220 ms) | **82 ms** (60-125 ms; crisp/dry for fast steps) |
| **Mid perc (snare/rim/clap)** | Centroid **1154 Hz**, flatness **0.114** (layered clap/snare), body/snap/sizz `0.45 / 0.32 / 0.12` | Centroid **982 Hz**, flatness **0.053** (warm rim & damped snare), `0.55 / 0.23 / 0.07` | Centroid **1044 Hz**, flatness **0.066** (woody rimshot/sidestick + conga/bongo), `0.61 / 0.29 / 0.11` |
| **High perc (hat/shaker)** | **2.94 hits/beat**, crest 4.14, centroid **6433 Hz** (crisp closed hat + 16th shaker) | **2.43 hits/beat**, crest 4.11, centroid **6326 Hz** (darker, restrained hats) | **2.44 hits/beat**, crest **4.31**, centroid **6616 Hz** (brightest/snappiest hat/guira) |
| **Spectral tilt rel. Low (dB)** | lowmid `-3.0`, mid `-5.2`, pres `-13.1`, air `-15.9` (centroid **466 Hz**) | lowmid `-4.1`, mid `-6.8`, pres `-15.7`, air `-19.1` (**warmest/darkest**, centroid **358 Hz**) | lowmid **`-1.5`**, mid `-6.7`, pres `-13.9`, air **`-14.4`** (fullest low-mid bass/guitar + brightest air, centroid **442 Hz**) |

---

## Part 3: Synthesis & Extensible Dance Architecture Notes

### 3.1 Web Audio Synthesis Guidelines

1. **Kick + Sub-Bass ("BOOM"):**
   - **Zouk Remix / Social Zouk:** Sine pitch sweep `145 Hz -> 56-59 Hz` over `35 ms`, `-10 dB` decay `85-110 ms`, subtle soft-clip saturation and light beater click. Keep `32-65 Hz` dominant (~75% of low energy). Let a sine sub tail sustain ~140-180 ms on steps `0` and `8` on slower grooves.
   - **Lambada / Cabo-Lamba:** Tighter kick (`160 Hz -> 55-62 Hz`, decay `70-85 ms`) plus explicit bass/kick pickup on steps `6` and `14` (velocity ~0.60) and warm low-mid plucked bass (`140-350 Hz`, ~`-1.5 dB` below sub).
2. **Mid Percussion ("Chick" Body):**
   - **Lambada & Cabo Zouk:** Tonal woody sidestick/rimshot (triangle/sine ping `750-1100 Hz` decaying in `25 ms` + short bandpass noise burst `1200-2200 Hz`, low spectral flatness = tonal, not harsh white-noise EDM snare) on **`3, 6, 11, 14`**.
   - **DJ Vini Zouk Remix:** Layer that woody rimshot on **`3, 6, 11, 14`** plus a warm low-passed R&B clap/snare (`900-3500 Hz`, 3 micro-flammed bursts ~10 ms apart, low-passed ~4.2-4.5 kHz) on **`4` and `12`**.
3. **High Percussion ("Chick-Chick" Hat / Shaker / Guira):**
   - Bandpass/highpass metallic noise centered around **`6.3-6.6 kHz`**, rolled off above `10-12 kHz` to match the warm `-15 to -19 dB` air tilt without sounding tinny.
   - **Lambada:** Keep `4` and `12` clean so the `0, 3, 6 / 8, 11, 14` tresillo pops.
   - **DJ Vini:** Add light hat/shaker on `4, 12` and subtle 16th ghost shaker (`0.15-0.25` vel) for the ~2.94 hits/beat feel.
4. **Harmonic Pad / Keys:**
   - Warm low-pass filtered Rhodes/pad (`LPF 900-1400 Hz`), sidechain-ducked ~4-6 dB on downbeats (`0, 8`), opening up (`900 -> 2200 Hz`) during Breath breakdowns.

### 3.2 Extending to Future Partner Dances

Every style is a declarative `DanceStyleDefinition` (see `src/types/music.ts` and `src/styles/registry.ts`):
- **Bachata:** `beatsPerBar: 4`, 8-count labels `1-2-3-TAP / 5-6-7-TAP`, bongos + guira + requinto layers, patterns for `derecho` (base), `majao` (lift), and `mambo` (drop).
- **Salsa:** Clave layer (`2-3` or `3-2`), conga tumbao + cowbell (campana) + piano montuno, counts `1-2-3-(4) / 5-6-7-(8)`.
- **Kizomba / Urban Kiz:** Heavy `0, 4, 8, 12` kick + `3, 6, 11, 14` rimshot, 78-96 BPM, tarraxinha breakdown mode.
- **West Coast Swing:** `stepsPerBar: 12` (triplet grid) or heavy swing (`0.28`), 6-count/8-count phrasing markers, crisp 2 & 4 snare + walking/slap bass.
