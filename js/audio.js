/* 星月療癒卡 — 即時合成音效（Web Audio，無外部音檔） */
const Sound = (() => {
  let ctx = null, master, musicBus, sfxBus, reverb;
  let music = null;
  let musicVol = 0.5, sfxOn = true;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(4.5, 2.6);
    const wet = ctx.createGain(); wet.gain.value = 0.55; reverb.connect(wet); wet.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master); musicBus.connect(reverb);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master); sfxBus.connect(reverb);
    return true;
  }

  function impulse(seconds, decay) {
    const rate = ctx.sampleRate, len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // 頌缽般的鐘聲
  function bell(freq, when, vol, dest, length = 4.5) {
    const t = when ?? ctx.currentTime;
    const partials = [[1, 1], [2.01, 0.32], [2.76, 0.18], [5.4, 0.06]];
    partials.forEach(([m, a], idx) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * m;
      o.detune.value = (Math.random() - 0.5) * 6;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * a, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length / (1 + idx * 0.6));
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + length + 0.1);
    });
  }

  function swoosh(dur = 0.6, vol = 0.25, from = 300, to = 2400) {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(dur + 0.1);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t); src.stop(t + dur + 0.1);
  }

  // ---------- 背景音樂：溫暖的持續和聲 + 隨機的鐘聲 ----------
  const PAD_CHORDS = [
    [110.00, 164.81, 220.00, 329.63],   // A
    [98.00, 146.83, 196.00, 293.66],    // G
    [87.31, 130.81, 174.61, 261.63],    // F
    [110.00, 164.81, 220.00, 277.18]    // A (亮)
  ];
  const CHIME_NOTES = [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];

  function startMusic() {
    if (!ensure() || music) return;
    const t = ctx.currentTime;
    const padGain = ctx.createGain(); padGain.gain.value = 0.0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 260;
    lfo.connect(lfoAmt); lfoAmt.connect(lp.frequency); lfo.start();
    padGain.connect(lp); lp.connect(musicBus);
    padGain.gain.linearRampToValueAtTime(0.16, t + 4);

    const voices = PAD_CHORDS[0].map((f) => {
      const pair = [-5, 5].map((cents, i) => {
        const o = ctx.createOscillator();
        o.type = i ? 'triangle' : 'sine';
        o.frequency.value = f; o.detune.value = cents;
        const g = ctx.createGain(); g.gain.value = 0.22;
        o.connect(g); g.connect(padGain); o.start();
        return o;
      });
      return pair;
    });

    // 深沉的低音
    const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 55;
    const subG = ctx.createGain(); subG.gain.value = 0.18; sub.connect(subG); subG.connect(padGain); sub.start();

    let chordIdx = 0;
    const chordTimer = setInterval(() => {
      chordIdx = (chordIdx + 1) % PAD_CHORDS.length;
      const now = ctx.currentTime;
      PAD_CHORDS[chordIdx].forEach((f, i) => voices[i].forEach((o) => o.frequency.setTargetAtTime(f, now, 2.2)));
      sub.frequency.setTargetAtTime(PAD_CHORDS[chordIdx][0] / 2, now, 2.2);
    }, 16000);

    let chimeTimer;
    const chime = () => {
      const f = CHIME_NOTES[Math.floor(Math.random() * CHIME_NOTES.length)];
      bell(f, ctx.currentTime + 0.05, 0.05 + Math.random() * 0.04, musicBus, 6);
      if (Math.random() < 0.35) bell(f * 1.5, ctx.currentTime + 0.5, 0.03, musicBus, 5);
      chimeTimer = setTimeout(chime, 3500 + Math.random() * 5500);
    };
    chimeTimer = setTimeout(chime, 2500);

    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(musicVol, t + 2.5);

    music = { voices, sub, lfo, padGain, chordTimer, get chimeTimer() { return chimeTimer; } };
  }

  function stopMusic() {
    if (!music) return;
    const m = music; music = null;
    clearInterval(m.chordTimer); clearTimeout(m.chimeTimer);
    const t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(0, t + 1.5);
    setTimeout(() => {
      m.voices.flat().forEach((o) => o.stop());
      m.sub.stop(); m.lfo.stop();
    }, 1700);
  }

  return {
    unlock() { ensure(); },
    setMusicVolume(v) {
      musicVol = v;
      if (ctx && music) musicBus.gain.setTargetAtTime(v, ctx.currentTime, 0.3);
    },
    setSfx(on) { sfxOn = on; },
    startMusic, stopMusic,
    isPlaying: () => !!music,
    shuffle() {
      if (!sfxOn || !ensure()) return;
      swoosh(0.45, 0.18, 400, 2600);
      setTimeout(() => swoosh(0.45, 0.16, 500, 3000), 380);
      setTimeout(() => swoosh(0.5, 0.14, 350, 2200), 760);
    },
    flip(side) {
      if (!sfxOn || !ensure()) return;
      swoosh(0.35, 0.16, 800, 4000);
      const base = side === 'L' ? 392 : 523.25;
      bell(base, ctx.currentTime + 0.25, 0.22, sfxBus, 5);
      bell(base * 1.5, ctx.currentTime + 0.42, 0.1, sfxBus, 4);
    },
    breath(phase) {
      if (!sfxOn || !ensure()) return;
      const f = { in: 261.63, hold: 329.63, out: 196 }[phase] || 261.63;
      bell(f, ctx.currentTime, 0.09, sfxBus, 3.5);
    },
    tap() {
      if (!sfxOn || !ensure()) return;
      bell(1046.5, ctx.currentTime, 0.05, sfxBus, 1.2);
    }
  };
})();
