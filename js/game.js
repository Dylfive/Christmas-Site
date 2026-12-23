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
  let score = 0;
  let wave = 1;
  let hearts = 3;
  let soundOn = true;
  let audioCtx = null;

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

  function playPop(freq = 520, endFreq = 860, dur = 0.09, vol = 0.065) {
    // Throttle SFX so rapid-fire + drones + splashes never overload Web Audio
    const nowMs = performance.now();
    if (nowMs - lastSfxTime < MAX_SFX_GAP_MS) return;
    lastSfxTime = nowMs;

    const ac = ensureAudio();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ac.currentTime);
      osc.frequency.exponentialRampToValueAtTime(endFreq, ac.currentTime + dur);
      gain.setValueAtTime(vol, ac.currentTime);
      gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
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

  function spawnBoss(waveNum) {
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
    playPop(220, 440, 0.3, 0.08);
  }

  function spawnWave(waveNum) {
    ultimateOfferedThisWave = false;
    enemyShots = [];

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
    wave = 1;
    hearts = 3;
    bullets = [];
    enemyShots = [];
    powerups = [];
    pops = [];
    shockwaves = [];
    boss = null;
    choosingUltimate = false;
    freezeVisualTimer = 0;
    hitFlashTimer = 0;
    screenShake = 0;
    muzzleFlashTimer = 0;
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
    spawnWave(wave);
    updateHud();
  }

  function startGame() {
    ensureAudio();
    resetGame();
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
    if (els.ultModal) els.ultModal.hidden = true;
    els.overlayTitle.textContent = 'Great Job Protecting the Tree!';
    els.overlayMsg.textContent = `You reached Wave ${wave} with ${score} points! Want another cozy run?`;
    els.startBtn.textContent = 'Play Again';
    els.overlay.hidden = false;
    playPop(440, 660, 0.18, 0.08);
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
    playPop(523, 1046, 0.24, 0.09);
  }

  function pickUltimate(idx) {
    const chosen = currentUltimateChoices[idx];
    if (!chosen) return;
    player.ultimates[chosen.id] = Math.min(3, (player.ultimates[chosen.id] || 0) + 1);
    choosingUltimate = false;
    els.ultModal.hidden = true;
    updateHud();
    spawnCartoonPop(player.x, player.y - 24, chosen.color, `${chosen.name.toUpperCase()}!`);
    playPop(660, 1200, 0.2, 0.085);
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
      spawnShockwave(hitX, hitY, 90, '#ffe18c', 0.45);
      addShake(4);
      spawnCartoonPop(hitX, hitY, '#ffe18c', 'SHIELD SAVED!');
      playPop(700, 320, 0.16, 0.07);
      return;
    }
    hearts = Math.max(0, hearts - 1);
    hitFlashTimer = REDUCED_MOTION ? 0 : 0.36;
    addShake(7);
    spawnShockwave(hitX, hitY, 72, '#ff8787', 0.38);
    spawnCartoonPop(hitX, hitY, '#ffb4a2', 'OOPS!');
    playPop(240, 140, 0.18, 0.075);
    updateHud();
    if (hearts <= 0) {
      endGame();
    }
  }

  function pushBullet(b) {
    if (bullets.length >= MAX_BULLETS) return;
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
      pushBullet(baseBullet(0, -22, 0));
      pushBullet(baseBullet(-12, -16, -98));
      pushBullet(baseBullet(12, -16, 98));
      if (sleighLv >= 3) {
        pushBullet(baseBullet(-18, -10, -180));
        pushBullet(baseBullet(18, -10, 180));
      }
    } else if (sleighLv >= 1) {
      pushBullet(baseBullet(-9, -20, -24));
      pushBullet(baseBullet(9, -20, 24));
    } else {
      pushBullet(baseBullet(0, -22, 0));
    }

    playPop(laserLv > 0 ? 780 : 620, laserLv > 0 ? 460 : 920, 0.055, 0.032);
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

  function sweepDefeatedEnemies() {
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].hp <= 0) {
        killEnemyAt(i);
      }
    }
  }

  function damageBoss(amount) {
    if (!boss) return;
    boss.hp -= amount;
    boss.hitTimer = 0.1;
    addShake(2);
    if (boss.hp <= 0) {
      const bx = boss.x;
      const by = boss.y;
      const name = boss.name;
      boss = null;
      addScore(200);
      addShake(9);
      spawnShockwave(bx, by, 170, '#ffd86b', 0.65);
      spawnShockwave(bx, by, 115, '#ff80ab', 0.52);
      spawnCartoonPop(bx, by, '#ffd86b', `${name} POPPED! +200`);
      spawnCartoonPop(bx - 38, by - 22, '#ff80ab');
      spawnCartoonPop(bx + 38, by + 20, '#7bed9f');
      spawnCartoonPop(bx, by + 28, '#74c0fc');
      playPop(300, 1080, 0.35, 0.1);
      maybeDropPowerup(bx, by, true);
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
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 28);

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const p = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = 8 + (sw.maxR - 8) * p;
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }

    if (!running || choosingUltimate) return;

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

    // Auto-fire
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

    // Snowglobe freeze pulse ultimate
    const chillFactor = freezeVisualTimer > 0 ? 0.45 : 1.0;
    if (player.ultimates.freeze) {
      player.freezeTimer -= dt;
      if (player.freezeTimer <= 0) {
        freezeVisualTimer = 2.6 + player.ultimates.freeze * 0.8;
        player.freezeTimer = Math.max(5.5, 8.5 - player.ultimates.freeze * 0.9);
        spawnShockwave(player.x, player.y, 440, '#74c0fc', 0.75);
        spawnCartoonPop(WIDTH / 2, HEIGHT / 2 - 20, '#74c0fc', 'SNOWGLOBE CHILL!');
        playPop(820, 440, 0.22, 0.06);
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
      boss.wobble += dt * 3;
      if (boss.hitTimer > 0) boss.hitTimer -= dt;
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
        playPop(260, 180, 0.1, 0.04);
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
          damageBoss(b.damage);
          spawnCartoonPop(b.x, b.y, '#ffffff');
          if (b.novaLv > 0) applyNovaSplash(b.x, b.y, b.novaLv);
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
            e.hp -= b.damage;
            e.hitTimer = 0.12;
            if (b.novaLv > 0) applyNovaSplash(b.x, b.y, b.novaLv);
            if (e.hp > 0) {
              spawnCartoonPop(e.x, e.y, '#ffffff');
              playPop(340, 500, 0.06, 0.035);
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
        if (p.type === 'gingerbread') {
          player.hasShield = true;
          spawnCartoonPop(player.x, player.y - 12, '#ffe1a8', 'SHIELD!');
        } else if (p.type === 'gumdrop') {
          player.tripleTime += 8;
          spawnCartoonPop(player.x, player.y - 12, '#ff80ab', 'TRIPLE SHOT!');
        } else if (p.type === 'candycane') {
          player.rapidTime += 8;
          spawnCartoonPop(player.x, player.y - 12, '#ff595e', 'FAST FIRE!');
        } else if (p.type === 'cocoa') {
          hearts = Math.min(3, hearts + 1);
          updateHud();
          spawnCartoonPop(player.x, player.y - 12, '#ff9aa2', '+1 HEART!');
        } else if (p.type === 'jinglebell') {
          player.doubleScoreTime += 10;
          spawnCartoonPop(player.x, player.y - 12, '#ffd85e', '2× SCORE!');
        }
        playPop(540, 1080, 0.14, 0.08);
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
    if (!boss && enemies.length === 0) {
      wave += 1;
      addScore(50);
      spawnCartoonPop(WIDTH / 2, HEIGHT / 2 - 40, '#ffd86b', `WAVE ${wave}! +50`);
      playPop(523, 1046, 0.2, 0.075);
      spawnWave(wave);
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

    if (boss.type === 'kingcoal') {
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
    const barW = 280;
    const barH = 14;
    const bx = (WIDTH - barW) / 2;
    const by = 18;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(bx - 3, by - 3, barW + 6, barH + 6, 9);
    ctx.fill();

    const pct = Math.max(0, boss.hp / boss.maxHp);
    ctx.fillStyle = boss.type === 'kingcoal' ? '#ff9f43' : '#74c0fc';
    ctx.beginPath();
    ctx.roundRect(bx, by, barW * pct, barH, 7);
    ctx.fill();

    ctx.font = 'bold 13px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${boss.name} (${Math.max(0, boss.hp)}/${boss.maxHp})`, WIDTH / 2, by + 11.5);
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

    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    for (const s of snowDots) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillStyle = s.kind === 'ember' ? '#ff9f43' : '#e3f2fd';
      ctx.strokeStyle = s.kind === 'ember' ? '#c0392b' : '#4dabf7';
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
      ctx.arc(player.x, player.y, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (muzzleFlashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = muzzleFlashTimer / 0.09;
      ctx.fillStyle = '#fff5bd';
      ctx.beginPath();
      ctx.arc(player.x, player.y - 22, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawStar(player.x, player.y, 22, 10, '#ffd85e', '#b98723');
    ctx.fillStyle = '#5c3c00';
    ctx.beginPath();
    ctx.arc(player.x - 5, player.y - 1, 2.2, 0, Math.PI * 2);
    ctx.arc(player.x + 5, player.y - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();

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
    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  function onLeave() {
    running = false;
    choosingUltimate = false;
    keys.left = false;
    keys.right = false;
    pointerActive = false;
    if (els.ultModal) els.ultModal.hidden = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    els.overlayTitle.textContent = 'Ready to Defend the Tree?';
    els.overlayMsg.textContent =
      'Slide left & right (or use Arrow keys). Auto-fire pops coal, snowmen, elves, ice brutes & giant bosses! Catch golden gifts to choose 1 of 3 ultimates.';
    els.startBtn.textContent = 'Start Game';
    els.overlay.hidden = false;
  }

  window.TREE_GAME = { init, onEnter, onLeave };
})();
