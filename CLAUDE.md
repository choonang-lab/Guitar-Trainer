# CLAUDE.md — Guitar Trainer

> **Read `~/app-kit/APPS.md` first** (on the owner's Mac): how the apps connect, one session per app, the `todo.json` contract for the Today hub, privacy and token rules. Update it if this change alters how apps connect.

Vanilla-JS PWA for learning a song's guitar accompaniment. First song: Jay Chou's 不能说的秘密
(大树音乐屋 tab, key G, no capo). Built 5 Dec 2026 as the one deliberate exception to the owner's
"no new apps" rule: keep it small. 如烟 · Mastery Path (`~/Ru-Yan-Guitar`) is a separate app and
stays separate.

## Files
- `index.html`: the app (HTML, CSS and one bare inline `<script>`). Tabs: Today · Song · Drills · More.
- `songs.js`: the song library, content as data. **Add a song here, not new screens.**
  The format is described in its header comment. Bar numbers are the PDF's own.
  Every shape needs `fg` (fingers) too: the drawn tab view (v4) puts a fingered chord diagram
  wherever the chord changes, and draws each bar's tab (fret numbers for picking, arrows for
  strums) from the same patterns the engine plays. While playing, the current bar lights up
  and the page or session screen scrolls once per row (`follow()`, scrollIntoView with a
  scroll-margin; `scrollBy` with smooth behaviour didn't move in testing).
- `engine.js`: the band. Its audio half comes from `sheet-player/player.js` (v12: samples,
  onset trim, string damping, synth fallback). New here: picking steps, multi-bar patterns,
  count-in and gapless loops. `plan()` is pure, so the harness tests the timing.
- `samples/guitar/`: 20 University of Iowa EMS notes via tonejs-instruments, **CC BY 3.0. Keep the
  credit** (More › About and `CREDITS.txt`).
- `sw.js` (pages network-first, samples and icons cache-first), `manifest.json`, icons,
  `test-logic.js` (the harness).

## Rules on every change
1. **Bump three version markers together**: `const BUILD = 'vN'` and both `?v=N` script URLs in
   index.html, plus `const CACHE = 'gt-vN'` in sw.js. The harness checks they match.
2. Parse-check, then run the harness. Both must pass:
   `node -e "new Function(require('fs').readFileSync('index.html','utf8').match(/<script>([\s\S]*)<\/script>/)[1]);console.log('parse OK')"`
   `node test-logic.js` (must print ALL GREEN). Any extra `<script>` tag must carry an attribute (`src=` or `id=`).
3. **Personal App Kit** (`~/app-kit/DESIGN.md`): music domain (violet), every colour a token, no
   emoji, at most 4 tabs. The kit's `.ak button{color:inherit}` outranks `.ak-btn`; this app uses
   `.ak :where(button,…)` instead. Keep that, or button labels turn dark.
4. **No lyrics in the public repo.** The owner follows the words in their own PDF, and the bar
   numbers match it.
5. Storage: `localStorage` `gt_data` (days, drills, parts, settings), `gt_theme`, and (v7) `gt_gh`
   (GitHub config incl. token) + `gt_gh_hash`/`gt_gh_hash_at` (last push). Restoring
   merges and never lowers a ladder. **Never rename the repo**: the URL is where iPhone keeps
   the data.
6. Deploy only when the owner says so ("push and merge"). Work on a branch.

## Teaching model
Today is a 10-minute session: 3 min drill, 5 min part (the next part in `learnOrder` that isn't
Solid), 2 min play from the top (the intro plus every following part that has been started).
**v6 (13 Dec 2026), the beginner's ladder, at the owner's request** ("the drills seem very hard for
someone starting out"): the drills are steps done IN ORDER, and Today's drill is the first one not
done: (1) chord changes with four down-strums a bar, (2) the chorus chords incl. Bm7–E7 on
down-strums, (3) verse picking, stage 1 thumb and finger together on every beat, stage 2 the full
figure, (4) the chorus strum built up in stages: down, down-up → Starter → the tab pattern. Each
drill or stage climbs a tempo ladder from its start to the song's tempo in steps of 4; **two clean
runs move up a step**. A drill's `opts` (or its stage's) set how the band plays it.
The song's play-along settings follow progress: a new player hears down-strums (`strum: 'down'`,
which also turns the simple-strum verse and the muted fill into plain downs) and simple strum for
the verse; finishing a strum stage sets the song to that strum, finishing the picking switches the
verse to picking. `migrateLadder()` moves v5 data (and old backup files) up one stage once, keeping
progress. The week counts Monday to Sunday against an aim of **3 days**, the same as the Today app,
not every day. Practice days count when a drill is logged, a session runs over a minute, the
2-minute play is used, or "I practised without the app today" is tapped.

## GitHub backup + todo.json (v7, 13 Dec 2026)
More › GitHub backup writes the Save-backup object (`backupObj()`: D with any token-like key dropped)
to `guitar-trainer.json` in a **private** repo (`<owner>/guitar-trainer-data`) via the contents API,
then writes `todo.json` beside it for the Today hub (read-only there). Same pattern as The Rebuild
(`~/Hyrox-Prep`, `ghPush`/`ghPutTodo`).
- **Token**: only in `gt_gh` on the phone. Never in a backup file, todo.json or the page.
- **Public repo refused**: `isAppRepo()` matches `/^guitar-trainer$/i` (GitHub names are
  case-insensitive), checked before the config is stored and again before any push.
- **When**: 8 s after any `save()`, on `visibilitychange` to hidden, on `online`, and 4 s after
  startup. Skipped when `ghHash(ghHashInput(backup, today))` equals `gt_gh_hash`; the hash ignores
  `lastBackup` and includes the date, so the first open each day always pushes (todo.json stays
  current). One push at a time; 3 attempts on 409/422 with a fresh sha.
- **Guard** (`ghGuard`): no push when GitHub holds >= 3 practice days and this phone < 80% of
  them (wiped phone); the owner restores from GitHub first or taps Back up anyway.
  Restore from GitHub uses `mergeIn()` (merge, never lowers a ladder).
- **todo.json contract** (the Today app parses this, keep the shape):
  `{"todo":{"at":ISO,"day":"YYYY-MM-DD" (local),"items":[{"t","sub" (<=80 chars),"min","done"}x3],
  "week":{"n","aim":3,"days":[...]}}}`. items = `blocks()` (drill 3, part 5, top 2) titled as on
  Today; `done` = today is a practice day (blocks aren't tracked separately); week = `weekDots()`
  Monday to Sunday. `todoObj()` is built before the hash because `blocks()` creates drill state.
