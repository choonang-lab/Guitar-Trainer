/* Offline harness for Guitar Trainer: node test-logic.js  (must print ALL GREEN) */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = __dirname;
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL', m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' — got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); }

const SONGS = require('./songs.js'), E = require('./engine.js');
const S = SONGS[0];

/* ---------- song data matches the PDF's structure ---------- */
let expect = 1;
S.sections.forEach((s) => { eq(s.first, expect, s.id + ' starts where the last section ended'); expect = s.first + s.bars.length; });
eq(expect - 1, 85, 'the song is 85 bars, like the PDF');
const bars = E.flatBars(S);
eq(bars.map((b) => b.no), Array.from({ length: 85 }, (_, i) => i + 1), 'bars numbered 1–85 in order');
const STYLES = ['pick', 'strum', 'fill', 'ring'];
bars.forEach((b) => b.spans.forEach((sp) => {
  ok(!!S.shapes[sp.chord], 'bar ' + b.no + ': shape for ' + sp.chord);
  ok(STYLES.includes(sp.style), 'bar ' + b.no + ': known style ' + sp.style);
}));
bars.forEach((b) => eq(b.spans.reduce((a, sp) => a + (sp.b1 - sp.b0), 0), 4, 'bar ' + b.no + ' has 4 beats'));
const chordsOf = (from, to) => bars.filter((b) => b.no >= from && b.no <= to).map((b) => b.spans.map((s) => s.chord).join(' '));
eq(chordsOf(21, 28), ['G', 'G', 'Em7', 'Em7', 'Cadd9', 'Bm7 E7', 'Am7', 'D'], 'chorus bars 21–28 as in the tab');
eq(chordsOf(37, 44), ['G', 'G', 'Em7', 'Em7', 'Cadd9', 'Cadd9', 'Dsus4', 'D'], 'interlude bars 37–44 as in the tab');
eq(chordsOf(5, 12), ['G6add9', 'G6add9', 'Em7v', 'Em7v', 'Em7/G', 'Em7/G', 'G6/A', 'G6/A'], 'verse bars 5–12 as in the tab');
eq(chordsOf(20, 20), ['G6/A D'], 'bar 20 ends on D for two beats');
eq(chordsOf(85, 85), ['G'], 'bar 85 is the final G');
eq(chordsOf(61, 76), chordsOf(21, 36), 'chorus 2 = chorus');
eq(bars.filter((b) => b.no >= 53 && b.no <= 60).map((b) => b.spans[0].style), Array(8).fill('strum'), 'verse 2 is strummed from bar 53');
eq(bars.filter((b) => b.no >= 45 && b.no <= 51).map((b) => b.spans[0].style), Array(7).fill('pick'), 'verse 2 is picked to bar 52');

/* ---------- shapes: frets as in the tab's diagrams, notes as music theory says ---------- */
const PC = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const tones = (r, ints) => ints.map((i) => (PC[r] + i) % 12).sort((a, b) => a - b);
const THEORY = {   /* exact pitch-class sets */
  G: tones('G', [0, 4, 7]), C: tones('C', [0, 4, 7]), D: tones('D', [0, 4, 7]),
  Em7: tones('E', [0, 3, 7, 10]), Em7v: tones('E', [0, 3, 7, 10]), E7: tones('E', [0, 4, 7, 10]), Am7: tones('A', [0, 3, 7, 10]),
  Cadd9: tones('C', [0, 2, 4, 7]), Dsus4: tones('D', [0, 5, 7]), G6add9: tones('G', [0, 2, 4, 7, 9])
};
/* the tab's own names for three voicings that are not textbook: checked against their real notes */
const TAB_NAMED = {
  'Em7/G': tones('G', [0, 4, 5, 7, 9]),       /* 330000 = G C D G B E: G, B, C, D, E */
  'G6/A': tones('G', [0, 2, 4, 7, 9]),        /* x00000: G6add9 over the open A */
  Bm7: tones('B', [0, 3, 8, 10])              /* x20233: B D A + the anchored D and G (tab keeps the anchor) */
};
const pcs = (name) => [...new Set(E.shapeMidis(S.shapes[name]).map((n) => n.m % 12))].sort((a, b) => a - b);
Object.keys(S.shapes).forEach((n) => {
  const want = THEORY[n] || TAB_NAMED[n];
  ok(!!want, 'theory entry for ' + n);
  if (want) eq(pcs(n), want, n + ' sounds the right notes');
  E.shapeMidis(S.shapes[n]).forEach((x) => ok(x.m >= 40 && x.m <= 69, n + ' within the first 5 frets'));
  const sh = S.shapes[n];
  if (sh.pinch) sh.pinch.forEach((s) => ok(sh.f[s] >= 0, n + ': pinch string ' + s + ' is played'));
  if (sh.simple) ok(!!S.shapes[sh.simple], n + ': simple stand-in ' + sh.simple + ' has a shape');
});
eq(S.shapes.G.f, [3, 2, 0, 0, 3, 3], 'G = 320033 (tab diagram)');
eq(S.shapes.Bm7.f, [-1, 2, 0, 2, 3, 3], 'Bm7 = x20233, no barre (tab diagram)');
['G', 'Em7', 'Cadd9', 'Bm7', 'Dsus4'].forEach((n) => eq(S.shapes[n].f.slice(4), [3, 3], n + ' keeps the anchor on B and e at fret 3'));

