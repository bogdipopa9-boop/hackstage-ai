# Video engine · edit algorithm

How the video engine turns thousands of crowd phone clips into a vertical festival "aftermovie" and **2–5 different reels per artist**. Everything is edited in the style of the **reference videos the festival adds to its event page**.

This is a design for the engine Razvan owns (see `spec/08-video-engine-handoff.md`). The app does not run any of it. Conventions match `spec/`: **`GUESS:`** is a default chosen without the team, **`OPEN:`** is a question that still needs an answer.

### Decisions (Razvan, 2026-12-10)

- **Everything is vertical**: 9:16 at 1080×1920, the aftermovie included.
- **The "aftermovie" is a festival recap reel.** Its length follows the footage. Each artist gets screen time according to how much good footage the crowd filmed of them (§13.4).
- **Each artist gets 2–5 organic reels, and no two look alike.** They differ in format, pace, framing, sound and captions (§10–12).
- **Captions appear only when they help**, written in the festival's own voice (§11).
- **The style comes from the festival's reference videos.** The engine learns their transitions, sound effects, shot types, zooms, layouts and text (§7), then varies that grammar instead of copying the videos.
- **Claude acts as creative director.** It decides what each reel should be and writes the captions. A deterministic optimizer then makes the cut (§12–14).

---

## 1. Inputs and outputs

### Inputs

| Input | Source | Notes |
| --- | --- | --- |
| Crowd clips | `media` rows (video ≤ 60 s, images) | Only consented media with status `uploaded` or `approved`, never `hidden`. |
| Clip metadata | File container + app | Capture time, timezone, GPS, fps, rotation, front or back camera when present. The artist the fan picked in the app (UI v2 artist picker), when present. |
| Festival data | Festival row + website | Name, dates, timezone, stages, lineup with set times and billing, Theme object (colors, fonts, logo). |
| **Reference videos** | Added by the festival when it creates its event page (§22) | 1–10 videos: last year's aftermovie, reels it posted, reels it likes. Each is tagged `aftermovie`, `reel` or `any`. |
| Music | Uploaded by the festival, or the live audio from the clips | §8. OPEN: licensing. |
| Sound-effects pack | Bundled with the engine | Whooshes, risers, impacts and similar, licensed for social media (§8.4). OPEN: which pack. |
| Job request | App | Output kind, scope (artist, night, stage), optional length, optional maximum number of reels per artist. |

### Outputs

Every output is 9:16 at 1080×1920.

| Output | Default shape |
| --- | --- |
| Aftermovie | One festival recap reel (GUESS: optionally one per day). 20–90 s, with the length set by the footage (§13.4). Covers every day and every artist with enough footage; headliners get the most time. |
| Artist reels | 2–5 per artist with enough footage (§12.1). 7–45 s each, only that artist's clips, each in a different format (§10). |
| Venue reels | Optional. Same machinery, with the scope set to a night or a stage. |
| Captions and post text | Captions burned into the video when the reel's concept uses them. Plus a suggested post text (one or two lines and hashtags) for the festival's social team. |
| Timeline file | OpenTimelineIO JSON per output, so a festival editor can open the cut in Premiere or Resolve. |
| Manifest | Per output: the concept, which clip segments were used and where, who is credited, and seconds on screen per contributor. It feeds the credits and each fan's Wrapped (§17). |

---

## 2. Principles

1. **The music is the skeleton, the references set the grammar, the crowd provides the footage.** Beats and song sections decide *when* cuts happen. The references decide *how* the edit behaves: pace, transitions, effects, sound effects, text and color. The crowd clips decide *what* is on screen.
2. **Claude decides what to make, and the optimizer decides which frames.** Claude reads the references, invents a concept for each reel and writes its captions. The cut itself comes from scores, constraints and a seeded random draw: which clip, which second, which beat, which effect. All of it can be logged, tested and reproduced.
3. **Different on purpose.** Reels of the same artist differ in format and in at least 3 more creative dimensions. They share at most 30 % of their footage (§12.3). When the footage can't support another distinct reel, the engine makes fewer.
4. **In the festival's style, not a copy of its videos.** About 80 % of the creative moves come from what the references do, and 20 % from the rest of the toolbox (GUESS; a config value). That way this year's reels don't all look like last year's.
5. **Analyze once, edit many times.** Clip analysis runs once per clip as uploads arrive. Planning takes seconds and can be re-run. Rendering is the expensive step and runs last.
6. **The crowd is a signal.** When many phones film the same seconds, that moment mattered (§6.2).
7. **Every frame is real crowd footage.** Effects transform real frames: crop, zoom, speed, color, layout. Nothing is generated, except optional frame interpolation for slow motion, which is marked in the manifest.

---

## 3. Pipeline at a glance

```
             ┌──────────── per clip, as uploads arrive ─────────────┐
 clip ──────►│ A Ingest ─► B Analyze ─► C Place on festival timeline │──┐
             └───────────────────────────────────────────────────────┘  │
 references ► D Reference scan ─► StyleProfile + move grammar ──────────┤
 music ─────► E Soundtrack analysis ────────────────────────────────────┤
                                                                         ▼
 per artist, and once for the aftermovie:
              F Creative direction (Claude: concepts, captions) ─► diversity check
                                                                         ▼
 per reel:    G Edit plan (slots + moves) ─► H Shot selection ─► I Render ─► MP4 + timeline + manifest
                                                  ▲                                     │
                                                  └──────── self-check + critic (§16) ◄─┘
```

| Stage | Runs | Cost |
| --- | --- | --- |
| A–C | Once per clip, in a queue as clips arrive | Most of the compute and most of the Claude tokens (§20). Needs a GPU for the image embeddings. |
| D | Once per reference video | Small |
| E | Once per music track (or per live-audio window) | Small |
| F | Once per artist, once for the aftermovie | One Claude call each |
| G–H | Per reel and per re-edit | Seconds |
| I | Per reel | Minutes, in parallel |

GUESS: the engine is written in Python, because the analysis libraries are Python. It renders with Remotion (§15.1).

---

## 4. Stage A · Ingest

For each clip:

1. **Probe** with `ffprobe`: duration, fps (detect variable frame rate), rotation, resolution, codec, audio presence and metadata tags.
2. **Capture time**, best source first. Store `recorded_at`, `recorded_at_source` and a confidence:
   - recorded in the app's camera: the app knows the time (new field, §22), confidence high;
   - iPhone `.mov`: `com.apple.quicktime.creationdate` (local time with offset), high;
   - Android `.mp4`: `creation_time` (UTC), medium. Some phones write garbage or the 1904 epoch; reject those;
   - images: EXIF `DateTimeOriginal` + offset, medium;
   - fallback: upload time minus duration, low.
   Stage C corrects wrong clocks with audio sync.
3. **Location**: `com.apple.quicktime.location.ISO6709` or the `©xyz` atom. Browsers often strip it from gallery uploads, so treat it as optional.
4. **Transcode** two versions:
   - an **analysis proxy**: 360p, 15 fps, mono 22.05 kHz audio;
   - a **mezzanine** for rendering: original orientation, constant frame rate (keep 50/60 fps when present, for slow motion), H.264 with a keyframe every second for fast seeking.
5. **Drop** unreadable files, clips under 1.5 s, and duplicates. A perceptual hash of sampled frames plus the audio fingerprint finds duplicates. That catches the same clip uploaded twice or re-shared by a friend. Keep the copy from the earliest uploader.

---

## 5. Stage B · Clip analysis

Sample the proxy at 2 frames per second and analyze audio in 0.5 s windows.

### 5.1 Signals

