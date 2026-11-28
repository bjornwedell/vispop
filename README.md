# vispop

A lyrics teleprompter for musicians. No audio is played – the app shows what to sing/play.
Paste lyrics, get them split into syllables, mark which syllables land on a beat, and play
the song as a right-to-left scrolling teleprompter.

## Usage

```bash
pnpm install
pnpm run dev        # http://localhost:3000
pnpm test           # unit tests (vitest)
pnpm run typecheck
pnpm run build
```

1. **Lyrics** – paste the text. Blank lines separate verses.
2. **Syllables** – the text is split automatically (Swedish rules). Click between letters to
   split, click a `·` to merge.
3. **Beats** – click a syllable to toggle whether it is on a beat. Hover a syllable and use the
   `+` on its left/right to add an empty beat before/after it (rest, held note, or pickup at the
   start of the song); click an empty beat to remove it. Bar lines follow the time signature.

4. **Chords** – a bar grid with one cell per beat. Click a beat and type a chord (C, Am, D#m7,
   Hm, G/H, N.C., …); Enter/Tab saves and moves on, an empty value removes it. Click bar numbers
   (shift-click to extend) to select bars, then Copy / Paste (⌘/Ctrl+C, ⌘/Ctrl+V) or Clear.
   Pasting replaces the chords of as many bars as were copied, starting at the selected bar.
5. **▶ Play** – the song scrolls right to left past a fixed pointer that pulses on every beat
   (white on the first beat of a bar). Nothing moves until you click a syllable; clicking a
   syllable (at any time) makes it the current position and keeps scrolling at the set tempo.
   Tap **space** on the beat to set the tempo (each tap also snaps to the nearest beat), or use
   the −/+ buttons. **Esc** stops. Chords are shown above the lyrics. Off-beat syllables are spread evenly between their beats.

Songs are stored in `localStorage` (key `vispop.library`).

## Data model

See [src/model/types.ts](src/model/types.ts).

```
Song { title, language, timeSignature { beatsPerBar, beatUnit }, tempo?, rawLyrics, stanzas[], chords? }
  Stanza { lines[] }
    Line { words[] }
      Word { syllables[] }
        Syllable { text, onBeat?, emptyBeatsBefore?, emptyBeatsAfter? }
```

Beats are counted by walking the syllables in order: for each syllable its empty beats
before, then the syllable itself (one beat if `onBeat`), then its empty beats after. Beat 0 is
the first beat of bar 1. Bars and beat positions are derived in
[src/model/beats.ts](src/model/beats.ts); the continuous play-mode timeline (including
off-beat syllables) in [src/model/timeline.ts](src/model/timeline.ts).

`chords` maps a beat reference to a chord symbol. The reference is the id of an on-beat syllable,
or `<syllableId><n` / `<syllableId>>n` for its n:th empty beat before/after, so chords stay with
the lyrics when beats are added or removed elsewhere (see [src/model/chords.ts](src/model/chords.ts)). Stored data is versioned (`version: 2`); older
versions are migrated on load in [src/storage/songStorage.ts](src/storage/songStorage.ts).

## Languages

Syllabifiers are registered per language in
[src/model/syllabify/index.ts](src/model/syllabify/index.ts). Only Swedish (`sv`) exists today.