/* ---------- the band: patterns land where the tab puts them ---------- */
const P = (from, to, o) => E.plan(S, from, to, o || {});
const notesAt = (pl, i) => E.stepNotes(S, pl.steps[i]).map((n) => n.m);
let pl = P(1, 2);
eq(pl.steps.length, 16, 'intro: 8 picked notes per bar');
eq(notesAt(pl, 0), [43, 50], 'bar 1 beat 1: thumb G2 + D3');
eq([1, 2, 3].map((i) => notesAt(pl, i)[0]), [55, 55, 55], 'bar 1: three open G strings');
eq([5, 6, 7].map((i) => notesAt(pl, i)[0]), [54, 54, 54], 'bar 1: three F# (D string, fret 4)');
eq([13, 14, 15].map((i) => notesAt(pl, i)[0]), [57, 57, 57], 'bar 2: three A (G string, fret 2)');
eq(pl.steps.map((s) => s.beat), [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5], 'picked eighth notes, evenly');
pl = P(7, 7); eq(notesAt(pl, 0), [40, 47], 'Em7 verse pinch: E2 + B2');
pl = P(9, 9); eq(notesAt(pl, 0), [43, 48], 'Em7/G pinch: G2 + C3');
pl = P(11, 11); eq(notesAt(pl, 0), [45, 50], 'G6/A pinch: A2 + D3');
pl = P(6, 6); eq(notesAt(pl, 5)[0], 57, 'even verse bar answers with A');
pl = P(20, 20);
eq(pl.steps.filter((s) => s.kind === 'pick').map((s) => s.beat), [0, .5, 1, 1.5], 'bar 20: picking for two beats');
eq(pl.steps.filter((s) => s.chord === 'D').map((s) => s.beat), [2, 2.5, 2.75, 3, 3.5, 3.75], 'bar 20: the D fill from beat 3');
ok(pl.steps.filter((s) => s.chord === 'D' && s.step.m).length === 4, 'bar 20: four muted chops');
pl = P(21, 21, { strum: 'tab' });
eq(pl.steps.map((s) => s.beat), [0, .5, 1, 1.5, 1.75, 2, 2.25, 2.5, 3.25, 3.5, 3.75], 'tab strum: 11 strokes, nothing on beat 4 (tied)');
eq(pl.steps.map((s) => s.step.d).join(''), 'DDDDUDUDUDU', 'tab strum directions');
eq(E.stepNotes(S, pl.steps[1]).map((n) => n.m), [43, 47], 'tab strum: beat 1-and hits only the two bass strings');
pl = P(21, 21, { strum: 'starter' });
eq(pl.steps.map((s) => s.beat + s.step.d), ['0D', '1D', '1.5U', '2.5U', '3D', '3.5U'], 'starter strum: down, down-up, up-down-up');
pl = P(26, 26, { strum: 'tab' });
ok(pl.steps.every((s) => (s.beat < 2 ? s.chord === 'Bm7' : s.chord === 'E7')), 'bar 26: Bm7 for 2 beats, then E7');
pl = P(5, 12, { verse: 'simple' });
eq([...new Set(pl.steps.map((s) => s.chord))], ['G', 'Em7', 'C', 'D'], 'simple strum: G, Em7, C, D');
ok(pl.steps.every((s) => s.kind === 'strum'), 'simple strum: no picking');
pl = P(85, 85); eq(pl.steps.length, 1, 'bar 85: one let-ring strum'); ok(pl.steps[0].step.r === 1, 'bar 85 rings');
pl = P(1, 85, { strum: 'tab' });
eq(pl.beats, 340, 'whole song: 340 beats');
ok(pl.steps.every((s, i) => i === 0 || s.beat >= pl.steps[i - 1].beat), 'whole song: steps in time order');
ok(pl.steps.every((s) => E.stepNotes(S, s).every((n) => n.m >= 40 && n.m <= 76)), 'whole song: every note on a guitar in the first 12 frets');
ok(pl.steps.every((s) => E.stepNotes(S, s).length > 0), 'whole song: every step sounds');
S.drills.forEach((d) => {
  ok(d.from >= 1 && d.to <= 85 && d.from <= d.to, d.id + ': bars exist');
  ok(d.start < S.bpm && (S.bpm - d.start) % 4 === 0, d.id + ': ladder lands on ' + S.bpm);
  ok(P(d.from, d.to).steps.length > 0, d.id + ': plays');
});
eq(S.learnOrder.slice().sort(), S.sections.filter((s) => !s.same).map((s) => s.id).sort(), 'learn order covers every part once');