| Signal | Method | Used for |
| --- | --- | --- |
| Sharpness | Variance of the Laplacian, normalized by resolution | Quality |
| Exposure | Mean luma; % of pixels clipped below 5 or above 250 | Quality, color matching |
| Shake | Global motion between frames (phase correlation or optical flow); jitter = motion minus its smoothed version | Quality, whether to stabilize |
| Phone zoom and pan | Global motion model per frame pair (scale, rotation, translation) | Never adding a digital zoom on top of a phone zoom; whip direction |
| Subject motion | Optical-flow magnitude after removing global motion | Energy matching |
| Visual onsets | Peaks in subject motion and in sudden brightness (pyro, strobes, confetti) | Placing action on the beat (§14.6) |
| Shot type | Image embedding (CLIP or SigLIP) per frame, scored against text prompts (taxonomy below) | Shot mix |
| Aesthetics | Aesthetic predictor on the same embedding | Ranking |
| Faces | Face **detection** only: count and size of the largest face | Framing, quality, privacy (§19) |
| Obstruction | Prompt scores such as "view blocked by heads or phones", plus a large dark area in the lower third | Quality |
| Orientation and resolution | ffprobe, after rotation | Framing (§15.2), punch-in limits (§13.3) |
| Frame rate | ffprobe | Slow motion, speed ramps |
| Longest clean take | Longest stretch with quality above the threshold and no big content change | One-take POV format (§10) |
| Audio loudness | RMS and loudness per window | Energy |
| Audio events | Sound classifier (YAMNet or PANNs): music, cheering, applause, singing, speech, wind | Highlights, Singalong format, whether the clip's own audio can be used |
| Audio quality | Clipping ratio, low-frequency (wind) energy ratio, bandwidth | Picking the master audio in live mode (§8.1) |
| Beats | Beat tracker on the clip's own audio, when music is present | Sync check, live mode |

**Shot-type taxonomy** (each type gets 3–5 text prompts, averaged): `wide_crowd`, `stage_wide`, `artist_close`, `lights_lasers`, `pyro_fireworks`, `confetti`, `hands_up`, `jumping_crowd`, `friends_faces`, `selfie`, `sunset_daylight`, `sunrise`, `high_or_aerial`, `venue_details` (art, signs, ferris wheel), `arrival_camping`, `night_sky`, `unusable` (pocket, floor, black).

### 5.2 Moments

Cut each clip into **moments**: 1–8 s stretches where the content stays similar and quality stays acceptable. Content stays similar while the cosine distance between consecutive embeddings is below a threshold. Moments are the unit the editor picks from. Each moment stores:

- shot-type probabilities (mean over its frames);
- `Q` quality, `E` energy, `S` spectacle, `A` aesthetics and `H` hook (below), all scaled to 0–1;
- Claude's tags (§5.4);
- visual onset times;
- start and end on the festival timeline (after Stage C).

### 5.3 Scores

- **Hard reject** a moment if any of these holds: sharpness below the threshold, mean luma < 15, shake above the threshold, `unusable` > 0.5, or obstruction > 0.6.
- **`Q` quality** = weighted mean of normalized sharpness, exposure, steadiness and resolution.
- **`E` energy** = 0.5 · subject motion + 0.3 · audio loudness + 0.2 · cheering probability. Each part is normalized against all moments of the same festival day.
- **`S` spectacle** = max over `pyro_fireworks`, `confetti`, `lights_lasers`, `hands_up`, `jumping_crowd`.
- **`A` aesthetics** = the predictor's score.
- **`H` hook** = Claude's hook rating (§5.4), or `S` when there is no rating.

GUESS: tune the thresholds by looking at 100 real clips per festival. Start with the values in the reference implementation and log every reject with its reason.

### 5.4 Vision labels with Claude

The embedding labels are cheap but miss things. Each clip that passes the hard rejects and the duplicate check gets one Claude request.

- **Input:** one contact sheet of 3×3 frames: the start, middle and end of the clip's top 3 moments. Each frame is 288×512 px and numbered, about 1,700 image tokens in total (§20). Plus the festival, the stage or artist if known, and the clip's measured signals as text.
- **Output:** structured JSON through `output_config.format` with a JSON schema. Per moment:
  - `caption`: one line describing it;
  - `shot_type` (taxonomy above);
  - `tags`: `drop`, `pyro`, `confetti`, `singalong`, `crowd_surf`, `sunrise`, `friends`, `hands_up`, `artist_visible`, `screen_visuals` and so on;
  - `energy` (1–5);
  - `hook` (1–5): would this stop someone scrolling in the first second?
  - `usable` (bool) and `reject_reason`;
  - `moderation` flags: nudity, violence, injury, drug use, minor in close-up, private moment.
- **Model:** `claude-opus-5-5` with effort `low`. Labeling is a simple task, and effort is the cost lever on this model; thinking cannot be switched off on Opus 5.5. Keep the model name in config (`ENGINE_VISION_MODEL`).
- **Cost:** during the festival, send the requests through the **Message Batches API**, which is asynchronous and half price. Call the model directly only when a render is waiting on fresh clips. The numbers are in §20.
- **Safety:** check `stop_reason` before parsing. On `refusal`, mark the moment `unusable` and move on. Enable the server-side `fallbacks` parameter.
- **What the labels change:**
  - a moment with `usable: false` or any moderation flag is excluded;
  - the model's `shot_type` replaces the embedding label when they disagree;
  - tags decide which formats an artist's footage can support (§10, §12.1);
  - `hook` picks the opening moment (§13.2);
  - the caption is shown to the festival when it swaps shots (§18).

---

## 6. Stage C · Place every clip on the festival timeline

### 6.1 Festival day

Nights cross midnight, so a clip belongs to festival day `date(local_time − 6 h)`. A clip filmed at 02:30 on Saturday is part of Friday night.

### 6.2 Audio sync and crowd density

Clips of the same set share the same sound from the PA. That makes them alignable to the frame, even when phone clocks are wrong.

1. Fingerprint each clip's audio (landmark hashing as in audfprint or Shazam, or chromaprint with offsets).
2. Match each clip against clips within ±30 min of its claimed time on the same day. Each match gives an offset and a confidence.
3. Build a graph (clips are nodes, matches are edges) and solve the global offsets by weighted least squares. Anchor each connected group on its clip with the highest-confidence timestamp, preferably one recorded in the app. Refine each offset by cross-correlating onset envelopes for sub-frame precision.
4. A clip whose metadata time disagrees with its group by more than 2 minutes gets the group's time. Its clock was wrong.

This gives two things for free:

- **Multi-angle moments:** the same seconds seen from several phones. The Crowd multicam, Wall of phones and Stacked angles formats need them (§10).
- **Crowd density `D(t)`**: the number of distinct contributors filming at time `t`, per stage. Peaks of `D(t)` are the crowd's own highlights: the drop, the hit song, the fireworks. They feed the story windows (§12.1), the hook and hero slots (§13.2), and the Wrapped "peak moment" ("you and 312 others filmed the same 30 seconds").

### 6.3 Artist, stage and night

For each clip, list the sets on any stage that overlap its time (±2 min). Then combine the evidence:

| Evidence | Weight (GUESS) |
| --- | --- |
| The artist the fan picked in the app | Strong |
| Stage from a per-stage QR code or a GPS stage polygon | Strong |
| Majority label of its audio-sync group | Strong |
| Visual similarity to each stage's prototype: the mean embedding of clips already confidently attributed to that stage (stages look different) | Medium |
| Only one set playing at that time | Medium |

Assign the artist when the combined confidence is ≥ 0.7. Otherwise mark the clip `unattributed`: it can still go in the aftermovie and venue reels, but never in an artist reel. Labels spread through sync groups, so re-run attribution when new clips join a group.

---

## 7. Stage D · Reference scan

The festival adds videos it likes when it creates its event page. The engine measures how they are edited and turns that into two things:

- a **StyleProfile**: numbers such as pace, shot mix, color and text style;
- a **move grammar**: which effects the festival uses, where, and in what order (§7.3).

It copies the *editing*, never the reference's footage or music.

### 7.1 Preparation

1. Run Stages A–B on each reference.
2. Split its sound into stems with Demucs: drums, bass, vocals and "other". The music analysis (§8.2) runs on drums and bass. The sound-effect search runs on "other", where whooshes and impacts end up.
3. Find shot boundaries with TransNetV2, which also catches gradual transitions, and check them against PySceneDetect.

### 7.2 What is measured

