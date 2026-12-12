// audio.js：音效（里程碑 8）。全部用 Web Audio 即時合成，不使用外部音檔。
// 用法：Game.sfx('shoot')。同一種音效有最短間隔，避免大量同時觸發時爆音。M 鍵切換靜音。
window.Game = window.Game || {};

(function () {
  let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  const lastPlay = {};
  Game.muted = false;
  Game.VOLUME = 0.5;

  // 瀏覽器規定要在使用者操作後才能出聲：第一次點擊／按鍵時建立 AudioContext
  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = Game.muted ? 0 : Game.VOLUME;
    master.connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = Game.musicOn ? Game.MUSIC_VOLUME : 0; musicBus.connect(master);
    // 一秒白噪音，給爆炸、撞擊等共用
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  window.addEventListener('pointerdown', ensure);
  window.addEventListener('keydown', ensure);
  window.addEventListener('touchend', ensure); // iOS Safari 要在 touchend 才能啟動聲音

  Game.toggleMute = function () {
    Game.muted = !Game.muted;
    if (master) master.gain.value = Game.muted ? 0 : Game.VOLUME;
  };

  // 音高從 f0 滑到 f1 的單音。at：絕對時間（音樂排程用），否則為現在 + delay
  function tone(type, f0, f1, dur, vol, delay, dest, at) {
    const t = at != null ? at : ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // 濾波噪音（爆炸、撞擊、弓弦擦聲）
  function noise(filter, f0, f1, dur, vol, delay, dest, at) {
    const t = at != null ? at : ac.currentTime + (delay || 0);
    const src = ac.createBufferSource(), flt = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noiseBuf;
    flt.type = filter;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(dest || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }

  // 音效表：gap = 同種音效最短間隔（秒）
  const SFX = {
    warp:    { gap: 0.08, play() { tone('sine', 300, 1400, 0.15, 0.1); tone('sine', 1400, 300, 0.15, 0.06, 0.08); } },
    charm:   { gap: 0.15, play() { tone('sine', 880, 1175, 0.12, 0.08); tone('sine', 1320, 1568, 0.16, 0.06, 0.07); } },
    steam:   { gap: 0.15, play() { noise('highpass', 3000, 6000, 0.35, 0.1); } },
    zap:     { gap: 0.06, play() { tone('sawtooth', 1800, 300, 0.12, 0.08); noise('bandpass', 4000, 1500, 0.1, 0.12); } },
    shoot:   { gap: 0.06, play() { tone('triangle', 520, 180, 0.09, 0.18); noise('highpass', 3000, 1500, 0.05, 0.05); } },
    hit:     { gap: 0.035, play() { tone('square', 220, 120, 0.05, 0.06); } },
    explode: { gap: 0.07, play() { noise('lowpass', 1800, 120, 0.35, 0.35); tone('sine', 120, 40, 0.3, 0.25); } },
    thud:    { gap: 0.08, play() { tone('sine', 140, 45, 0.18, 0.3); noise('lowpass', 600, 80, 0.12, 0.15); } },
    coin:    { gap: 0.045, play() { tone('sine', 1300, 1300, 0.05, 0.08); tone('sine', 1950, 1950, 0.08, 0.07, 0.04); } },
    castle:  { gap: 0.12, play() { tone('sine', 95, 45, 0.2, 0.35); noise('lowpass', 900, 100, 0.15, 0.2); } },
    buy:     { gap: 0.05, play() { tone('triangle', 660, 660, 0.07, 0.15); tone('triangle', 990, 990, 0.12, 0.15, 0.06); } },
    dial:    { gap: 0.05, play() { tone('sine', 900, 700, 0.04, 0.1); } },
    levelup: { gap: 0.3, play() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.16, 0.16, i * 0.07)); } },
    unlock:  { gap: 0.3, play() { [784, 988, 1175, 1568].forEach((f, i) => tone('sine', f, f, 0.25, 0.14, i * 0.09)); } },
    boss:    { gap: 1, play() {
      tone('sawtooth', 98, 92, 1.1, 0.14); tone('sawtooth', 147, 138, 1.1, 0.08, 0.05);
      noise('lowpass', 400, 60, 0.9, 0.2);
    } },
    bossDown: { gap: 1, play() {
      noise('lowpass', 2500, 80, 0.9, 0.45); tone('sine', 160, 30, 0.8, 0.35);
      [392, 523, 659].forEach((f, i) => tone('triangle', f, f, 0.5, 0.1, 0.3 + i * 0.1));
    } },
    win:  { gap: 2, play() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('triangle', f, f, i === 5 ? 0.8 : 0.18, 0.18, i * 0.14)); } },
    lose: { gap: 2, play() { [392, 349, 311, 262].forEach((f, i) => tone('triangle', f, f * 0.98, i === 3 ? 0.9 : 0.25, 0.18, i * 0.22)); } },
  };

  // ---------- 背景音樂（程式合成，依時代變化音色，Boss 在場時加入鼓點） ----------
  Game.musicOn = true;
  Game.MUSIC_VOLUME = 0.55;
  Game.toggleMusic = function () {
    Game.musicOn = !Game.musicOn;
    if (musicBus) musicBus.gain.setTargetAtTime(Game.musicOn ? Game.MUSIC_VOLUME : 0, ac.currentTime, 0.1);
  };

  const BPM = 96, STEP = 60 / BPM / 4; // 16 分音符
  // 和弦進行（MIDI）：Am – F – C – G，每和弦一小節
  const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]];
  const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
  // 各時代的旋律音色與音域（古代 → 未來）
  const ERA_VOICE = [
    { wave: 'triangle', oct: 12, vol: 0.05 },
    { wave: 'square',   oct: 12, vol: 0.025 },
    { wave: 'sawtooth', oct: 0,  vol: 0.025 },
    { wave: 'square',   oct: 24, vol: 0.02 },
    { wave: 'sine',     oct: 24, vol: 0.05 },
  ];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  let nextTime = 0, step = 0, playing = false;

  // 每幀呼叫：遊戲進行中才排程音符（提前 0.15 秒排好），暫停、錶盤開啟時也繼續
  Game.musicTick = function (state) {
    if (!ac || ac.state !== 'running') return;
    const want = state.mode === 'play' || state.mode === 'paused';
    if (!want) { playing = false; return; }
    if (!playing) { playing = true; nextTime = ac.currentTime + 0.05; step = 0; }
    if (!Game.musicOn || Game.muted) { nextTime = Math.max(nextTime, ac.currentTime); }
    const boss = !!(state.boss && !state.boss.dead);
    const voice = ERA_VOICE[state.eraIdx % ERA_VOICE.length];
    while (nextTime < ac.currentTime + 0.15) {
      const t = nextTime, s16 = step % 16, chord = CHORDS[Math.floor(step / 16) % CHORDS.length];
      // 和弦墊底（每小節一次）
      if (s16 === 0) for (const m of chord) tone('triangle', mtof(m - 12), mtof(m - 12), STEP * 15, 0.03, 0, musicBus, t);
      // 低音
      if (s16 === 0 || s16 === 8 || (boss && (s16 === 6 || s16 === 14))) tone('sine', mtof(chord[0] - 24), mtof(chord[0] - 24), STEP * 3, 0.16, 0, musicBus, t);
      // 琶音
      if (s16 % 2 === 0) {
        const m = chord[ARP[(s16 / 2) % ARP.length]] + voice.oct;
        tone(voice.wave, mtof(m), mtof(m), STEP * 1.6, voice.vol, 0, musicBus, t);
      }
      // 鼓：工業時代之後與 Boss 在場時加入
      if (boss || state.eraIdx >= 2) {
        if (s16 === 0 || s16 === 8 || (boss && s16 === 10)) tone('sine', 110, 40, 0.18, 0.22, 0, musicBus, t);
        if (s16 % 4 === 2) noise('highpass', 7000, 5000, 0.04, 0.05, 0, musicBus, t);
        if (boss && (s16 === 4 || s16 === 12)) noise('bandpass', 1800, 900, 0.12, 0.12, 0, musicBus, t);
      }
      nextTime += STEP;
      step++;
    }
  };

  Game.sfx = function (name) {
    if (!ac || Game.muted || ac.state !== 'running') return;
    const s = SFX[name];
    if (!s) return;
    const now = ac.currentTime;
    if (lastPlay[name] && now - lastPlay[name] < s.gap) return;
    lastPlay[name] = now;
    s.play();
  };
})();