/* ---------- app logic (index.html script, no DOM) ---------- */
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
const store = {};
const win = { __TEST__: true, SONGS, GuitarEngine: E };
const ctx = vm.createContext({ window: win, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
  console, Date, Math, JSON, Set, Object, Array, String, Number, setTimeout, clearTimeout, setInterval, clearInterval });
vm.runInContext(script, ctx);
const G = win.GT;
G.setNow(new Date(2026, 11, 5, 9, 0));
G.load();
eq(G.todayStr(), '2026-12-05', 'pinned date');
eq(G.nextDrill(), 'anchor', 'first drill: anchor fingers');
eq(G.nextPart(), 'interlude', 'first part to learn: the interlude');
eq(G.topRange(), { from: 1, to: 4, name: 'Intro' }, 'nothing started: from the top = the intro');
eq(G.blocks().map((b) => b.min), [3, 5, 2], 'session = 3 + 5 + 2 minutes');

/* ladder: the beginner's order, one step at a time */
eq(S.drills.map((d) => d.id), ['anchor', 'bm7e7', 'pick', 'strum'], 'ladder order: down-strum changes, chorus chords, picking, strum');
eq(G.D.set.strum + '/' + G.D.set.verse, 'down/simple', 'a new player starts on down-strums and simple strum');
eq(G.drillOpts('anchor').strum, 'down', 'chord-change drill plays down-strums');
let pa = E.plan(S, 37, 37, G.drillOpts('anchor'));
eq(pa.steps.map((x) => x.beat + x.step.d).join(' '), '0D 1D 2D 3D', 'down-strums: four downs a bar');
pa = E.plan(S, 26, 26, G.drillOpts('bm7e7'));
eq(pa.steps.map((x) => x.chord).join(' '), 'Bm7 Bm7 E7 E7', 'Bm7 to E7: two down-strums each');
let st = G.drillState('anchor');
eq(st.bpm, 52, 'anchor starts at 52');
G.logDrill('anchor', false); eq(G.drillState('anchor').bpm, 52, 'not yet: same tempo');
G.logDrill('anchor', true); eq(G.drillState('anchor').bpm, 52, 'one clean: same tempo');
ok(G.logDrill('anchor', true).indexOf('56') >= 0, 'two clean: up to 56'); eq(G.drillState('anchor').bpm, 56, 'ladder moved');
eq(G.cleansNow('anchor'), 0, 'clean count resets at the new tempo');
ok(G.D.days['2026-12-05'] === 1, 'logging a drill counts the day');
eq(G.nextDrill(), 'anchor', 'the ladder stays on step 1 until it is done');
st = G.drillState('anchor'); st.bpm = 72; G.logDrill('anchor', true); G.logDrill('anchor', true);
ok(G.drillState('anchor').done, 'two clean at 72: anchor done');
eq(G.nextDrill(), 'bm7e7', 'then step 2');
G.drillState('bm7e7').done = true;
eq(G.nextDrill(), 'pick', 'then the picking');
eq(G.drillOpts('pick').verse, 'pinch', 'picking stage 1: thumb and finger together');
pa = E.plan(S, 5, 5, G.drillOpts('pick'));
eq(pa.steps.map((x) => x.beat).join(' '), '0 1 2 3', 'pinch on every beat, nothing in between');
ok(pa.steps.every((x) => x.kind === 'pick' && x.step.pinch), 'stage 1 is all pinches');
G.drillState('pick').bpm = 72; G.logDrill('pick', true); G.logDrill('pick', true);
eq([G.drillState('pick').level, G.drillState('pick').bpm, G.drillOpts('pick').verse], [1, 52, 'pick'], 'stage 1 clean at 72: the full figure from 52');
eq(G.D.set.verse, 'simple', 'the song keeps simple strum until the picking is done');
G.drillState('pick').bpm = 72; G.logDrill('pick', true); G.logDrill('pick', true);
ok(G.drillState('pick').done && G.D.set.verse === 'pick', 'picking done: the song switches to picking');
eq(G.nextDrill(), 'strum', 'last, the strum');
eq(G.drillOpts('strum').strum, 'du', 'strum stage 1: down, down-up');
pa = E.plan(S, 21, 21, G.drillOpts('strum'));
eq(pa.steps.map((x) => x.beat + x.step.d).join(' '), '0D 1D 1.5U 2D 3D 3.5U', 'down, down-up twice');
G.drillState('strum').bpm = 72; G.logDrill('strum', true); G.logDrill('strum', true);
eq([G.drillState('strum').level, G.drillState('strum').bpm, G.D.set.strum, G.drillOpts('strum').strum], [1, 56, 'du', 'starter'], 'down-up clean at 72: the song strums down-up, the drill moves to Starter');
G.drillState('strum').bpm = 72; G.logDrill('strum', true); G.logDrill('strum', true);
eq([G.drillState('strum').level, G.D.set.strum, G.drillOpts('strum').strum], [2, 'starter', 'tab'], 'Starter clean: on to the tab pattern');
ok(!G.drillState('strum').done, 'strum drill not done until the tab pattern is clean at 72');
G.drillState('strum').bpm = 72; G.logDrill('strum', true); G.logDrill('strum', true);
ok(G.drillState('strum').done && G.D.set.strum === 'tab', 'tab pattern clean: done, the song plays the tab strum');
eq(G.rungs(S.drills[1]), [52, 56, 60, 64, 68, 72], 'bm7e7 ladder rungs');
/* beginner play-along: down-strums reach the verse and the fill too */
pa = E.plan(S, 5, 5, { strum: 'down', verse: 'simple' });
eq(pa.steps.map((x) => x.beat + x.step.d).join(' '), '0D 1D 2D 3D', 'simple verse on down-strums for a beginner');
pa = E.plan(S, 20, 20, { strum: 'down', verse: 'simple' });
ok(!pa.steps.some((x) => x.step.m), 'no muted chops for a beginner');