| What | How | Example finding |
| --- | --- | --- |
| Shots and shot types | Shot boundaries (§7.1), shot type per shot (§5.1), checked by Claude (§7.4) | "Drops: 40 % jumping crowd, 30 % lasers" |
| Transitions | Classify each boundary by what the frames around it do. Hard cut. Flash: luma spike, white or colored. Dip to black. Dissolve: gradual blend. Zoom-through: scale jump with radial blur. Whip: directional motion blur. Glitch: color channels pulled apart, sliced blocks. Mask wipe: a moving edge or shape. Light leak: warm overlay. Match cut: similar shape or motion direction across the cut, from embeddings and flow. | "Drops: 70 % hard cut, 20 % flash, 10 % zoom-through" |
| Camera moves inside a shot | Global motion model per frame pair. Punch-in: a scale step on a beat. Slow push or pull: steady scale change. Zoom pulse: a scale bump that decays within one beat. Added shake: high-frequency jitter on a beat. Tilt: rotation. | "A zoom pulse on every kick in the build" |
| Speed | Frame-duplication and flow-smoothness tests. Ramp: speed changing inside a shot. Freeze: identical frames. Reverse and stutter are confirmed by Claude. | "Slow motion into every drop" |
| Layout | Straight edges and repeated panels: full frame, 2 or 3 stacked panels, grid, mirror | "A 3-panel stack on the last chorus" |
| Color and texture | Per shot: mean and spread of L, a, b in Lab color space, saturation, contrast, black point. Grain (fine noise in flat areas), vignette, glow, black-and-white sections, letterbox bars. | "Warm, high contrast, light grain" |
| Text | OCR per frame (PaddleOCR) gives text boxes. Record the content, position, height (font size), letter case, how it appears (cut in, pop, typewriter, one word at a time), when it appears relative to beats, and how long it stays. | "One uppercase word per drop, center, on the downbeat" |
| Sound effects | Onsets in the "other" stem that the music's beat grid doesn't explain. Tag each with an audio-text model (CLAP) against a list: whoosh, riser, impact or boom, sub drop, reverse cymbal, glitch, camera shutter, record scratch, tape stop, crowd roar. Measure each one's offset from the nearest cut. | "A whoosh 80 ms before 60 % of transitions; an impact on every drop" |
| Music and cuts | Beats, downbeats and sections (§8.2). Share of cuts on beats and on downbeats. Whether the music goes silent just before the drop. Whether real crowd sound comes in. | "90 % of cuts on beats; 0.4 s of silence before each drop" |
| Pace | Shot lengths in seconds and in beats per section: median, p25, p75 and histogram over {½, 1, 2, 4, 8, 16} beats. Whether shots get shorter through each build (fit a slope). | "Builds accelerate from 4 beats to 1" |
| Hook and ending | What happens in the first 1.5 s: text, the biggest moment first, a countdown, straight into action. How it ends: end card, loop back to the first frame, or hard stop. | "Opens on the biggest pyro shot with a two-word title" |
| Arc | Order of content over time, for example arrival → daytime → first night → headliners → sunrise | "Chronological" |

### 7.3 Move grammar

Every cut in a reference becomes an event: `(section, shot length in beats, transition, sound effect, camera move, speed, layout, text)`. From these events the engine counts:

- **frequencies per section type**: for example P(flash | drop) = 0.2 and P(zoom pulse | build) = 0.5;
- **sequences**: a first-order Markov chain over moves, so a pattern like "flash, two hard cuts, punch-in" survives;
- **pairings**: which sound effect goes with which transition, and how far before or after the cut it starts.

Moves the references never use keep a small probability, through add-one smoothing over the whole toolbox (§9) and the 80/20 split in §2. At edit time, each reel draws its moves from the grammar with its own random seed (§13.3). The same grammar with different seeds gives different reels in the same style. A `temperature` setting moves the draw toward the references (low) or toward the rest of the toolbox (high).

### 7.4 Style brief with Claude

The numbers miss the story and the taste. Claude can't watch video or hear audio, so it gets:

- **contact sheets**: one frame per shot, plus three frames (before, during and after) around every transition that isn't a hard cut. Each sheet holds 12 frames with timecodes burned in;
- **the measured timeline** as JSON: shots, transitions, moves, sound effects, OCR text, sections and beats.

It returns a structured **style brief**:

- the arc and the hook, in a few sentences;
- per section, the intent: "the drop shows main-stage pyro and jumping crowds, one shot per beat, a white flash and a boom on the downbeat";
- **signature moves**: the 3–6 things that make this festival's edits recognizable;
- **caption voice**: language, tone, letter case, emoji or not, with examples of the festival's own on-screen text;
- what to do and what to avoid;
- which formats (§10) the references resemble.

Model: `claude-opus-5-5`, effort `high`, structured output. It costs about $0.23 per minute of reference (§20).

### 7.5 StyleProfile (example)

```json
{
  "profile_version": 2,
  "for": "reel",
  "duration_s": 24,
  "music": { "bpm_range": [120, 130], "silence_before_drop_s": 0.4, "crowd_sound_at_drops": true },
  "hook": { "type": "peak_first", "text": true, "first_cut_s": 0.6 },
  "sections": [
    { "type": "build", "share": 0.35, "shot_beats": { "2": 0.5, "4": 0.5 }, "accelerate": true,
      "shot_mix": { "wide_crowd": 0.4, "artist_close": 0.3, "hands_up": 0.3 },
      "transitions": { "cut": 0.8, "zoom_through": 0.2 },
      "camera": { "zoom_pulse": 0.5, "slow_push": 0.3 },
      "speed": { "ramp_into_drop": true }, "energy_target": 0.6 },
    { "type": "drop", "share": 0.5, "shot_beats": { "0.5": 0.3, "1": 0.5, "2": 0.2 },
      "shot_mix": { "pyro_fireworks": 0.25, "jumping_crowd": 0.3, "lights_lasers": 0.25, "artist_close": 0.2 },
      "transitions": { "cut": 0.7, "flash": 0.2, "glitch": 0.1 },
      "camera": { "punch_in": 0.4, "impact_shake": 0.3 },
      "energy_target": 0.95 }
  ],
  "layouts": { "full": 0.85, "stack_3": 0.15 },
  "sfx": [
    { "type": "whoosh", "with": "zoom_through", "rate": 0.6, "lead_ms": 80 },
    { "type": "impact", "with": "drop_downbeat", "rate": 1.0 },
    { "type": "riser", "with": "build_last_4_bars", "rate": 0.5 }
  ],
  "captions": { "style": "hype_word", "case": "upper", "words_max": 2, "position": "center",
                "on_beat": true, "language": "en", "emoji": false },
  "cut_on_beat": 0.9,
  "cut_on_downbeat": 0.45,
  "grade": { "lab_mean": [42, 6, -9], "lab_std": [24, 14, 18], "saturation": 1.15, "contrast": 1.1,
             "black_point": 0.03, "grain": 0.2, "vignette": 0.15 },
  "end": { "type": "end_card", "seconds": 2.5 },
  "arc": "chronological",
  "signature_moves": ["white flash + boom on every drop", "one uppercase word per drop", "3-panel stack on the last chorus"],
  "brief": { "summary": "…", "do": ["…"], "avoid": ["…"], "caption_voice": "…" },
  "grammar": "grammar/<festival>/reel.json"
}
```

### 7.6 Several references, or none

- **Several:** per output kind, merge the numbers (median for distributions, weighted by how many shots each reference has) and pool the grammar counts. One more Claude call merges the briefs.
- **None:** use built-in profiles, measured once from public festival reels the team likes.
- **Too few cuts:** a reference with under 15 shots contributes color, text, sound effects and arc, but not pace.

---

## 8. Stage E · Soundtrack and sound effects

### 8.1 Modes

| Mode | Used for | Audio |
| --- | --- | --- |
| `live` | Most artist reels | The artist's real live sound, rebuilt from the synced crowd clips (below). |
| `clip` | One-take POV and other organic reels | That one phone's own sound, with light wind reduction and a limiter. It sounds like a fan posted it. |
| `track` | Aftermovie, venue reels | A track the festival uploads and has the rights to. When there are several, pick the one whose tempo and energy curve best match the reference. |

**Live mode**, step by step:

1. The window comes from the reel's concept (§12.2): one of the artist's story windows, usually a peak of `D(t) × audio energy`.
2. Snap the window to musical phrases: the concept's length, starting and ending on a downbeat at a 4- or 8-bar boundary.
3. Build the master audio from the synced clips. For each phrase, use the clip with the best audio quality (§5.1). Switch sources only at bar lines, with a 150 ms crossfade.

The video then shows the real moment, in sync with its own sound (§14.7).

### 8.2 Music analysis

On the chosen audio:

- beats and downbeats (madmom or Beat This!), tempo, bars;
- sections and their boundaries (all-in-one music structure model, or a novelty curve over chroma and loudness), labeled `intro`, `build`, `drop`, `break` or `outro` from their energy and position;
- an energy curve;
- **drops**: the biggest rise in low-frequency energy right after a build, snapped to a downbeat.

### 8.3 Fitting the length

The target length is the concept's length (§12.2), or for the aftermovie the footage-based length (§13.4). To shorten a track, keep the intro and the main drop and cut out whole sections between them. Only cut at bar lines where the chroma before and after matches, and fade out over the last bar. Never cut inside a bar.

