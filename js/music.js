/* Copyright-free public-domain Christmas music player (Web Audio API).
 * Zero external MP3 dependencies — works 100% statically on GitHub Pages.
 *   - "tree": Gentle music-box / celesta arrangement of "We Wish You a Merry Christmas"
 *   - "game": Upbeat festive arcade arrangement of "Jingle Bells" with sleigh bells
 *   - "krampus": Dramatic minor-key boss battle remix for Wave 25 Krampus!
 * Automatically unlocks on the first user click/tap and remembers mute state.
 */
(function () {
  const MUTE_KEY = 'christmas-tree-music-muted';

  // Frequency helper (MIDI note number -> Hz)
  function hz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // Note name helper (e.g. C4 = 60, G4 = 67)
  const N = {
    R: 0,
    A2: 45, Bb2: 46, B2: 47,
    C3: 48, Cs3: 49, D3: 50, Eb3: 51, E3: 52, F3: 53, Fs3: 54, G3: 55, Ab3: 56, A3: 57, Bb3: 58, B3: 59,
    C4: 60, Cs4: 61, D4: 62, Eb4: 63, E4: 64, F4: 65, Fs4: 66, G4: 67, Ab4: 68, A4: 69, Bb4: 70, B4: 71,
    C5: 72, Cs5: 73, D5: 74, Eb5: 75, Ds5: 75, E5: 76, F5: 77, Fs5: 78, G5: 79, Ab5: 80, A5: 81,
  };

  /* TRACK 1: "We Wish You a Merry Christmas" — cozy music-box waltz (3/4 feel) */
  const TREE_TEMPO_MS = 340;
  const TREE_MELODY = [
    // "We wish you a Merry Christmas"
    [N.G4, 1], [N.C5, 1], [N.C5, 0.5], [N.D5, 0.5], [N.C5, 0.5], [N.B4, 0.5],
    [N.A4, 1], [N.A4, 1], [N.A4, 1],
    // "We wish you a Merry Christmas"
    [N.D5, 1], [N.D5, 0.5], [N.E5, 0.5], [N.D5, 0.5], [N.C5, 0.5],
    [N.B4, 1], [N.G4, 1], [N.G4, 1],
    // "We wish you a Merry Christmas"
    [N.E5, 1], [N.E5, 0.5], [N.F5, 0.5], [N.E5, 0.5], [N.D5, 0.5],
    [N.C5, 1], [N.A4, 1], [N.G4, 0.5], [N.G4, 0.5],
    // "And a Happy New Year!"
    [N.A4, 1], [N.D5, 1], [N.B4, 1],
    [N.C5, 2], [N.R, 1],

    // Gentle bridge: "Good tidings we bring..."
    [N.G4, 1], [N.C5, 1], [N.C5, 1], [N.C5, 1], [N.B4, 2],
    [N.B4, 1], [N.C5, 1], [N.B4, 1], [N.A4, 1], [N.G4, 2],
    [N.D5, 1], [N.E5, 1], [N.D5, 0.5], [N.C5, 0.5], [N.G5, 1], [N.G4, 1],
    [N.G4, 0.5], [N.G4, 0.5], [N.A4, 1], [N.D5, 1], [N.B4, 1], [N.C5, 2], [N.R, 1],
  ];

  // Warm bass chords for tree track (stepped gently)
  const TREE_BASS = [N.C3, N.F3, N.D3, N.G3, N.E3, N.F3, N.G3, N.C3];

  /* TRACK 2: "Jingle Bells" (Chorus) — upbeat festive arcade loop */
  const GAME_TEMPO_MS = 215;
  const GAME_MELODY = [
    // "Jingle bells, jingle bells, jingle all the way"
    [N.E5, 1], [N.E5, 1], [N.E5, 2],
    [N.E5, 1], [N.E5, 1], [N.E5, 2],
    [N.E5, 1], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 3], [N.R, 1],
    // "Oh what fun it is to ride..."
    [N.F5, 1], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
    [N.F5, 1], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
    [N.E5, 1], [N.D5, 1], [N.D5, 1], [N.E5, 1], [N.D5, 2], [N.G5, 2],
    // "Jingle bells, jingle bells, jingle all the way"
    [N.E5, 1], [N.E5, 1], [N.E5, 2],
    [N.E5, 1], [N.E5, 1], [N.E5, 2],
    [N.E5, 1], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 3], [N.R, 1],
    // "Oh what fun it is to ride in a one-horse open sleigh!"
    [N.F5, 1], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
    [N.F5, 1], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
    [N.G5, 1], [N.G5, 1], [N.F5, 1], [N.D5, 1], [N.C5, 3], [N.R, 1],
  ];
  const GAME_BASS = [N.C3, N.G3, N.C3, N.G3, N.F3, N.C3, N.G3, N.G3];

  /* TRACK 3: "Krampus Awakening" — intense minor-key Carol-of-the-Bells style boss loop */
  const KRAMPUS_TEMPO_MS = 148;
  const KRAMPUS_MELODY = [
    // Menacing Carol ostinato (Em / descending bass)
    [N.G4, 1], [N.Fs4, 0.5], [N.G4, 0.5], [N.E4, 1],
    [N.G4, 1], [N.Fs4, 0.5], [N.G4, 0.5], [N.E4, 1],
    [N.G4, 1], [N.Fs4, 0.5], [N.G4, 0.5], [N.E4, 1],
    [N.G4, 1], [N.Fs4, 0.5], [N.G4, 0.5], [N.E4, 1],
    // Rising storm phrase
    [N.B4, 1], [N.A4, 0.5], [N.B4, 0.5], [N.G4, 1],
    [N.B4, 1], [N.A4, 0.5], [N.B4, 0.5], [N.G4, 1],
    [N.E5, 1], [N.D5, 0.5], [N.C5, 0.5], [N.B4, 1],
    [N.A4, 1], [N.B4, 0.5], [N.C5, 0.5], [N.B4, 1],
    // High frantic bells
    [N.E5, 0.5], [N.Eb5, 0.5], [N.E5, 0.5], [N.B4, 0.5], [N.G4, 1],
    [N.E5, 0.5], [N.Eb5, 0.5], [N.E5, 0.5], [N.B4, 0.5], [N.G4, 1],
    [N.Fs5, 1], [N.E5, 0.5], [N.Ds5 || N.Eb5, 0.5], [N.E5, 1],
    [N.B4, 1], [N.A4, 0.5], [N.G4, 0.5], [N.Fs4, 1],
    // Dramatic slam resolve
    [N.E4, 1], [N.G4, 0.5], [N.B4, 0.5], [N.E5, 1],
    [N.Eb5, 1], [N.B4, 0.5], [N.A4, 0.5], [N.Fs4, 1],
    [N.G4, 1], [N.Fs4, 0.5], [N.E4, 0.5], [N.B3 || N.B2, 1],
    [N.R, 1], [N.E4, 0.5], [N.R, 0.5], [N.B4, 1],
  ];
  const KRAMPUS_BASS = [N.E3, N.D3, N.C3, N.B2, N.E3, N.D3, N.C3, N.B2, N.A2, N.B2, N.C3, N.B2];

  let audioCtx = null;
  let noiseBuffer = null;
  let muted = false;
  let unlocked = false;
  let currentTrack = 'tree'; // 'tree' | 'game'
  let stepTimer = null;
  let noteIdx = 0;
  let bassIdx = 0;
  let listeners = [];

  try {
    muted = localStorage.getItem(MUTE_KEY) === 'true';
  } catch (_) {
    muted = false;
  }

  function ensureCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      // Create tiny cached white-noise buffer for sleigh bell shimmer
      const len = Math.floor(audioCtx.sampleRate * 0.08);
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playBell(midi, durSec, gainPeak, type = 'sine') {
    const ac = ensureCtx();
    if (!ac || !midi) return;
    const now = ac.currentTime;
    try {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(hz(midi), now);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

      osc.connect(g);
      g.connect(ac.destination);
      osc.start(now);
      osc.stop(now + durSec + 0.02);

      // Gentle upper octave sparkle for music-box feel
      if (type === 'sine') {
        const over = ac.createOscillator();
        const og = ac.createGain();
        over.type = 'triangle';
        over.frequency.setValueAtTime(hz(midi + 12), now);
        og.gain.setValueAtTime(0.0001, now);
        og.gain.linearRampToValueAtTime(gainPeak * 0.22, now + 0.01);
        og.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 0.55);
        over.connect(og);
        og.connect(ac.destination);
        over.start(now);
        over.stop(now + durSec * 0.6);
      }
    } catch (_) {
      // ignore transient audio errors
    }
  }

  function playSleighBell(vol = 0.032) {
    const ac = ensureCtx();
    if (!ac || !noiseBuffer) return;
    try {
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 6200;
      const g = ac.createGain();
      g.gain.value = vol;
      src.connect(filter);
      filter.connect(g);
      g.connect(ac.destination);
      src.start();
    } catch (_) {
      // ignore
    }
  }

  function stopLoop() {
    if (stepTimer) {
      clearTimeout(stepTimer);
      stepTimer = null;
    }
  }

  function scheduleNext() {
    stopLoop();
    if (muted || !unlocked) return;

    const isGame = currentTrack === 'game';
    const isKrampus = currentTrack === 'krampus';
    const melody = isKrampus ? KRAMPUS_MELODY : isGame ? GAME_MELODY : TREE_MELODY;
    const tempoMs = isKrampus ? KRAMPUS_TEMPO_MS : isGame ? GAME_TEMPO_MS : TREE_TEMPO_MS;
    const bassArr = isKrampus ? KRAMPUS_BASS : isGame ? GAME_BASS : TREE_BASS;

    const [midi, beats] = melody[noteIdx % melody.length];
    const durSec = (beats * tempoMs) / 1000;

    if (midi) {
      playBell(
        midi,
        isKrampus ? Math.max(0.08, durSec * 0.88) : isGame ? durSec * 0.92 : Math.max(0.55, durSec * 1.45),
        isKrampus ? 0.052 : isGame ? 0.048 : 0.042,
        isKrampus ? 'sawtooth' : isGame ? 'triangle' : 'sine'
      );
    }

    // Gentle accompaniment bass note every 4 notes (or every 3 notes on Krampus boss!)
    if (isKrampus ? noteIdx % 3 === 0 : noteIdx % 4 === 0) {
      const bNote = bassArr[bassIdx % bassArr.length];
      playBell(bNote, isKrampus ? 0.28 : isGame ? 0.36 : 0.95, isKrampus ? 0.05 : isGame ? 0.032 : 0.028, isKrampus ? 'sawtooth' : 'triangle');
      bassIdx++;
    }

    // Crisp sleigh-bell shimmer on upbeat game track & frantic Krampus percussion
    if ((isGame && noteIdx % 2 === 0) || (isKrampus && noteIdx % 2 === 0)) {
      playSleighBell(isKrampus ? 0.04 : 0.026);
    }

    noteIdx = (noteIdx + 1) % melody.length;
    stepTimer = setTimeout(scheduleNext, Math.max(70, beats * tempoMs));
  }

  function notify() {
    listeners.forEach((fn) => {
      try {
        fn({ muted, unlocked, track: currentTrack });
      } catch (_) {
        // ignore
      }
    });
  }

  function setTrack(trackName) {
    const next = trackName === 'krampus' ? 'krampus' : trackName === 'game' ? 'game' : 'tree';
    if (next === currentTrack && stepTimer) return;
    currentTrack = next;
    noteIdx = 0;
    bassIdx = 0;
    if (!muted && unlocked) {
      scheduleNext();
    }
    notify();
  }

  function unlockAndPlay() {
    if (!unlocked) {
      unlocked = true;
      ensureCtx();
      if (!muted) scheduleNext();
      notify();
    }
  }

  function toggleMute() {
    muted = !muted;
    unlocked = true;
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch (_) {
      // ignore
    }
    if (muted) {
      stopLoop();
    } else {
      ensureCtx();
      scheduleNext();
    }
    notify();
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  // Unlock gracefully on first click/tap/key anywhere
  function attachAutoUnlock() {
    const handler = () => {
      if (!unlocked) {
        unlocked = true;
        ensureCtx();
        if (!muted && !stepTimer) {
          scheduleNext();
        }
        notify();
      }
      document.removeEventListener('pointerdown', handler);
      document.removeEventListener('keydown', handler);
    };
    document.addEventListener('pointerdown', handler, { passive: true });
    document.addEventListener('keydown', handler, { passive: true });
  }

  attachAutoUnlock();

  window.TREE_MUSIC = {
    setTrack,
    toggleMute,
    unlockAndPlay,
    isMuted,
    onChange,
  };
})();