/* migration from v5: progress moves up a stage, nothing is lost */
const old = { v: 1, days: {}, parts: {}, set: { strum: 'tab', verse: 'pick', bpm: 60 },
  drills: { strum: { bpm: 60, level: 1, hist: [{ d: '2026-12-01', bpm: 72, ok: true, lv: 0 }, { d: '2026-12-02', bpm: 56, ok: true, lv: 1 }], done: false },
    pick: { bpm: 56, level: 0, hist: [{ d: '2026-12-01', bpm: 52, ok: true, lv: 0 }], done: false } } };
ok(G.migrateLadder(old, true), 'old data migrates once');
eq([old.drills.strum.level, old.drills.strum.bpm, old.drills.strum.hist.map((h) => h.lv).join('')], [2, 60, '12'], 'old tab stage becomes stage 3, tempo kept');
eq([old.drills.pick.level, old.drills.pick.bpm], [1, 56], 'picking already practised: straight to the full figure');
eq(old.set.strum + '/' + old.set.verse, 'starter/simple', 'play-along settles on what is already learned');
ok(!G.migrateLadder(old, true), 'and only once');
const blankOld = { v: 1, set: { strum: 'starter', verse: 'pick' }, drills: { strum: { bpm: 56, level: 0, hist: [], done: false } } };
G.migrateLadder(blankOld, true);
eq([blankOld.drills.strum.level, blankOld.set.strum, blankOld.set.verse], [0, 'down', 'simple'], 'never practised: starts at the beginning');
G.D.drills = {}; G.D.set.strum = 'down'; G.D.set.verse = 'simple';
G.drillState('anchor').done = true; G.drillState('anchor').bpm = 72;   /* for the restore tests below */