### 8.4 Sound effects

- Effects come from the bundled pack, tagged by type: whoosh, riser, impact, sub drop, reverse cymbal, glitch, shutter, tape stop.
- **Placement** follows the grammar's pairings and offsets, learned from the references (§7.3). Without references, these defaults apply:
  - a whoosh starts 80 ms before a whip or zoom-through;
  - an impact lands on a drop's first downbeat;
  - a riser plays over the last 4 bars of a build, time-stretched to end on the downbeat;
  - a tape stop leads into a freeze frame.
- **Mix**: 8–12 dB under the music. Duck the music 3 dB for 150 ms under an impact. At most one effect per beat.
- **Polish**: organic reels use few effects or none. Branded reels use what the references use.
- **Live and clip modes**: effects sit on top of real audio, so keep them sparse: impacts and risers only.

---

## 9. Creative toolbox

These are all the moves the engine can make. Each one has parameters, a list of formats it fits, and what it needs from the footage. The references set how often each one is used (§7.3).

| Family | Move | What it looks like | Needs |
| --- | --- | --- | --- |
| Cut | Hard cut on the beat | The default | — |
| Cut | Cut on action | A jump or a burst lands exactly on the cut (§14.6) | Visual onsets |
| Cut | Jump cut | Same clip, skipping ahead. Feels raw and native. | One long take |
| Cut | Match cut | Similar shape, color or motion direction across the cut: hands up to hands up, a laser moving left to a laser moving left | Embeddings and motion direction |
| Cut | J-cut | The next shot's sound starts a beat before its picture | Live audio |
| Transition | Flash | 2–4 frames of white or of the festival color | — |
| Transition | Dip to black | Into a breakdown or a silence | — |
| Transition | Zoom-through | The outgoing shot scales up with radial blur; the next one settles from 130 % to 100 % | — |
| Transition | Whip | Directional blur and a slide in the direction the camera was already moving | A pan in the outgoing shot helps |
| Transition | Glitch | Color channels pulled apart and sliced offsets, for 3–6 frames | — |
| Transition | Mask wipe | The festival logo or a shape grows to reveal the next shot | Logo as vector or with transparency |
| Transition | Light leak | Warm overlay across the cut | — |
| Camera | Punch-in | Jump to 115–135 % of the same shot on a beat: a second angle from one clip | Enough resolution (§13.3) |
| Camera | Slow push or pull | 100 → 110 % (or back) over the shot | — |
| Camera | Zoom pulse | 100 → 106 → 100 % on each kick drum | Beats |
| Camera | Impact shake | Small random offsets for 2–4 frames on an impact | — |
| Camera | Reframe | A crop that follows the stage lights or the people in frame, smoothed | §15.2 |
| Camera | Tilt | 3–8° rotation, used in builds | — |
| Camera | Mirror | Kaleidoscope of the frame and its flip | Lights only, never people |
| Time | Slow motion | 0.5× speed | 50/60 fps source, or interpolation |
| Time | Speed ramp | 1× → 0.4× → 1×, landing on the drop | 50/60 fps preferred |
| Time | Freeze frame | Hold the peak frame for 1–2 beats, often with text | — |
| Time | Stutter | Repeat a quarter- or eighth-beat chunk 2–4 times before a drop | — |
| Time | Reverse | Confetti falling up, lasers sweeping back | Never people walking |
| Time | Time-lapse | 4–8× speed for arrival, the crowd filling up, the sunrise | Long take |
| Layout | Stack 2 | Two panels of 1080×960, top and bottom: two angles of the same second, or call and response | 2 synced angles |
| Layout | Stack 3 | Three horizontal clips of 1080×608 each, so horizontal footage plays at full quality | 3 horizontal clips |
| Layout | Wall of phones | A grid of 4, 6 or 9 cells of the same second, filling one per beat. One cell grows to full screen on the drop. | 4+ synced angles |
| Layout | Split reveal | A line slides across to reveal a second clip under the first | — |
| Layout | Overlay | Lasers or pyro blended over a crowd shot (screen blend) | A dark `lights_lasers` shot |
| Look | Festival grade | The reference's color (§15.1) | — |
| Look | Black and white to color | A monochrome build, color on the drop | — |
| Look | Texture | Grain, vignette, glow on lights, color fringing on impacts | — |
| Look | Letterbox | Thin black bars for a "cinematic" section | — |
| Text | Captions and titles | §11 | — |

Rules for all moves:

- A transition effect replaces at most every second cut in branded reels and every fourth in organic ones (GUESS). The other cuts are hard cuts.
- Never add a digital zoom on a shot where the phone itself is zooming (§5.1).
- Mirror, reverse and overlay are for lights, pyro and confetti, never people.

---

## 10. Formats

A format is a recipe for one kind of reel. It sets:

- a slot pattern (§13.1);
- the moves it leans on;
- its caption style;
- its polish;
- what it needs from the footage.

Formats are data (JSON files), so the team can add one without changing code.

**Polish** is part of every format:

- *organic* reels look like a fan posted them: natural color, the phone's own sound, app-style captions, few effects, and no logo except a small end card;
- *branded* reels look like the festival's own edits: its grade, fonts, sound effects and signature moves.

| Format | What it is | Length | Polish | Sound | Leans on | Captions | Needs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Drop montage | The build and drop of the set's biggest moment, cut faster and faster, exploding on the drop | 12–25 s | Branded | Live | Speed ramp, zoom pulse, flash, impact | Hype word, or none | A drop window with ≥ 6 usable moments from ≥ 3 phones |
| One-take POV | The single best continuous shot of the peak, barely touched: 1–2 punch-ins on downbeats | 7–15 s | Organic | Clip | Punch-in, jump cut | POV line | One take ≥ 7 s with high quality and energy |
| Crowd multicam | The same 15–30 s from many phones, the angle changing on beats | 15–30 s | Either | Live | Match cut, J-cut | Crowd stat | ≥ 3 synced angles over 15 s |
| Wall of phones | A grid of phones filming the same second fills in on beats, then one takes over the screen on the drop | 8–15 s | Branded | Live | Grid, flash | Crowd stat | ≥ 4 synced angles |
| Singalong | The crowd singing the chorus: long shots, warm color, crowd voices up | 10–20 s | Organic | Live, crowd-heavy | Slow push, slow motion | A line about the crowd. The words of the chant only with rights (§23). | `singalong` moments from ≥ 2 phones |
| Lights only | Lasers, LEDs and pyro with no people: abstract, cut on half beats | 8–20 s | Branded | Live | Mirror, glitch, reverse, stutter | None | ≥ 8 `lights_lasers` or `pyro_fireworks` moments |
| Set in 30 seconds | The whole set in order, one shot per bar, with a time stamp on each shot | 20–40 s | Either | Live peak or track | Hard cuts, time-lapse | Time and place stamp | Footage over ≥ 50 % of the set |
| Countdown | Freeze frames and "3 · 2 · 1" over the riser, then fast cuts on the drop | 10–20 s | Branded | Live | Freeze, stutter, tape stop, flash | Countdown, hype word | A clean build and drop |
| Stacked angles | 2 or 3 panels for the whole reel, the panels switching on beats | 10–20 s | Branded | Live | Stack 2 or 3, match cut | Optional | 2 synced angles, or 3 horizontal clips |
| Day to night | For the aftermovie and venue reels: daylight into night through a flash, then the night's peaks | 20–60 s | Branded | Track | Match cut, light leak, time-lapse | Title | Daylight and night footage |

The aftermovie has its own pattern (§13.4) and borrows moves from all branded formats.

---

## 11. Captions

Two kinds of text come with each reel. **On-screen captions** are burned into the video. **Post text** is the description the social team posts with it.

### 11.1 On-screen styles

| Style | Example | Look |
| --- | --- | --- |
| None | — | Many reels are better without text |
| Hype word | `DROP.` · `NIGHT 3.` | 1–2 words in the festival font, big, on a downbeat |
| POV | `POV: front row when the bass hits` | App style: white sans-serif with a black outline, upper third |
| Crowd stat | `filmed by {co_filmers} of you` · `{phones} phones, 1 drop` | Small and steady, lower third |
| Time and place | `MAINSTAGE · {time}` | A small monospace stamp in a corner, changing with each shot |
| Countdown | `3` `2` `1` | One per beat, center |
| Kinetic line | `this · is · {festival}` | One word per beat, festival font |
| Question | `were you there? find yourself in the app` | Last 2 s only, used sparingly |

