/* 星月療癒卡 — 主程式 */
(() => {
  'use strict';

  // 開牌圖是否還印著原始文字（「前行之牌」等）。
  // 換成無字版開牌圖後，改成 false，底部銘牌就會移除、金句回到正中央。
  const FRONT_HAS_TEXT = true;

  const STORE_KEY = 'celestial-healing-cards.v1';
  const HISTORY_MAX = 300;
  const BREATH = [
    { key: 'in', word: '吸氣', sec: 4, scale: 1.65 },
    { key: 'hold', word: '停留', sec: 4, scale: 1.65 },
    { key: 'out', word: '吐氣', sec: 6, scale: 0.75 }
  ];
  const DECKS = { L: RELEASE, R: RECEIVE };
  const SIDE_NAME = { L: '釋放', R: '注入' };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  if (FRONT_HAS_TEXT) document.body.classList.add('front-has-text');

  // ---------- 資料 ----------
  const defaults = () => ({
    settings: { music: false, musicVol: 0.5, sfx: true, breaths: 3 },
    decks: { L: { order: [], pos: 0, last: -1 }, R: { order: [], pos: 0, last: -1 } },
    history: [],
    favs: [],
    totalDraws: 0
  });
  let store;
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY));
    store = Object.assign(defaults(), raw || {});
    store.settings = Object.assign(defaults().settings, store.settings);
  } catch { store = defaults(); }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch {} };

  function shuffled(n) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // 一輪抽完才重新洗牌，且新一輪的第一張不會與上一張相同
  function drawFrom(side) {
    const n = DECKS[side].length;
    const d = store.decks[side];
    if (!Array.isArray(d.order) || d.order.length !== n || d.pos >= n) {
      d.order = shuffled(n); d.pos = 0;
      if (d.order[0] === d.last && n > 1) [d.order[0], d.order[1]] = [d.order[1], d.order[0]];
    }
    const idx = d.order[d.pos++];
    d.last = idx;
    return idx;
  }

  const favKey = (side, idx) => `${side}:${idx}`;
  const isFav = (side, idx) => store.favs.some((f) => f.k === favKey(side, idx));
  function toggleFav(side, idx) {
    const k = favKey(side, idx);
    const i = store.favs.findIndex((f) => f.k === k);
    if (i >= 0) { store.favs.splice(i, 1); toast('已取消收藏'); }
    else { store.favs.unshift({ k, t: Date.now() }); toast('已收藏這句話'); }
    save();
    return i < 0;
  }

  // ---------- 元件 ----------
  const spread = $('#spread');
  const cards = { L: $('#cardL'), R: $('#cardR') };
  const hearts = { L: $('.heart[data-side="L"]'), R: $('.heart[data-side="R"]') };
  const hint = $('#hint');
  const drawBtn = $('#drawBtn');
  const afterActions = $('#afterActions');

  let phase = 'idle';       // idle | busy | ready | done
  let current = null;       // { t, L, R }
  const flipped = { L: false, R: false };

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function setHint(html) {
    hint.classList.add('fade');
    setTimeout(() => { hint.innerHTML = html; hint.classList.remove('fade'); }, 250);
  }

  function updateHearts() {
    ['L', 'R'].forEach((s) => {
      if (!current) return;
      hearts[s].classList.toggle('on', isFav(s, current[s]));
    });
  }

  async function startDraw() {
    if (phase === 'busy' || phase === 'ready') return;
    Sound.unlock();
    phase = 'busy';
    drawBtn.hidden = true;
    afterActions.hidden = true;
    Object.values(hearts).forEach((h) => (h.hidden = true));

    if (flipped.L || flipped.R) {
      ['L', 'R'].forEach((s) => { cards[s].classList.remove('flipped'); flipped[s] = false; });
      setHint('讓剛才的訊息，輕輕沉澱');
      await wait(1100);
    }

    const n = store.settings.breaths;
    if (n > 0) await breathe(n);

    setHint('洗牌中<br>讓宇宙為你挑選此刻的訊息');
    spread.classList.add('shuffling');
    Sound.shuffle();
    await wait(1350);
    spread.classList.remove('shuffling');

    current = { t: Date.now(), L: drawFrom('L'), R: drawFrom('R') };
    store.history.unshift(current);
    if (store.history.length > HISTORY_MAX) store.history.length = HISTORY_MAX;
    store.totalDraws++;
    save();

    ['L', 'R'].forEach((s) => {
      $('.quote', cards[s]).textContent = DECKS[s][current[s]];
      cards[s].classList.add('can-flip');
    });
    setHint('輕觸牌卡，翻開給你的訊息<br>先翻左牌，讓情緒流出');
    phase = 'ready';
  }

  function flip(side) {
    if (phase !== 'ready' || flipped[side]) return;
    flipped[side] = true;
    cards[side].classList.remove('can-flip');
    cards[side].classList.add('flipped');
    Sound.flip(side);
    setTimeout(() => { hearts[side].hidden = false; updateHearts(); }, 900);

    if (flipped.L && flipped.R) {
      phase = 'done';
      setTimeout(() => {
        setHint('深呼吸，讓這兩句話陪伴你<br>輕觸牌卡可以放大閱讀');
        afterActions.hidden = false;
      }, 1200);
    } else {
      setHint(side === 'L'
        ? '吐一口氣，讓它流出去<br>再翻開右牌，讓正念流入'
        : '感受這份溫柔<br>再翻開左牌，讓情緒流出');
    }
  }

  ['L', 'R'].forEach((side) => {
    const el = cards[side];
    el.addEventListener('click', () => (flipped[side] ? openZoom(side) : flip(side)));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
    });
    hearts[side].addEventListener('click', () => {
      if (!current) return;
      toggleFav(side, current[side]);
      updateHearts();
      hearts[side].classList.remove('pop'); void hearts[side].offsetWidth; hearts[side].classList.add('pop');
      Sound.tap();
    });
  });

  drawBtn.addEventListener('click', startDraw);
  $('#againBtn').addEventListener('click', startDraw);

  // ---------- 呼吸引導 ----------
  function breathe(rounds) {
    const ov = $('#breath'), orb = $('#breathOrb'), word = $('#breathWord'),
      secEl = $('#breathSec'), countEl = $('#breathCount');
    ov.hidden = false;
    let cancelled = false, timer = null, resolveFn;
    const done = new Promise((r) => (resolveFn = r));
    const finish = () => {
      if (cancelled) return;
      cancelled = true; clearTimeout(timer);
      ov.hidden = true;
      orb.style.transitionDuration = '0s'; orb.style.transform = 'scale(.75)';
      resolveFn();
    };
    $('#skipBreath').onclick = finish;

    const tick = (fn, ms) => new Promise((r) => { timer = setTimeout(() => { if (!cancelled) { fn && fn(); r(); } }, ms); });

    (async () => {
      word.textContent = '準備'; secEl.textContent = '';
      countEl.textContent = `正念呼吸　共 ${rounds} 次`;
      await tick(null, 1400);
      for (let r = 1; r <= rounds && !cancelled; r++) {
        countEl.textContent = `第 ${r} / ${rounds} 次呼吸`;
        for (const p of BREATH) {
          if (cancelled) return;
          word.textContent = p.word;
          Sound.breath(p.key);
          orb.style.transitionDuration = `${p.sec}s`;
          orb.style.transform = `scale(${p.scale})`;
          for (let s = p.sec; s > 0 && !cancelled; s--) {
            secEl.textContent = s;
            await tick(null, 1000);
          }
        }
      }
      if (!cancelled) {
        word.textContent = '很好'; secEl.textContent = '';
        await tick(null, 900);
        finish();
      }
    })();
    return done;
  }

  // ---------- 放大檢視 ----------
  function openZoom(side) {
    const zoom = $('#zoom'), holder = $('#zoomCard');
    holder.innerHTML = '';
    const clone = cards[side].cloneNode(true);
    clone.removeAttribute('id');
    clone.classList.remove('can-flip');
    holder.appendChild(clone);
    zoom.hidden = false;
  }
  $('#zoom').addEventListener('click', () => ($('#zoom').hidden = true));

  // ---------- 抽屜 ----------
  const sheet = $('#sheet'), backdrop = $('#sheetBackdrop');
  function openSheet(title, render) {
    $('#sheetTitle').textContent = title;
    const body = $('#sheetBody');
    body.innerHTML = '';
    render(body);
    body.scrollTop = 0;
    sheet.hidden = false; backdrop.hidden = false;
  }
  function closeSheet() { sheet.hidden = true; backdrop.hidden = true; }
  $('#sheetClose').addEventListener('click', closeSheet);
  backdrop.addEventListener('click', closeSheet);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#zoom').hidden) $('#zoom').hidden = true;
    else if (!sheet.hidden) closeSheet();
  });

  const heartSvg = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
  const fmtDate = (t) => new Date(t).toLocaleString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

  function quoteLine(side, idx) {
    const row = document.createElement('div');
    row.className = 'qline';
    row.innerHTML = `<span class="qtag ${side}">${SIDE_NAME[side]}</span><span class="qtext"></span>
      <button class="mini-heart ${isFav(side, idx) ? 'on' : ''}" aria-label="收藏">${heartSvg}</button>`;
    $('.qtext', row).textContent = DECKS[side][idx];
    $('.mini-heart', row).addEventListener('click', (e) => {
      const on = toggleFav(side, idx);
      e.currentTarget.classList.toggle('on', on);
      updateHearts();
    });
    return row;
  }

  function renderHistory(body) {
    if (!store.history.length) {
      body.innerHTML = '<p class="empty">還沒有抽牌紀錄<br>回到牌桌，抽出你的第一組牌吧</p>';
      return;
    }
    const frag = document.createDocumentFragment();
    store.history.forEach((h) => {
      const box = document.createElement('div');
      box.className = 'record';
      box.innerHTML = `<div class="record-date">${fmtDate(h.t)}</div>`;
      box.appendChild(quoteLine('L', h.L));
      box.appendChild(quoteLine('R', h.R));
      frag.appendChild(box);
    });
    body.appendChild(frag);
  }

  function renderFavs(body) {
    if (!store.favs.length) {
      body.innerHTML = '<p class="empty">還沒有收藏的金句<br>翻開牌卡後，點牌下方的愛心就能收藏</p>';
      return;
    }
    const box = document.createElement('div');
    box.className = 'record';
    store.favs.forEach((f) => {
      const [side, idx] = f.k.split(':');
      const line = quoteLine(side, +idx);
      $('.mini-heart', line).addEventListener('click', () => setTimeout(() => line.remove(), 200));
      box.appendChild(line);
    });
    body.appendChild(box);
  }

  // ---------- 安裝 ----------
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function renderSettings(body) {
    const s = store.settings;
    const progress = (side) => {
      const d = store.decks[side], n = DECKS[side].length;
      const used = d.order && d.order.length === n ? d.pos : 0;
      return `<div class="progress-bar"><i style="width:${(used / n) * 100}%"></i></div><small>本輪已抽 ${used} / ${n} 句</small>`;
    };
    body.innerHTML = `
      <div class="set-group">
        <h3>聲音</h3>
        <div class="set-row"><div>背景音樂<small>即時合成的冥想音樂</small></div>
          <label class="switch"><input type="checkbox" id="setMusic" ${s.music ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div>音樂音量</div>
          <input type="range" id="setVol" min="0" max="1" step="0.05" value="${s.musicVol}" aria-label="音樂音量"></div>
        <div class="set-row"><div>翻牌與呼吸音效</div>
          <label class="switch"><input type="checkbox" id="setSfx" ${s.sfx ? 'checked' : ''}><span></span></label></div>
      </div>
      <div class="set-group">
        <h3>抽牌前的呼吸引導</h3>
        <div class="set-row"><div>呼吸次數<small>吸 4 秒 · 停 4 秒 · 吐 6 秒</small></div>
          <div class="seg" id="setBreath">
            ${[0, 1, 3, 5].map((v) => `<button data-v="${v}" class="${s.breaths === v ? 'on' : ''}">${v ? v + ' 次' : '關閉'}</button>`).join('')}
          </div></div>
      </div>
      <div class="set-group">
        <h3>抽牌進度</h3>
        <div class="set-row"><div>釋放牌（360 句）${progress('L')}</div></div>
        <div class="set-row"><div>注入牌（360 句）${progress('R')}</div></div>
        <div class="set-row"><div>重新洗牌<small>從頭開始新的一輪</small></div><button class="small-btn" id="resetDeck">重新洗牌</button></div>
        <div class="set-row"><div>清除抽牌紀錄<small>收藏會保留</small></div><button class="small-btn danger" id="clearHistory">清除</button></div>
      </div>
      <div class="set-group">
        <h3>安裝到手機</h3>
        <div class="set-row" id="installRow"></div>
      </div>
      <p class="note">星月療癒卡 · 共 720 句療癒金句<br>所有紀錄只存在這支裝置上。</p>`;

    $('#setMusic', body).addEventListener('change', (e) => setMusic(e.target.checked));
    $('#setVol', body).addEventListener('input', (e) => {
      s.musicVol = +e.target.value; Sound.setMusicVolume(s.musicVol); save();
    });
    $('#setSfx', body).addEventListener('change', (e) => { s.sfx = e.target.checked; Sound.setSfx(s.sfx); save(); });
    $$('#setBreath button', body).forEach((b) => b.addEventListener('click', () => {
      s.breaths = +b.dataset.v; save();
      $$('#setBreath button', body).forEach((x) => x.classList.toggle('on', x === b));
    }));
    $('#resetDeck', body).addEventListener('click', () => {
      store.decks = defaults().decks; save(); renderSettingsAgain(); toast('已重新洗牌');
    });
    $('#clearHistory', body).addEventListener('click', () => {
      if (!confirm('確定要清除所有抽牌紀錄嗎？收藏的金句會保留。')) return;
      store.history = []; save(); toast('紀錄已清除');
    });

    const row = $('#installRow', body);
    if (isStandalone()) {
      row.innerHTML = '<div>已安裝在這支裝置上</div>';
    } else if (installPrompt) {
      row.innerHTML = '<div>加入主畫面<small>像 APP 一樣全螢幕開啟</small></div><button class="small-btn" id="doInstall">安裝</button>';
      $('#doInstall', row).addEventListener('click', async () => {
        installPrompt.prompt();
        await installPrompt.userChoice.catch(() => {});
        installPrompt = null; renderSettingsAgain();
      });
    } else if (isIOS) {
      row.innerHTML = '<div class="note">用 Safari 開啟這個網頁，點下方的「分享」按鈕，再選「加入主畫面」。</div>';
    } else {
      row.innerHTML = '<div class="note">在 Android 用 Chrome 開啟這個網頁，點右上角選單，選「安裝應用程式」或「加到主畫面」。</div>';
    }
  }
  const renderSettingsAgain = () => openSheet('設定', renderSettings);

  $('#historyBtn').addEventListener('click', () => openSheet('抽牌紀錄', renderHistory));
  $('#favBtn').addEventListener('click', () => openSheet('我的收藏', renderFavs));
  $('#settingsBtn').addEventListener('click', renderSettingsAgain);

  // ---------- 音樂 ----------
  const musicBtn = $('#musicBtn');
  function setMusic(on) {
    store.settings.music = on; save();
    musicBtn.classList.toggle('on', on);
    Sound.unlock();
    if (on) { Sound.setMusicVolume(store.settings.musicVol); Sound.startMusic(); }
    else Sound.stopMusic();
  }
  musicBtn.addEventListener('click', () => {
    setMusic(!store.settings.music);
    toast(store.settings.music ? '背景音樂已開啟' : '背景音樂已關閉');
  });
  musicBtn.classList.toggle('on', store.settings.music);
  Sound.setSfx(store.settings.sfx);
  Sound.setMusicVolume(store.settings.musicVol);
  // 瀏覽器規定聲音必須在使用者互動後才能播放
  const firstTouch = () => {
    Sound.unlock();
    if (store.settings.music && !Sound.isPlaying()) Sound.startMusic();
    window.removeEventListener('pointerdown', firstTouch);
  };
  window.addEventListener('pointerdown', firstTouch);

  // ---------- 分享圖片 ----------
  const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

  // 平均斷行：先依逗號分段，太長的段落再平均切開，標點不落在行首
  function wrapText(ctx, text, maxW) {
    const PUNCT = '，。、；：！？」』）';
    const segs = text.match(/[^，；：]+[，；：]?/g) || [text];
    const lines = [];
    for (const seg of segs) {
      const chars = [...seg];
      if (ctx.measureText(seg).width <= maxW) { lines.push(seg); continue; }
      const n = Math.ceil(ctx.measureText(seg).width / maxW);
      const per = Math.ceil(chars.length / n);
      for (let i = 0; i < chars.length; i += per) {
        let chunk = chars.slice(i, i + per).join('');
        while (i + per < chars.length && PUNCT.includes(chars[i + per])) { chunk += chars[i + per]; i++; }
        lines.push(chunk);
      }
    }
    // 合併過短的相鄰行
    for (let i = lines.length - 1; i > 0; i--) {
      if (ctx.measureText(lines[i - 1] + lines[i]).width <= maxW) { lines[i - 1] += lines[i]; lines.splice(i, 1); }
    }
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function goldFill(ctx, y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, '#fff6d2'); g.addColorStop(0.4, '#f3d488'); g.addColorStop(0.75, '#d9a948'); g.addColorStop(1, '#b98a36');
    return g;
  }

  async function buildShareImage() {
    const W = 1080, H = 1220;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const qL = DECKS.L[current.L], qR = DECKS.R[current.R];
    const serif = '"Noto Serif TC", "Songti TC", "PMingLiU", serif';
    try {
      await Promise.all([
        document.fonts.load(`900 40px "Noto Serif TC"`, qL + qR),
        document.fonts.load(`600 60px "Noto Serif TC"`, '星月療癒卡釋放注入讓情緒流出正念流入願你溫柔地對待自己之牌'),
        document.fonts.load(`500 24px "Cinzel"`, 'CELESTIAL HEALING CARDS')
      ]);
    } catch {}

    // 背景
    const bg = ctx.createRadialGradient(W / 2, 0, 50, W / 2, H * 0.3, H);
    bg.addColorStop(0, '#3a1868'); bg.addColorStop(0.5, '#170a2c'); bg.addColorStop(1, '#0b0515');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) {
      ctx.globalAlpha = 0.25 + Math.random() * 0.6;
      ctx.fillStyle = Math.random() < 0.25 ? '#f3d488' : '#e9dcff';
      ctx.beginPath(); ctx.arc(Math.random() * W, Math.random() * H, Math.random() * 1.8 + 0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 外框
    ctx.strokeStyle = 'rgba(216,178,92,.65)'; ctx.lineWidth = 2;
    roundRect(ctx, 30, 30, W - 60, H - 60, 26); ctx.stroke();
    ctx.strokeStyle = 'rgba(216,178,92,.3)'; ctx.lineWidth = 1;
    roundRect(ctx, 42, 42, W - 84, H - 84, 20); ctx.stroke();

    // 標題
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `600 64px ${serif}`;
    ctx.fillStyle = goldFill(ctx, 120, 190);
    ctx.fillText('星 月 療 癒 卡', W / 2, 180);
    ctx.font = '500 22px "Cinzel", serif'; ctx.fillStyle = '#a996c9';
    ctx.fillText('C E L E S T I A L   H E A L I N G   C A R D S', W / 2, 225);
    ctx.font = `400 24px ${serif}`; ctx.fillStyle = '#a996c9';
    ctx.fillText(new Date(current.t).toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric' }), W / 2, 272);

    // 牌卡
    const cw = 468, ch = Math.round(cw * 325 / 270), top = 318;
    const xs = { L: 56, R: W - 56 - cw };
    const [imgL, imgR] = await Promise.all([loadImg('images/left-front.png'), loadImg('images/right-front.png')]);
    const imgs = { L: imgL, R: imgR };

    for (const side of ['L', 'R']) {
      const x = xs[side];
      ctx.save();
      ctx.shadowColor = 'rgba(216,178,92,.45)'; ctx.shadowBlur = 40;
      roundRect(ctx, x, top, cw, ch, 22); ctx.fillStyle = '#1b0c30'; ctx.fill();
      ctx.restore();
      ctx.save();
      roundRect(ctx, x, top, cw, ch, 22); ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgs[side], x, top, cw, ch);

      if (FRONT_HAS_TEXT) {
        const px = x + cw * 0.07, pw = cw * 0.86, ph = ch * 0.255, py = top + ch * 0.97 - ph;
        const pg = ctx.createRadialGradient(x + cw / 2, py + ph * 0.4, 10, x + cw / 2, py + ph * 0.4, pw * 0.6);
        pg.addColorStop(0, '#2c1450'); pg.addColorStop(1, '#170a2b');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(px, py + ph); ctx.lineTo(px, py + ph * 0.3);
        ctx.quadraticCurveTo(px + pw / 2, py - ph * 0.25, px + pw, py + ph * 0.3);
        ctx.lineTo(px + pw, py + ph); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(216,178,92,.75)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = `600 36px ${serif}`; ctx.fillStyle = '#f5df9e';
        ctx.fillText(side === 'L' ? '釋 放 之 牌' : '注 入 之 牌', x + cw / 2, py + ph * 0.55);
        ctx.font = '500 20px "Cinzel", serif'; ctx.fillStyle = '#d8b25c';
        ctx.fillText(side === 'L' ? 'R E L E A S E' : 'R E C E I V E', x + cw / 2, py + ph * 0.82);
      }

      // 金句
      const q = side === 'L' ? qL : qR;
      ctx.font = `900 40px ${serif}`;
      const lines = wrapText(ctx, q, cw * 0.72);
      const lh = 62, cy = top + ch * (FRONT_HAS_TEXT ? 0.41 : 0.5);
      const y0 = cy - ((lines.length - 1) * lh) / 2;
      const halo = ctx.createRadialGradient(x + cw / 2, cy, 10, x + cw / 2, cy, cw * 0.55);
      halo.addColorStop(0, 'rgba(14,5,28,.72)'); halo.addColorStop(0.5, 'rgba(14,5,28,.45)'); halo.addColorStop(1, 'rgba(14,5,28,0)');
      ctx.fillStyle = halo; ctx.fillRect(x, cy - cw * 0.55, cw, cw * 1.1);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        const y = y0 + i * lh;
        ctx.save();
        ctx.shadowColor = 'rgba(15,4,30,1)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2;
        ctx.fillStyle = goldFill(ctx, y - 22, y + 22);
        ctx.fillText(ln, x + cw / 2, y);
        ctx.restore();
      });
      ctx.restore();
      ctx.textBaseline = 'alphabetic';

      ctx.strokeStyle = 'rgba(245,223,158,.6)'; ctx.lineWidth = 2;
      roundRect(ctx, x, top, cw, ch, 22); ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `600 34px ${serif}`; ctx.fillStyle = '#f5df9e';
      ctx.fillText(side === 'L' ? '釋　放' : '注　入', x + cw / 2, top + ch + 62);
      ctx.font = `400 24px ${serif}`; ctx.fillStyle = '#a996c9';
      ctx.fillText(side === 'L' ? '讓情緒流出' : '讓正念流入', x + cw / 2, top + ch + 100);
    }

    // 頁尾
    ctx.strokeStyle = 'rgba(216,178,92,.5)'; ctx.lineWidth = 1.5;
    const fy = top + ch + 170;
    ctx.beginPath(); ctx.moveTo(W / 2 - 160, fy); ctx.lineTo(W / 2 - 30, fy); ctx.moveTo(W / 2 + 30, fy); ctx.lineTo(W / 2 + 160, fy); ctx.stroke();
    ctx.fillStyle = '#d8b25c'; ctx.beginPath(); ctx.arc(W / 2, fy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.font = `400 28px ${serif}`; ctx.fillStyle = '#d9c6f5';
    ctx.fillText('願你溫柔地對待自己', W / 2, fy + 56);

    return new Promise((res) => c.toBlob(res, 'image/png'));
  }

  $('#shareBtn').addEventListener('click', async () => {
    if (!current) return;
    toast('正在製作圖片…');
    let blob;
    try { blob = await buildShareImage(); } catch (e) { console.error(e); toast('圖片製作失敗，請再試一次'); return; }
    const fileName = `星月療癒卡-${new Date(current.t).toISOString().slice(0, 10)}.png`;
    const file = new File([blob], fileName, { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    const canShareFile = !!(navigator.canShare && navigator.canShare({ files: [file] }));

    openSheet('分享圖片', (body) => {
      body.innerHTML = `<img class="share-preview" alt="抽牌結果圖片">
        <div class="share-actions">
          <a class="btn-ghost" id="dlImg">下載圖片</a>
          ${canShareFile ? '<button class="btn-gold" id="doShare">分享</button>' : ''}
        </div>
        <p class="note" style="text-align:center;margin-top:12px">手機上也可以長按圖片儲存</p>`;
      $('.share-preview', body).src = url;
      const a = $('#dlImg', body); a.href = url; a.download = fileName;
      if (!canShareFile) a.style.gridColumn = '1 / -1';
      const sb = $('#doShare', body);
      if (sb) sb.addEventListener('click', async () => {
        try { await navigator.share({ files: [file], title: '星月療癒卡', text: `釋放：${DECKS.L[current.L]}\n注入：${DECKS.R[current.R]}` }); }
        catch (e) { if (e.name !== 'AbortError') toast('分享沒有成功，可以改用下載'); }
      });
    });
  });

  // ---------- 提示訊息 ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 1800);
  }

  // ---------- 星空背景 ----------
  (function starfield() {
    const cv = $('#stars'), ctx = cv.getContext('2d');
    let stars = [], w = 0, h = 0, raf = 0, shoot = null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    function resize() {
      w = innerWidth; h = innerHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 7000);
      stars = Array.from({ length: n }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        r: Math.random() * 1.2 + 0.25,
        p: Math.random() * Math.PI * 2,
        s: 0.4 + Math.random() * 1.2,
        gold: Math.random() < 0.22
      }));
    }
    function frame(ts) {
      const t = ts / 1000;
      ctx.clearRect(0, 0, w, h);
      for (const st of stars) {
        const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * st.s + st.p));
        ctx.globalAlpha = a * (st.gold ? 0.95 : 0.75);
        ctx.fillStyle = st.gold ? '#f3d488' : '#e6dcff';
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
      }
      if (!shoot && Math.random() < 0.0016) {
        shoot = { x: Math.random() * w * 0.8 + w * 0.2, y: Math.random() * h * 0.4, life: 0 };
      }
      if (shoot) {
        shoot.life += 1;
        const len = 90, k = shoot.life * 7;
        const x = shoot.x - k, y = shoot.y + k * 0.45;
        const g = ctx.createLinearGradient(x, y, x + len, y - len * 0.45);
        g.addColorStop(0, 'rgba(255,240,200,.9)'); g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.globalAlpha = Math.max(0, 1 - shoot.life / 50);
        ctx.strokeStyle = g; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y - len * 0.45); ctx.stroke();
        if (shoot.life > 50) shoot = null;
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }
    resize();
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(frame);
    });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(frame);
    else frame(0), cancelAnimationFrame(raf);
  })();

  // ---------- 離線 ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
