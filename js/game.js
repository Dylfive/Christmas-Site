/* Protect the Tree! — Deluxe Space Invaders Style Canvas Game
 * - 4 enemy types: Coal Lump, Evil Snowman (throws snowballs), Frost Brute (3 HP), Elf Drone (weaves)
 * - 2 Bosses with health bars: King Coal (Wave 3) & Abominable Snow Boss (Wave 6)
 * - Typical power-up drops: Gingerbread (shield), Gumdrop (triple shot), Candy Cane (fast fire),
 *   Hot Cocoa (+1 heart), Jingle Bell (2x score)
 * - Shiny Ultimate Gift Boxes: pause action & let player choose 1 of 3 awesome ultimates!
 * - Touch drag, big Left/Right buttons, Arrow/A-D keys, auto-fire, cartoon pops only
 * - Respects prefers-reduced-motion
 */
(function () {
  const WIDTH = 480;
  const HEIGHT = 600;
  const MAX_ACTIVE_POWERUPS = 2;
  const MAX_POPS = 90;
  const MAX_SHOCKWAVES = 16;
  const MAX_BULLETS = 90;
  const MAX_ENEMY_SHOTS = 36;
  const MAX_SFX_GAP_MS = 45;
  const FINAL_BOSS_WAVE = 25;
  const BEST_SCORE_KEY = 'christmas-tree-best-score';
  const INITIALS_KEY = 'christmas-tree-arcade-initials';
  const REDUCED_MOTION =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ULTIMATE_POOL = [
    {
      id: 'laser',
      icon: '⚡',
      name: 'Candy Laser',
      desc: 'Fires piercing crimson-gold bolts that slice right through enemies.',
      color: '#ff6b6b',
    },
    {
      id: 'nova',
      icon: '💥',
      name: 'Ornament Nova',
      desc: 'Shots pop into festive starbursts that splash nearby foes.',
      color: '#ffd166',
    },
    {
      id: 'drones',
      icon: '⭐',
      name: 'Twin Star Drones',
      desc: 'Two helper stars orbit beside you and auto-fire extra sparks.',
      color: '#7bed9f',
    },
    {
      id: 'homing',
      icon: '🎀',
      name: 'Tinsel Rockets',
      desc: 'Launches sparkling homing ribbons that curve toward enemies.',
      color: '#ff80ab',
    },
    {
      id: 'freeze',
      icon: '❄️',
      name: 'Snowglobe Chill',
      desc: 'Sends gentle frost pulses that slow all enemies down.',
      color: '#74c0fc',
    },
    {
      id: 'sleigh',
      icon: '🛷',
      name: 'Sleigh Cannon',
      desc: 'Boosts your fire rate and adds extra wide spread shots.',
      color: '#f8a5c2',
    },
  ];

  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTime = 0;

  let running = false;
  let choosingUltimate = false;
  let victoryActive = false;
  let score = 0;
  let wave = 1;
  let hearts = 3;
  let soundOn = true;
  let audioCtx = null;

  // Krampus Wave 25 atmospheric entrance & storm FX
  let krampusEntranceTimer = 0;
  let krampusEntranceMax = 3.4;
  let krampusAtmosphere = 0; // 0..1 smooth sky blend
  let lightningFlash = 0;
  let lightningTimer = 0;
  let victoryFadeTimer = 0;

  // Run performance metrics for final Victory Scorecard
  let runMetrics = {
    elapsedSec: 0,
    damageTaken: 0,
    shieldsSaved: 0,
    shotsFired: 0,
    shotsHit: 0,
    enemiesDefeated: 0,
    miniBossesDefeated: 0,
    powerupsCollected: 0,
    ultimatesCollected: 0,
    comboCount: 0,
    comboTimer: 0,
    maxCombo: 0,
  };

  function resetMetrics() {
    runMetrics = {
      elapsedSec: 0,
      damageTaken: 0,
      shieldsSaved: 0,
      shotsFired: 0,
      shotsHit: 0,
      enemiesDefeated: 0,
      miniBossesDefeated: 0,
      powerupsCollected: 0,
      ultimatesCollected: 0,
      comboCount: 0,
      comboTimer: 0,
      maxCombo: 0,
    };
  }

  const player = {
    x: WIDTH / 2,
    y: HEIGHT - 82,
    speed: 300,
    fireTimer: 0,
    droneTimer: 0,
    homingTimer: 0,
    freezeTimer: 0,
    tripleTime: 0,
    rapidTime: 0,
    doubleScoreTime: 0,
    hasShield: false,
    ultimates: {}, // id -> level (1..3)
  };

  let bullets = [];
  let enemyShots = [];
  let enemies = [];
  let boss = null;
  let enemyDir = 1;
  let enemySpeed = 34;
  let powerups = [];
  let pops = [];
  let shockwaves = [];
  let snowDots = [];
  let skyStars = [];
  let waveBannerTimer = 0;
  let waveBannerText = '';
  let freezeVisualTimer = 0;
  let hitFlashTimer = 0;
  let screenShake = 0;
  let muzzleFlashTimer = 0;
  let lastSfxTime = 0;
  let ultimateOfferedThisWave = false;
  let currentUltimateChoices = [];

  const keys = { left: false, right: false };
  let pointerActive = false;

  const els = {};

  function cacheElements() {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');
    els.score = document.getElementById('game-score');
    els.wave = document.getElementById('game-wave');
    els.hearts = document.getElementById('game-hearts');
    els.overlay = document.getElementById('game-overlay');
    els.overlayTitle = document.getElementById('game-overlay-title');
    els.overlayMsg = document.getElementById('game-overlay-msg');
    els.startBtn = document.getElementById('game-start-btn');
    els.soundBtn = document.getElementById('game-sound-btn');
    els.touchLeft = document.getElementById('touch-left');
    els.touchRight = document.getElementById('touch-right');
    els.ultModal = document.getElementById('ultimate-overlay');
    els.ultChoices = document.getElementById('ultimate-choices');
    els.ultBar = document.getElementById('game-ultimates-active');
    els.victoryOverlay = document.getElementById('victory-overlay');
    els.victoryRecordBadge = document.getElementById('victory-record-badge');
    els.victoryBonusList = document.getElementById('victory-bonus-list');
    els.victoryFinalScore = document.getElementById('victory-final-score');
    els.victoryBestLine = document.getElementById('victory-best-line');
    els.victoryPlayAgainBtn = document.getElementById('victory-play-again-btn');
    els.goLbForm = document.getElementById('gameover-lb-form');
    els.goInitials = document.getElementById('gameover-initials');
    els.goLbSubmit = document.getElementById('gameover-lb-submit');
    els.goLbStatus = document.getElementById('gameover-lb-status');
    els.vicLbForm = document.getElementById('victory-lb-form');
    els.vicInitials = document.getElementById('victory-initials');
    els.vicLbSubmit = document.getElementById('victory-lb-submit');
    els.vicLbStatus = document.getElementById('victory-lb-status');
    els.lbList = document.getElementById('leaderboard-list');
    els.lbStatus = document.getElementById('leaderboard-status');
    els.lbRefreshBtn = document.getElementById('leaderboard-refresh-btn');
  }

  let lastSavedInitials = '';
  let leaderboardHighlight = '';
  let submittedThisRun = false;

  function loadSavedInitials() {
    if (lastSavedInitials) return lastSavedInitials;
    try {
      const v = String(localStorage.getItem(INITIALS_KEY) || '')
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 3);
      lastSavedInitials = v;
      return v;
    } catch (_) {
      return '';
    }
  }

  function sanitizeInitialsInput(inputEl) {
    if (!inputEl) return '';
    const cleaned = inputEl.value
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 3);
    if (inputEl.value !== cleaned) inputEl.value = cleaned;
    return cleaned;
  }

  function resetLbForms() {
    submittedThisRun = false;
    const saved = loadSavedInitials();
    [
      [els.goLbForm, els.goInitials, els.goLbSubmit, els.goLbStatus],
      [els.vicLbForm, els.vicInitials, els.vicLbSubmit, els.vicLbStatus],
    ].forEach(([form, input, btn, status]) => {
      if (input) input.value = saved;
      if (btn) btn.disabled = false;
      if (status) {
        status.textContent = '';
        status.classList.remove('is-error');
      }
      if (form === els.goLbForm && form) form.hidden = true;
    });
  }

  async function refreshLeaderboard() {
    if (!els.lbList || !els.lbStatus || !window.TREE_API || !window.TREE_API.fetchLeaderboard) return;
    els.lbStatus.hidden = false;
    els.lbStatus.textContent = 'Loading scores…';
    els.lbList.hidden = true;

    try {
      const rows = await window.TREE_API.fetchLeaderboard(10);
      if (!rows || rows.length === 0) {
        els.lbStatus.textContent = 'No scores yet — play a round and claim #1!';
        return;
      }

      els.lbList.innerHTML = rows
        .map((r, idx) => {
          const rankLabel = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
          const cls = ['leaderboard-row'];
          if (idx === 0) cls.push('is-top-1');
          if (leaderboardHighlight && r.initials === leaderboardHighlight) cls.push('is-highlight');
          return `
            <li class="${cls.join(' ')}">
              <span class="lb-rank">${rankLabel}</span>
              <span class="lb-initials">${r.initials}</span>
              <span class="lb-wave">Wave ${r.wave || 1}</span>
              <span class="lb-score">${Number(r.score || 0).toLocaleString()}</span>
            </li>`;
        })
        .join('');

      els.lbStatus.hidden = true;
      els.lbList.hidden = false;
    } catch (err) {
      els.lbStatus.textContent = err && err.message ? err.message : 'Leaderboard is unavailable right now.';
    }
  }

  async function handleLeaderboardSubmit(e, inputEl, submitBtn, statusEl) {
    e.preventDefault();
    if (submittedThisRun) return;
    const initials = sanitizeInitialsInput(inputEl);
    if (!/^[A-Z]{3}$/.test(initials)) {
      if (statusEl) {
        statusEl.textContent = 'Enter 3 letters (A–Z).';
        statusEl.classList.add('is-error');
      }
      if (inputEl) inputEl.focus();
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = 'Saving…';
      statusEl.classList.remove('is-error');
    }

    try {
      const result = await window.TREE_API.submitLeaderboardScore(initials, score, wave);
      submittedThisRun = true;
      lastSavedInitials = result.initials;
      leaderboardHighlight = result.initials;
      try {
        localStorage.setItem(INITIALS_KEY, result.initials);
      } catch (_) {
        // ignore storage errors
      }
      if (statusEl) {
        statusEl.textContent = result.isNewPersonalBest
          ? `Saved! New best for ${result.initials}!`
          : `${result.initials} already has a higher score — try again!`;
        statusEl.classList.remove('is-error');
      }
      refreshLeaderboard();
    } catch (err) {
      if (submitBtn) submitBtn.disabled = false;
      if (statusEl) {
        statusEl.textContent = err && err.message ? err.message : 'Could not save score.';
        statusEl.classList.add('is-error');
      }
    }
  }

  function initSnow() {
    snowDots = [];
    skyStars = [];
    const count = REDUCED_MOTION ? 14 : 36;
    for (let i = 0; i < count; i++) {
      snowDots.push({
        x: Math.random() * WIDTH,
        y: Math.random() * HEIGHT,
        r: 1.4 + Math.random() * 2.2,
        speed: 14 + Math.random() * 24,
      });
    }
    for (let i = 0; i < 42; i++) {
      skyStars.push({
        x: Math.random() * WIDTH,
        y: Math.random() * (HEIGHT - 140),
        r: 0.9 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, endFreq, dur, vol = 0.06, type = 'sine', delay = 0) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const start = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freq), start);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + dur);
      }
      gain.setValueAtTime(0.0001, start);
      gain.linearRampToValueAtTime(vol, start + 0.008);
      gain.exponentialRampToValueAtTime(0.0008, start + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch (_) {
          // ignore
        }
      };
    } catch (_) {
      // silent
    }
  }

  function playPop(freq = 520, endFreq = 860, dur = 0.09, vol = 0.065) {
    // Throttle rapid SFX so rapid-fire + drones + splashes never overload Web Audio
    const nowMs = performance.now();
    if (nowMs - lastSfxTime < MAX_SFX_GAP_MS) return;
    lastSfxTime = nowMs;
    playTone(freq, endFreq, dur, vol, 'sine', 0);
  }

  function playSfx(name, detail) {
    if (!soundOn) return;
    const nowMs = performance.now();
    // Important cues bypass the rapid-fire throttle
    const bypassThrottle =
      name === 'bossDefeat' ||
      name === 'bossSpawn' ||
      name === 'waveClear' ||
      name === 'ultOpen' ||
      name === 'ultPick' ||
      name === 'powerup' ||
      name === 'heart' ||
      name === 'shield' ||
      name === 'hurt' ||
      name === 'gameOver' ||
      name === 'freeze' ||
      name === 'krampusRoar' ||
      name === 'thunder' ||
      name === 'krampusPhase' ||
      name === 'victory';

    if (!bypassThrottle && nowMs - lastSfxTime < MAX_SFX_GAP_MS) return;
    lastSfxTime = nowMs;

    switch (name) {
      case 'shootStar':
        playTone(620, 920, 0.055, 0.03, 'triangle');
        break;
      case 'shootLaser':
        playTone(980, 420, 0.085, 0.038, 'sawtooth');
        break;
      case 'shootNova':
        playTone(540, 780, 0.075, 0.036, 'sine');
        break;
      case 'enemyHit':
        playTone(300, 220, 0.05, 0.04, 'triangle');
        break;
      case 'enemyPop': {
        const pitch =
          detail === 'ice' ? 460 : detail === 'elf' ? 680 : detail === 'snowman' ? 560 : 420;
        playTone(pitch, pitch * 1.65, 0.095, 0.055, 'sine');
        playTone(pitch * 1.5, pitch * 2.1, 0.07, 0.025, 'triangle', 0.025);
        break;
      }
      case 'enemyShoot':
        playTone(260, 170, 0.09, 0.032, 'sine');
        break;
      case 'bossSpawn':
        playTone(196, 196, 0.16, 0.07, 'triangle', 0);
        playTone(174, 150, 0.24, 0.07, 'triangle', 0.14);
        playTone(130, 98, 0.35, 0.075, 'triangle', 0.3);
        break;
      case 'bossDefeat':
        [523, 659, 784, 1046].forEach((f, idx) => {
          playTone(f, f * 1.02, 0.24, 0.07, 'triangle', idx * 0.09);
        });
        break;
      case 'powerup':
        playTone(523, 523, 0.08, 0.055, 'sine', 0);
        playTone(659, 659, 0.08, 0.055, 'sine', 0.06);
        playTone(784, 1046, 0.16, 0.06, 'triangle', 0.12);
        break;
      case 'heart':
        playTone(587, 587, 0.09, 0.06, 'sine', 0);
        playTone(880, 1175, 0.2, 0.065, 'sine', 0.08);
        break;
      case 'ultOpen':
        [523, 659, 784, 988, 1046].forEach((f, idx) => {
          playTone(f, f, 0.2, 0.055, 'sine', idx * 0.055);
        });
        break;
      case 'ultPick':
        playTone(659, 659, 0.1, 0.06, 'triangle', 0);
        playTone(988, 1318, 0.24, 0.065, 'sine', 0.07);
        break;
      case 'shield':
        playTone(740, 480, 0.14, 0.065, 'triangle', 0);
        playTone(980, 620, 0.14, 0.04, 'sine', 0.04);
        break;
      case 'hurt':
        playTone(280, 165, 0.2, 0.065, 'triangle', 0);
        break;
      case 'freeze':
        playTone(1046, 1568, 0.14, 0.045, 'sine', 0);
        playTone(1318, 880, 0.26, 0.04, 'sine', 0.08);
        break;
      case 'waveClear':
        playTone(523, 523, 0.11, 0.06, 'triangle', 0);
        playTone(659, 659, 0.11, 0.06, 'triangle', 0.09);
        playTone(784, 784, 0.24, 0.065, 'triangle', 0.18);
        break;
      case 'gameOver':
        playTone(523, 523, 0.16, 0.06, 'sine', 0);
        playTone(659, 659, 0.16, 0.06, 'sine', 0.12);
        playTone(784, 784, 0.28, 0.06, 'sine', 0.24);
        break;
      case 'thunder':
        playTone(95, 42, 0.45, 0.085, 'sawtooth', 0);
        playTone(140, 55, 0.35, 0.055, 'triangle', 0.06);
        break;
      case 'krampusRoar':
        playTone(135, 72, 0.55, 0.09, 'sawtooth', 0);
        playTone(101, 58, 0.62, 0.07, 'triangle', 0.08);
        playTone(220, 90, 0.4, 0.04, 'sawtooth', 0.14);
        break;
      case 'krampusPhase':
        playTone(220, 146, 0.18, 0.075, 'sawtooth', 0);
        playTone(293, 196, 0.22, 0.075, 'sawtooth', 0.12);
        playTone(330, 110, 0.36, 0.08, 'triangle', 0.22);
        break;
      case 'victory':
        [523, 659, 784, 1046, 988, 1046, 1318].forEach((f, idx) => {
          playTone(f, f * 1.01, idx === 6 ? 0.55 : 0.2, 0.075, idx >= 3 ? 'triangle' : 'sine', idx * 0.11);
        });
        break;
      default:
        playTone(520, 860, 0.09, 0.055, 'sine', 0);
    }
  }

  function addScore(basePoints) {
    const mult = player.doubleScoreTime > 0 ? 2 : 1;
    score += basePoints * mult;
    updateHud();
  }

  function updateHud() {
    els.score.textContent = String(score);
    els.wave.textContent = String(wave);
    els.hearts.textContent = hearts > 0 ? '❤️'.repeat(hearts) : '🤍';

    if (els.ultBar) {
      const ids = Object.keys(player.ultimates);
      if (ids.length === 0) {
        els.ultBar.innerHTML = '';
        els.ultBar.hidden = true;
      } else {
        els.ultBar.hidden = false;
        els.ultBar.innerHTML = ids
          .map((id) => {
            const def = ULTIMATE_POOL.find((u) => u.id === id);
            if (!def) return '';
            return `<span class="ult-chip" title="${def.desc}">${def.icon} ${def.name} Lv.${player.ultimates[id]}</span>`;
          })
          .join('');
      }
    }
  }

  function showWaveBanner(text, seconds = 1.9) {
    waveBannerText = text;
    waveBannerTimer = seconds;
  }

  function spawnKrampusBoss() {
    enemies = [];
    enemyShots = [];
    krampusEntranceTimer = REDUCED_MOTION ? 1.2 : krampusEntranceMax;
    lightningFlash = REDUCED_MOTION ? 0 : 0.85;
    lightningTimer = 0.7;

    boss = {
      type: 'krampus',
      name: 'KRAMPUS',
      x: WIDTH / 2,
      y: -110,
      targetY: 122,
      r: 62,
      hp: 320,
      maxHp: 320,
      phase: 1,
      dir: 1,
      speed: 88,
      attackTimer: 1.5,
      patternIdx: 0,
      minionTimer: 5.5,
      hitTimer: 0,
      wobble: 0,
    };

    if (window.TREE_MUSIC) window.TREE_MUSIC.setTrack('krampus');
    showWaveBanner('WAVE 25: KRAMPUS AWAKENS!', krampusEntranceTimer + 0.3);
    addShake(8);
    playSfx('thunder');
    setTimeout(() => {
      if (boss && boss.type === 'krampus') playSfx('krampusRoar');
    }, 380);
  }

  function spawnBoss(waveNum) {
    if (waveNum === FINAL_BOSS_WAVE) {
      spawnKrampusBoss();
      return;
    }
    enemies = [];
    const isSnowBoss = (waveNum / 3) % 2 === 0;
    const cycle = Math.floor((waveNum - 1) / 3);
    const maxHp = isSnowBoss ? 48 + cycle * 26 : 36 + cycle * 22;

    boss = {
      type: isSnowBoss ? 'snowboss' : 'kingcoal',
      name: isSnowBoss ? 'Abominable Snow Boss' : 'King Coal',
      x: WIDTH / 2,
      y: 112,
      r: 50,
      hp: maxHp,
      maxHp,
      dir: 1,
      speed: Math.min(125, (isSnowBoss ? 76 : 68) + cycle * 14),
      attackTimer: Math.max(1.0, 1.5 - cycle * 0.15),
      minionTimer: Math.max(3.2, 4.4 - cycle * 0.3),
      hitTimer: 0,
      wobble: 0,
    };
    showWaveBanner(`BOSS: ${boss.name}!`, 2.4);
    playSfx('bossSpawn');
  }

  function spawnWave(waveNum) {
    ultimateOfferedThisWave = false;
    enemyShots = [];

    if (waveNum === FINAL_BOSS_WAVE) {
      spawnKrampusBoss();
      return;
    }

    if (waveNum % 3 === 0) {
      spawnBoss(waveNum);
      return;
    }

    boss = null;
    enemies = [];
    const cols = Math.min(6, 4 + Math.floor(waveNum / 2));
    const rows = Math.min(4, 2 + Math.floor((waveNum + 1) / 2));
    const spacingX = 64;
    const spacingY = 58;
    const totalW = (cols - 1) * spacingX;
    const startX = (WIDTH - totalW) / 2;
    const startY = 66;
    const hpBonus = Math.floor((waveNum - 1) / 2);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let type = 'coal';
        let hp = 1 + Math.floor((waveNum - 1) / 4);
        let rad = 18;
        if (r === 0) {
          if (waveNum >= 2 && (c === 0 || c === cols - 1)) {
            type = 'elf';
            hp = 2 + hpBonus;
            rad = 19;
          } else {
            type = 'snowman';
            hp = 2 + hpBonus;
            rad = 21;
          }
        } else if (r === 1 && waveNum >= 2 && c % 2 === 1) {
          type = 'ice';
          hp = 3 + hpBonus + (waveNum >= 5 ? 1 : 0);
          rad = 20;
        }
        enemies.push({
          type,
          x: startX + c * spacingX,
          y: startY + r * spacingY,
          r: rad,
          hp,
          maxHp: hp,
          wobble: Math.random() * Math.PI * 2,
          shootTimer: Math.max(1.4, 3.6 - waveNum * 0.25) + Math.random() * 2.8,
          hitTimer: 0,
        });
      }
    }

    enemyDir = 1;
    enemySpeed = Math.min(128, 34 + (waveNum - 1) * 11);
    showWaveBanner(`Wave ${waveNum}`);
  }

  function resetGame() {
    score = 0;
    const urlWave = Number(new URLSearchParams(window.location.search).get('wave'));
    wave = Number.isInteger(urlWave) && urlWave >= 1 && urlWave <= FINAL_BOSS_WAVE ? urlWave : 1;
    hearts = 3;
    bullets = [];
    enemyShots = [];
    powerups = [];
    pops = [];
    shockwaves = [];
    boss = null;
    choosingUltimate = false;
    victoryActive = false;
    krampusEntranceTimer = 0;
    krampusAtmosphere = 0;
    lightningFlash = 0;
    lightningTimer = 0;
    victoryFadeTimer = 0;
    freezeVisualTimer = 0;
    hitFlashTimer = 0;
    screenShake = 0;
    muzzleFlashTimer = 0;
    resetMetrics();
    player.x = WIDTH / 2;
    player.fireTimer = 0;
    player.droneTimer = 0;
    player.homingTimer = 0;
    player.freezeTimer = 0;
    player.hasShield = false;
    player.tripleTime = 0;
    player.rapidTime = 0;
    player.doubleScoreTime = 0;
    player.ultimates = {};
    if (els.ultModal) els.ultModal.hidden = true;
    if (els.victoryOverlay) els.victoryOverlay.hidden = true;
    if (window.TREE_MUSIC) window.TREE_MUSIC.setTrack('game');
    spawnWave(wave);
    updateHud();
  }

  function startGame() {
    ensureAudio();
    resetGame();
    resetLbForms();
    running = true;
    els.overlay.hidden = true;
    lastTime = performance.now();
    if (!rafId) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function endGame() {
    running = false;
    choosingUltimate = false;
    victoryActive = false;
    if (els.ultModal) els.ultModal.hidden = true;
    if (els.victoryOverlay) els.victoryOverlay.hidden = true;
    if (window.TREE_MUSIC) window.TREE_MUSIC.setTrack('game');
    els.overlayTitle.textContent = 'Great Job Protecting the Tree!';
    els.overlayMsg.textContent = `You reached Wave ${wave} with ${score.toLocaleString()} points! Want another cozy run?`;
    els.startBtn.textContent = 'Play Again';
    if (els.goLbForm) {
      resetLbForms();
      els.goLbForm.hidden = score <= 0;
    }
    els.overlay.hidden = false;
    playSfx('gameOver');
  }

  /* Present the shiny 3-choice Ultimate picker! */
  function openUltimatePicker() {
    if (!els.ultModal || !els.ultChoices) return;
    choosingUltimate = true;
    keys.left = false;
    keys.right = false;
    pointerActive = false;

    const available = ULTIMATE_POOL.filter((u) => (player.ultimates[u.id] || 0) < 3);
    const pool = available.length >= 3 ? [...available] : [...ULTIMATE_POOL];
    // Shuffle & take 3
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    currentUltimateChoices = pool.slice(0, 3);

    els.ultChoices.innerHTML = currentUltimateChoices
      .map((item, idx) => {
        const curLv = player.ultimates[item.id] || 0;
        const lvBadge = curLv === 0 ? 'NEW' : `UPGRADE → Lv.${curLv + 1}`;
        return `
          <button type="button" class="ult-card" data-ult-idx="${idx}" style="--ult-accent:${item.color}">
            <span class="ult-badge">${lvBadge}</span>
            <span class="ult-icon" aria-hidden="true">${item.icon}</span>
            <span class="ult-name">${item.name}</span>
            <span class="ult-desc">${item.desc}</span>
          </button>
        `;
      })
      .join('');

    els.ultChoices.querySelectorAll('.ult-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickUltimate(Number(btn.dataset.ultIdx));
      });
    });

    els.ultModal.hidden = false;
    playSfx('ultOpen');
  }

  function pickUltimate(idx) {
    const chosen = currentUltimateChoices[idx];
    if (!chosen) return;
    player.ultimates[chosen.id] = Math.min(3, (player.ultimates[chosen.id] || 0) + 1);
    runMetrics.ultimatesCollected += 1;
    choosingUltimate = false;
    els.ultModal.hidden = true;
    updateHud();
    spawnCartoonPop(player.x, player.y - 42, chosen.color, `${chosen.name.toUpperCase()}!`);
    playSfx('ultPick');
    lastTime = performance.now();
  }

  function spawnShockwave(x, y, maxR, color, duration = 0.42) {
    if (shockwaves.length >= MAX_SHOCKWAVES) shockwaves.shift();
    shockwaves.push({ x, y, r: 8, maxR, color, life: duration, maxLife: duration });
  }

  function addShake(amount) {
    if (REDUCED_MOTION) return;
    screenShake = Math.min(10, Math.max(screenShake, amount));
  }

  function spawnCartoonPop(x, y, color, label) {
    const count = REDUCED_MOTION ? 3 : 7;
    for (let i = 0; i < count; i++) {
      if (pops.length >= MAX_POPS) break;
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 48 + Math.random() * 82;
      pops.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 3.6 + Math.random() * 4.4,
        color,
        life: 0.45,
        maxLife: 0.45,
      });
    }
    if (label && pops.length < MAX_POPS + 8) {
      pops.push({
        x,
        y: y - 10,
        vx: 0,
        vy: -36,
        r: 0,
        text: label,
        color: '#fff6c2',
        life: 0.85,
        maxLife: 0.85,
      });
    }
  }

  function maybeDropPowerup(x, y, forceUltimate = false) {
    if (forceUltimate) {
      // Clear oldest normal drop if needed so the screen stays uncluttered
      while (powerups.length >= MAX_ACTIVE_POWERUPS) {
        powerups.shift();
      }
      powerups.push({
        type: 'ultimate',
        x,
        y,
        r: 22,
        speed: 72,
        sway: 0,
      });
      return;
    }

    // Cap active power-ups on screen so they never overwhelm the playfield
    if (powerups.length >= MAX_ACTIVE_POWERUPS) return;

    if (Math.random() > 0.2) return;

    // Occasional shiny Ultimate Gift box starting wave 2 (max 1 drop per normal wave)
    if (!ultimateOfferedThisWave && wave >= 2 && Math.random() < 0.16) {
      ultimateOfferedThisWave = true;
      powerups.push({
        type: 'ultimate',
        x,
        y,
        r: 22,
        speed: 74,
        sway: 0,
      });
      return;
    }

    const types = ['gingerbread', 'gumdrop', 'candycane', 'jinglebell'];
    if (hearts < 3) types.push('cocoa');
    const type = types[Math.floor(Math.random() * types.length)];
    powerups.push({
      type,
      x,
      y,
      r: 17,
      speed: 88,
      sway: Math.random() * Math.PI * 2,
    });
  }

  function damagePlayerOrShield(hitX, hitY) {
    if (player.hasShield) {
      player.hasShield = false;
      runMetrics.shieldsSaved += 1;
      spawnShockwave(hitX, hitY, 90, '#ffe18c', 0.45);
      addShake(4);
      spawnCartoonPop(hitX, hitY, '#ffe18c', 'SHIELD SAVED!');
      playSfx('shield');
      return;
    }
    hearts = Math.max(0, hearts - 1);
    runMetrics.damageTaken += 1;
    hitFlashTimer = REDUCED_MOTION ? 0 : 0.36;
    addShake(7);
    spawnShockwave(hitX, hitY, 72, '#ff8787', 0.38);
    spawnCartoonPop(hitX, hitY, '#ffb4a2', 'OOPS!');
    playSfx('hurt');
    updateHud();
    if (hearts <= 0) {
      endGame();
    }
  }

  function pushBullet(b) {
    if (bullets.length >= MAX_BULLETS) return;
    runMetrics.shotsFired += 1;
    bullets.push(b);
  }

  function firePlayerShot() {
    const laserLv = player.ultimates.laser || 0;
    const novaLv = player.ultimates.nova || 0;
    const sleighLv = player.ultimates.sleigh || 0;
    const isTriple = player.tripleTime > 0 || sleighLv >= 2;
    const vy = -410;
    const dmg = laserLv > 0 ? 1 + (laserLv >= 3 ? 1 : 0) : 1;
    const pierce = laserLv > 0 ? laserLv + 1 : 0;

    muzzleFlashTimer = 0.09;

    const baseBullet = (ox, oy, vx) => ({
      x: player.x + ox,
      y: player.y + oy,
      vx,
      vy,
      r: laserLv > 0 ? 7 : 6.2,
      kind: laserLv > 0 ? 'laser' : novaLv > 0 ? 'nova' : 'star',
      damage: dmg,
      pierce,
      novaLv,
      hitIds: new Set(),
    });

    if (isTriple) {
      pushBullet(baseBullet(0, -40, 0));
      pushBullet(baseBullet(-12, -32, -98));
      pushBullet(baseBullet(12, -32, 98));
      if (sleighLv >= 3) {
        pushBullet(baseBullet(-18, -26, -180));
        pushBullet(baseBullet(18, -26, 180));
      }
    } else if (sleighLv >= 1) {
      pushBullet(baseBullet(-9, -38, -24));
      pushBullet(baseBullet(9, -38, 24));
    } else {
      pushBullet(baseBullet(0, -40, 0));
    }

    if (laserLv > 0) playSfx('shootLaser');
    else if (novaLv > 0) playSfx('shootNova');
    else playSfx('shootStar');
  }

  function fireDrones() {
    const lv = player.ultimates.drones || 0;
    if (lv <= 0) return;
    [-34, 34].forEach((offsetX) => {
      pushBullet({
        x: player.x + offsetX,
        y: player.y - 10,
        vx: 0,
        vy: -390,
        r: 5,
        kind: 'drone',
        damage: 1,
        pierce: lv >= 3 ? 1 : 0,
        novaLv: 0,
        hitIds: new Set(),
      });
    });
  }

  function fireHomingRocket() {
    const lv = player.ultimates.homing || 0;
    if (lv <= 0) return;
    for (let i = 0; i < (lv >= 2 ? 2 : 1); i++) {
      pushBullet({
        x: player.x + (i % 2 === 0 ? -14 : 14),
        y: player.y - 18,
        vx: i % 2 === 0 ? -90 : 90,
        vy: -260,
        r: 6.5,
        kind: 'homing',
        damage: 2,
        pierce: 0,
        novaLv: 0,
        hitIds: new Set(),
      });
    }
  }

  /* Safe splash damage: NEVER splices `enemies` while iterating! */
  function applyNovaSplash(cx, cy, novaLv) {
    const splashR = 54 + novaLv * 18;
    spawnShockwave(cx, cy, splashR, '#ffd166', 0.34);
    addShake(2.2);
    for (let j = 0; j < enemies.length; j++) {
      const e = enemies[j];
      if (e.hp <= 0) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (dx * dx + dy * dy <= splashR * splashR) {
        e.hp -= 1;
        e.hitTimer = 0.12;
      }
    }
    if (boss) {
      const dx = boss.x - cx;
      const dy = boss.y - cy;
      if (dx * dx + dy * dy <= (splashR + boss.r) * (splashR + boss.r)) {
        damageBoss(1);
      }
    }
  }

  function killEnemyAt(index) {
    const e = enemies[index];
    if (!e) return;
    enemies.splice(index, 1);
    const pts = e.type === 'ice' ? 30 : e.type === 'elf' ? 25 : e.type === 'snowman' ? 20 : 10;
    const popColor =
      e.type === 'ice'
        ? '#74c0fc'
        : e.type === 'elf'
          ? '#7bed9f'
          : e.type === 'snowman'
            ? '#e3f2fd'
            : '#ced4da';
    addScore(pts);
    runMetrics.enemiesDefeated += 1;
    runMetrics.comboCount += 1;
    runMetrics.comboTimer = 2.6;
    if (runMetrics.comboCount > runMetrics.maxCombo) {
      runMetrics.maxCombo = runMetrics.comboCount;
    }
    spawnCartoonPop(e.x, e.y, popColor, `+${pts * (player.doubleScoreTime > 0 ? 2 : 1)}`);
    playSfx('enemyPop', e.type);
    maybeDropPowerup(e.x, e.y);
  }

  function sweepDefeatedEnemies() {
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].hp <= 0) {
        killEnemyAt(i);
      }
    }
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }

  function showVictoryScorecard() {
    running = false;
    choosingUltimate = false;
    victoryActive = true;
    victoryFadeTimer = 1.6;
    if (els.ultModal) els.ultModal.hidden = true;
    if (window.TREE_MUSIC) window.TREE_MUSIC.setTrack('tree');

    const baseScore = score;
    const krampusBonus = 1000;
    const heartBonus = hearts * 250;
    const untouchableBonus = runMetrics.damageTaken === 0 ? 750 : 0;
    const accuracyPct =
      runMetrics.shotsFired > 0
        ? Math.min(100, Math.round((runMetrics.shotsHit / runMetrics.shotsFired) * 100))
        : 0;
    const accuracyBonus = Math.round(accuracyPct * 6); // up to +600
    const speedBonus = Math.max(0, Math.min(500, Math.round(500 - Math.max(0, runMetrics.elapsedSec - 90) * 1.6)));
    const comboBonus = Math.min(600, runMetrics.maxCombo * 20);
    const shieldBonus = runMetrics.shieldsSaved * 125;
    const giftCount = runMetrics.powerupsCollected + runMetrics.ultimatesCollected;
    const giftBonus = giftCount * 40;
    const bossBonus = runMetrics.miniBossesDefeated * 150;

    const totalBonus =
      krampusBonus +
      heartBonus +
      untouchableBonus +
      accuracyBonus +
      speedBonus +
      comboBonus +
      shieldBonus +
      giftBonus +
      bossBonus;
    const finalScore = baseScore + totalBonus;

    let bestScore = 0;
    try {
      bestScore = Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
    } catch (_) {
      bestScore = 0;
    }
    const isNewRecord = finalScore > bestScore;
    if (isNewRecord) {
      bestScore = finalScore;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(bestScore));
      } catch (_) {
        // ignore storage errors
      }
    }

    const rows = [
      { icon: '⭐', label: 'Gameplay Score', stat: `Wave ${FINAL_BOSS_WAVE} cleared • ${runMetrics.enemiesDefeated} popped`, pts: baseScore },
      { icon: '👹', label: 'Krampus Vanquished', stat: 'Saved Christmas Eve!', pts: krampusBonus },
      { icon: '❤️', label: 'Tree Spirit Bonus', stat: `${hearts} heart${hearts === 1 ? '' : 's'} remaining`, pts: heartBonus },
      { icon: '✨', label: 'Untouchable Miracle', stat: runMetrics.damageTaken === 0 ? 'Zero damage taken!' : `${runMetrics.damageTaken} hit${runMetrics.damageTaken === 1 ? '' : 's'} taken`, pts: untouchableBonus },
      { icon: '🎯', label: 'Sharpshooter', stat: `${accuracyPct}% accuracy (${runMetrics.shotsHit}/${runMetrics.shotsFired})`, pts: accuracyBonus },
      { icon: '⚡', label: 'Sleigh Express Time', stat: `Cleared in ${formatDuration(runMetrics.elapsedSec)}`, pts: speedBonus },
      { icon: '🔥', label: 'Best Combo Streak', stat: `${runMetrics.maxCombo} pops in a row`, pts: comboBonus },
      { icon: '🍪', label: 'Cookie Guardian', stat: `${runMetrics.shieldsSaved} shield save${runMetrics.shieldsSaved === 1 ? '' : 's'}`, pts: shieldBonus },
      { icon: '🎁', label: 'Gift Collector', stat: `${giftCount} treats & ultimates`, pts: giftBonus },
      { icon: '🏆', label: 'Mini-Boss Hunter', stat: `${runMetrics.miniBossesDefeated} boss${runMetrics.miniBossesDefeated === 1 ? '' : 'es'} defeated`, pts: bossBonus },
    ];

    if (els.victoryBonusList) {
      els.victoryBonusList.innerHTML = rows
        .map(
          (r) => `
          <div class="victory-bonus-row">
            <div>
              <span class="victory-bonus-label">${r.icon} ${r.label}</span>
              <span class="victory-bonus-stat">${r.stat}</span>
            </div>
            <span class="victory-bonus-pts${r.pts === 0 ? ' is-zero' : ''}">+${r.pts.toLocaleString()}</span>
          </div>`
        )
        .join('');
    }
    if (els.victoryFinalScore) els.victoryFinalScore.textContent = finalScore.toLocaleString();
    if (els.victoryRecordBadge) els.victoryRecordBadge.hidden = !isNewRecord;
    if (els.victoryBestLine) {
      els.victoryBestLine.textContent = `Family Best: ${bestScore.toLocaleString()}`;
    }
    if (els.victoryOverlay) els.victoryOverlay.hidden = false;
    score = finalScore;
    resetLbForms();
    updateHud();
  }

  function damageBoss(amount) {
    if (!boss || (boss.type === 'krampus' && krampusEntranceTimer > 0)) return;
    boss.hp -= amount;
    boss.hitTimer = 0.1;
    addShake(boss.type === 'krampus' ? 2.6 : 2);

    // Krampus escalating phases
    if (boss.type === 'krampus' && boss.hp > 0) {
      const pct = boss.hp / boss.maxHp;
      if (boss.phase === 1 && pct <= 0.66) {
        boss.phase = 2;
        boss.speed = 112;
        lightningFlash = REDUCED_MOTION ? 0 : 0.7;
        addShake(7);
        spawnShockwave(boss.x, boss.y, 180, '#ff922b', 0.6);
        spawnCartoonPop(boss.x, boss.y, '#ff922b', 'KRAMPUS RAGES!');
        playSfx('krampusPhase');
      } else if (boss.phase === 2 && pct <= 0.33) {
        boss.phase = 3;
        boss.speed = 136;
        lightningFlash = REDUCED_MOTION ? 0 : 0.9;
        addShake(9);
        spawnShockwave(boss.x, boss.y, 210, '#ff4d4d', 0.72);
        spawnCartoonPop(boss.x, boss.y, '#ff6b6b', 'FINAL PHASE!');
        playSfx('krampusPhase');
      }
    }

    if (boss.hp <= 0) {
      const bx = boss.x;
      const by = boss.y;
      const name = boss.name;
      const wasKrampus = boss.type === 'krampus';
      boss = null;
      if (wasKrampus) {
        enemies = [];
        enemyShots = [];
        addScore(500);
        addShake(10);
        for (let k = 0; k < 4; k++) {
          spawnShockwave(bx, by, 140 + k * 48, ['#ffd86b', '#ff6b6b', '#7bed9f', '#74c0fc'][k], 0.8 + k * 0.14);
        }
        spawnCartoonPop(bx, by, '#ffd86b', 'KRAMPUS DEFEATED!');
        spawnCartoonPop(bx - 52, by - 32, '#ff80ab');
        spawnCartoonPop(bx + 52, by + 28, '#7bed9f');
        spawnCartoonPop(bx - 24, by + 40, '#74c0fc');
        spawnCartoonPop(bx + 36, by - 36, '#ffd86b');
        playSfx('victory');
        showVictoryScorecard();
      } else {
        runMetrics.miniBossesDefeated += 1;
        addScore(200);
        addShake(9);
        spawnShockwave(bx, by, 170, '#ffd86b', 0.65);
        spawnShockwave(bx, by, 115, '#ff80ab', 0.52);
        spawnCartoonPop(bx, by, '#ffd86b', `${name} POPPED! +200`);
        spawnCartoonPop(bx - 38, by - 22, '#ff80ab');
        spawnCartoonPop(bx + 38, by + 20, '#7bed9f');
        spawnCartoonPop(bx, by + 28, '#74c0fc');
        playSfx('bossDefeat');
        maybeDropPowerup(bx, by, true);
      }
    }
  }

  function update(dt) {
    if (!REDUCED_MOTION) {
      for (const s of snowDots) {
        s.y += s.speed * dt;
        if (s.y > HEIGHT + 6) {
          s.y = -6;
          s.x = Math.random() * WIDTH;
        }
      }
    }

    if (waveBannerTimer > 0) waveBannerTimer -= dt;
    if (hitFlashTimer > 0) hitFlashTimer -= dt;
    if (freezeVisualTimer > 0) freezeVisualTimer -= dt;
    if (muzzleFlashTimer > 0) muzzleFlashTimer -= dt;
    if (lightningFlash > 0) lightningFlash = Math.max(0, lightningFlash - dt * 2.2);
    if (victoryFadeTimer > 0) victoryFadeTimer = Math.max(0, victoryFadeTimer - dt);
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 28);

    const isKrampusScene = Boolean(boss && boss.type === 'krampus');
    const targetAtmo = isKrampusScene ? 1 : 0;
    krampusAtmosphere += (targetAtmo - krampusAtmosphere) * Math.min(1, dt * 1.8);

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const p = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = 8 + (sw.maxR - 8) * p;
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }

    if (!running || choosingUltimate) return;

    // Run metrics timers
    runMetrics.elapsedSec += dt;
    if (runMetrics.comboTimer > 0) {
      runMetrics.comboTimer -= dt;
      if (runMetrics.comboTimer <= 0) runMetrics.comboCount = 0;
    }

    // Power-up timers
    if (player.tripleTime > 0) player.tripleTime = Math.max(0, player.tripleTime - dt);
    if (player.rapidTime > 0) player.rapidTime = Math.max(0, player.rapidTime - dt);
    if (player.doubleScoreTime > 0) player.doubleScoreTime = Math.max(0, player.doubleScoreTime - dt);

    // Move player
    let move = 0;
    if (keys.left) move -= 1;
    if (keys.right) move += 1;
    player.x += move * player.speed * dt;
    player.x = Math.max(28, Math.min(WIDTH - 28, player.x));

    // Auto-fire (briefly paused during Krampus dramatic entrance!)
    const inKrampusEntrance = Boolean(boss && boss.type === 'krampus' && krampusEntranceTimer > 0);
    if (!inKrampusEntrance) {
      const sleighLv = player.ultimates.sleigh || 0;
      let fireInterval = 0.38 - sleighLv * 0.055;
      if (player.rapidTime > 0) fireInterval *= 0.5;
      fireInterval = Math.max(0.13, fireInterval);

      player.fireTimer -= dt;
      if (player.fireTimer <= 0) {
        firePlayerShot();
        player.fireTimer = fireInterval;
      }

      // Drones ultimate
      if (player.ultimates.drones) {
        player.droneTimer -= dt;
        if (player.droneTimer <= 0) {
          fireDrones();
          player.droneTimer = Math.max(0.32, 0.72 - player.ultimates.drones * 0.14);
        }
      }

      // Homing rockets ultimate
      if (player.ultimates.homing) {
        player.homingTimer -= dt;
        if (player.homingTimer <= 0) {
          fireHomingRocket();
          player.homingTimer = Math.max(1.1, 2.3 - player.ultimates.homing * 0.38);
        }
      }
    }

    // Snowglobe freeze pulse ultimate
    const chillFactor = freezeVisualTimer > 0 ? 0.45 : 1.0;
    if (player.ultimates.freeze) {
      player.freezeTimer -= dt;
      if (player.freezeTimer <= 0) {
        freezeVisualTimer = 2.6 + player.ultimates.freeze * 0.8;
        player.freezeTimer = Math.max(5.5, 8.5 - player.ultimates.freeze * 0.9);
        spawnShockwave(player.x, player.y, 440, '#74c0fc', 0.75);
        spawnCartoonPop(WIDTH / 2, HEIGHT / 2 - 20, '#74c0fc', 'SNOWGLOBE CHILL!');
        playSfx('freeze');
      }
    }

    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      if (b.kind === 'homing') {
        let target = boss;
        if (!target && enemies.length > 0) {
          let bestDist = Infinity;
          for (const e of enemies) {
            const d = (e.x - b.x) ** 2 + (e.y - b.y) ** 2;
            if (d < bestDist) {
              bestDist = d;
              target = e;
            }
          }
        }
        if (target) {
          const dx = target.x - b.x;
          const dy = target.y - b.y;
          const len = Math.hypot(dx, dy) || 1;
          const desiredVx = (dx / len) * 330;
          const desiredVy = (dy / len) * 330;
          b.vx += (desiredVx - b.vx) * 6 * dt;
          b.vy += (desiredVy - b.vy) * 6 * dt;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (!REDUCED_MOTION && (b.kind === 'homing' || b.kind === 'laser') && pops.length < MAX_POPS && Math.random() < 0.28) {
        pops.push({
          x: b.x + (Math.random() - 0.5) * 4,
          y: b.y + 8,
          vx: (Math.random() - 0.5) * 16,
          vy: 24,
          r: b.kind === 'homing' ? 2.8 : 2.2,
          color: b.kind === 'homing' ? '#ff99c8' : '#ffe066',
          life: 0.22,
          maxLife: 0.22,
        });
      }
      if (b.y < -28 || b.y > HEIGHT + 20 || b.x < -28 || b.x > WIDTH + 28) {
        bullets.splice(i, 1);
      }
    }

    // Update Boss
    if (boss) {
      boss.wobble += dt * (boss.type === 'krampus' ? 3.5 + (boss.phase - 1) * 1.1 : 3);
      if (boss.hitTimer > 0) boss.hitTimer -= dt;

      if (boss.type === 'krampus') {
        if (krampusEntranceTimer > 0) {
          krampusEntranceTimer = Math.max(0, krampusEntranceTimer - dt);
          const p = 1 - krampusEntranceTimer / (REDUCED_MOTION ? 1.2 : krampusEntranceMax);
          const eased = 1 - Math.pow(1 - Math.min(1, p), 3);
          boss.y = -110 + (boss.targetY + 110) * eased;
          lightningTimer -= dt;
          if (!REDUCED_MOTION && lightningTimer <= 0) {
            lightningFlash = 0.65;
            lightningTimer = 0.9 + Math.random() * 0.7;
            addShake(5);
            playSfx('thunder');
          }
          if (krampusEntranceTimer <= 0) {
            spawnShockwave(boss.x, boss.y, 200, '#ff6b6b', 0.65);
            showWaveBanner('FIGHT!', 1.2);
          }
        } else {
          boss.y = boss.targetY;
          boss.x += boss.dir * boss.speed * chillFactor * dt;
          const pad = boss.r + 18;
          if (boss.x < pad) {
            boss.x = pad;
            boss.dir = 1;
          } else if (boss.x > WIDTH - pad) {
            boss.x = WIDTH - pad;
            boss.dir = -1;
          }

          if (!REDUCED_MOTION && boss.phase === 3) {
            lightningTimer -= dt;
            if (lightningTimer <= 0) {
              lightningFlash = 0.4;
              lightningTimer = 3.2 + Math.random() * 2.5;
            }
          }

          boss.attackTimer -= dt * chillFactor;
          if (boss.attackTimer <= 0) {
            const ptn = boss.patternIdx % 2;
            boss.patternIdx += 1;
            if (boss.phase === 1) {
              if (ptn === 0) {
                [-95, 0, 95].forEach((vx) => {
                  enemyShots.push({ x: boss.x, y: boss.y + boss.r - 12, vx, vy: 175, r: 9.5, kind: 'ember' });
                });
              } else {
                [-120, -45, 45, 120].forEach((vx) => {
                  enemyShots.push({ x: boss.x, y: boss.y + boss.r - 14, vx, vy: 155, r: 8.5, kind: 'krampuschain' });
                });
              }
              boss.attackTimer = 2.05;
            } else if (boss.phase === 2) {
              if (ptn === 0) {
                [-150, -75, 0, 75, 150].forEach((vx) => {
                  enemyShots.push({ x: boss.x, y: boss.y + boss.r - 12, vx, vy: 185, r: 9.5, kind: 'ember' });
                });
              } else {
                const aim = Math.atan2(player.y - boss.y, player.x - boss.x);
                [-0.28, 0, 0.28].forEach((off) => {
                  enemyShots.push({
                    x: boss.x,
                    y: boss.y + boss.r - 10,
                    vx: Math.cos(aim + off) * 210,
                    vy: Math.sin(aim + off) * 210,
                    r: 10,
                    kind: 'krampuschain',
                  });
                });
              }
              boss.attackTimer = 1.7;
            } else {
              // Phase 3 final frenzy (wide telegraphed fan)
              const count = ptn === 0 ? 7 : 5;
              for (let k = 0; k < count; k++) {
                const t = count === 1 ? 0 : k / (count - 1) - 0.5;
                enemyShots.push({
                  x: boss.x,
                  y: boss.y + boss.r - 10,
                  vx: t * 300,
                  vy: 180 + (1 - Math.abs(t)) * 45,
                  r: 9,
                  kind: ptn === 0 ? 'ember' : 'krampuschain',
                });
              }
              boss.attackTimer = 1.45;
            }
            if (enemyShots.length > MAX_ENEMY_SHOTS) {
              enemyShots.splice(0, enemyShots.length - MAX_ENEMY_SHOTS);
            }
            playSfx('enemyShoot');
          }

          boss.minionTimer -= dt * chillFactor;
          if (boss.minionTimer <= 0 && enemies.length < 3) {
            enemies.push({
              type: boss.phase >= 2 && Math.random() < 0.5 ? 'elf' : 'coal',
              x: Math.max(44, Math.min(WIDTH - 44, boss.x + (Math.random() - 0.5) * 140)),
              y: boss.y + boss.r + 18,
              r: 18,
              hp: 2,
              maxHp: 2,
              wobble: Math.random() * 6,
              shootTimer: 4.5,
              hitTimer: 0,
            });
            boss.minionTimer = boss.phase === 3 ? 4.6 : 5.8;
          }
        }
      } else {
        boss.x += boss.dir * boss.speed * chillFactor * dt;
        if (boss.x < boss.r + 22) {
          boss.x = boss.r + 22;
          boss.dir = 1;
        } else if (boss.x > WIDTH - boss.r - 22) {
          boss.x = WIDTH - boss.r - 22;
          boss.dir = -1;
        }

        boss.attackTimer -= dt * chillFactor;
        if (boss.attackTimer <= 0) {
          if (boss.type === 'snowboss') {
            // Gentle 3-way snowball fan
            [-80, 0, 80].forEach((vx) => {
              enemyShots.push({ x: boss.x, y: boss.y + boss.r - 8, vx, vy: 165, r: 9, kind: 'snowball' });
            });
            boss.attackTimer = 2.5;
          } else {
            // King Coal bouncing embers
            [-55, 55].forEach((vx) => {
              enemyShots.push({ x: boss.x, y: boss.y + boss.r - 6, vx, vy: 185, r: 8.5, kind: 'ember' });
            });
            boss.attackTimer = 2.2;
          }
          playSfx('enemyShoot');
        }

        boss.minionTimer -= dt * chillFactor;
        if (boss.minionTimer <= 0 && enemies.length < 4) {
          enemies.push({
            type: boss.type === 'snowboss' ? 'snowman' : 'coal',
            x: Math.max(40, Math.min(WIDTH - 40, boss.x + (Math.random() - 0.5) * 90)),
            y: boss.y + boss.r + 20,
            r: 18,
            hp: 1,
            maxHp: 1,
            wobble: Math.random() * 6,
            shootTimer: 4.5,
            hitTimer: 0,
          });
          boss.minionTimer = 5.4;
        }
      }
    }

    // Update normal enemies
    let hitEdge = false;
    for (const e of enemies) {
      e.wobble += dt * 4;
      if (e.hitTimer > 0) e.hitTimer -= dt;
      const elfBoost = e.type === 'elf' ? 1.35 : 1.0;
      e.x += enemyDir * enemySpeed * elfBoost * chillFactor * dt;
      if (e.x < e.r + 14 || e.x > WIDTH - e.r - 14) {
        hitEdge = true;
      }

      // Snowmen gently toss snowballs downward (faster on higher waves)
      if (e.type === 'snowman') {
        e.shootTimer -= dt * chillFactor;
        if (e.shootTimer <= 0) {
          enemyShots.push({
            x: e.x,
            y: e.y + e.r,
            vx: 0,
            vy: Math.min(230, 148 + wave * 12),
            r: 7,
            kind: 'snowball',
          });
          e.shootTimer = Math.max(1.8, 4.0 - wave * 0.25) + Math.random() * 2.5;
        }
      }
    }
    if (hitEdge) {
      enemyDir *= -1;
      for (const e of enemies) {
        e.x = Math.max(e.r + 14, Math.min(WIDTH - e.r - 14, e.x));
        e.y += 20;
      }
    }

    // Enemy shots vs player
    for (let i = enemyShots.length - 1; i >= 0; i--) {
      const s = enemyShots[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.y > HEIGHT + 20) {
        enemyShots.splice(i, 1);
        continue;
      }
      const dx = s.x - player.x;
      const dy = s.y - player.y;
      if (dx * dx + dy * dy <= (s.r + 18) * (s.r + 18)) {
        enemyShots.splice(i, 1);
        damagePlayerOrShield(player.x, player.y);
        if (!running) return;
      }
    }

    // Player bullets vs enemies & boss
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      let removeBullet = false;

      if (boss) {
        const dx = b.x - boss.x;
        const dy = b.y - boss.y;
        const hitR = boss.r + b.r;
        if (dx * dx + dy * dy <= hitR * hitR && !b.hitIds.has('boss')) {
          b.hitIds.add('boss');
          if (!(boss.type === 'krampus' && krampusEntranceTimer > 0)) {
            runMetrics.shotsHit += 1;
            damageBoss(b.damage);
            spawnCartoonPop(b.x, b.y, '#ffffff');
            if (b.novaLv > 0) applyNovaSplash(b.x, b.y, b.novaLv);
          }
          if (b.pierce > 0) b.pierce -= 1;
          else removeBullet = true;
        }
      }

      if (!removeBullet) {
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.hp <= 0 || b.hitIds.has(e)) continue;
          const dx = b.x - e.x;
          const dy = b.y - e.y;
          const hitR = e.r + b.r + 3;
          if (dx * dx + dy * dy <= hitR * hitR) {
            b.hitIds.add(e);
            runMetrics.shotsHit += 1;
            e.hp -= b.damage;
            e.hitTimer = 0.12;
            if (b.novaLv > 0) applyNovaSplash(b.x, b.y, b.novaLv);
            if (e.hp > 0) {
              spawnCartoonPop(e.x, e.y, '#ffffff');
              playSfx('enemyHit');
            }
            if (b.pierce > 0) {
              b.pierce -= 1;
            } else {
              removeBullet = true;
              break;
            }
          }
        }
      }

      if (removeBullet) bullets.splice(i, 1);
    }

    sweepDefeatedEnemies();

    // Enemies reaching the tree line
    const treeDefenseY = HEIGHT - 102;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.y + e.r >= treeDefenseY) {
        enemies.splice(i, 1);
        damagePlayerOrShield(e.x, treeDefenseY);
        if (!running) return;
      }
    }

    // Move & collect power-ups
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.speed * dt;
      p.sway += dt * 3;
      const drawX = p.x + Math.sin(p.sway) * 8;
      const dx = drawX - player.x;
      const dy = p.y - player.y;

      if (dx * dx + dy * dy <= (p.r + 28) * (p.r + 28)) {
        powerups.splice(i, 1);
        if (p.type === 'ultimate') {
          openUltimatePicker();
          return;
        }
        runMetrics.powerupsCollected += 1;
        if (p.type === 'gingerbread') {
          player.hasShield = true;
          spawnCartoonPop(player.x, player.y - 34, '#ffe1a8', 'SHIELD!');
          playSfx('powerup');
        } else if (p.type === 'gumdrop') {
          player.tripleTime += 8;
          spawnCartoonPop(player.x, player.y - 34, '#ff80ab', 'TRIPLE SHOT!');
          playSfx('powerup');
        } else if (p.type === 'candycane') {
          player.rapidTime += 8;
          spawnCartoonPop(player.x, player.y - 34, '#ff595e', 'FAST FIRE!');
          playSfx('powerup');
        } else if (p.type === 'cocoa') {
          hearts = Math.min(3, hearts + 1);
          updateHud();
          spawnCartoonPop(player.x, player.y - 34, '#ff9aa2', '+1 HEART!');
          playSfx('heart');
        } else if (p.type === 'jinglebell') {
          player.doubleScoreTime += 10;
          spawnCartoonPop(player.x, player.y - 34, '#ffd85e', '2× SCORE!');
          playSfx('powerup');
        }
        continue;
      }

      if (p.y > HEIGHT + 30) powerups.splice(i, 1);
    }

    // Cartoon pops
    for (let i = pops.length - 1; i >= 0; i--) {
      const pop = pops[i];
      pop.x += pop.vx * dt;
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) pops.splice(i, 1);
    }

    // Wave clear!
    if (!boss && enemies.length === 0 && !victoryActive) {
      wave += 1;
      addScore(50);
      if (wave === FINAL_BOSS_WAVE) {
        spawnWave(wave);
      } else {
        spawnCartoonPop(WIDTH / 2, HEIGHT / 2 - 40, '#ffd86b', `WAVE ${wave}! +50`);
        playSfx('waveClear');
        spawnWave(wave);
      }
    }
  }

  function drawStar(cx, cy, outerR, innerR, fill, stroke) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawTreeBase() {
    ctx.fillStyle = '#e7f4f2';
    ctx.beginPath();
    ctx.ellipse(WIDTH / 2, HEIGHT + 8, WIDTH * 0.65, 58, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    [90, 240, 390].forEach((tx, idx) => {
      const s = idx === 1 ? 1.15 : 0.88;
      ctx.fillStyle = '#6f4324';
      ctx.fillRect(tx - 6 * s, HEIGHT - 28 * s, 12 * s, 20 * s);
      ctx.fillStyle = '#1f7a47';
      ctx.beginPath();
      ctx.moveTo(tx, HEIGHT - 76 * s);
      ctx.lineTo(tx - 32 * s, HEIGHT - 26 * s);
      ctx.lineTo(tx + 32 * s, HEIGHT - 26 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#11492b';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawStar(tx, HEIGHT - 76 * s, 7 * s, 3 * s, '#ffd85e', '#b98723');
    });

    if (player.hasShield) {
      ctx.save();
      ctx.strokeStyle = '#ffe18c';
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(16, HEIGHT - 100);
      ctx.quadraticCurveTo(WIDTH / 2, HEIGHT - 128, WIDTH - 16, HEIGHT - 100);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y + Math.sin(e.wobble) * 3);
    if (e.type === 'snowman') {
      ctx.fillStyle = e.hitTimer > 0 ? '#fff0d6' : '#f1f8fc';
      ctx.strokeStyle = '#89b4c9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 9, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -10, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d63031';
      ctx.fillRect(-10, -1, 20, 5);
      ctx.fillStyle = '#2d3436';
      ctx.fillRect(-13, -21, 26, 4);
      ctx.fillRect(-8, -31, 16, 10);
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(-4, -11, 2, 0, Math.PI * 2);
      ctx.arc(4, -11, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e67e22';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(9, -5);
      ctx.lineTo(0, -4);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'elf') {
      // Mischievous elf drone with pointy hat
      ctx.fillStyle = e.hitTimer > 0 ? '#ffeaa7' : '#2ecc71';
      ctx.strokeStyle = '#145a32';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 4, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.moveTo(-12, -4);
      ctx.lineTo(0, -24);
      ctx.lineTo(12, -4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd85e';
      ctx.beginPath();
      ctx.arc(0, -24, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(-4.5, 2, 2.2, 0, Math.PI * 2);
      ctx.arc(4.5, 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'ice') {
      // Frost brute ice block (cracks as damaged)
      ctx.fillStyle = e.hitTimer > 0 ? '#ffffff' : '#74c0fc';
      ctx.strokeStyle = '#1c7ed6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-18, -17, 36, 34, 8);
      ctx.fill();
      ctx.stroke();
      if (e.hp < e.maxHp) {
        ctx.strokeStyle = '#e7f5ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-8, -12);
        ctx.lineTo(2, 0);
        ctx.lineTo(-4, 12);
        ctx.stroke();
      }
      ctx.fillStyle = '#0b3c61';
      ctx.beginPath();
      ctx.arc(-6, -2, 2.6, 0, Math.PI * 2);
      ctx.arc(6, -2, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-7, 6, 14, 3);
    } else {
      // Coal lump
      ctx.fillStyle = e.hitTimer > 0 ? '#777777' : '#2f3542';
      ctx.strokeStyle = '#11151b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-16, -4);
      ctx.lineTo(-10, -16);
      ctx.lineTo(6, -18);
      ctx.lineTo(18, -8);
      ctx.lineTo(16, 10);
      ctx.lineTo(4, 17);
      ctx.lineTo(-14, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath();
      ctx.arc(-6, -2, 3, 0, Math.PI * 2);
      ctx.arc(6, -2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(-5, -1, 1.5, 0, Math.PI * 2);
      ctx.arc(5, -1, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBoss() {
    if (!boss) return;
    ctx.save();
    ctx.translate(boss.x, boss.y + Math.sin(boss.wobble) * 5);

    if (boss.type === 'krampus') {
      const nowSec = performance.now() / 1000;
      const phaseGlow =
        boss.phase === 3 ? 'rgba(255, 64, 64, 0.48)' : boss.phase === 2 ? 'rgba(255, 146, 43, 0.36)' : 'rgba(190, 20, 40, 0.25)';

      // Pulsing storm aura behind Krampus
      ctx.save();
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(nowSec * (boss.phase * 3));
      const aura = ctx.createRadialGradient(0, 0, 26, 0, 0, boss.r + 36);
      aura.addColorStop(0, phaseGlow);
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, boss.r + 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Curved Ram Horns (left & right)
      ctx.strokeStyle = '#e8d8b0';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(side * 26, -34);
        ctx.quadraticCurveTo(side * 66, -78, side * 78, -32);
        ctx.quadraticCurveTo(side * 82, -12, side * 66, -18);
        ctx.stroke();
        // Horn ridges
        ctx.strokeStyle = '#8b7355';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(side * 42, -52);
        ctx.lineTo(side * 47, -44);
        ctx.moveTo(side * 58, -56);
        ctx.lineTo(side * 60, -47);
        ctx.stroke();
        ctx.strokeStyle = '#e8d8b0';
        ctx.lineWidth = 11;
      });

      // Shaggy dark crimson/charcoal body
      ctx.fillStyle = boss.hitTimer > 0 ? '#a85555' : boss.phase === 3 ? '#3a0d16' : '#26141a';
      ctx.strokeStyle = boss.phase === 3 ? '#ff6b6b' : '#7a1c2a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      const spikes = 16;
      for (let i = 0; i < spikes; i++) {
        const ang = (i / spikes) * Math.PI * 2;
        const rad = i % 2 === 0 ? boss.r : boss.r - 9;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tattered Santa-Krampus crimson coat collar
      ctx.fillStyle = '#a4161a';
      ctx.strokeStyle = '#f8f9fa';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 26, 46, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
      ctx.fill();

      // Brass jingling chain across chest
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(-40, 20);
      ctx.quadraticCurveTo(0, 46, 40, 20);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.arc(0, 34, 7, 0, Math.PI * 2);
      ctx.fill();

      // Glowing fierce eyes tracking the player
      const lookX = Math.max(-4, Math.min(4, (player.x - boss.x) * 0.025));
      ctx.fillStyle = boss.phase === 3 ? '#ff3b30' : '#ffcf33';
      ctx.beginPath();
      ctx.ellipse(-20, -10, 12, 8.5, 0.25, 0, Math.PI * 2);
      ctx.ellipse(20, -10, 12, 8.5, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#140808';
      ctx.beginPath();
      ctx.arc(-19 + lookX, -9, 4.2, 0, Math.PI * 2);
      ctx.arc(21 + lookX, -9, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Fierce grin, fangs & curling Krampus tongue
      ctx.fillStyle = '#120608';
      ctx.beginPath();
      ctx.arc(0, 12, 22, 0, Math.PI);
      ctx.fill();
      // White fangs
      ctx.fillStyle = '#fff9db';
      [-13, -4, 5, 13].forEach((fx) => {
        ctx.beginPath();
        ctx.moveTo(fx - 3.5, 12);
        ctx.lineTo(fx, 21);
        ctx.lineTo(fx + 3.5, 12);
        ctx.closePath();
        ctx.fill();
      });
      // Curling tongue
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, 22);
      ctx.quadraticCurveTo(14 + Math.sin(nowSec * 8) * 3, 38, 0, 42);
      ctx.stroke();
    } else if (boss.type === 'kingcoal') {
      ctx.fillStyle = boss.hitTimer > 0 ? '#888' : '#232830';
      ctx.strokeStyle = '#0d1117';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, boss.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Golden crown
      ctx.fillStyle = '#ffd85e';
      ctx.strokeStyle = '#b98723';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-30, -34);
      ctx.lineTo(-34, -64);
      ctx.lineTo(-12, -48);
      ctx.lineTo(0, -70);
      ctx.lineTo(12, -48);
      ctx.lineTo(34, -64);
      ctx.lineTo(30, -34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Big fiery eyes
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath();
      ctx.arc(-16, -4, 9, 0, Math.PI * 2);
      ctx.arc(16, -4, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(-14, -2, 4, 0, Math.PI * 2);
      ctx.arc(14, -2, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Abominable Snow Boss
      ctx.fillStyle = boss.hitTimer > 0 ? '#fff3d6' : '#e8f6ff';
      ctx.strokeStyle = '#74c0fc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 4, boss.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Giant scarf
      ctx.fillStyle = '#d63031';
      ctx.fillRect(-44, 18, 88, 12);
      // Giant top hat
      ctx.fillStyle = '#1e272e';
      ctx.fillRect(-40, -40, 80, 10);
      ctx.fillRect(-26, -72, 52, 34);
      // Grumpy eyes & carrot nose
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(-15, -10, 6, 0, Math.PI * 2);
      ctx.arc(15, -10, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e67e22';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(26, 4);
      ctx.lineTo(0, 9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Boss HP Bar at top
    const isKrampus = boss.type === 'krampus';
    const barW = isKrampus ? 344 : 280;
    const barH = isKrampus ? 18 : 14;
    const bx = (WIDTH - barW) / 2;
    const by = 16;
    ctx.fillStyle = isKrampus ? 'rgba(28, 6, 10, 0.85)' : 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(bx - 4, by - 4, barW + 8, barH + 8, 10);
    ctx.fill();
    if (isKrampus) {
      ctx.strokeStyle = boss.phase === 3 ? '#ff6b6b' : '#ffd43b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const pct = Math.max(0, boss.hp / boss.maxHp);
    if (isKrampus) {
      const hpGrad = ctx.createLinearGradient(bx, by, bx + barW, by);
      hpGrad.addColorStop(0, '#ff3b30');
      hpGrad.addColorStop(0.55, '#ff922b');
      hpGrad.addColorStop(1, '#ffd43b');
      ctx.fillStyle = hpGrad;
    } else {
      ctx.fillStyle = boss.type === 'kingcoal' ? '#ff9f43' : '#74c0fc';
    }
    ctx.beginPath();
    ctx.roundRect(bx, by, barW * pct, barH, 7);
    ctx.fill();

    // Phase notches for Krampus (33% and 66%)
    if (isKrampus) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 2;
      [0.33, 0.66].forEach((mark) => {
        const mx = bx + barW * mark;
        ctx.beginPath();
        ctx.moveTo(mx, by + 1);
        ctx.lineTo(mx, by + barH - 1);
        ctx.stroke();
      });
    }

    ctx.font = `bold ${isKrampus ? 13 : 13}px Fredoka, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    const label = isKrampus
      ? `👹 KRAMPUS • PHASE ${boss.phase} (${Math.max(0, boss.hp)}/${boss.maxHp})`
      : `${boss.name} (${Math.max(0, boss.hp)}/${boss.maxHp})`;
    ctx.fillText(label, WIDTH / 2, by + (isKrampus ? 13.5 : 11.5));
  }

  function drawPowerup(p) {
    const drawX = p.x + Math.sin(p.sway) * 8;
    ctx.save();
    ctx.translate(drawX, p.y);

    if (p.type === 'ultimate') {
      // Shiny pulsing Golden Ultimate Gift Box!
      ctx.fillStyle = 'rgba(255, 224, 102, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#fff9db';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-16, -15, 32, 30, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e03131';
      ctx.fillRect(-4, -15, 8, 30);
      ctx.fillRect(-16, -4, 32, 8);
      drawStar(0, -18, 9, 4, '#ffffff', '#fab005');
    } else {
      ctx.fillStyle = 'rgba(255, 244, 184, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fill();

      if (p.type === 'gingerbread') {
        ctx.fillStyle = '#c07434';
        ctx.strokeStyle = '#fff5dc';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -8, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(-9, -1, 18, 16, 6);
        ctx.fill();
        ctx.stroke();
      } else if (p.type === 'gumdrop') {
        ctx.fillStyle = '#ff6b9d';
        ctx.strokeStyle = '#fff0f5';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -1, 12, Math.PI, 0);
        ctx.lineTo(13, 10);
        ctx.quadraticCurveTo(0, 14, -13, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.type === 'cocoa') {
        ctx.fillStyle = '#ff6b6b';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-10, -8, 20, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5c3c24';
        ctx.fillRect(-7, -5, 14, 5);
      } else if (p.type === 'jinglebell') {
        ctx.fillStyle = '#ffd85e';
        ctx.strokeStyle = '#b98723';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5c3c00';
        ctx.beginPath();
        ctx.arc(0, 4, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(4, 13);
        ctx.lineTo(4, -5);
        ctx.arc(-3, -5, 7, 0, Math.PI, true);
        ctx.stroke();
        ctx.strokeStyle = '#e53935';
        ctx.lineWidth = 4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(4, 13);
        ctx.lineTo(4, -5);
        ctx.arc(-3, -5, 7, 0, Math.PI, true);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
  }

  function drawPlayerTree(x, y, nowSec) {
    ctx.save();
    ctx.translate(x, y);

    // Subtle ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 26, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = '#7c4d25';
    ctx.strokeStyle = '#4a2c11';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-6, 12, 12, 14, 2);
    ctx.fill();
    ctx.stroke();

    // Bottom pine tier
    ctx.fillStyle = '#1b6d41';
    ctx.strokeStyle = '#0e4226';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(-27, 15);
    ctx.lineTo(27, 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Middle pine tier
    ctx.fillStyle = '#228751';
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(-21, 1);
    ctx.lineTo(21, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top pine tier
    ctx.fillStyle = '#2da463';
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(-14, -12);
    ctx.lineTo(14, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny twinkling ornaments on the tree
    const lights = [
      { ox: -10, oy: 9, c: '#ff6b6b' },
      { ox: 8, oy: 8, c: '#ffd43b' },
      { ox: -7, oy: -4, c: '#74c0fc' },
      { ox: 6, oy: -6, c: '#ff80ab' },
      { ox: 0, oy: 3, c: '#fff3bf' },
    ];
    lights.forEach((l, i) => {
      const pulse = REDUCED_MOTION ? 1 : 0.72 + 0.28 * Math.sin(nowSec * 5 + i * 1.4);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = l.c;
      ctx.beginPath();
      ctx.arc(l.ox, l.oy, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // Warm halo around the topper star
    const starY = -36;
    ctx.save();
    ctx.globalAlpha = REDUCED_MOTION ? 0.3 : 0.28 + 0.14 * Math.sin(nowSec * 4);
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(0, starY, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Star on top of the tree
    drawStar(0, starY, 13, 6, '#ffd85e', '#b98723');

    // Cute friendly eyes on the star topper
    ctx.fillStyle = '#5c3c00';
    ctx.beginPath();
    ctx.arc(-3.2, starY - 0.5, 1.4, 0, Math.PI * 2);
    ctx.arc(3.2, starY - 0.5, 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (screenShake > 0.2) {
      ctx.translate(
        (Math.random() - 0.5) * screenShake * 1.6,
        (Math.random() - 0.5) * screenShake * 1.6
      );
    }

    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, '#071924');
    grad.addColorStop(0.65, '#113542');
    grad.addColorStop(1, '#1b4a3c');
    ctx.fillStyle = grad;
    ctx.fillRect(-12, -12, WIDTH + 24, HEIGHT + 24);

    // Stormy crimson-indigo sky tint during Wave 25 Krampus battle
    if (krampusAtmosphere > 0.01) {
      const storm = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      storm.addColorStop(0, `rgba(28, 6, 18, ${(0.88 * krampusAtmosphere).toFixed(2)})`);
      storm.addColorStop(0.55, `rgba(92, 18, 30, ${(0.62 * krampusAtmosphere).toFixed(2)})`);
      storm.addColorStop(1, `rgba(24, 14, 28, ${(0.55 * krampusAtmosphere).toFixed(2)})`);
      ctx.fillStyle = storm;
      ctx.fillRect(-12, -12, WIDTH + 24, HEIGHT + 24);
    }

    // Golden victory dawn wash after Krampus falls
    if (victoryFadeTimer > 0) {
      ctx.fillStyle = `rgba(255, 224, 120, ${(victoryFadeTimer / 1.6) * 0.28})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    const nowSec = performance.now() / 1000;
    for (let i = 0; i < skyStars.length; i++) {
      const st = skyStars[i];
      const a = REDUCED_MOTION ? 0.5 : 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(nowSec * 2.1 + st.phase));
      ctx.fillStyle = `rgba(255, 248, 210, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (freezeVisualTimer > 0) {
      ctx.fillStyle = 'rgba(116, 192, 252, 0.14)';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    ctx.fillStyle = krampusAtmosphere > 0.4 ? 'rgba(255, 190, 170, 0.6)' : 'rgba(255, 255, 255, 0.58)';
    for (const s of snowDots) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (lightningFlash > 0.02) {
      ctx.fillStyle = `rgba(255, 232, 225, ${(lightningFlash * 0.55).toFixed(2)})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    if (hitFlashTimer > 0) {
      ctx.fillStyle = `rgba(255, 130, 110, ${hitFlashTimer * 0.5})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    drawTreeBase();

    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4 * alpha + 1.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const e of enemies) drawEnemy(e);
    drawBoss();

    for (const s of enemyShots) {
      if (s.kind === 'krampuschain') {
        ctx.fillStyle = '#ffd43b';
        ctx.strokeStyle = '#7a1c2a';
      } else if (s.kind === 'ember') {
        ctx.fillStyle = '#ff9f43';
        ctx.strokeStyle = '#c0392b';
      } else {
        ctx.fillStyle = '#e3f2fd';
        ctx.strokeStyle = '#4dabf7';
      }
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    for (const p of powerups) drawPowerup(p);

    for (const b of bullets) {
      if (b.kind === 'laser') {
        ctx.fillStyle = '#ff6b6b';
        ctx.fillRect(b.x - 4, b.y - 16, 8, 28);
        ctx.fillStyle = '#fff9db';
        ctx.fillRect(b.x - 2, b.y - 14, 4, 24);
      } else if (b.kind === 'homing') {
        ctx.fillStyle = '#ff80ab';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'nova') {
        drawStar(b.x, b.y, b.r + 4, b.r * 0.5, '#ffd166', '#e8590c');
      } else if (b.kind === 'drone') {
        drawStar(b.x, b.y, b.r + 1, b.r * 0.45, '#7bed9f', '#2ecc71');
      } else {
        drawStar(b.x, b.y, b.r + 2, b.r * 0.48, '#fff29c', '#f5a623');
      }
    }

    // Orbiting twin drones visual
    if (player.ultimates.drones) {
      drawStar(player.x - 34, player.y - 2, 11, 5, '#7bed9f', '#1e8449');
      drawStar(player.x + 34, player.y - 2, 11, 5, '#7bed9f', '#1e8449');
    }

    if (player.hasShield) {
      ctx.save();
      ctx.strokeStyle = '#ffe599';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y - 6, 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (muzzleFlashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = muzzleFlashTimer / 0.09;
      ctx.fillStyle = '#fff5bd';
      ctx.beginPath();
      ctx.arc(player.x, player.y - 42, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawPlayerTree(player.x, player.y, nowSec);

    // Active temporary buff badges
    ctx.font = 'bold 13px Fredoka, sans-serif';
    ctx.textAlign = 'left';
    let by = boss ? 52 : 24;
    if (player.tripleTime > 0) {
      ctx.fillStyle = '#ff9bb9';
      ctx.fillText(`🍬 Triple ${Math.ceil(player.tripleTime)}s`, 12, by);
      by += 18;
    }
    if (player.rapidTime > 0) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`🦯 Fast ${Math.ceil(player.rapidTime)}s`, 12, by);
      by += 18;
    }
    if (player.doubleScoreTime > 0) {
      ctx.fillStyle = '#ffe066';
      ctx.fillText(`🔔 2× Score ${Math.ceil(player.doubleScoreTime)}s`, 12, by);
      by += 18;
    }
    if (player.hasShield) {
      ctx.fillStyle = '#ffe5b4';
      ctx.fillText('🍪 Shield Ready', 12, by);
    }

    for (const pop of pops) {
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pop.text) {
        ctx.font = 'bold 17px Fredoka, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      } else {
        ctx.fillStyle = pop.color;
        ctx.beginPath();
        ctx.arc(pop.x, pop.y, pop.r * (0.6 + alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (waveBannerTimer > 0 && running) {
      ctx.save();
      ctx.font = 'bold 26px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff5bd';
      ctx.fillText(waveBannerText, WIDTH / 2, 185);
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    draw();
    rafId = requestAnimationFrame(loop);
  }

  function movePlayerToPointer(clientX) {
    const rect = canvas.getBoundingClientRect();
    const normX = (clientX - rect.left) / rect.width;
    player.x = Math.max(28, Math.min(WIDTH - 28, normX * WIDTH));
  }

  function bindTouchButton(btn, keyName) {
    const start = (e) => {
      e.preventDefault();
      keys[keyName] = true;
      btn.classList.add('is-pressed');
    };
    const end = (e) => {
      e.preventDefault();
      keys[keyName] = false;
      btn.classList.remove('is-pressed');
    };
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointerleave', end);
    btn.addEventListener('pointercancel', end);
  }

  function init() {
    cacheElements();
    initSnow();

    els.startBtn.addEventListener('click', startGame);
    if (els.victoryPlayAgainBtn) {
      els.victoryPlayAgainBtn.addEventListener('click', startGame);
    }
    if (els.goInitials) {
      els.goInitials.addEventListener('input', () => sanitizeInitialsInput(els.goInitials));
    }
    if (els.vicInitials) {
      els.vicInitials.addEventListener('input', () => sanitizeInitialsInput(els.vicInitials));
    }
    if (els.goLbForm) {
      els.goLbForm.addEventListener('submit', (e) =>
        handleLeaderboardSubmit(e, els.goInitials, els.goLbSubmit, els.goLbStatus)
      );
    }
    if (els.vicLbForm) {
      els.vicLbForm.addEventListener('submit', (e) =>
        handleLeaderboardSubmit(e, els.vicInitials, els.vicLbSubmit, els.vicLbStatus)
      );
    }
    if (els.lbRefreshBtn) {
      els.lbRefreshBtn.addEventListener('click', refreshLeaderboard);
    }

    els.soundBtn.addEventListener('click', () => {
      soundOn = !soundOn;
      els.soundBtn.setAttribute('aria-pressed', String(soundOn));
      els.soundBtn.textContent = soundOn ? '🔊 Sound On' : '🔇 Sound Off';
      if (window.TREE_MUSIC) {
        const musicMuted = window.TREE_MUSIC.isMuted();
        if (soundOn && musicMuted) window.TREE_MUSIC.toggleMute();
        else if (!soundOn && !musicMuted) window.TREE_MUSIC.toggleMute();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (document.getElementById('view-game').hidden) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (choosingUltimate) {
        if (e.key === '1') pickUltimate(0);
        else if (e.key === '2') pickUltimate(1);
        else if (e.key === '3') pickUltimate(2);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keys.left = true;
        e.preventDefault();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keys.right = true;
        e.preventDefault();
      } else if (e.key === ' ' && !running) {
        startGame();
        e.preventDefault();
      }
    });
    document.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (!running || choosingUltimate) return;
      pointerActive = true;
      movePlayerToPointer(e.clientX);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!running || !pointerActive || choosingUltimate) return;
      movePlayerToPointer(e.clientX);
    });
    const stopPointer = () => {
      pointerActive = false;
    };
    window.addEventListener('pointerup', stopPointer);
    window.addEventListener('pointercancel', stopPointer);

    bindTouchButton(els.touchLeft, 'left');
    bindTouchButton(els.touchRight, 'right');

    draw();
  }

  function onEnter() {
    draw();
    refreshLeaderboard();
    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  function onLeave() {
    running = false;
    choosingUltimate = false;
    victoryActive = false;
    keys.left = false;
    keys.right = false;
    pointerActive = false;
    if (els.ultModal) els.ultModal.hidden = true;
    if (els.victoryOverlay) els.victoryOverlay.hidden = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    els.overlayTitle.textContent = 'Ready to Defend the Tree?';
    els.overlayMsg.textContent =
      'Slide left & right (or use Arrow keys). Auto-fire pops coal, snowmen, elves, ice brutes & giant bosses! Catch golden gifts to choose 1 of 3 ultimates.';
    els.startBtn.textContent = 'Start Game';
    resetLbForms();
    els.overlay.hidden = false;
  }

  window.TREE_GAME = { init, onEnter, onLeave };
})();