### 11.2 Rules

- **Claude writes the words** inside the concept (§12.2), in the festival's caption voice from the references: language, letter case, tone, emoji or not. GUESS: the language is the one the references' own text uses (Romanian, English or both).
- **Facts come from data, not from the model.** Claude writes placeholders such as `{co_filmers}`, `{artist}`, `{stage}`, `{time}` and `{festival}`, and the engine fills them from Stage C. Claude never invents a number.
- **Short and readable**: at most 6 words on screen at once and at least 1 s per 3 words. Capital letters at least 56 px tall on 1080×1920.
- **Safe zone**: platform buttons and descriptions cover parts of the screen. GUESS: keep text inside x 90–880 px and y 260–1340 px, and check this against the current Instagram and TikTok overlays.
- **Never**: a fan's name or handle (credits go on the end card and in the app), song lyrics without rights, or anything about a person seen in the shot.
- **Post text**: 1–2 sentences and 3–6 hashtags (festival, artist, year) in the festival's voice. The social team edits it before posting. Nothing is posted automatically.

---

## 12. Stage F · Creative direction

### 12.1 How many reels per artist

The number of reels follows the footage. First, find the artist's **story windows**: stretches of 15–45 s inside the set with a peak in crowd density `D(t)` or in energy, and at least 6 usable moments. Two windows count as different when they don't overlap and fall in different songs (section analysis, §8.2).

| Usable footage of the artist | Reels |
| --- | --- |
| Under 6 usable moments | 0. The artist can still appear in the aftermovie. |
| 6–19 moments, or 1 story window | 2 if the footage meets the needs of two formats (often One-take POV plus one more), else 1 |
| 20–59 moments and ≥ 2 windows | 3 |
| 60+ moments and ≥ 3 windows | 4–5 |

GUESS: these thresholds. The number is then capped by how many formats the footage can support, and by the festival's maximum per artist.

### 12.2 The creative director (Claude)

One call per artist, plus one for the aftermovie.

**Input**

- The artist dossier:
  - stage and set time;
  - numbers: clips, phones, usable seconds;
  - the story windows with their moments: labels, tags, energy, hook rating, `D(t)`, orientation, fps;
  - one or two contact sheets of the top 24 moments, numbered so Claude can refer to them.
- The StyleProfile, the brief, the signature moves and the caption voice (§7.4).
- The format library (§10) and the toolbox (§9) as JSON. They are the same for every call, so they sit at the start of the prompt and are cached.
- Fingerprints of the reels already planned for this festival, so ideas don't repeat across artists.
- How many reels to make (§12.1).

**Output**: one concept per reel, as structured output through `output_config.format`.

```json
{
  "format": "drop_montage",
  "idea": "The second drop, the one with the confetti cannons",
  "window": "w2",
  "length_s": 18,
  "polish": "branded",
  "hook": { "type": "peak_first", "moment": 14, "note": "0.5 s of the confetti burst, then back to the build" },
  "moves": { "lean_on": ["speed_ramp", "flash", "zoom_pulse"], "avoid": ["glitch"] },
  "shot_bias": { "confetti": 0.4, "jumping_crowd": 0.4, "artist_close": 0.2 },
  "color": "festival_grade",
  "captions": [ { "style": "hype_word", "text": "CONFETTI.", "at": "drop_downbeat" } ],
  "post_text": "{artist} on the {stage} and a sky full of paper. #{festival_tag} #{artist_tag}",
  "different_because": "The only reel on the second drop; branded and fast, where the POV reel is slow and raw"
}
```

- **Model:** `claude-opus-5-5`, effort `high`. This is where extra tokens buy the most quality, and it is cheap overall (§20). Check `stop_reason` and enable `fallbacks`.
- **The prompt asks for** reels that a festival's social media editor would be proud to post. They vary in format, hook, pace, polish, captions and footage, use the festival's voice, and use only moments from the dossier.

**Example: one artist, four reels**

| | Reel 1 | Reel 2 | Reel 3 | Reel 4 |
| --- | --- | --- | --- | --- |
| Format | Drop montage | One-take POV | Wall of phones | Lights only |
| Footage | Second drop | First chorus, front left | Second drop, 9 phones | Lasers across the set |
| Length | 18 s | 11 s | 13 s | 12 s |
| Polish | Branded | Organic | Branded | Branded |
| Sound | Live master + impact | One phone's own sound | Live master | Live master |
| Hook | Confetti burst first | Straight into the action | An empty grid filling up | Black, then one laser |
| Moves | Speed ramp, flash, zoom pulse | 2 punch-ins, 1 jump cut | Grid, flash, one cell takes over | Mirror, stutter, reverse |
| Color | Festival grade | Natural | Festival grade | Black and white to color |
| Caption | `CONFETTI.` | `POV: front row when the bass hits` | `filmed by {co_filmers} of you` | None |

### 12.3 Diversity check

Each concept gets a fingerprint over 10 dimensions:

- format;
- footage window;
- length bucket: under 12 s, 12–25 s, over 25 s;
- pace: median shot length in beats;
- polish;
- sound source;
- caption style;
- hook type;
- layout;
- color treatment.

The rules:

- No two reels of one artist share a format.
- Any two reels of one artist differ in at least 4 dimensions (GUESS).
- Two reels of one artist share at most 30 % of their footage seconds, and never the same opening shot.
- Across the festival, no format makes up more than a third of all reels (GUESS).

A concept that fails goes back to Claude once, with the reason. If it fails again, it is dropped: fewer reels, but better ones.

Each concept that passes gets a fixed random **seed**. The seed decides the move draws (§13.3): rendering again gives the same reel, and "re-roll" (§18) gives a new one.

---

## 13. Stage G · Edit plan

### 13.1 Slots on the beat grid

The plan is a list of **slots**: empty shots, each with a start, a length and requirements. The format sets the slot pattern:

| Pattern | Formats | How the slots are made |
| --- | --- | --- |
| Accelerating | Drop montage, Countdown, aftermovie sections | Walk through each music section. Draw shot lengths (in beats) from the profile's histogram for that section type until the section is full; the last slot takes the remainder, with a minimum of 1 beat. In sections marked `accelerate`, sort the lengths from long to short. Every cut lands on a beat. Half-beat cuts only where the profile has them. |
| One long take | One-take POV, Singalong | One slot covering the window's best take. 1–2 punch-ins on downbeats act as "virtual cuts", plus an optional jump cut. |
| Real time | Crowd multicam | Slots locked to the set's clock (§14.7). |
| Layout | Wall of phones, Stacked angles | Each slot has cells. Cells fill on beats. |
| One per bar | Set in 30 seconds | One slot per bar, each mapped to the matching point in the set, in order. |

**Requirements per slot:**

- wanted shot types: the section's shot mix, shifted by the concept's `shot_bias`;
- target energy: the music energy at that point, scaled by the section's `energy_target`;
- slow motion allowed or not;
- orientation (§15.2);
- scope: the concept's story window, or the aftermovie segment's artist (§13.4).

### 13.2 The hook and other special slots

The first second decides whether people keep watching. Every plan starts with a **hook** slot of 1–4 beats, according to the concept's hook type:

- **peak first**: a 0.5–1 s flash-forward of the biggest moment, then back to the start;
- **text first**: the caption over a strong wide shot;
- **straight in**: start in the middle of the action with no intro (organic reels);
- **countdown** or **empty grid**: for those formats.

The hook moment is pinned: the moment in the window with the highest `H × S`, unless the concept names one.

The other special slots:

- `hero`: the first downbeat of each drop, kept for peaks of `D(t)` with high spectacle;
- `closer`: the last shot before the end card: a wide shot, sunrise, fireworks or friends;
- `end_card`: credits (§15.4). Branded reels get the festival card for 2–3 s. Organic reels get a 1 s minimal card: a small logo and "filmed by {n} fans" (GUESS, §23).

### 13.3 Moves

For each cut and each slot, draw the moves from the move grammar (§7.3) for that section type, using the reel's seed:

1. Start from the grammar's probabilities.
2. Double the weight of the concept's `lean_on` moves. Set the weight to zero for `avoid` moves and for moves the format doesn't allow.
3. Apply the budgets from §9: transition effects per cut, and at most one sound effect per beat.
4. Check each move's needs:
   - slow motion needs 50/60 fps, or interpolation;
   - a wall needs synced angles;
   - a punch-in may enlarge a 1080 px-wide source by at most 125 %, and a 4K source by at most 150 % (GUESS).
