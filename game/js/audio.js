/* Skyward Courier — synthesized WebAudio: engine, wind, cues.
   No audio assets; everything is oscillators + filtered noise. */
'use strict';
const AudioSys = (() => {
  let ctx = null, master = null, engineOsc = null, engineOsc2 = null,
      engineGain = null, engineFilter = null, windSrc = null, windGain = null,
      windFilter = null, volume = 0.8, muted = false, started = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);
    return true;
  }
  function noiseBuffer() {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { /* pinkish noise */
      const w = Math.random() * 2 - 1;
      last = last * 0.94 + w * 0.06;
      d[i] = last * 3.2;
    }
    return buf;
  }
  function startEngine() {
    if (!ensure() || started) return;
    started = true;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator(); engineOsc2.type = 'square';
    engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420; engineFilter.Q.value = 2.5;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const g2 = ctx.createGain(); g2.gain.value = 0.4;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(g2); g2.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); engineOsc2.start();
    windSrc = ctx.createBufferSource(); windSrc.buffer = noiseBuffer(); windSrc.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass';
    windFilter.frequency.value = 600; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    windSrc.start();
  }
  function stopEngine() {
    if (!ctx || !started) return;
    const t = ctx.currentTime;
    if (engineGain) engineGain.gain.linearRampToValueAtTime(0, t + 0.4);
    if (windGain) windGain.gain.linearRampToValueAtTime(0, t + 0.4);
  }
  /* throttle 0..1, airspeed m/s, prop plane or jet timbre */
  function updateEngine(throttle, airspeed, isJet, running) {
    if (!ctx || !started) return;
    const t = ctx.currentTime;
    const rpm = running ? 0.25 + throttle * 0.75 : 0;
    const base = isJet ? 320 + rpm * 900 : 55 + rpm * 115;
    engineOsc.frequency.setTargetAtTime(base, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(base * (isJet ? 1.5 : 2.02), t, 0.08);
    engineFilter.frequency.setTargetAtTime(isJet ? 900 + rpm * 2400 : 300 + rpm * 750, t, 0.1);
    engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.11 : 0, t, 0.12);
    const windAmt = Math.min(0.22, Math.max(0, (airspeed - 12) / 260));
    windGain.gain.setTargetAtTime(windAmt, t, 0.15);
    windFilter.frequency.setTargetAtTime(380 + airspeed * 14, t, 0.15);
  }
  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain || 0.16, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noiseBurst(dur, freq, gain, delay) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }
  return {
    unlock() { ensure(); },
    setVolume(v) { volume = v; if (master) master.gain.value = muted ? 0 : v; },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : volume; },
    isMuted() { return muted; },
    startEngine, stopEngine, updateEngine,
    click() { tone(660, 0.07, 'triangle', 0.08); },
    ring(combo) { const b = 740 + Math.min(combo || 0, 8) * 60; tone(b, 0.22, 'sine', 0.2); tone(b * 1.5, 0.3, 'sine', 0.14, null, 0.07); },
    checkpoint() { tone(880, 0.14, 'triangle', 0.18); tone(1174, 0.2, 'triangle', 0.16, null, 0.09); },
    star() { tone(1318, 0.16, 'sine', 0.16); tone(1760, 0.24, 'sine', 0.12, null, 0.06); },
    stunt() { tone(520, 0.25, 'square', 0.07, 1040); },
    alarm() { tone(980, 0.16, 'square', 0.09); tone(980, 0.16, 'square', 0.09, null, 0.2); },
    gearClunk() { noiseBurst(0.14, 500, 0.25); tone(120, 0.16, 'sine', 0.2, 70); },
    flapServo() { tone(300, 0.28, 'sawtooth', 0.045, 190); },
    touchdown(soft) { noiseBurst(0.2, soft ? 700 : 1400, soft ? 0.16 : 0.34); },
    crash() { noiseBurst(0.9, 900, 0.5); tone(90, 0.8, 'sine', 0.4, 38); },
    scrape() { noiseBurst(0.3, 2600, 0.2); },
    success() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, 'triangle', 0.17, null, i * 0.13)); },
    fail() { [392, 330, 262].forEach((f, i) => tone(f, 0.45, 'triangle', 0.15, null, i * 0.17)); },
    levelUp() { [659, 784, 988, 1318].forEach((f, i) => tone(f, 0.36, 'sine', 0.16, null, i * 0.1)); },
    achievement() { tone(1046, 0.3, 'sine', 0.15); tone(1568, 0.42, 'sine', 0.13, null, 0.11); },
    countdown(final) { tone(final ? 1320 : 880, final ? 0.4 : 0.16, 'square', 0.1); },
  };
})();