/* parts */
G.setPart('chorus', 1);
eq(G.partStatus('chorus2'), 1, 'chorus 2 follows chorus');
eq(G.topRange().to, 4, 'from the top stops at the first part not started');
G.setPart('verse', 1);
eq(G.topRange(), { from: 1, to: 36, name: 'Chorus' }, 'verse + chorus started: from the top runs to bar 36');
G.setPart('interlude', 2);
eq(G.nextPart(), 'chorus', 'solid interlude: next part is the chorus');
eq(G.solidCount(), 1, 'one part solid');

/* week */
G.setNow(new Date(2026, 11, 7, 9, 0));
let w = G.weekDots();
eq(w.length, 7, '7 dots, Monday to Sunday'); ok(w[0].today && !w[0].on && w[6].later, 'Monday is today: a new week, nothing yet');
ok(/0 of 3 this week/.test(G.views.today()), 'the aim is 3 a week, not every day');
G.setNow(new Date(2026, 11, 6, 9, 0)); w = G.weekDots();
ok(w[5].on && w[6].today, 'Sunday: Saturday logged in the same week');
ok(/1 of 3 this week/.test(G.views.today()), 'Sunday shows 1 of 3');

/* undo today */
G.setNow(new Date(2026, 11, 8, 9, 0)); G.markDay();
ok(/Undo today/.test(G.views.today()) && !/I practised without the app today/.test(G.views.today()), 'a ticked day offers Undo today');
G.unmarkDay();
ok(!G.weekDots().find((x) => x.today).on && G.D.days['2026-12-08'] === null, 'undo clears today and leaves a tombstone');
ok(/I practised without the app today/.test(G.views.today()) && !/Undo today/.test(G.views.today()), 'after undo, the tick button is back');
G.mergeIn({ v: 1, days: { '2026-12-08': 1 }, parts: {}, drills: {} });
ok(G.D.days['2026-12-08'] === null, 'restoring an old backup does not bring an undone day back');
G.markDay(); ok(G.weekDots().find((x) => x.today).on, 'ticking again after undo works');
G.setNow(new Date(2026, 11, 7, 9, 0));