5. Attach sound effects through the grammar's pairings (§8.4), and captions at the times the concept asks for.

### 13.4 Aftermovie length from the footage

The aftermovie gives each artist screen time according to how much good footage exists:

1. **Eligible artists**: at least 4 usable moments from at least 2 phones.
2. **Weight**: `w_a = billing_a × √(usable_seconds_a)`. The square root keeps a headliner with 10× more footage at about 3× the time. Billing comes from the lineup: headliner 1.0, middle 0.6, opening 0.4 (GUESS).
3. **Beats per artist**: `n_a = clamp(round(16 × w_a / max w), 2, 16)`. The strongest headliner gets 16 beats, about 8 s at 125 BPM. Nobody gets less than 2 beats, which is one shot.
4. **Ambience**: arrival, venue, daylight, sunrise and crowd shots not tied to an artist add 25 % on top (GUESS), when that footage exists.
5. **Total** = hook and title (4 beats) + Σ n_a + ambience + end card. Round it up to the end of the track's next 8-bar phrase (§8.3) and keep it within 20–90 s (GUESS). The festival can set a fixed length instead.
6. **Too long**: scale every `n_a` down. Artists who fall under 2 beats leave the aftermovie first; they keep their own reels.
7. **Order**: chronological by day and set time (GUESS). Headliners land on drops, smaller artists in builds.

Example at 125 BPM (one beat = 0.48 s), a small festival with 5 artists:

| Artist | Billing | Usable footage | w | Beats |
| --- | --- | --- | --- | --- |
| A | 1.0 | 400 s | 20.0 | 16 |
| B | 1.0 | 150 s | 12.2 | 10 |
| C | 0.6 | 120 s | 6.6 | 5 |
| D | 0.6 | 40 s | 3.8 | 3 |
| E | 0.4 | 15 s | 1.5 | 2 |

36 artist beats + 9 ambience + 4 hook and title + 6 end card = 55 beats. The next 8-bar phrase ends at 64 beats, so the aftermovie runs about 31 s. The 9 extra beats go to ambience and artist A.

---

## 14. Stage H · Shot selection

### 14.1 Candidates

For each slot of length `L`, the candidates are the moments that:

- pass the slot's scope (the concept's story window, or the aftermovie segment);
- are not hard-rejected;
- are at least `L` long, or `L / 2` when the clip is 50/60 fps and slow motion is allowed.

Keep the 50 best by unary score.

### 14.2 Unary score (how well a moment fits a slot)

```
U(m, k) = 0.22·Q(m)
        + 0.18·match(types(m), wanted_types(k))     # dot product of the two distributions
        + 0.14·(1 − |E(m) − E*(k)|)
        + 0.14·S(m)·spectacle_need(k)               # high in hero and drop slots
        + 0.10·D̂(m)                                 # crowd density, normalized
        + 0.08·A(m)
        + 0.08·H(m)·hook_need(k)                    # high in the hook slot
        + 0.06·tag_fit(m, k)                        # the concept's tags and shot bias
```

GUESS: these weights. Keep them in config and tune them on real footage.

### 14.3 Transition cost (how well two shots follow each other)

```
T(a, b) = 2.0·max(0, cos(emb_a, emb_b) − 0.85)   # near-identical shots in a row look like a mistake
        + 1.0·[same clip]                         # waived for punch-ins and jump cuts
        + 0.5·[same contributor]
        + 0.5·|ΔL_mean(a, b)|                    # brightness jump, ignored at section boundaries
        − 0.3·motion_match(a, b)                 # bonus: motion continues in the same direction
```

### 14.4 Constraints

| Constraint | Kind |
| --- | --- |
| A moment is used at most once per reel; a clip at most twice, in non-overlapping parts (punch-ins and jump cuts excepted) | Hard |
| Scope (story window, artist, night, stage) is respected | Hard |
| Footage shared with the artist's other reels stays at or under 30 % (§12.3) | Hard |
| No contributor has more than 8 % of the shots | Soft, strong penalty |
| Every festival day appears (aftermovie) | Soft, strong penalty |
| Each section's shot mix is within 20 points of the plan | Soft |
| Bonus for each new contributor, decreasing (more fans "make the cut") | Soft |

### 14.5 Solver

1. **Pin the special slots** first: the hook, then the hero slots (the best peaks of `D(t)` with high `S`), then the closer.
2. **Beam search** through the remaining slots in time order, with a beam width of 64 (GUESS). A path's score is ΣU − ΣT − penalties so far, plus an estimate of what the remaining coverage requirements will cost.
3. **Local repair** for 2–5 seconds: try swapping or replacing single shots to fix leftover coverage gaps and the contributor cap. Keep a change when the total score improves.
4. **Keep the top 5 alternatives per slot** from the beam, so the festival can swap shots later without a new search (§18).

At around 100 slots × 50 candidates × beam 64, this runs in seconds in Python with NumPy. If the constraints get complicated, OR-Tools CP-SAT can solve the same problem as an integer program.

### 14.6 In-points: action on the beat

A moment is longer than its slot, so the engine chooses where inside it to start. Take a moment `[m0, m1]` and a slot of length `L` whose accent sits `δ` seconds after the cut (usually 0, the downbeat):

```
offset* = argmax over o in [m0, m1 − L] of   visual_onset(o + δ) + 0.5 · mean Q over [o, o + L]
```

So the pyro burst, the jump or the confetti hits on the beat.

### 14.7 Multicam mode (live audio)

In live mode the slots are locked to real time. Slot `k` shows the absolute seconds `[t_k, t_k + L]` of the set, so lips, hands and the drop match the audio. The candidates for a slot are the synced clips that cover those seconds. Picking an angle per slot is a one-dimensional chain, so Viterbi solves it exactly:

- the states are angles (clips);
- the cost is `−U + T`;
- extra rules: the same angle never twice in a row, wide and close shots alternate, and no shot is shorter than the profile's minimum.

### 14.8 Layout cells

For a Stack or Wall slot, the engine picks the cells together. It looks for synced moments that cover the same seconds, and maximizes ΣU plus angle diversity (the mean pairwise embedding distance). Each phone fills at most one cell, and Stack 3 prefers horizontal clips. A greedy pick is enough: take the best cell first, then each time the cell that adds the most diversity.

---

## 15. Stage I · Render

### 15.1 Two steps

1. **Prepare each shot with ffmpeg**, in parallel:
   - trim the mezzanine at the chosen in and out points;
   - **stabilize** when shake is above the threshold (`vidstabdetect` + `vidstabtransform`, which crops about 8 %);
   - **normalize color**: limited gray-world white balance and exposure toward the profile's mean L;
   - **apply the look**: shift each shot's Lab mean and spread toward the profile's grade (Reinhard transfer, strength 0.7), baked as a `.cube` file and applied with `lut3d`;
   - **conform speed**: 50/60 fps clips play at 0.5× for slow motion. Slower than that, or slow motion from a 30 fps source, needs frame interpolation (RIFE). Use it only if the concept asks for slow motion, and mark it in the manifest.
2. **Compose in Remotion** (GUESS). The edit plan becomes the JSON input of one React composition:
   - punch-ins, pulses, shakes and tilts are CSS transforms timed to the beats;
   - transitions and layouts are components;
   - captions and cards are HTML in the festival's fonts and colors;
   - music and sound effects are audio tracks.

   The same composition plays live in the festival dashboard (Remotion Player), so previews and shot swaps need no render.

   If Remotion doesn't fit, the fallback is an ffmpeg filter graph generated from the plan:
   - `xfade` for flashes, dips to black, zoom and blur transitions;
   - `scale` and `crop` expressions for zooms;
   - `vstack` and `xstack` for layouts;
   - `rgbashift` for glitches;
   - `setpts` for speed;
   - `overlay` for captions rendered as PNG.

   That covers the MVP's moves.

### 15.2 Vertical framing

| Source | How it's used |
| --- | --- |
| Vertical | Native |
| Horizontal, 4K or 2.7K | Smart crop to 9:16. The crop follows the stage lights or the people in frame, smoothed with a one-euro filter and a speed limit so the frame doesn't swim. |
| Horizontal, 1080p | In Stack 2 or Stack 3 layouts at full quality. A smart crop only for shots under 1 s inside fast cuts. Never one horizontal shot on a blurred background for more than 1 s. |

### 15.3 Audio

