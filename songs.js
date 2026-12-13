/* ============================================================================
   songs.js — the song library for Guitar Trainer. Content as data:
   adding a song means adding an entry here, not new screens.

   Shapes:   f = frets from the low E string to the high e string (-1 = not played).
             fg = the finger on each string (1 index … 4 pinky, 0 = none).
             pinch = the two strings the thumb and finger play together when picking.
             simple = the plain chord to strum instead when "Simple strum" is chosen.
   Sections: bars are listed in the PDF's own bar numbers (first = the first bar's number).
             Each bar is a string of chord tokens; the bar's 4 beats are split evenly
             between them ("Bm7 E7" = two beats each). "D:fill" plays that chord with the
             "fill" pattern instead of the section's style.
   Patterns: p = beat position from the start of the pattern; len = pattern length in beats.
             Strum steps: d = "D" (down) or "U" (up), m = muted, lo = only the lowest k strings,
             r = let ring. Pick steps: pinch = the shape's pinch strings; n = [string, fret].
   No lyrics: follow your PDF for the words; the bar numbers match it.
   ============================================================================ */
(function () {
  const secret = {
    id: 'secret',
    title: '不能说的秘密',
    artist: 'Jay Chou',
    source: '大树音乐屋 tab · key G · no capo',
    key: 'G',
    bpm: 72,            /* approximate: most transcriptions of the recording give 72 */
    shapes: {
      'G6add9': { f: [3, 0, 0, 0, 0, 0], fg: [3, 0, 0, 0, 0, 0], pinch: [0, 2], simple: 'G', sub: 'one finger' },
      'Em7v':   { label: 'Em7', f: [0, 2, 0, 0, 0, 0], fg: [0, 2, 0, 0, 0, 0], pinch: [0, 1], simple: 'Em7', sub: 'verse shape · one finger' },
      'Em7/G':  { f: [3, 3, 0, 0, 0, 0], fg: [2, 3, 0, 0, 0, 0], pinch: [0, 1], simple: 'C', sub: 'two fingers' },
      'G6/A':   { f: [-1, 0, 0, 0, 0, 0], fg: [0, 0, 0, 0, 0, 0], pinch: [1, 2], simple: 'D', sub: 'no fingers' },
      'G':      { f: [3, 2, 0, 0, 3, 3], fg: [2, 1, 0, 0, 3, 4], sub: 'anchor: B + e at fret 3' },
      'Em7':    { f: [0, 2, 2, 0, 3, 3], fg: [0, 1, 2, 0, 3, 4], sub: 'chorus shape · anchor' },
      'Cadd9':  { f: [-1, 3, 2, 0, 3, 3], fg: [0, 2, 1, 0, 3, 4], sub: 'anchor' },
      'Bm7':    { f: [-1, 2, 0, 2, 3, 3], fg: [0, 1, 0, 2, 3, 4], sub: 'tab shape · anchor, no barre' },
      'E7':     { f: [0, 2, 0, 1, 0, 0], fg: [0, 2, 0, 1, 0, 0], sub: 'two fingers' },
      'Am7':    { f: [-1, 0, 2, 0, 1, 0], fg: [0, 0, 2, 0, 1, 0], sub: 'two fingers' },
      'Dsus4':  { f: [-1, -1, 0, 2, 3, 3], fg: [0, 0, 0, 1, 3, 4], sub: 'anchor' },
      'D':      { f: [-1, -1, 0, 2, 3, 2], fg: [0, 0, 0, 1, 3, 2], pinch: [2, 3] },
      'C':      { f: [-1, 3, 2, 0, 1, 0], fg: [0, 3, 2, 0, 1, 0], sub: 'for Simple strum' }
    },
    patterns: {
      /* the verse figure: a thumb-and-finger pinch on beats 1 and 3, then three repeated notes.
         Odd bars answer with F# (D string, fret 4); even bars with A (G string, fret 2). */
      pick: { len: 8, steps: [
        { p: 0, pinch: 1 }, { p: 0.5, n: [3, 0] }, { p: 1, n: [3, 0] }, { p: 1.5, n: [3, 0] },
        { p: 2, pinch: 1 }, { p: 2.5, n: [2, 4] }, { p: 3, n: [2, 4] }, { p: 3.5, n: [2, 4] },
        { p: 4, pinch: 1 }, { p: 4.5, n: [3, 0] }, { p: 5, n: [3, 0] }, { p: 5.5, n: [3, 0] },
        { p: 6, pinch: 1 }, { p: 6.5, n: [3, 2] }, { p: 7, n: [3, 2] }, { p: 7.5, n: [3, 2] }
      ] },
      /* the tab's chorus strum, read off bar 21: down, bass-strings down | down, down-up |
         down-up, down on the low strings tied over beat 4 | up, down-up */
      tab: { len: 4, steps: [
        { p: 0, d: 'D' }, { p: 0.5, d: 'D', lo: 2 },
        { p: 1, d: 'D' }, { p: 1.5, d: 'D' }, { p: 1.75, d: 'U' },
        { p: 2, d: 'D' }, { p: 2.25, d: 'U' }, { p: 2.5, d: 'D', lo: 4 },
        { p: 3.25, d: 'U' }, { p: 3.5, d: 'D' }, { p: 3.75, d: 'U' }
      ] },
      /* the beginner's strums: four downs a bar, then one up-strum added on beats 2 and 4 */
      down: { len: 4, steps: [
        { p: 0, d: 'D' }, { p: 1, d: 'D' }, { p: 2, d: 'D' }, { p: 3, d: 'D' }
      ] },
      du: { len: 4, steps: [
        { p: 0, d: 'D' }, { p: 1, d: 'D' }, { p: 1.5, d: 'U' },
        { p: 2, d: 'D' }, { p: 3, d: 'D' }, { p: 3.5, d: 'U' }
      ] },
      /* the easy picking: thumb and finger together on every beat, nothing in between */
      pinch: { len: 4, steps: [
        { p: 0, pinch: 1 }, { p: 1, pinch: 1 }, { p: 2, pinch: 1 }, { p: 3, pinch: 1 }
      ] },
      /* the starter strum: down, down-up, up-down-up */
      starter: { len: 4, steps: [
        { p: 0, d: 'D' }, { p: 1, d: 'D' }, { p: 1.5, d: 'U' },
        { p: 2.5, d: 'U' }, { p: 3, d: 'D' }, { p: 3.5, d: 'U' }
      ] },
      /* a gentle strum for the verse when picking is too much for now */
      soft: { len: 4, steps: [
        { p: 0, d: 'D' }, { p: 2, d: 'D' }, { p: 3, d: 'D' }, { p: 3.5, d: 'U' }
      ] },
      /* the end-of-verse fill on D: a strum, then muted chops (闷音) */
      fill: { len: 4, steps: [
        { p: 2, d: 'D' }, { p: 2.5, d: 'D', m: 1 }, { p: 2.75, d: 'U' },
        { p: 3, d: 'D', m: 1 }, { p: 3.5, d: 'D', m: 1 }, { p: 3.75, d: 'U', m: 1 }
      ] },
      ring: { len: 4, steps: [{ p: 0, d: 'D', r: 1 }] }
    },
    sections: [
      { id: 'intro', name: 'Intro', first: 1, style: 'pick',
        bars: ['G6add9', 'G6add9', 'G6add9', 'G6add9'] },
      { id: 'verse', name: 'Verse', first: 5, style: 'pick',
        bars: ['G6add9', 'G6add9', 'Em7v', 'Em7v', 'Em7/G', 'Em7/G', 'G6/A', 'G6/A',
               'G6add9', 'G6add9', 'Em7v', 'Em7v', 'Em7/G', 'Em7/G', 'G6/A', 'G6/A D:fill'] },
      { id: 'chorus', name: 'Chorus', first: 21, style: 'strum',
        bars: ['G', 'G', 'Em7', 'Em7', 'Cadd9', 'Bm7 E7', 'Am7', 'D',
               'G', 'G', 'Em7', 'Em7', 'Cadd9', 'Bm7 E7', 'Am7', 'D'] },
      { id: 'interlude', name: 'Interlude', first: 37, style: 'strum',
        bars: ['G', 'G', 'Em7', 'Em7', 'Cadd9', 'Cadd9', 'Dsus4', 'D'] },
      { id: 'verse2', name: 'Verse 2', first: 45, style: 'pick',
        note: 'Picked for 8 bars, then strummed from bar 53.',
        bars: ['G6add9', 'G6add9', 'Em7v', 'Em7v', 'Em7/G', 'Em7/G', 'G6/A', 'G6/A D:fill',
               'G:strum', 'G:strum', 'Em7:strum', 'Em7:strum', 'Cadd9:strum', 'Cadd9:strum', 'Dsus4:strum', 'D:strum'] },
      { id: 'chorus2', name: 'Chorus 2', first: 61, style: 'strum', same: 'chorus',
        bars: ['G', 'G', 'Em7', 'Em7', 'Cadd9', 'Bm7 E7', 'Am7', 'D',
               'G', 'G', 'Em7', 'Em7', 'Cadd9', 'Bm7 E7', 'Am7', 'D'] },
      { id: 'outro', name: 'Outro', first: 77, style: 'strum',
        bars: ['G', 'G', 'Em7', 'Em7', 'Cadd9', 'Cadd9', 'Dsus4', 'D', 'G:ring'] }
    ],
    /* the order to learn the parts in: the interlude is the chorus's chord changes at their
       simplest, so it comes first */
    learnOrder: ['interlude', 'chorus', 'intro', 'verse', 'verse2', 'outro'],
    /* the beginner's ladder, done in order: down-strums on the chord changes, then the easy
       picking, then the strum built up a step at a time. `opts` (or each stage's) sets how the
       band plays the drill; a drill with stages climbs the tempo ladder once per stage. */
    drills: [
      { id: 'anchor', name: 'Chord changes, down-strums', from: 37, to: 44, start: 52, opts: { strum: 'down' },
        what: 'Four down-strums a bar: G, Em7, Cadd9, Dsus4, D. Ring and pinky stay on the B and e strings at fret 3.',
        why: 'Your left hand learns the changes while the right hand stays simple. Only one or two fingers move per change.' },
      { id: 'bm7e7', name: 'Chorus chords, down-strums', from: 25, to: 28, start: 52, opts: { strum: 'down' },
        what: 'Cadd9, then Bm7 and E7 for two strums each, then Am7 and D. Four down-strums a bar.',
        why: 'The chorus’s new chords and the song’s only fast change, with the right hand kept simple.' },
      { id: 'pick', name: 'Verse picking', from: 5, to: 8, start: 52,
        stages: [{ name: 'Thumb and finger together, every beat', opts: { verse: 'pinch' } },
                 { name: 'The full figure', opts: { verse: 'pick' } }],
        what: 'First, thumb and finger pluck together on every beat. Then the full figure: the pinch on beats 1 and 3, then three repeated notes.',
        why: 'The whole intro and verse are this one figure. A steady right hand first, then the notes in between.' },
      { id: 'strum', name: 'Chorus strum, a step at a time', from: 21, to: 22, start: 56,
        stages: [{ name: 'Down, down-up', opts: { strum: 'du' } },
                 { name: 'The Starter pattern', opts: { strum: 'starter' } },
                 { name: 'The tab pattern', opts: { strum: 'tab' } }],
        what: 'On G. Add the up-strums a step at a time: down, down-up first, then the Starter pattern, then the tab’s own pattern.',
        why: 'The chorus is all strum. Once the right hand is automatic, the left hand gets your attention.' }
    ]
  };

  const SONGS = [secret];
  if (typeof window !== 'undefined') window.SONGS = SONGS;
  if (typeof module !== 'undefined') module.exports = SONGS;
})();