/* screens render without holes */
['today', 'song', 'drills', 'more'].forEach((v) => {
  const out = G.views[v]();
  ok(out.length > 200 && !/undefined|NaN|\[object/.test(out), v + ' screen renders cleanly');
});
ok(!/[一-鿿]{6,}/.test(G.views.song().replace(S.title, '')), 'song screen carries no lyrics');
G.blocks().forEach((b, i) => {
  G.setSess({ blocks: G.blocks(), i, t0: Date.now() });
  const out = G.views.sess();
  ok(!/undefined|NaN/.test(out), 'session block ' + (i + 1) + ' renders cleanly');
});
G.setSess(null);
ok(/aria-label="Bm7 chord: frets x 2 0 2 3 3, fingers - 1 - 2 3 4"/.test(G.views.diagram('Bm7')), 'Bm7 diagram labelled with its frets and fingers');

/* fingerings: one per fretted string, none on open or muted strings, one finger per fret */
Object.keys(S.shapes).forEach((n) => {
  const sh = S.shapes[n];
  ok(Array.isArray(sh.fg) && sh.fg.length === 6, n + ': six fingerings');
  sh.f.forEach((f, s) => ok(f > 0 ? sh.fg[s] >= 1 && sh.fg[s] <= 4 : sh.fg[s] === 0, n + ' string ' + s + ': finger matches fret'));
  const used = {}; sh.f.forEach((f, s) => { if (f > 0) { const k = sh.fg[s]; ok(used[k] === undefined || used[k] === f, n + ': finger ' + k + ' on one fret only'); used[k] = f; } });
});
['G', 'Em7', 'Cadd9', 'Bm7', 'Dsus4'].forEach((n) => eq(S.shapes[n].fg.slice(4), [3, 4], n + ': ring and pinky are the anchor'));
['G6add9', 'Em7v', 'Em7/G'].forEach((n) => ok(!S.shapes[n].fg.includes(4) && !S.shapes[n].fg.includes(1), n + ': pinky and index free for frets 4 and 2 of the picking'));

/* the drawn tab matches the PDF */
const nums = (svg) => [...svg.matchAll(/class="tb-num" x="([\d.]+)" y="([\d.]+)">(\d+)</g)].map((m) => ({ x: +m[1], y: +m[2], f: m[3] }));
const line = (y) => Math.round((y - 3.5 - 9) / 9.5);    /* 0 = high e … 5 = low E */
let tb = nums(G.views.tabSVG(1, { strum: 'starter', verse: 'pick' }));
eq(tb.length, 10, 'bar 1 tab: 10 numbers (2 pinches + 6 notes)');
eq(tb.filter((n) => n.f === '3').map((n) => line(n.y)), [5, 5], 'bar 1: 3 on the low E string, twice');
eq(tb.filter((n) => n.f === '4').map((n) => line(n.y)), [3, 3, 3], 'bar 1: three 4s on the D string');
eq(tb.filter((n) => n.f === '0').map((n) => line(n.y)).sort(), [2, 2, 2, 3, 3], 'bar 1: open D twice, open G three times');
tb = nums(G.views.tabSVG(2, { strum: 'starter', verse: 'pick' }));
eq(tb.filter((n) => n.f === '2').map((n) => line(n.y)), [2, 2, 2], 'bar 2: three 2s on the G string');
const arrows = (svg) => (svg.match(/class="tb-arrow/g) || []).length;
eq(arrows(G.views.tabSVG(21, { strum: 'tab' })), 11, 'bar 21 tab pattern: 11 strum arrows');
eq(arrows(G.views.tabSVG(21, { strum: 'starter' })), 6, 'bar 21 starter pattern: 6 strum arrows');
eq((G.views.tabSVG(20, { strum: 'tab', verse: 'pick' }).match(/tb-x/g) || []).length, 4, 'bar 20: four muted chops marked ×');
ok(/let ring/.test(G.views.tabSVG(85, {})), 'bar 85: let ring');
eq(nums(G.views.tabSVG(5, { verse: 'simple' })).length, 0, 'simple strum: no picking numbers');
let grid = G.views.tabGrid(25, 28, 'x', { strum: 'tab', verse: 'pick' });
eq((grid.match(/class="cd sm"/g) || []).length, 5, 'bars 25–28: a diagram at each chord change (Cadd9, Bm7, E7, Am7, D)');
grid = G.views.tabGrid(37, 44, 'x', { strum: 'tab', verse: 'pick' });
eq((grid.match(/class="cd sm"/g) || []).length, 5, 'interlude: 8 bars, 5 diagrams: one per chord change (G, Em7, Cadd9, Dsus4, D)');
ok(!/undefined|NaN/.test(G.views.tabGrid(1, 85, 'all', { strum: 'tab', verse: 'pick' })), 'whole-song tab renders cleanly');
ok(!/undefined|NaN/.test(G.views.tabGrid(1, 85, 'all', { strum: 'starter', verse: 'simple' })), 'whole-song tab renders cleanly (simple)');
eq((G.views.tabGrid(5, 8, 'x', { verse: 'simple' }).match(/<b>([^<]+)<\/b>/g) || []).join(''), '<b>G</b><b>G</b><b>Em7</b><b>Em7</b>', 'simple strum: tab shows the simple chords');
ok(/cd-anchor/.test(G.views.diagram('G')) && !/cd-anchor/.test(G.views.diagram('E7')), 'anchor dots only where the anchor is');

/* backup merge: keeps the phone's data, adds the file's */
const phone = JSON.parse(JSON.stringify(G.D));
const file = { v: 1, days: { '2026-11-30': 1, '2026-12-05': 1 }, parts: { verse: 2, chorus: 0 },
  drills: { pick: { bpm: 60, level: 0, hist: [{ d: '2026-11-30', bpm: 56, ok: true, lv: 0 }], done: false, last: '2026-11-30' },
    anchor: { bpm: 56, level: 0, hist: [{ d: '2026-11-29', bpm: 56, ok: true, lv: 0 }], done: false, last: '2026-11-29' } } };
eq(G.mergeIn(file), 1, 'restore adds the one missing day');
ok(G.D.days['2026-12-05'] && G.D.days['2026-11-30'], 'days are a union');
eq([G.D.parts.verse, G.D.parts.chorus], [2, 1], 'parts keep the higher status');
ok(G.drillState('anchor').done && G.drillState('anchor').bpm === 72, 'restore never lowers a ladder');
eq(G.drillState('pick').bpm, 60, 'restore brings in a drill the phone lacked');
eq(G.drillState('anchor').hist.length, phone.drills.anchor.hist.length + 1, 'history merges without duplicates');
G.mergeIn(file); eq(G.drillState('anchor').hist.length, phone.drills.anchor.hist.length + 1, 'restoring twice adds nothing');
let threw = false; try { G.mergeIn({ hello: 1 }); } catch (e) { threw = true; } ok(threw, 'restore rejects a file that is not a backup');

/* ---------- GitHub backup + todo.json for the Today hub (v7) ---------- */
const keep = JSON.parse(JSON.stringify(G.D));
G.D.drills = {}; G.D.parts = {};
G.setNow(new Date(2026, 11, 9, 20, 30));   /* Wednesday 9 Dec */
G.D.days = { '2026-12-06': 1, '2026-12-07': 1, '2026-12-08': null, '2026-12-09': 1 };
let T = G.todoObj();
eq(Object.keys(T), ['todo'], 'todo.json is { todo: … }');
eq(Object.keys(T.todo), ['at', 'day', 'items', 'week'], 'todo keys: at, day, items, week');
eq(T.todo.day, '2026-12-09', 'todo day is the local date');
ok(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(T.todo.at), 'todo at is an ISO time');
eq(T.todo.items.map((i) => i.t), ['Chord changes, down-strums', 'Interlude', 'Play from the top'], 'items = today’s three blocks, titled as on Today');
eq(T.todo.items.map((i) => i.min), [3, 5, 2], 'items: 3 + 5 + 2 minutes');
ok(T.todo.items.every((i) => Object.keys(i).join() === 't,sub,min,done' && typeof i.sub === 'string' && i.sub.length > 0 && i.sub.length <= 80), 'each item is {t, sub, min, done}, sub at most 80 characters');
eq(T.todo.items[0].sub, 'Four down-strums a bar: G, Em7, Cadd9, Dsus4, D.', 'a long drill sub is cut to its first sentence');
eq(T.todo.items[1].sub, G.blocks()[1].sub, 'a short sub is kept whole');
ok(T.todo.items.every((i) => i.done === true), 'played today: every block done');
eq(T.todo.week, { n: 2, aim: 3, days: ['2026-12-07', '2026-12-09'] }, 'week: Monday to Sunday, last Sunday and an undone day not counted');
eq(JSON.parse(JSON.stringify(T)), T, 'todo survives JSON');
ok(!/[一-鿿]/.test(JSON.stringify(T)), 'todo carries no Chinese text (no lyrics, no title)');
G.D.days['2026-12-09'] = null; T = G.todoObj();
ok(T.todo.items.every((i) => i.done === false) && T.todo.week.n === 1, 'not played today: nothing done, 1 day this week');
G.setNow(new Date(2026, 11, 14, 7, 0)); T = G.todoObj();
eq([T.todo.day, T.todo.week.n, T.todo.week.days], ['2026-12-14', 0, []], 'a new Monday: a new week');
const longS = 'word '.repeat(30).trim();
ok(G.shortSub(longS).length <= 80 && /…$/.test(G.shortSub(longS)), 'a long sub with no full stop is cut at a word with an ellipsis');
/* the public app repo is refused, whatever the case */
['guitar-trainer', 'Guitar-Trainer', 'GUITAR-TRAINER', ' guitar-trainer '].forEach((r) => ok(G.isAppRepo(r), 'refuses the public app repo: "' + r + '"'));
['guitar-trainer-data', 'Guitar-Trainer-Data', 'my-guitar-trainer', ''].forEach((r) => ok(!G.isAppRepo(r), 'allows "' + r + '"'));
/* guard: a wiped phone never overwrites the GitHub copy */
const daysN = (n) => { const o = {}; for (let i = 1; i <= n; i++) o['2026-11-' + (i < 10 ? '0' : '') + i] = 1; return { v: 1, days: o }; };
eq(G.ghGuard(daysN(10), { v: 1, days: {} }), { gh: 10, phone: 0 }, 'guard blocks a wiped phone (10 days on GitHub, 0 here)');
eq(G.ghGuard(daysN(10), daysN(7)), { gh: 10, phone: 7 }, 'guard blocks under 80%');
eq(G.ghGuard(daysN(10), daysN(8)), null, 'guard allows 80% and up');
eq(G.ghGuard(daysN(2), { v: 1, days: {} }), null, 'guard allows when GitHub holds under 3 days');
eq(G.ghGuard({ v: 1, days: { a: null, b: null, c: null } }, { v: 1, days: {} }), null, 'undone days are not practice days');
/* change check: the date is in the hash, the backup timestamp is not */
const bk0 = G.backupObj();
const hA = G.ghHash(G.ghHashInput(bk0, '2026-12-14')), hB = G.ghHash(G.ghHashInput(bk0, '2026-12-15'));
ok(hA !== hB, 'hash changes with the date: the first open each day pushes');
eq(G.ghHash(G.ghHashInput(Object.assign({}, bk0, { lastBackup: { at: '2026-12-14T01:00:00Z' } }), '2026-12-14')), hA, 'hash ignores the backup timestamp');
ok(G.ghHash(G.ghHashInput(Object.assign({}, bk0, { days: { '2026-12-14': 1 } }), '2026-12-14')) !== hA, 'hash changes with practice');
G.D.drills = {}; G.todoObj(); const hC = G.ghHash(G.ghHashInput(G.backupObj(), 'x')); G.todoObj();
eq(G.ghHash(G.ghHashInput(G.backupObj(), 'x')), hC, 'building todo.json settles drill state, so the next check finds nothing changed');
/* the token never leaves gt_gh */
ok(!G.ghOn(), 'GitHub backup off until configured');
ok(/placeholder="guitar-trainer-data" value=""/.test(G.views.more()), 'repo box: grey placeholder, empty value');
store.gt_gh = JSON.stringify({ owner: 'someone', repo: 'guitar-trainer-data', token: 'ghp_TESTONLY_not_real' });
ok(G.ghOn(), 'configured: on');
G.D.token = 'ghp_TESTONLY_not_real'; G.D.set.ghToken = 'ghp_TESTONLY_not_real';   /* even if one ever slipped into D */
const bkTxt = JSON.stringify(G.backupObj()), tdTxt = JSON.stringify(G.todoObj()), moreTxt = G.views.more();
ok(!bkTxt.includes('ghp_TESTONLY') && !/token/i.test(bkTxt), 'token never in the backup');
ok(!tdTxt.includes('ghp_TESTONLY') && !/token/i.test(tdTxt), 'token never in todo.json');
ok(!moreTxt.includes('ghp_TESTONLY') && /\(saved, leave blank to keep\)/.test(moreTxt) && /Forget token/.test(moreTxt), 'More shows the token as saved, never its value');
ok(/never in a backup/.test(moreTxt) && /Back up anyway/.test(moreTxt) && /Restore from GitHub/.test(moreTxt), 'GitHub card: note and buttons');
delete G.D.token; delete G.D.set.ghToken; delete store.gt_gh;
G.D = keep; G.setNow(new Date(2026, 11, 7, 9, 0));

/* ---------- iPhone audio: plays with the silent switch on, recovers from interruptions ---------- */
const eng = fs.readFileSync(path.join(dir, 'engine.js'), 'utf8');
ok(/audioSession\.type = 'playback'/.test(eng), 'engine asks iOS for playback audio (ignores the silent switch)');
ok(/silentLoop\(\)/.test(eng) && /audio\/wav/.test(eng), 'engine has the silent-loop fallback for older iPhones');
ok(/ac\.state === 'running'/.test(eng) && !/ac\.state === 'suspended'/.test(eng), 'engine restarts audio from any non-running state (iOS interrupted too)');
ok(typeof E.state === 'function' && E.state() === 'none', 'engine state readable, no audio created at load');

/* ---------- release markers move together ---------- */
const build = html.match(/const BUILD = 'v(\d+)'/)[1];
const cache = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8').match(/const CACHE = 'gt-v(\d+)'/)[1];
eq(cache, build, 'sw.js CACHE matches BUILD');
eq((html.match(/songs\.js\?v=(\d+)/) || [])[1], build, 'songs.js?v matches BUILD');
eq((html.match(/engine\.js\?v=(\d+)/) || [])[1], build, 'engine.js?v matches BUILD');
ok(!/#[0-9a-fA-F]{3,6}\b/.test(html.split('</style>')[1].replace(/<meta[^>]*>/g, '')), 'no hard-coded colours outside the stylesheet');
const samples = fs.readdirSync(path.join(dir, 'samples/guitar')).filter((f) => f.endsWith('.mp3'));
eq(samples.length, 20, '20 guitar samples'); ok(fs.existsSync(path.join(dir, 'samples/guitar/CREDITS.txt')), 'sample credits present');

console.log(fail ? 'FAILED ' + fail + ' of ' + (pass + fail) : 'ALL GREEN ' + pass + ' passed, 0 failed');
process.exit(fail ? 1 : 0);