- **Track mode**: the music bed. At hero slots, add 1–2 s of real crowd cheering from that shot's own audio (when the sound classifier hears cheering), about 10 dB under the music, if the reference does this.
- **Live mode**: the rebuilt master from §8.1, light wind reduction and a limiter.
- **Clip mode**: the phone's own sound, light wind reduction and a limiter.
- **Sound effects** on top, as in §8.4.
- **Loudness** for all: −14 LUFS integrated, −1 dBTP true peak (ffmpeg `loudnorm`, two passes).

### 15.4 Graphics and credits

- Branded reels use the festival's Theme object: fonts, colors, logo. Organic reels use app-style text (§11.1).
- **Artist reels**: the artist's name and stage, when the concept wants a title.
- **End card** (rendered by the engine, per `spec/08`): the display names and avatars of everyone used, in order of first appearance, plus a line such as "Filmed by 1,906 fans". Organic reels use the 1 s minimal card (§13.2).

### 15.5 Encode and export

- **MP4**: 1080×1920, H.264 High, yuv420p, 30 fps (GUESS; 25 for festivals that prefer PAL), AAC 48 kHz at 192 kbps.
- **Cover image**: the hook frame with its caption.
- **Timeline**: an OpenTimelineIO file with media ids and in and out points, which converts to FCPXML or EDL for Premiere and Resolve. Moves that OTIO can't express are kept as metadata.

---

## 16. Self-check and critic

### 16.1 Measured checks

Run Stage D's measurements on the finished render and compare them with the profile and the concept:

| Check | Pass when |
| --- | --- |
| Pace per section | Median shot length within ±20 % of the plan |
| Cut-on-beat rate | At least the profile's rate minus 10 points |
| Color | ΔE between the mean Lab colors < 5 |
| Length | Within ±1 s of the target |
| Hook | The pinned hook moment is on screen within the first 1.5 s |
| Captions | Inside the safe zone, on screen long enough (§11.2), every placeholder filled |
| Coverage and contributors | Every hard and strong-soft constraint met |

### 16.2 Claude as critic

Claude gets:

- a contact sheet of the render: one frame per shot, plus a frame at each caption;
- the concept;
- the measured checks;
- the first frames of the artist's other reels.

It answers five questions:

- Does the first second make you stop scrolling?
- Does the reel deliver the concept?
- Is any caption wrong, hard to read, or covering the action?
- Does any shot look bad: blurry, blocked, or showing someone's private moment?
- Is it too close to one of the artist's other reels?

It returns `pass`, or fixes from a fixed list:

- swap shot k;
- drop the move at cut k;
- shorten or move a caption;
- change the hook moment.

The engine applies the fixes, plans and renders again, at most twice. Model: `claude-opus-5-5`, effort `medium`. Attach the report to the job output for debugging.

---

## 17. Manifest (credits and Wrapped)

Returned with each output:

```json
{
  "output_kind": "artist_reel",
  "artist_id": "uuid",
  "concept": { "format": "drop_montage", "polish": "branded",
               "idea": "The second drop, the one with the confetti cannons", "seed": 48213 },
  "duration_s": 18.0,
  "captions": [ { "text": "CONFETTI.", "at_s": 9.6, "out_s": 11.5 } ],
  "post_text": "Artist on the Mainstage and a sky full of paper. #festival #artist",
  "segments": [
    { "media_id": "uuid", "contributor_id": "uuid", "in_s": 12.40, "out_s": 14.27, "at_s": 0.00,
      "speed": 1.0, "interpolated": false, "layout": "full", "moves": ["punch_in"] }
  ],
  "sfx": [ { "type": "impact", "at_s": 9.6 } ],
  "contributors": [
    { "contributor_id": "uuid", "screen_time_s": 4.1, "first_at_s": 0.0, "appears_at_s": [0.0, 12.6] }
  ],
  "peak_moment": { "festival_time": "2027-07-10T23:41:12+03:00", "co_filmers": 313 },
  "self_check": { "pace": "pass", "cut_on_beat": 0.92, "delta_e": 3.1, "critic": "pass", "rounds": 1 }
}
```

Fan Wrapped stats come from Stages B–C, not only from what made the cut:

- minutes filmed per artist (attributed clips);
- the fan's top artists;
- their peak moment (the highest `D(t)` they were part of) and how many others filmed it;
- where they appear in each output ("you're in the second reel at 0:04").

---

## 18. Re-edits from the festival dashboard

Analysis is stored and planning takes seconds, so the festival can steer:

- **Settings**: length, pace (slower or faster), more crowd or more artist, organic or branded. These re-run Stages G–I only.
- **Swap a shot**: the dashboard shows the 5 saved alternatives for that slot, with their captions. Only that shot is re-rendered.
- **Edit a caption** or the post text.
- **Re-roll**: same concept and footage, new seed, so different moves and transitions.
- **Another one**: ask Claude for one more concept for this artist. The diversity check includes the existing reels.
- **Lock** a shot (it stays in every re-edit) or **ban** a clip (excluded everywhere).

Later: learn the weights in §14.2 and the format choices from what festivals keep, change and post.

---

## 19. Rules: consent, privacy, safety

- Use only media with consent, status `uploaded` or `approved`, never `hidden`. When a contributor withdraws, their media is removed and the affected outputs are rebuilt.
- **No face recognition.** `spec/01-overview.md` puts face recognition and face-based features out of scope. Faces are only *detected*, as a count and size, for framing and quality. Never identify a person, never match faces across clips, never store face embeddings.
- **Moderation**: the vision model's flags (§5.4) exclude a moment. A moment without flags is still preferred less if it shows a stranger's face in close-up (the largest face over 15 % of the frame) and is not a selfie. A stranger's face in close-up is never the hook.
- **Artist reels** contain only confidently attributed clips (≥ 0.7). A wrong artist on a reel sent to that artist is worse than no reel.
- **Captions** follow §11.2: no fan names, no lyrics without rights, no invented numbers, nothing about people in the shot.
- **Effects**: mirror, reverse and overlay only on lights, pyro and confetti. No effect that makes a real person look ridiculous.
- **No generated frames**, apart from interpolated slow motion, which is marked in the manifest.

---

## 20. Tokens and cost

### 20.1 How Claude sees the footage

Claude doesn't take video or audio. The engine sends still frames arranged in contact sheets, and everything about sound (beats, sound effects, cheering) as measured text.

An image costs `ceil(width / 28) × ceil(height / 28)` tokens. On Opus 5.5 an image can be up to 2,576 px on its long side and 4,784 tokens.

| Sheet | Layout | Size | Tokens |
| --- | --- | --- | --- |
| Clip sheet | 3 × 3 frames of 288 × 512 | 864 × 1536 | 31 × 55 = 1,705 |
| Reference or render sheet | 6 × 2 frames of 252 × 448 | 1512 × 896 | 54 × 32 = 1,728 |

Prices: Opus 5.5 costs $4 per million input tokens and $20 per million output tokens. The Message Batches API halves both. Thinking tokens are billed as output. (Anthropic price list, November 2026; check it before budgeting.)

### 20.2 Per unit

| Step | How often | Input tokens | Output tokens | Cost |
| --- | --- | --- | --- | --- |
| Reference scan | Per minute of reference | ~21,000: 8 sheets (13,800) + measured timeline (4,500) + instructions (2,500) | ~7,500 (effort high) | $0.23 |
| Merge references | Once per festival | ~20,000 | ~8,000 | $0.24 |
| Clip labels | Per clip that passes the free checks | ~3,800: 1 sheet (1,700) + instructions and schema (1,800) + clip data (300) | ~600 (effort low) | $0.027, or $0.014 in a batch |
| Creative director | Per artist | ~14,000: style, formats and toolbox (7,000) + dossier (3,500) + 2 sheets (3,500) | ~9,000 (effort high) | $0.24 |
| Creative director | Aftermovie | ~20,000 | ~10,000 | $0.28 |
| Critic | Per reel, 1.3 rounds on average | ~7,500 per round | ~2,800 per round (effort medium) | $0.11 |

### 20.3 Per festival

Assumptions:

- 75 % of clips pass the free checks and the duplicate check;
- 3.5 reels per artist on average;
- references: 1 minute for the demo, 7 minutes otherwise (four 1-minute reels and a 3-minute aftermovie);
- labels go through batches, except in the demo.

