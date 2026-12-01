# vispop

A lyrics teleprompter for musicians. Paste lyrics, get them split into syllables, mark which
syllables land on a beat, add chords and a melody, and play the song as a right-to-left
scrolling teleprompter.

## Usage

```bash
pnpm install
pnpm run dev        # http://localhost:3000
pnpm test           # unit tests (vitest)
pnpm run typecheck
pnpm run lint       # Biome
pnpm run build
```

[.github/workflows/ci.yml](.github/workflows/ci.yml) runs type-check, lint, tests and build on
every push and pull request, and deploys `main` to GitHub Pages
(https://bjornwedell.github.io/vispop/). The Pages base path is passed to the build as
`ASSET_PREFIX` (see [rsbuild.config.ts](rsbuild.config.ts)).

1. **Lyrics** – paste the text. Blank lines separate verses. Editing the lyrics later keeps the
   sync (see *Rewriting lyrics* below).
2. **Syllables** – the text is split automatically (Swedish rules). Click between letters to
   split, click a `·` to merge.
3. **Beats** – click a syllable to put it on the next beat (or take it off its beat). On an
   on-beat syllable, the left `+` moves it a beat later and the right `+` holds it a beat longer;
   click an empty beat to remove it. These moves shift the directly following syllables until a
   rest absorbs the change; chords stay where they are.
4. **Chords** – a bar grid with one cell per beat. Click a beat and type a chord (C, Am, D#m7,
   Hm, G/H, N.C., …); Enter/Tab saves and moves on, an empty value removes it. Click bar numbers
   (shift-click to extend) to select bars, then Copy / Paste (⌘/Ctrl+C, ⌘/Ctrl+V) or Clear.
   Insert / Delete bar and *+ Bar at end* change the song structure: lyrics, chords and keys
   move together. **Key** (toolbar) sets the key from the selected beat or bar on (major or
   minor); the song is in C until the first key change, which is shown as a badge in the grid.
   **Transpose ▼ / ▲** (also in Play) moves the whole song a half step down or up: every key
   and chord. Keys get the spelling with the fewest accidentals (C → D♭, not C#), and chords
   are spelled to fit their key (F#m7 in C → Gm7 in D♭); the chord quality is kept as written.
   E#, B#, F♭ and C♭ are written F, C, E and B unless the new key has them. See
   [src/model/music/transposeSong.ts](src/model/music/transposeSong.ts).
5. **Melody** – every syllable has one note. By default an on-beat syllable is sung on its beat
   and shares it with the off-beat syllables after it, split in powers of two with the first
   note taking what is left: one free syllable makes two eighths, two make an eighth and two
   sixteenths, three make four sixteenths, four an eighth and four 32nds. When the next beat
   has no syllable, the rest of the word shares the beat and other free syllables are a pickup
   in the beat before the next on-beat syllable, after a rest (one pickup: eighth rest +
   eighth). A note lasts for its share of the beat, then rests. The default pitch is the
   highest note of the chord's voicing (where there is no chord: the previous note's pitch).
   Click a note (or its syllable) to select it. Drag it sideways or use ←/→ to move it a
   sixteenth: a note that ends where the next starts keeps its end, otherwise it keeps its
   length; the note before follows when it ended where this one started (or would overlap).
   Notes never pass their neighbours. Shift+←/→ makes it shorter/longer, drag up/down or ↑/↓
   moves it a step in the key, Shift+↑/↓ a semitone. Tab selects the next note, Delete resets
   it. Only the edits are stored (`song.melody`, by syllable id): the start relative to the
   default, so it follows the syllable when beats change, the length and the pitch. Transposing
   the song transposes the set pitches; the others follow the chords. The lyrics in Play and on
   the score follow the melody's timing. See
   [src/model/melodyTiming.ts](src/model/melodyTiming.ts) and
   [src/model/music/melody.ts](src/model/music/melody.ts).
6. **▶ Play** – the song scrolls right to left past a fixed pointer that pulses on every beat
   (white on the first beat of a bar). Nothing moves until you click a syllable; clicking a
   syllable (at any time) makes it the current position and keeps scrolling at the set tempo.
   Tap **space** on the beat to set the tempo (each tap also snaps to the nearest beat), or use
   the −/+ buttons. **Esc** stops. Chords are shown above the lyrics.
   **Staves** adds treble staves below the lyrics; **Show** chooses whether each shows the
   *Melody* (with rests and ties) and/or the *Chords*: the latest chord as notes on every
   beat (a quarter note per beat in x/4, an eighth in x/8). Staves: *Concert* pitch and/or the written
   part for transposing instruments – *B♭* (clarinet, trumpet, soprano/tenor sax: a whole step
   up), *E♭* (alto/baritone sax), *F* (horn), *A* (A clarinet). Each staff has a legend
   ("Concert", "Written B♭") and its own key signature; written keys use the simpler enharmonic
   key when needed (concert B → written D♭, not C#). Voicings use smooth voice leading
   (the inversion closest to the previous chord), a slash chord's bass is the lowest note, and
   accidentals follow notation rules per bar relative to the key signature. *Bass* adds a
   bass clef staff (concert pitch) with only the bass note on every beat: the chord's root
   (C and Cm → C, C# and C#m → C#) or the bass of a slash chord (G/H → H, F#m/A → A), in
   the octave closest to the previous bass note. The current key
   signature and key name are shown by the clef; key changes appear where they happen. See
   [src/model/music/](src/model/music/). **Sound** plays the chords and, when it is shown, the
   melody.

**Export score…** (song header) makes a printable score. Choose the staves (Concert, the
transposing instruments and/or Bass), whether their treble staves show the melody and/or the
chords, and whether chord symbols are included; the preview shows A4
pages to print or save as PDF. The title is on top of the first page and every page is numbered
("Page 1 of 3"). Each row has the chord symbols, the lyrics and the chosen staves, labelled with
their transposition ("in B♭") and joined by a line before the clefs and at the end of the row.
Bars are never split between rows: every beat gets room for its notes, bars widen where lyrics
or chords need it, and the space left at the end of a row is spread evenly over its beats. See
[src/components/score/](src/components/score/).

The song setting **Chord names** decides how B/H are read: *Swedish* (default) where H = B and
B = B♭, or *International* where B = B and B♭ = B♭.

*Duplicate* copies a song, e.g. to write new lyrics over the same music.

**Export… / Import…** (sidebar) move songs between browsers: export the chosen songs to a
`.json` file, then import that file elsewhere. Songs that already exist there (same song id) are
either replaced by the imported version or kept as a copy. Files from older app versions are
migrated on import ([src/storage/transfer.ts](src/storage/transfer.ts)).

Songs are stored in `localStorage` (key `vispop.library`). Older stored versions are migrated on
load (a backup of the old data is kept under `vispop.library.backup-v<version>`).

## Data model

The song is a **beat grid**; lyrics and chords are placed on it independently. See
[src/model/types.ts](src/model/types.ts).

```
Song { title, language, timeSignature { beatsPerBar, beatUnit }, bars, chords, keys?, chordNames?, tempo?, melody?, rawLyrics, stanzas[] }
  chords: { [beat]: "Am" }
  keys:   { [beat]: "G" | "Em" | "Bb" … }   (international names; C until the first change)
  melody: { [syllableId]: { pitch?, shift?, length? } }   (only the user's edits)
  Stanza { lines[] }
    Line { words[], review? }
      Word { syllables[] }
        Syllable { text, beat? }
```

- Beat 0 is the first beat of bar 1. On-beat syllables store their beat; beats increase
  through the song. Beats without a syllable are rests / held notes.
- The song length is `max(bars, what the syllables and chords need)`, see
  [src/model/grid.ts](src/model/grid.ts).
- Off-beat syllables are placed where their melody notes start
  ([src/model/melodyTiming.ts](src/model/melodyTiming.ts), used by
  [src/model/timeline.ts](src/model/timeline.ts)): the rest of an on-beat syllable's word
  follows right after it, other off-beat syllables are a pickup just before the next beat.

## Rewriting lyrics

When the lyrics text changes, [src/model/resync.ts](src/model/resync.ts) transfers the sync:

1. Lines are aligned with the previous lines (longest common subsequence). Unchanged lines keep
   syllables (including manual splits) and beats.
2. Changed lines take over the beats of the line they replace. Within the line, unchanged words
   are kept and changed parts with the same syllable count copy the beats one to one.
3. Otherwise the old beats are spread over the new syllables, preferring word starts (stressed
   in Swedish), and the line is marked *check ✓* in the Beats tab.

Chords and bars belong to the grid and are never touched by lyric edits. Melody edits belong to
syllables: syllables that are kept keep their edited notes.

## Languages

Syllabifiers are registered per language in
[src/model/syllabify/index.ts](src/model/syllabify/index.ts). Only Swedish (`sv`) exists today.
