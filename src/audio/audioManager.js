export function createAudio() {
  let ctx = null;
  let muted = false;
  const lastPlayed = {};

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function throttled(key, minMs) {
    const now = performance.now();
    if (lastPlayed[key] && now - lastPlayed[key] < minMs) return false;
    lastPlayed[key] = now;
    return true;
  }

  function playTone(freqStart, freqEnd, duration, type = 'triangle', gainVal = 0.08, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), t + duration);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  return {
    unlock() {
      ensureContext();
    },
    isMuted() {
      return muted;
    },
    setMuted(m) {
      muted = !!m;
    },
    isEnabled() {
      return !muted;
    },
    setEnabled(enabled) {
      muted = !enabled;
    },
    playDrum() {
      if (!throttled('drum', 90)) return;
      playTone(135, 52, 0.34, 'sine', 0.22);
      playTone(90, 44, 0.28, 'triangle', 0.09);
    },
    playHorn() {
      if (!throttled('horn', 350)) return;
      playTone(185, 220, 0.42, 'sawtooth', 0.055, 0);
      playTone(220, 277, 0.56, 'sawtooth', 0.048, 0.16);
    },
    playRally() {
      if (!throttled('rally', 350)) return;
      playTone(293.66, 293.66, 0.48, 'triangle', 0.08, 0);
      playTone(329.63, 329.63, 0.48, 'triangle', 0.075, 0.09);
      playTone(440.0, 440.0, 0.58, 'triangle', 0.075, 0.18);
      playTone(587.33, 587.33, 0.72, 'sine', 0.07, 0.27);
    },
    playFire() {
      if (!throttled('fire', 180)) return;
      playTone(180, 48, 0.46, 'sawtooth', 0.08, 0);
      playTone(320, 75, 0.38, 'triangle', 0.09, 0.04);
      playTone(90, 32, 0.55, 'sine', 0.18, 0.02);
    },
    playConfuse() {
      if (!throttled('confuse', 200)) return;
      playTone(523.25, 392.0, 0.28, 'sine', 0.075, 0);
      playTone(659.25, 466.16, 0.32, 'triangle', 0.06, 0.1);
      playTone(783.99, 523.25, 0.42, 'sine', 0.06, 0.2);
    },
    playCrit() {
      if (!throttled('crit', 220)) return;
      playTone(980, 420, 0.14, 'sawtooth', 0.055, 0);
      playTone(660, 880, 0.22, 'triangle', 0.065, 0.04);
    },
    playDuelStart() {
      playTone(135, 58, 0.28, 'sine', 0.22, 0);
      playTone(145, 60, 0.28, 'sine', 0.22, 0.18);
      playTone(1120, 360, 0.26, 'sawtooth', 0.055, 0.22);
      playTone(330, 440, 0.45, 'triangle', 0.09, 0.34);
    },
    playDuelHit() {
      if (!throttled('duelHit', 80)) return;
      playTone(920, 210, 0.14, 'square', 0.04, 0);
      playTone(160, 56, 0.22, 'sine', 0.16, 0.02);
    },
    playClash() {
      if (!throttled('clash', 120)) return;
      playTone(880 + Math.random() * 280, 240, 0.09, 'square', 0.02);
    },
    playBow() {
      if (!throttled('bow', 140)) return;
      playTone(420, 175, 0.08, 'triangle', 0.024);
    },
    playGateHit() {
      if (!throttled('gate', 135)) return;
      playTone(118, 48, 0.18, 'triangle', 0.11);
    },
    playGuanYu() {
      playTone(620, 140, 0.34, 'sawtooth', 0.055, 0);
      playTone(196, 110, 0.68, 'triangle', 0.14, 0.06);
      playTone(587.33, 587.33, 0.55, 'sine', 0.075, 0.1);
    },
    playZhangFei() {
      playTone(150, 42, 0.52, 'sawtooth', 0.085, 0);
      playTone(110, 36, 0.44, 'sine', 0.22, 0.05);
      playTone(92, 34, 0.48, 'sine', 0.19, 0.18);
    },
    playVictory() {
      playTone(293.66, 293.66, 0.3, 'triangle', 0.1, 0);
      playTone(392.0, 392.0, 0.3, 'triangle', 0.1, 0.14);
      playTone(440.0, 440.0, 0.35, 'triangle', 0.1, 0.28);
      playTone(587.33, 587.33, 0.75, 'triangle', 0.11, 0.42);
    },
    playScheme() {
      if (!throttled('scheme', 220)) return;
      playTone(392.0, 523.25, 0.28, 'sine', 0.075, 0);
      playTone(523.25, 659.25, 0.32, 'triangle', 0.065, 0.09);
      playTone(783.99, 587.33, 0.4, 'sine', 0.06, 0.18);
    },
    playSpy() {
      if (!throttled('spy', 200)) return;
      playTone(260, 195, 0.18, 'triangle', 0.055, 0);
      playTone(466.16, 392.0, 0.22, 'sine', 0.05, 0.08);
    },
    playDefeat() {
      playTone(220, 130, 0.65, 'sawtooth', 0.055, 0);
      playTone(146, 82, 0.9, 'sine', 0.12, 0.2);
    },
  };
}
