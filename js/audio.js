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
    // 長而柔的殘響，營造空靈感
    reverb = ctx.createConvolver(); reverb.buffer = impulse(7, 3.2);
    const wet = ctx.createGain(); wet.gain.value = 0.7; reverb.connect(wet); wet.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0;
    const musicDry = ctx.createGain(); musicDry.gain.value = 0.45;
    musicBus.connect(musicDry); musicDry.connect(master); musicBus.connect(reverb);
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

  function noiseBuffer(seconds, pink = false) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (!pink) { d[i] = w; continue; }
      b0 = 0.99765 * b0 + w * 0.0990460;
      b1 = 0.96300 * b1 + w * 0.2965164;
      b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    return buf;
  }

  // 柔和的鐘聲（呼吸引導與背景點綴用）
  function bell(freq, when, vol, dest, length = 4.5) {
    const t = when ?? ctx.currentTime;
    [[1, 1], [2.01, 0.28], [3.0, 0.08]].forEach(([m, a], idx) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * m;
      o.detune.value = (Math.random() - 0.5) * 6;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * a, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length / (1 + idx * 0.7));
      o.connect(g); g.connect(dest);
      o.start(t); o.stop(t + length + 0.1);
    });
  }

  // 敲擊頌缽：約 1 秒的短促敲擊聲
  function bowlStrike(freq = 293.66, vol = 0.35) {
    const t = ctx.currentTime + 0.01;
    const dur = 1.0;
    const out = ctx.createGain(); out.gain.value = 1;
    const wet = ctx.createGain(); wet.gain.value = 0.12;   // 少量殘響，避免拖得太長
    out.connect(master); out.connect(wet); wet.connect(reverb);

    // 頌缽的非整數倍泛音，每個泛音用兩個微差頻率產生「嗡嗡」的拍頻
    const partials = [[1, 1, 0.6], [2.71, 0.45, 1.1], [5.15, 0.2, 1.7], [8.43, 0.08, 2.3]];
    partials.forEach(([ratio, amp, beat], idx) => {
      [-beat, beat].forEach((b) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = freq * ratio + b;
        const peak = vol * amp * 0.5;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
        g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.18 / (1 + idx * 0.5));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (1 + idx * 0.35));
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + dur + 0.05);
      });
    });

    // 木槌敲擊瞬間的「叩」聲
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.05);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 6; bp.Q.value = 2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.5, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    n.connect(bp); bp.connect(ng); ng.connect(out);
    n.start(t); n.stop(t + 0.05);
  }

  // ---------- 背景音樂：柔和空靈的和聲、風聲與遠方的鐘聲 ----------
  // 高音域、開放的和弦（以 D 大調五聲為主，沒有不和諧音）
  const PAD_CHORDS = [
    [293.66, 440.00, 587.33, 659.25],   // D  A  D  E
    [246.94, 369.99, 493.88, 587.33],   // B  F# B  D
    [261.63, 392.00, 523.25, 587.33],   // C  G  C  D
    [220.00, 329.63, 440.00, 554.37]    // A  E  A  C#
  ];
  const CHIME_NOTES = [587.33, 659.25, 739.99, 880, 987.77, 1174.66];

  function startMusic() {
    if (!ensure() || music) return;
    const t = ctx.currentTime;
    const nodes = [];

    const padGain = ctx.createGain(); padGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.2;
    padGain.connect(lp); lp.connect(musicBus);
    padGain.gain.linearRampToValueAtTime(0.11, t + 8);

    // 每個聲部各自緩慢地呼吸起伏
    const voices = PAD_CHORDS[0].map((f, i) => {
      const vg = ctx.createGain(); vg.gain.value = 0.14;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.04 + i * 0.017;
      const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 0.1;
      lfo.connect(lfoAmt); lfoAmt.connect(vg.gain); lfo.start();
      vg.connect(padGain);
      const oscs = [-4, 4].map((cents) => {
        const o = ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = f; o.detune.value = cents;
        o.connect(vg); o.start();
        return o;
      });
      nodes.push(lfo, ...oscs);
      return oscs;
    });

    // 輕柔的風聲
    const air = ctx.createBufferSource(); air.buffer = noiseBuffer(8, true); air.loop = true;
    const airBp = ctx.createBiquadFilter(); airBp.type = 'bandpass'; airBp.frequency.value = 900; airBp.Q.value = 0.8;
    const airLfo = ctx.createOscillator(); airLfo.frequency.value = 0.03;
    const airLfoAmt = ctx.createGain(); airLfoAmt.gain.value = 500;
    airLfo.connect(airLfoAmt); airLfoAmt.connect(airBp.frequency); airLfo.start();
    const airG = ctx.createGain(); airG.gain.value = 0;
    airG.gain.linearRampToValueAtTime(0.035, t + 10);
    air.connect(airBp); airBp.connect(airG); airG.connect(musicBus); air.start();
    nodes.push(air, airLfo);

    let chordIdx = 0;
    const chordTimer = setInterval(() => {
      chordIdx = (chordIdx + 1) % PAD_CHORDS.length;
      const now = ctx.currentTime;
      PAD_CHORDS[chordIdx].forEach((f, i) => voices[i].forEach((o) => o.frequency.setTargetAtTime(f, now, 4)));
    }, 24000);

    // 稀疏、遙遠的鐘聲
    let chimeTimer;
    const chime = () => {
      const f = CHIME_NOTES[Math.floor(Math.random() * CHIME_NOTES.length)];
      bell(f, ctx.currentTime + 0.05, 0.018 + Math.random() * 0.015, musicBus, 7);
      chimeTimer = setTimeout(chime, 7000 + Math.random() * 8000);
    };
    chimeTimer = setTimeout(chime, 5000);

    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(musicVol, t + 4);

    music = { nodes, chordTimer, get chimeTimer() { return chimeTimer; } };
  }

  function stopMusic() {
    if (!music) return;
    const m = music; music = null;
    clearInterval(m.chordTimer); clearTimeout(m.chimeTimer);
    const t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(0, t + 2);
    setTimeout(() => m.nodes.forEach((n) => { try { n.stop(); } catch {} }), 2200);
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
    // 按下「開始抽牌／再抽一次」
    draw() {
      if (!sfxOn || !ensure()) return;
      bowlStrike(293.66, 0.38);
    },
    // 翻開牌卡：左牌音較低沉，右牌音較明亮
    flip(side) {
      if (!sfxOn || !ensure()) return;
      bowlStrike(side === 'L' ? 261.63 : 349.23, 0.32);
    },
    breath(phase) {
      if (!sfxOn || !ensure()) return;
      const f = { in: 293.66, hold: 369.99, out: 220 }[phase] || 293.66;
      bell(f, ctx.currentTime, 0.06, sfxBus, 3.5);
    },
    tap() {
      if (!sfxOn || !ensure()) return;
      bell(1174.66, ctx.currentTime, 0.035, sfxBus, 1.2);
    }
  };
})();