| | Hackathon demo | Mid-size festival | Large festival |
| --- | --- | --- | --- |
| Clips uploaded | 200 | 5,000 | 20,000 |
| Clips labeled | 150 | 3,750 | 15,000 |
| Artists with reels | 5 | 40 | 80 |
| Reels + aftermovie | 15 + 1 | 140 + 1 | 280 + 1 |
| Reference scan | 0.03 M tokens · $0.23 | 0.23 M · $1.90 | 0.23 M · $1.90 |
| Clip labels | 0.66 M · $4.10 | 16.5 M · $51 | 66 M · $204 |
| Creative director | 0.15 M · $1.50 | 0.95 M · $9.70 | 1.87 M · $19.20 |
| Critic | 0.21 M · $1.80 | 1.89 M · $15.80 | 3.77 M · $31.50 |
| **Total** | **≈ 1 M tokens · ≈ $8** | **≈ 20 M · ≈ $78** | **≈ 72 M · ≈ $257** |

### 20.4 What this means

- **Clip labels are most of the bill**: 65–80 % of the cost, and over 90 % of the tokens at a large festival. Reading the references is cheap, and so is the creative work: the creative director and the critic together cost about $0.18 per reel. Effort `high` for creativity is worth it; savings belong in labeling.
- **Levers on labels**, in order:
  1. Label only clips that pass the free checks and the duplicate check. The numbers above already assume this.
  2. Use batches during the festival, and direct calls only for the last hour before a render. Also already assumed for mid-size and large.
  3. Skip Claude for clips whose embedding labels are already confident and show no faces in close-up. If that is half the clips, labels cost half.
  4. Use a cheaper model for labels. Claude Haiku 5.5 costs $0.10 per million input tokens and $0.50 per million output tokens, so the large festival's labels would cost about $5 instead of $204 (batched). Compare its labels with Opus 5.5's on a 50-clip sample first. Haiku 5.5 has no server-side refusal fallback. This doc keeps Opus 5.5 as the default.
- **Prompt caching** isn't counted above. The instructions, schema, formats and toolbox repeat in every call. On direct calls they are read from cache at $0.20 per million tokens instead of $4. In batches, cache hits are best-effort.
- **The least certain number is output tokens**, thinking included. Before the first festival, run 50 clips, 3 artists and 10 critic rounds. Read `usage` from each response and update this table.
- **Not tokens**: GPU time for the image embeddings (§23), and CPU time for rendering, roughly 1–3 minutes per reel on an 8-core machine (GUESS), all in parallel.

---

## 21. Hackathon plan: MVP first

Build in this order. The demo works after step 7, and every later step makes it better.

| # | Step | Simplification for the MVP |
| --- | --- | --- |
| 1 | Ingest: probe, capture time, proxies | Trust metadata times, no audio sync yet |
| 2 | Attribution from the timetable + the fan's artist pick | No visual stage prototypes |
| 3 | Analysis: sharpness, luma, frame-difference shake, CLIP labels at 1 fps, loudness, orientation, fps, longest take | No Claude labels |
| 4 | Reference scan: shot lengths, cut-on-beat rate, hard cut vs flash vs zoom, punch-ins, Lab color, OCR text, sound effects (Demucs + CLAP), Claude style brief | One reference |
| 5 | Music: librosa beats, RMS sections, drop | Track and clip modes only |
| 6 | Render: ffmpeg prep + Remotion composition with cuts, flash, punch-in, zoom pulse, speed ramp, stacks, captions, end card | — |
| 7 | Three formats: Drop montage, One-take POV, Stacked angles. Greedy fill with a contributor cap. | **The demo works here**: each artist gets 3 visibly different reels. |
| 8 | Creative director (Claude) with the diversity check, captions with placeholders, post text | — |
| 9 | Aftermovie with the footage-based length | — |
| 10 | Audio sync, crowd density, live mode, multicam, wall of phones | — |
| 11 | Claude labels (batched), move grammar, the remaining formats | — |
| 12 | Critic loop, OTIO export, dashboard swaps, re-roll and "another one" | — |

For the demo, prepare the footage ahead of time: about 200 clips from the team and friends at a real event, plus one public festival reel as the reference.

---

## 22. Changes this needs in the app spec

To agree with Bogdan before building:

**Event page (festival dashboard)**

- When a festival creates its event page, add an upload area: "Videos in your style". It takes 1–10 video files, each tagged `aftermovie`, `reel` or `any`, plus the caption language. Files only, not Instagram or TikTok links: downloading from those platforms breaks their terms.
- Settings for the maximum number of reels per artist (default 5), and an approval step before reels are shared.

**Data (`spec/03-data-model.md`)**

- New table `reference_videos`: `festival_id`, `storage_path`, `used_for` (`aftermovie | reel | any`), `notes`, `analysis_status`, `profile` (JSON).
- New table or bucket for festival music tracks, with a rights confirmation checkbox.
- `media`: add `recorded_at`, `recorded_at_source`, `lat`, `lng`, `stage_id`, `artist_id` (from the artist picker), `fps`, `width`, `height`.
- `festivals`: add `timezone`, `stages`, `lineup` with set times and billing, and `caption_language` (some of this is in the newer spec revision).
- Outputs: several per artist, each with `format`, `concept` (JSON), `captions`, `post_text`, `seed` and `status` (`draft | approved`).

**Job contract (`spec/08-video-engine-handoff.md`)**

- `kind`: `aftermovie | artist_reels | venue_reel`, plus a `scope` field: `{ artist_id?, night?, stage_id? }`.
- Add `max_reels`, `references[]`, `music` (`{ mode: "track" | "live" | "clip", track_url? }`), `targets` (`{ duration_s? }`; no aspect ratio, always 9:16) and `lineup`.
- In `outputs[]`: several outputs per artist, each with `format`, `concept`, `captions`, `post_text`, `timeline_url` and the manifest from §17.
- Optional: a `POST {VIDEO_ENGINE_URL}/media` endpoint, so the app hands each clip to the engine on upload. Analysis then happens while the festival is still running, and reels can render minutes after a set instead of hours.

---

## 23. Open questions

- **OPEN: Music rights.** The aftermovie needs a track the festival has the rights to. Reels in live and clip mode contain the artist's recorded performance, so they need the artist's or label's permission. Social platforms may also mute the audio.
- **OPEN: Consent wording.** The current text lets "{festival name} and this app" use clips. Artist reels are sent to artists to post, which makes them a third party. The wording should name artists.
- **OPEN: Sound-effects pack.** Which one, and is its license valid for posts by festivals and artists?
- **OPEN: Chant and lyric captions.** Writing out what the crowd sings means printing lyrics, which needs rights. Off by default.
- **OPEN: Branding on organic reels.** Do organic reels carry the festival's end card? Without it they look less like ads, but the spec promises credits. GUESS: a 1 s minimal card with a small logo and "filmed by {n} fans".
- **OPEN: Approval.** GUESS: the festival approves each reel in the dashboard, and nothing is posted automatically. Can artists get their reels directly?
- **OPEN: Aftermovie order.** Chronological by default, or follow each reference?
- **OPEN: Compute.** One GPU machine for the image embeddings, or a hosted inference service? At 2 fps, 5,000 clips of 20 s are 200,000 frames: minutes on one GPU, hours on a CPU.
- **OPEN: Remotion license.** It is free for small teams. Check its company license before commercial use.

---

## Appendix: libraries

| Need | Library |
| --- | --- |
| Probe, transcode, prepare shots | FFmpeg / ffprobe (`vidstab`, `lut3d`, `xfade`, `loudnorm`) |
| Composition, captions, dashboard preview | Remotion (React), Remotion Player |
| Shot boundaries | TransNetV2, PySceneDetect |
| Optical flow, global motion | OpenCV (Farneback, affine estimation) on proxies |
| Image embeddings, zero-shot labels | open_clip (CLIP or SigLIP) |
| Aesthetics | LAION aesthetic predictor (linear head on CLIP) |
| Face detection (no recognition) | OpenCV YuNet |
| Text in references | PaddleOCR |
| Stem separation | Demucs |
| Sound-effect tags | LAION-CLAP (audio-text) |
| Sound events in clips | YAMNet or PANNs |
| Beats, downbeats, sections | librosa, madmom or Beat This!, all-in-one music structure model |
| Audio fingerprint and sync | audfprint-style landmark hashing or chromaprint, then cross-correlation |
| Frame interpolation | RIFE |
| Optimization (optional) | OR-Tools CP-SAT |
| Timeline export | OpenTimelineIO (+ FCPXML adapter) |
| Vision labels, style brief, creative director, critic | Anthropic API, `claude-opus-5-5`, structured outputs, Message Batches for labels |
