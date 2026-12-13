/* ============================================================================
   engine.js — the Guitar Trainer band: recorded acoustic guitar that strums and
   picks a song's chord shapes in time.
   The audio half (samples, onset trim, string damping, synth fallback, the muted
   "chk") is taken from the SheetPlayer engine (sheet-player/player.js, v12).
   New here: fingerpicking steps, multi-bar patterns, a count-in, and seamless
   loops. plan() is pure (no audio), so the Node harness can test the timing.
   ============================================================================ */
(function () {
  'use strict';
  const OPEN = [40, 45, 50, 55, 59, 64];   /* E2 A2 D3 G3 B3 E4 as MIDI */

  /* ---------- pure: song -> bars -> timed steps ---------- */
  function flatBars(song) {
    const out = [];
    song.sections.forEach((sec) => {
      sec.bars.forEach((spec, i) => {
        const toks = spec.trim().split(/\s+/), share = 4 / toks.length;
        const spans = toks.map((tk, k) => {
          const bits = tk.split(':');
          return { chord: bits[0], style: bits[1] || sec.style, b0: k * share, b1: (k + 1) * share };
        });
        out.push({ no: sec.first + i, sec: sec.id, spans });
      });
    });
    return out;
  }
  function shapeOf(song, name) { return song.shapes[name] || null; }
  function shapeMidis(sh) {
    if (!sh) return [];
    const out = [];
    sh.f.forEach((f, s) => { if (f >= 0) out.push({ s, m: OPEN[s] + f }); });
    return out;
  }
  /* which pattern a style plays, given the learner's settings */
  function patternFor(song, style, opts) {
    const P = song.patterns;
    const o = opts || {}, beginner = o.strum === 'down';
    if (style === 'pick') return o.verse === 'simple' ? (beginner ? P.down : P.soft) : (o.verse === 'pinch' && P.pinch) || P.pick;
    if (style === 'strum') return (o.strum && P[o.strum] && !P[o.strum].steps.some((st) => st.pinch || st.n)) ? P[o.strum] : P.starter;
    if (style === 'fill' && beginner) return P.down;   /* the muted chops wait until the strum is learned */
    return P[style] || P.starter;
  }
  function chordFor(song, name, style, opts) {
    if (style === 'pick' && opts && opts.verse === 'simple') {
      const sh = shapeOf(song, name);
      return (sh && sh.simple) || name;
    }
    return name;
  }
  /* every step of bars [from..to] (PDF bar numbers), in beats from the start of `from` */
  function plan(song, from, to, opts) {
    const bars = flatBars(song).filter((b) => b.no >= from && b.no <= to);
    const steps = [];
    bars.forEach((bar, bi) => {
      bar.spans.forEach((sp) => {
        const pat = patternFor(song, sp.style, opts), len = pat.len || 4;
        const phase = ((bar.no - 1) * 4) % len;   /* odd PDF bars start a 2-bar figure */
        const isPick = sp.style === 'pick' && !(opts && opts.verse === 'simple');
        const chord = chordFor(song, sp.chord, sp.style, opts);
        pat.steps.forEach((st) => {
          const rel = st.p - phase;
          if (rel < sp.b0 - 1e-6 || rel >= sp.b1 - 1e-6) return;
          steps.push({ bar: bar.no, beat: bi * 4 + rel, chord, kind: isPick ? 'pick' : 'strum', step: st });
        });
      });
    });
    steps.sort((a, b) => a.beat - b.beat);
    return { bars: bars.map((b) => b.no), beats: bars.length * 4, steps };
  }
  /* the notes a step sounds (MIDI + string), for the audio and for tests */
  function stepNotes(song, ev) {
    const sh = shapeOf(song, ev.chord), v = shapeMidis(sh), st = ev.step;
    if (ev.kind === 'pick') {
      if (st.pinch) return (sh && sh.pinch ? sh.pinch : [v[0] && v[0].s, v[1] && v[1].s])
        .map((s) => v.find((x) => x.s === s)).filter(Boolean);
      if (st.n) return [{ s: st.n[0], m: OPEN[st.n[0]] + st.n[1] }];
      return [];
    }
    if (st.lo) return v.slice(0, st.lo);
    return v;
  }

  /* ---------- audio (from SheetPlayer v12) ---------- */
  let ac = null, master = null, busIn = null, toneNodes = null, GUITAR = 'synth';
  /* iPhone: Web Audio follows the ring/silent switch unless the page says it is playback audio */
  function playbackSession() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
  }
  function audio() {
    if (ac) return;
    playbackSession();
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ac.createGain(); master.gain.value = 1.6; master.connect(comp); comp.connect(ac.destination);
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 70;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5400; lp.Q.value = 0.5;
    const body = ac.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 115; body.Q.value = 1.0; body.gain.value = 4.5;
    const dry = ac.createGain(); dry.gain.value = 0.9;
    const conv = ac.createConvolver(); conv.buffer = makeIR(1.6, 3.2);
    const wet = ac.createGain(); wet.gain.value = 0.17;
    busIn = hp; hp.connect(lp); lp.connect(body);
    body.connect(dry).connect(master);
    body.connect(conv); conv.connect(wet).connect(master);
    toneNodes = { lp, body, wet };
    applyTone();
  }
  /* recordings already carry the guitar body and a natural top end: don't boom or dull them */
  function applyTone() {
    if (!toneNodes) return; const smp = GUITAR === 'sample';
    toneNodes.body.gain.value = smp ? 0 : 4.5; toneNodes.lp.frequency.value = smp ? 12000 : 5400; toneNodes.wet.gain.value = smp ? 0.11 : 0.17;
  }
  function makeIR(sec, decay) {
    const sr = ac.sampleRate, len = Math.floor(sr * sec), b = ac.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  const _ks = {};
  function ksBuffer(freq, muted) {
    const key = (muted ? 'm' : 'n') + Math.round(freq);
    if (_ks[key]) return _ks[key];
    const sr = ac.sampleRate, N = Math.max(2, Math.round(sr / freq));
    const len = Math.floor(sr * (muted ? 0.18 : 2.3));
    const buf = ac.createBuffer(1, len, sr), out = buf.getChannelData(0), line = new Float32Array(N);
    for (let i = 0; i < N; i++) line[i] = Math.random() * 2 - 1;
    for (let p = 0; p < 2; p++) for (let i = 0; i < N; i++) line[i] = 0.5 * (line[i] + line[(i + 1) % N]);
    const R = muted ? 0.85 : (0.9955 + Math.min(0.0035, 0.4 / freq));
    let idx = 0;
    for (let i = 0; i < len; i++) { const cur = line[idx]; out[i] = cur; line[idx] = 0.5 * (cur + line[(idx + 1) % N]) * R; idx = (idx + 1) % N; }
    _ks[key] = buf; return buf;
  }

  const SAMPLES = {}, ONSET = {}, NORM = {};
  const NOTE_SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function noteToMidi(name) { const m = name.match(/^([A-G])(s?)(-?\d)$/); if (!m) return null; return 12 * (+m[3] + 1) + NOTE_SEMI[m[1]] + (m[2] ? 1 : 0); }
  const midiFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SAMPLE_FILES = ['E2', 'F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'C5', 'D5'];
  function decodeBuf(ab) { return new Promise((res, rej) => { const p = ac.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); }
  /* decode, then measure where the pluck actually starts (skip leading silence) and how loud it is */
  async function decodeInto(name, bytes) {
    const midi = noteToMidi(name); if (midi == null) return false;
    try {
      const buf = await decodeBuf(bytes), d = buf.getChannelData(0); let pk = 0;
      for (let i = 0; i < d.length; i++) { const x = d[i] < 0 ? -d[i] : d[i]; if (x > pk) pk = x; }
      let on = 0; const th = pk * 0.04; for (let i = 0; i < d.length; i++) { if ((d[i] < 0 ? -d[i] : d[i]) > th) { on = i; break; } }
      SAMPLES[midi] = buf; ONSET[midi] = Math.max(0, on / buf.sampleRate - 0.004); NORM[midi] = pk > 0 ? Math.min(4, 0.9 / pk) : 1;
      return true;
    } catch (e) { return false; }
  }
  let samplesP = null;
  function preload(base) {
    if (samplesP) return samplesP;
    audio();
    samplesP = Promise.all(SAMPLE_FILES.map(async (n) => {
      try { const r = await fetch(base + n + '.mp3'); return r.ok && await decodeInto(n, await r.arrayBuffer()) ? 1 : 0; } catch (e) { return 0; }
    })).then((a) => { const n = a.reduce((x, y) => x + y, 0); if (n >= 8) { GUITAR = 'sample'; applyTone(); } return n; });
    return samplesP;
  }
  function nearestSample(freq) {
    const target = 69 + 12 * Math.log2(freq / 440); let best = null, bd = 1e9;
    for (const k in SAMPLES) { const d = Math.abs(k - target); if (d < bd) { bd = d; best = +k; } }
    return best;
  }

  /* one voice per guitar string: a new note on a string damps the old one */
  const live = [], strVoice = [null, null, null, null, null, null];
  function voice(freq, t, gainv, len, muted) {
    const d = ac.createGain(), env = ac.createGain(); let src, end;
    const near = (GUITAR === 'sample' && !muted) ? nearestSample(freq) : null;
    if (near != null) {
      src = ac.createBufferSource(); src.buffer = SAMPLES[near]; const rate = freq / midiFreq(near); src.playbackRate.value = rate;
      const off = ONSET[near] || 0, g = gainv * (NORM[near] || 1), avail = (src.buffer.duration - off) / rate;
      end = t + Math.min(len, avail);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(g, t + 0.004);
      if (len < avail) { env.gain.setValueAtTime(g, Math.max(t + 0.005, end - Math.min(0.25, len * 0.5))); env.gain.exponentialRampToValueAtTime(0.0001, end); }
      src.connect(env).connect(d).connect(busIn); src.start(t, off); src.stop(end + 0.03);
    } else {
      src = ac.createBufferSource(); src.buffer = ksBuffer(freq, muted); src.detune.value = Math.random() * 6 - 3;
      const rel = Math.max(0.04, len); end = t + rel;
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gainv, t + 0.004); env.gain.setValueAtTime(gainv, t + Math.min(0.02, rel)); env.gain.exponentialRampToValueAtTime(0.0001, end);
      src.connect(env).connect(d).connect(busIn); src.start(t); src.stop(end + 0.15);
    }
    const v = { src, d, t0: t, end }; live.push(v);
    if (live.length > 240) { const now = ac.currentTime; for (let i = live.length - 1; i >= 0; i--) if (live[i].end < now - 0.5) live.splice(i, 1); }
    return v;
  }
  function damp(v, t) {
    if (!v || v.end <= t) return; const at = Math.max(t, v.t0 + 0.003);
    try { v.d.gain.setValueAtTime(1, at); v.d.gain.linearRampToValueAtTime(0, at + 0.03); } catch (e) {} v.end = at + 0.03;
  }
  function silenceAll() {
    if (!ac) return; const now = ac.currentTime;
    live.forEach((v) => { try { const g = v.d.gain; g.cancelScheduledValues(now); g.setValueAtTime(v.t0 > now ? 0 : 1, now); g.linearRampToValueAtTime(0, now + 0.03); } catch (e) {} });
    live.length = 0; strVoice.fill(null);
  }
  let _noise = null;
  function chick(t, g) {   /* the fretting hand's percussive "chk": a short band of string noise */
    if (!_noise) { const len = Math.floor(ac.sampleRate * 0.06); _noise = ac.createBuffer(1, len, ac.sampleRate); const d = _noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const s = ac.createBufferSource(); s.buffer = _noise; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800 + Math.random() * 700; bp.Q.value = 0.8;
    const gn = ac.createGain(); gn.gain.value = g; s.connect(bp).connect(gn).connect(busIn); s.start(t);
  }
  function click(t, accent) {   /* count-in: a short woodblock-like tick */
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = accent ? 1600 : 1100;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(accent ? 0.35 : 0.25, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.08);
  }
  const jit = () => Math.random() - 0.5;
  function sound(song, ev, t, spb) {
    const st = ev.step, notes = stepNotes(song, ev); if (!notes.length) return;
    const smp = GUITAR === 'sample';
    if (ev.kind === 'pick') {
      const g = st.pinch ? 0.2 : 0.17, len = smp ? spb * 4 : Math.min(spb * 2, 1.2);
      notes.forEach((n, k) => { const tt = t + k * 0.004 + jit() * 0.004; damp(strVoice[n.s], tt); strVoice[n.s] = voice(midiFreq(n.m), tt, g * (0.92 + Math.random() * 0.16), len, false); });
      return;
    }
    const up = st.d !== 'D', mute = !!st.m, ring = !!st.r;
    const strs = up ? notes.slice(Math.max(0, notes.length - 4)).reverse() : notes.slice();   /* up-strokes catch the top strings */
    const gap = ring ? Math.min(0.09, spb / 7) : (mute ? 0.006 : (up ? 0.008 : 0.011));
    const acc = (st.p % 1 === 0 ? (st.p % 2 === 0 ? 1 : 0.9) : 0.74), vel = acc * 0.85 * (up ? 0.72 : 1);
    t += jit() * 0.008;
    if (mute) {
      strVoice.forEach((x, i) => { damp(x, t); strVoice[i] = null; });
      chick(t, 0.22 * vel);
      strs.forEach((n, k) => voice(midiFreq(n.m), t + k * gap, 0.05 * vel, 0.045, !smp));
      return;
    }
    if (!up && !st.lo) { const keep = new Set(strs.map((n) => n.s)); strVoice.forEach((x, i) => { if (x && !keep.has(i)) { damp(x, t); strVoice[i] = null; } }); }
    strs.forEach((n, k) => {
      const tt = t + k * gap + jit() * 0.002;
      damp(strVoice[n.s], tt);
      const len = smp ? (ring ? spb * 4.5 : Math.min(3.2, spb * 4)) : (ring ? spb * 3 : Math.min(spb * 0.95, 0.9));
      strVoice[n.s] = voice(midiFreq(n.m), tt, (ring ? 0.15 : 0.16) * vel * (0.92 + Math.random() * 0.16), len, false);
    });
  }

  /* ---------- transport: schedule bar by bar, loop without a gap ---------- */
  let run = null;
  function stop() {
    pending = null;
    if (run) { clearInterval(run.timer); run.timers.forEach(clearTimeout); const cb = run.onEnd; run = null; if (cb) cb(); }
    silenceAll();
  }
  /* Older iPhones (no navigator.audioSession): a silent looping <audio> element, started in the tap,
     moves the page into the playback category so the band is heard with the switch on silent. */
  let silentEl = null;
  function silentLoop() {
    if (silentEl || (typeof navigator !== 'undefined' && navigator.audioSession) || typeof Audio === 'undefined') return;
    const n = 4000, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    silentEl = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
    silentEl.loop = true; silentEl.setAttribute('playsinline', '');
    const p = silentEl.play(); if (p && p.catch) p.catch(() => {});
  }
  /* call inside a tap: unlocks audio, and restarts it from 'suspended' or iOS's 'interrupted' */
  function wake() {
    audio(); playbackSession(); silentLoop();
    if (ac.state === 'running') return Promise.resolve();
    let p; try { p = ac.resume(); } catch (e) { p = null; }
    return Promise.race([p || Promise.resolve(), new Promise((r) => setTimeout(r, 800))]).catch(() => {});
  }
  let pending = null;
  function play(o) {
    stop();
    const token = {}; pending = token;
    const woke = wake();
    if (ac.state === 'running') return start(o);
    woke.then(() => { if (pending === token) start(o); });
  }
  function start(o) {
    pending = null;
    const song = o.song, spb = 60 / (o.bpm || song.bpm), LOOK = 0.35;
    const pl = plan(song, o.from, o.to, o.opts);
    const loopBeats = pl.beats; if (!loopBeats) return;
    const count = o.countIn === false ? 0 : 4;
    const t0 = ac.currentTime + 0.12;
    for (let i = 0; i < count; i++) click(t0 + i * spb, i === 0);
    const start = t0 + count * spb;
    const me = { timer: null, timers: [], onEnd: o.onEnd, pass: 0, idx: 0 };
    run = me;
    const at = (pass, beat) => start + (pass * loopBeats + beat) * spb;
    const tick = () => {
      if (run !== me) return;
      const horizon = ac.currentTime + LOOK;
      for (;;) {
        if (me.idx >= pl.steps.length) {
          if (!o.loop) break;
          me.idx = 0; me.pass++;
        }
        const ev = pl.steps[me.idx], t = at(me.pass, ev.beat);
        if (t >= horizon) break;
        sound(song, ev, t, spb); me.idx++;
      }
      /* bar callbacks for the current pass, set just ahead of time */
      while (me.nextBar == null || at(me.barPass, me.nextBar * 4) < horizon + 0.5) {
        if (me.nextBar == null) { me.nextBar = 0; me.barPass = 0; }
        if (me.nextBar >= pl.bars.length) { if (!o.loop) break; me.nextBar = 0; me.barPass++; }
        const bi = me.nextBar, t = at(me.barPass, bi * 4);
        if (o.onBar) me.timers.push(setTimeout(() => { if (run === me) o.onBar(pl.bars[bi]); }, Math.max(0, (t - ac.currentTime) * 1000)));
        me.nextBar++;
      }
      if (me.timers.length > 64) me.timers.splice(0, 32);
    };
    tick(); me.timer = setInterval(tick, 100);
    if (!o.loop) {
      const endMs = (at(0, loopBeats) - ac.currentTime) * 1000 + 600;
      me.timers.push(setTimeout(() => { if (run === me) stop(); }, endMs));
    }
  }

  /* back from the background with a loop running: iOS may have interrupted the audio */
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ac && ac.state !== 'running') { try { ac.resume(); } catch (e) {} }
  });

  const api = {
    flatBars, plan, stepNotes, shapeMidis, patternFor, OPEN,
    preload, play, stop,
    isPlaying: () => !!run,
    unlock: () => { wake(); },
    state: () => (ac ? ac.state : 'none'),
    /* for verification only */
    debug: () => ({
      guitar: GUITAR, samples: Object.keys(SAMPLES).length, ctx: ac,
      tap: () => { audio(); const an = ac.createAnalyser(); an.fftSize = 2048; master.connect(an); return an; }
    })
  };
  if (typeof window !== 'undefined') window.GuitarEngine = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
