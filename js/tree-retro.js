/* =====================================================================
 * Retro Pixel & ASCII Art Christmas Tree Renderer
 * - 4 distinct handcrafted pixel/ASCII stages: tiny (Charlie Brown), small, medium, large
 * - Deterministic stratified tier blue-noise (Mitchell's Best-Candidate) placement
 *   for both ornaments and fairy lights — no circular/spiral artifacts
 * - Circular pixel-art radial bloom for star & light bulbs with adjustable Glow %
 * - Interactive 8-bit pixel-framed photo ornaments (tap to enlarge/download)
 * ===================================================================== */
(function () {
  const cfg = window.TREE_CONFIG;
  const shapes = window.TREE_SHAPES;

  const GRID_W = 160;
  const GRID_H = 176;
  const REDUCED_MOTION =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const MULTI_PALETTE = [
    { hex: '#ff4d5a', rgb: [255, 77, 90] },
    { hex: '#ffd447', rgb: [255, 212, 71] },
    { hex: '#4cd964', rgb: [76, 217, 100] },
    { hex: '#45b7ff', rgb: [69, 183, 255] },
    { hex: '#ff7eb6', rgb: [255, 126, 182] },
    { hex: '#a29bfe', rgb: [162, 155, 254] },
  ];
  const BAUBLE_PALETTE = ['#d63031', '#f2b705', '#2e86de', '#e67e22', '#9b59b6', '#27ae60'];

  let container = null;
  let canvas = null;
  let ctx = null;
  let ornamentsLayer = null;
  let headerLeftEl = null;
  let headerRightEl = null;

  let currentStage = 'tiny';
  let currentLightsMode = 'warm';
  let bulbGlowPct = 200;
  let currentOrnaments = [];
  let currentRealCount = 0;
  let onOrnamentSelect = null;

  let rafId = null;
  let startTime = 0;
  let initialized = false;
  let active = false;
  let clipIdCounter = 0;

  /* Deterministic Mulberry32 PRNG */
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Exact pixel-tier definitions shared by drawing AND blue-noise placement
  const STAGE_TIERS = {
    small: [
      { topY: 54, h: 20, halfW: 18, visTop: 61, visBot: 71 },
      { topY: 72, h: 24, halfW: 26, visTop: 75, visBot: 91 },
      { topY: 92, h: 28, halfW: 34, visTop: 95, visBot: 115 },
    ],
    medium: [
      { topY: 34, h: 17, halfW: 15, visTop: 40, visBot: 48 },
      { topY: 48, h: 19, halfW: 23, visTop: 51, visBot: 64 },
      { topY: 64, h: 22, halfW: 31, visTop: 67, visBot: 82 },
      { topY: 82, h: 24, halfW: 38, visTop: 85, visBot: 100 },
      { topY: 100, h: 26, halfW: 45, visTop: 103, visBot: 121 },
    ],
    large: [
      { topY: 23, h: 17, halfW: 15, visTop: 29, visBot: 37 },
      { topY: 37, h: 18, halfW: 24, visTop: 40, visBot: 51 },
      { topY: 51, h: 20, halfW: 33, visTop: 54, visBot: 67 },
      { topY: 67, h: 23, halfW: 41, visTop: 70, visBot: 84 },
      { topY: 84, h: 25, halfW: 49, visTop: 87, visBot: 102 },
      { topY: 102, h: 26, halfW: 56, visTop: 105, visBot: 123 },
    ],
  };

  /* Sample an area-uniform point inside a pixel tree tier's visible green interior */
  function sampleTierPoint(tier, rng, insetX) {
    const cx = 80;
    const maxHw = Math.max(1, ((tier.visBot - tier.topY) / (tier.h - 1)) * tier.halfW - insetX);
    for (let tries = 0; tries < 24; tries++) {
      const y = tier.visTop + rng() * (tier.visBot - tier.visTop);
      const hw = ((y - tier.topY) / (tier.h - 1)) * tier.halfW - insetX;
      if (hw <= 0.5) continue;
      // Accept proportional to local width for true uniform 2D area density
      if (rng() <= hw / maxHw) {
        const x = cx + (rng() * 2 - 1) * hw;
        return { x, y };
      }
    }
    const midY = (tier.visTop + tier.visBot) * 0.5;
    const hw = Math.max(1, ((midY - tier.topY) / (tier.h - 1)) * tier.halfW - insetX);
    return { x: cx + (rng() * 2 - 1) * hw, y: midY };
  }

  /* Generate evenly spaced blue-noise positions (Mitchell's Best-Candidate) across tiers */
  function generateTierBlueNoise(stageId, totalCount, insetX, seed, avoidPts, avoidWeight) {
    const tiers = STAGE_TIERS[stageId];
    if (!tiers || tiers.length === 0) return [];
    const rng = createRng(seed);

    // Allocate counts proportionally to usable tier area
    const areas = tiers.map((t) => {
      const wTop = Math.max(1, ((t.visTop - t.topY) / (t.h - 1)) * t.halfW - insetX);
      const wBot = Math.max(1, ((t.visBot - t.topY) / (t.h - 1)) * t.halfW - insetX);
      return (wTop + wBot) * (t.visBot - t.visTop);
    });
    const totalArea = areas.reduce((a, b) => a + b, 0);

    const tierCounts = areas.map((a) => Math.floor((a / totalArea) * totalCount));
    let remainder = totalCount - tierCounts.reduce((a, b) => a + b, 0);
    // Distribute remainder to larger tiers first (bottom-up)
    for (let i = tiers.length - 1; i >= 0 && remainder > 0; i--) {
      tierCounts[i]++;
      remainder--;
    }
    // Ensure top tier gets at least 1 slot so peak isn't empty
    if (tierCounts[0] === 0 && totalCount >= tiers.length) {
      tierCounts[0] = 1;
      tierCounts[tiers.length - 1]--;
    }

    const placed = [];
    const extraAvoid = avoidPts || [];
    const candidatesPerPoint = 64;

    tiers.forEach((tier, tIdx) => {
      const countForTier = tierCounts[tIdx];
      for (let k = 0; k < countForTier; k++) {
        let best = null;
        let bestScore = -1;
        for (let c = 0; c < candidatesPerPoint; c++) {
          const pt = sampleTierPoint(tier, rng, insetX);
          let minDist = Infinity;
          for (let j = 0; j < placed.length; j++) {
            const d = Math.hypot(pt.x - placed[j].x, pt.y - placed[j].y);
            if (d < minDist) minDist = d;
          }
          for (let j = 0; j < extraAvoid.length; j++) {
            const d = Math.hypot(pt.x - extraAvoid[j].x, pt.y - extraAvoid[j].y) * (avoidWeight || 1.0);
            if (d < minDist) minDist = d;
          }
          if (minDist === Infinity) minDist = 999;
          if (minDist > bestScore) {
            bestScore = minDist;
            best = pt;
          }
        }
        if (best) placed.push(best);
      }
    });

    return placed;
  }

  /* Order placed points using greedy Farthest-Point Spread so partial counts (e.g. 14/30)
   * distribute harmoniously across the whole tree instead of filling top-to-bottom. */
  function orderByFarthestSpread(points) {
    if (points.length <= 1) return points.slice();
    const remaining = points.slice();
    // Start near the heart/upper-center of the tree
    let startIdx = 0;
    let bestCenterDist = Infinity;
    const avgY = remaining.reduce((s, p) => s + p.y, 0) / remaining.length;
    remaining.forEach((p, idx) => {
      const d = Math.hypot(p.x - 80, p.y - (avgY - 6));
      if (d < bestCenterDist) {
        bestCenterDist = d;
        startIdx = idx;
      }
    });

    const ordered = [remaining.splice(startIdx, 1)[0]];
    while (remaining.length > 0) {
      let bestIdx = 0;
      let bestDist = -1;
      for (let i = 0; i < remaining.length; i++) {
        let minDist = Infinity;
        for (let j = 0; j < ordered.length; j++) {
          const d = Math.hypot(remaining[i].x - ordered[j].x, remaining[i].y - ordered[j].y);
          if (d < minDist) minDist = d;
        }
        if (minDist > bestDist) {
          bestDist = minDist;
          bestIdx = i;
        }
      }
      ordered.push(remaining.splice(bestIdx, 1)[0]);
    }
    return ordered;
  }

  function toPctSlots(points) {
    return points.map((p) => ({
      x: Math.round((p.x / GRID_W) * 1000) / 10,
      y: Math.round((p.y / GRID_H) * 1000) / 10,
      px: p.x,
      py: p.y,
    }));
  }

  // Stage-specific ornament slot layouts
  // Tiny: hung directly underneath each sparse twig tip
  const TINY_POINTS = [
    { x: 99, y: 95 },  // iconic drooping right branch
    { x: 61, y: 84 },  // left mid twig
    { x: 90, y: 67 },  // upper right twig
    { x: 65, y: 109 }, // lower left twig
    { x: 94, y: 115 }, // lower right twig
  ];
  const TINY_SLOTS = toPctSlots(TINY_POINTS);
  const SMALL_SLOTS = toPctSlots(
    orderByFarthestSpread(generateTierBlueNoise('small', 12, 6, 4201))
  );
  const MEDIUM_SLOTS = toPctSlots(
    orderByFarthestSpread(generateTierBlueNoise('medium', 30, 5.5, 8402))
  );
  const LARGE_SLOTS = toPctSlots(
    orderByFarthestSpread(generateTierBlueNoise('large', 50, 5.0, 12503))
  );

  // Stage-specific fairy light bulb coordinates (blue-noise, avoiding ornament anchors)
  const STAGE_LIGHT_BULBS = {
    tiny: [
      { x: 84, y: 49 },
      { x: 91, y: 60 },
      { x: 60, y: 76 },
      { x: 96, y: 86 },
      { x: 63, y: 102 },
      { x: 95, y: 108 },
    ],
    small: generateTierBlueNoise('small', 18, 3.5, 3107, SMALL_SLOTS.map((s) => ({ x: s.px, y: s.py })), 1.1),
    medium: generateTierBlueNoise('medium', 36, 3.5, 6209, MEDIUM_SLOTS.map((s) => ({ x: s.px, y: s.py })), 1.1),
    large: generateTierBlueNoise('large', 54, 3.2, 9311, LARGE_SLOTS.map((s) => ({ x: s.px, y: s.py })), 1.1),
  };

  // Deterministic sky stars (avoiding moon corner & upper tree center)
  const SKY_STARS = [];
  (function initSkyStars() {
    const rng = createRng(7719);
    for (let i = 0; i < 36; i++) {
      const sx = 6 + rng() * (GRID_W - 14);
      const sy = 6 + rng() * 124;
      // Keep clear of the crescent moon area in top-left
      if (sx < 36 && sy < 36) continue;
      SKY_STARS.push({
        x: Math.round(sx),
        y: Math.round(sy),
        glyph: i % 5 === 0 ? '+' : i % 3 === 0 ? '*' : '.',
        phase: rng() * Math.PI * 2,
        speed: 1.2 + rng() * 1.4,
      });
    }
  })();

  const SNOW_FLAKES = [];
  const SNOW_COUNT = REDUCED_MOTION ? 14 : 34;
  (function initSnow() {
    const rng = createRng(9901);
    for (let i = 0; i < SNOW_COUNT; i++) {
      SNOW_FLAKES.push({
        x: rng() * GRID_W,
        y: rng() * (GRID_H - 22),
        speed: 5.5 + rng() * 7.5,
        swayPhase: rng() * Math.PI * 2,
        ascii: i % 4 === 0,
      });
    }
  })();

  function getSlotsForStage(stageId) {
    if (stageId === 'tiny') return TINY_SLOTS;
    if (stageId === 'small') return SMALL_SLOTS;
    if (stageId === 'medium') return MEDIUM_SLOTS;
    return LARGE_SLOTS;
  }

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawAsciiChar(ch, x, y, color, sizePx) {
    ctx.fillStyle = color;
    ctx.font = `bold ${sizePx || 8}px "Courier New", monospace`;
    ctx.textBaseline = 'top';
    ctx.fillText(ch, Math.round(x), Math.round(y));
  }

  /* True circular pixel-art radial bloom (never produces a square box!) */
  function drawCircularPixelGlow(cx, cy, radius, rgb, maxAlpha) {
    if (radius <= 0.6 || maxAlpha <= 0.01) return;
    const rCeil = Math.ceil(radius);
    const rx = Math.round(cx);
    const ry = Math.round(cy);
    for (let dy = -rCeil; dy <= rCeil; dy++) {
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist > radius) continue;
        const falloff = Math.pow(1 - dist / radius, 1.85);
        const alpha = maxAlpha * falloff;
        if (alpha < 0.025) continue;
        ctx.fillStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
        ctx.fillRect(rx + dx, ry + dy, 1, 1);
      }
    }
  }

  /* Draw a crisp pixel-art crescent moon in the upper-left sky */
  function drawPixelMoon(cx, cy) {
    // Subtle circular moonlight aura
    drawCircularPixelGlow(cx - 1, cy + 1, 10.5, [255, 240, 175], 0.14);

    const outerR = 6.2;
    const cutCx = cx + 2.5;
    const cutCy = cy - 2.3;
    const cutR = 5.0;

    for (let dy = -7; dy <= 7; dy++) {
      for (let dx = -7; dx <= 7; dx++) {
        const pxX = cx + dx;
        const pxY = cy + dy;
        const dOuter = Math.hypot(dx, dy);
        if (dOuter > outerR) continue;
        const dCut = Math.hypot(pxX - cutCx, pxY - cutCy);
        if (dCut < cutR) continue;

        let col = '#ffe994';
        if (dCut < cutR + 0.9 || dOuter > outerR - 0.9) {
          col = '#fff7cf'; // crisp bright crescent edge
        } else if (dx + dy > 1.5) {
          col = '#ebd070'; // subtle warm shadow on lower curve
        }
        px(pxX, pxY, 1, 1, col);
      }
    }
  }

  /* Draw organic stepped snow ground with gentle drifts */
  function drawSnowGround() {
    px(0, 148, GRID_W, 28, '#cde4eb');
    px(0, 147, GRID_W, 2, '#eef9fb');
    // Gentle rolling pixel snowdrift crests instead of a rectangular block
    for (let x = 0; x < GRID_W; x++) {
      const wave = Math.round(Math.sin(x * 0.055) * 1.5 + Math.cos(x * 0.12) * 1.0);
      px(x, 146 + wave, 1, 3, '#e4f4f7');
      if (x % 9 === 0) {
        px(x, 154 + (x % 5), 2, 1, '#b6d3dc');
      }
    }
    px(0, 162, GRID_W, 14, '#c1dce5');
  }

  /* Draw a crisp stepped pixel triangle tier with snow frosting */
  function drawPixelTier(cx, topY, height, halfW, palette, withSnow) {
    for (let row = 0; row < height; row++) {
      const t = row / Math.max(1, height - 1);
      const hw = Math.max(1, Math.round(t * halfW));
      const y = topY + row;
      px(cx - hw, y, hw * 2 + 1, 1, palette.dark);
      if (hw > 1) {
        px(cx - hw + 1, y, (hw - 1) * 2 + 1, 1, palette.mid);
      }
      if (hw > 3 && row % 2 === 0) {
        px(cx - hw + 2, y, Math.max(1, Math.floor(hw * 0.65)), 1, palette.light);
      }
      if (withSnow && row >= height - 2 && hw > 3) {
        for (let sx = cx - hw + 1; sx <= cx + hw - 1; sx += 3) {
          px(sx, y, 2, 1, row === height - 1 ? '#e8f7f5' : '#bfe3de');
        }
      }
    }
  }

  /* Draw an 8-bit pixel wrapped gift box */
  function drawPixelGift(x, y, w, h, boxCol, ribCol) {
    px(x, y, w, h, '#102226');
    px(x + 1, y + 1, w - 2, h - 2, boxCol);
    const rx = x + Math.floor(w / 2) - 1;
    const ry = y + Math.floor(h / 2) - 1;
    px(rx, y + 1, 2, h - 2, ribCol);
    px(x + 1, ry, w - 2, 2, ribCol);
    px(rx - 2, y - 2, 2, 2, ribCol);
    px(rx + 2, y - 2, 2, 2, ribCol);
    px(rx, y - 1, 2, 1, ribCol);
  }

  /* Draw pixel star topper with smooth circular pixel radial glow */
  function drawPixelStar(cx, cy, size, timeSec) {
    const pulse = currentLightsMode === 'off' || REDUCED_MOTION ? 1 : 0.78 + 0.22 * Math.sin(timeSec * 3.0);
    const glowScale = bulbGlowPct / 100;
    if (currentLightsMode !== 'off' && glowScale > 0) {
      const r = Math.min(13, (size + 2.5) * (0.75 + 0.35 * glowScale) * pulse);
      const a = Math.min(0.55, 0.28 * Math.max(0.5, glowScale) * pulse);
      drawCircularPixelGlow(cx, cy, r, [255, 224, 118], a);
    }

    const gold = '#ffd84d';
    const bright = '#fff7c2';
    const rim = '#c98a18';

    px(cx - size, cy, size * 2 + 1, 1, rim);
    px(cx, cy - size, 1, size * 2 + 1, rim);
    px(cx - size + 1, cy, (size - 1) * 2 + 1, 1, gold);
    px(cx, cy - size + 1, 1, (size - 1) * 2 + 1, gold);

    const d = Math.max(2, Math.floor(size * 0.6));
    for (let i = -d; i <= d; i++) {
      px(cx + i, cy + i, 1, 1, gold);
      px(cx + i, cy - i, 1, 1, gold);
    }
    px(cx - 1, cy - 1, 3, 3, bright);

    if (currentLightsMode !== 'off' && (REDUCED_MOTION || Math.sin(timeSec * 4) > 0)) {
      drawAsciiChar('*', cx - size - 6, cy - 4, '#fff2a6', 7);
      drawAsciiChar('*', cx + size + 2, cy - 4, '#fff2a6', 7);
    }
  }

  /* Draw twinkling pixel light bulbs with adjustable radial pixel bloom */
  function drawPixelLights(points, timeSec) {
    const glowFactor = bulbGlowPct / 100;

    points.forEach((pt, idx) => {
      const bx = Math.round(pt.x);
      const by = Math.round(pt.y);

      if (currentLightsMode === 'off') {
        px(bx, by, 2, 2, '#3d524c');
        return;
      }

      const blink = REDUCED_MOTION ? 0.92 : 0.45 + 0.55 * Math.sin(timeSec * 2.8 + idx * 1.37);
      const multiEntry = MULTI_PALETTE[idx % MULTI_PALETTE.length];
      const rgb = currentLightsMode === 'multi' ? multiEntry.rgb : [255, 214, 102];
      const hex =
        currentLightsMode === 'multi'
          ? multiEntry.hex
          : blink > 0.65
            ? '#fff7c4'
            : '#ffd154';

      if (glowFactor > 0.01) {
        const radius = (1.6 + glowFactor * 2.35) * (0.72 + 0.35 * blink);
        const maxAlpha = Math.min(0.75, glowFactor * 0.38 * (0.65 + 0.45 * blink));
        drawCircularPixelGlow(bx + 0.5, by + 0.5, radius, rgb, maxAlpha);
      }

      px(bx, by, 2, 2, hex);
      if (blink > 0.7) {
        px(bx, by, 1, 1, '#ffffff');
      }
    });
  }

  /* Draw pixel garland dots along a sagging curve */
  function drawPixelGarland(x1, y1, x2, y2, sag) {
    const steps = Math.max(8, Math.round((x2 - x1) / 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const gx = x1 + (x2 - x1) * t;
      const gy = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sag;
      px(gx, gy, 2, 2, i % 2 === 0 ? '#f6cf57' : '#d69e24');
    }
  }

  /* Draw stage-specific Pixel + ASCII tree scene */
  function renderFrame(nowMs) {
    if (!initialized || !ctx) return;
    const t = (nowMs - startTime) / 1000;

    // 1. Retro night sky backdrop
    px(0, 0, GRID_W, GRID_H, '#07141d');
    px(0, 48, GRID_W, 56, '#091a24');
    px(0, 104, GRID_W, 72, '#0c222d');

    // Crisp crescent moon
    drawPixelMoon(20, 20);

    // Twinkling ASCII sky stars
    SKY_STARS.forEach((st) => {
      const pulse = REDUCED_MOTION ? 0.8 : 0.35 + 0.65 * Math.sin(t * st.speed + st.phase);
      ctx.globalAlpha = pulse;
      drawAsciiChar(st.glyph, st.x, st.y, st.glyph === '+' ? '#ffe799' : '#9ed4e6', 7);
    });
    ctx.globalAlpha = 1;

    // Organic snow horizon
    drawSnowGround();

    // 2. Stage-specific tree
    const pinePalette = { dark: '#10492b', mid: '#1d7343', light: '#31a35d' };

    if (currentStage === 'tiny') {
      // === STAGE 1: CHARLIE BROWN SAPLING ===
      // Soft shadow under blanket & gift
      px(48, 146, 52, 2, '#b8d4de');

      // Crooked slender pixel stem leaning gently right at top
      const stemSegs = [
        [79, 124, 3, 22],
        [78, 104, 3, 20],
        [79, 86, 3, 18],
        [80, 68, 3, 18],
        [82, 54, 2, 15],
        [84, 44, 2, 11],
      ];
      stemSegs.forEach(([sx, sy, sw, sh]) => {
        px(sx, sy, sw, sh, '#6e4021');
        px(sx, sy, 1, sh, '#8a5530');
      });

      // Sparse asymmetric pixel twigs
      px(81, 84, 14, 2, '#6e4021');
      px(94, 86, 8, 2, '#6e4021');
      px(100, 88, 4, 2, '#6e4021');
      px(62, 78, 17, 2, '#6e4021');
      px(56, 76, 7, 2, '#6e4021');
      px(83, 60, 10, 2, '#6e4021');
      px(60, 102, 19, 2, '#6e4021');
      px(81, 108, 18, 2, '#6e4021');

      // Tiny pine needle clusters & ASCII needle accents on twig tips
      const needleClusters = [
        [98, 84], [54, 74], [91, 58], [58, 100], [97, 106], [84, 45],
      ];
      needleClusters.forEach(([nx, ny]) => {
        px(nx - 2, ny - 2, 6, 4, '#1b6d3f');
        px(nx - 1, ny - 3, 4, 2, '#2d9e59');
        drawAsciiChar('^', nx - 2, ny - 5, '#5ad185', 7);
      });

      // A couple fallen pine needles on the snow
      px(94, 146, 5, 1, '#268049');
      px(62, 148, 4, 1, '#1b6d3f');
      drawAsciiChar(',', 88, 142, '#268049', 7);

      // Linus sky-blue blanket wrapped around base
      px(70, 134, 20, 11, '#3b7dc4');
      px(73, 130, 14, 5, '#4b93d6');
      px(66, 142, 28, 4, '#5ba4e6');
      px(68, 145, 24, 1, '#265c96');

      // Tiny humble gift box
      drawPixelGift(48, 136, 13, 11, '#c0392b', '#ffd85e');

      drawPixelLights(STAGE_LIGHT_BULBS.tiny, t);
      drawPixelStar(85, 36, 4, t);
    } else if (currentStage === 'small') {
      // === STAGE 2: COZY YOUNG SPRUCE (6-12) ===
      px(40, 147, 82, 2, '#b6d2dc');
      px(74, 120, 12, 20, '#6e4021');
      px(76, 120, 3, 20, '#8b5630');
      px(66, 137, 28, 10, '#8f1d24');
      px(64, 136, 32, 2, '#f2c14e');

      STAGE_TIERS.small.forEach((tier) => {
        drawPixelTier(80, tier.topY, tier.h, tier.halfW, pinePalette, true);
      });

      drawAsciiChar('^', 77, 66, '#5cd688', 7);
      drawAsciiChar('/', 68, 86, '#5cd688', 7);
      drawAsciiChar('\\', 87, 86, '#5cd688', 7);
      drawAsciiChar('~', 77, 108, '#8be0aa', 7);

      drawPixelGarland(66, 70, 94, 69, 4);
      drawPixelGarland(56, 92, 104, 90, 5);
      drawPixelGarland(50, 114, 110, 112, 6);

      drawPixelGift(42, 134, 18, 14, '#b8292f', '#ffd85e');
      drawPixelGift(100, 132, 20, 16, '#1e6f99', '#ff7675');

      drawPixelLights(STAGE_LIGHT_BULBS.small, t);
      drawPixelStar(80, 46, 5, t);
    } else if (currentStage === 'medium') {
      // === STAGE 3: CLASSIC FAMILY PINE (13-30) ===
      px(30, 147, 102, 2, '#b6d2dc');
      px(72, 124, 16, 23, '#6e4021');
      px(75, 124, 4, 23, '#8b5630');
      px(52, 144, 56, 4, '#8f1d24');
      px(52, 147, 56, 1, '#f2c14e');

      STAGE_TIERS.medium.forEach((tier) => {
        drawPixelTier(80, tier.topY, tier.h, tier.halfW, pinePalette, true);
      });

      [['^', 78, 44], ['/', 66, 62], ['\\', 89, 62], ['^', 78, 82], ['~', 60, 102], ['~', 95, 102]].forEach(
        ([ch, ax, ay]) => drawAsciiChar(ch, ax, ay, '#65df92', 7)
      );

      drawPixelGarland(68, 47, 92, 46, 3);
      drawPixelGarland(60, 64, 100, 63, 4);
      drawPixelGarland(52, 83, 108, 81, 5);
      drawPixelGarland(44, 103, 116, 101, 6);
      drawPixelGarland(38, 122, 122, 120, 6);

      drawPixelGift(32, 134, 18, 14, '#b8292f', '#ffd85e');
      drawPixelGift(52, 137, 14, 11, '#d99b1e', '#c0392b');
      drawPixelGift(94, 135, 17, 13, '#1e6f99', '#ff7675');
      drawPixelGift(114, 132, 18, 16, '#7d3c98', '#f7dc6f');

      drawPixelLights(STAGE_LIGHT_BULBS.medium, t);
      drawPixelStar(80, 26, 6, t);
    } else {
      // === STAGE 4: GRAND EVERGREEN (31-50) ===
      px(16, 147, 128, 2, '#b6d2dc');
      px(70, 126, 20, 22, '#6e4021');
      px(74, 126, 5, 22, '#8b5630');
      px(40, 145, 80, 4, '#8f1d24');
      px(40, 148, 80, 1, '#f2c14e');

      STAGE_TIERS.large.forEach((tier) => {
        drawPixelTier(80, tier.topY, tier.h, tier.halfW, pinePalette, true);
      });

      [
        ['^', 78, 33], ['/', 65, 50], ['\\', 90, 50], ['*', 78, 67],
        ['/', 53, 86], ['\\', 102, 86], ['~', 44, 110], ['~', 110, 110],
      ].forEach(([ch, ax, ay]) => drawAsciiChar(ch, ax, ay, '#6de89a', 7));

      drawPixelGarland(68, 37, 92, 36, 3);
      drawPixelGarland(60, 52, 100, 51, 4);
      drawPixelGarland(50, 69, 110, 67, 5);
      drawPixelGarland(41, 87, 119, 85, 5);
      drawPixelGarland(34, 105, 126, 103, 6);
      drawPixelGarland(27, 124, 133, 122, 6);

      drawPixelGift(18, 134, 18, 14, '#b8292f', '#ffd85e');
      drawPixelGift(38, 137, 15, 11, '#1d7850', '#f5b7b1');
      drawPixelGift(56, 139, 13, 10, '#d99b1e', '#c0392b');
      drawPixelGift(91, 138, 15, 11, '#7d3c98', '#f7dc6f');
      drawPixelGift(108, 134, 18, 15, '#1e6f99', '#ff7675');
      drawPixelGift(128, 136, 15, 12, '#c0392b', '#ffffff');

      drawPixelLights(STAGE_LIGHT_BULBS.large, t);
      drawPixelStar(80, 15, 7, t);
    }

    // 3. Falling pixel / ASCII snow
    SNOW_FLAKES.forEach((f) => {
      const fy = REDUCED_MOTION ? f.y : (f.y + t * f.speed) % (GRID_H - 22);
      const fx = f.x + (REDUCED_MOTION ? 0 : Math.sin(t * 1.4 + f.swayPhase) * 2.5);
      if (f.ascii) {
        drawAsciiChar('*', fx, fy, 'rgba(235, 249, 255, 0.72)', 6);
      } else {
        px(fx, fy, 1, 1, '#ffffff');
      }
    });

    if (active) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  /* Build an 8-bit pixel-art SVG ornament frame with the user's photo inside */
  function buildPixelOrnamentSvg(shape, imageUrl, altText) {
    const safeShape = cfg.ALLOWED_SHAPES.includes(shape) ? shape : 'sphere';
    const clipId = `px-clip-${++clipIdCounter}`;
    const safeUrl = String(imageUrl || '').replace(/"/g, '&quot;');
    const safeAlt = String(altText || 'Pixel ornament').replace(/"/g, '&quot;');

    if (safeShape === 'frame') {
      return `
        <svg viewBox="0 0 24 26" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="${safeAlt}">
          <defs><clipPath id="${clipId}"><rect x="4" y="6" width="16" height="16" /></clipPath></defs>
          <rect x="11" y="1" width="2" height="3" fill="#ffd85e" />
          <rect x="2" y="4" width="20" height="20" fill="#8a5a10" />
          <rect x="3" y="5" width="18" height="18" fill="#f2c14e" />
          <image href="${safeUrl}" x="4" y="6" width="16" height="16" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})" />
          <rect x="4" y="6" width="3" height="1" fill="#ffffff" opacity="0.55" />
          <rect x="4" y="7" width="1" height="2" fill="#ffffff" opacity="0.55" />
        </svg>
      `;
    }

    if (safeShape === 'tree') {
      return `
        <svg viewBox="0 0 24 26" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="${safeAlt}">
          <defs>
            <clipPath id="${clipId}">
              <polygon points="12,5 17,11 14,11 19,17 15,17 21,23 3,23 9,17 5,17 10,11 7,11" />
            </clipPath>
          </defs>
          <rect x="11" y="1" width="2" height="3" fill="#ffd85e" />
          <polygon points="12,4 19,12 16,12 21,18 17,18 22,24 2,24 7,18 3,18 8,12 5,12" fill="#1b7040" stroke="#f2c14e" stroke-width="1" />
          <image href="${safeUrl}" x="3" y="5" width="18" height="18" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})" />
        </svg>
      `;
    }

    if (safeShape === 'gingerbread') {
      return `
        <svg viewBox="0 0 24 26" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="${safeAlt}">
          <defs>
            <clipPath id="${clipId}">
              <rect x="6" y="7" width="12" height="12" rx="2" />
            </clipPath>
          </defs>
          <rect x="11" y="1" width="2" height="2" fill="#ffd85e" />
          <rect x="8" y="3" width="8" height="7" fill="#b86b2e" />
          <rect x="2" y="10" width="20" height="5" fill="#b86b2e" />
          <rect x="6" y="9" width="12" height="11" fill="#b86b2e" />
          <rect x="5" y="19" width="5" height="6" fill="#b86b2e" />
          <rect x="14" y="19" width="5" height="6" fill="#b86b2e" />
          <rect x="5" y="6" width="14" height="14" fill="#fff7e8" />
          <image href="${safeUrl}" x="6" y="7" width="12" height="12" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})" />
        </svg>
      `;
    }

    return `
      <svg viewBox="0 0 24 26" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="${safeAlt}">
        <defs>
          <clipPath id="${clipId}">
            <rect x="5" y="7" width="14" height="14" rx="4" />
          </clipPath>
        </defs>
        <rect x="11" y="1" width="2" height="2" fill="#ffd85e" />
        <rect x="9" y="3" width="6" height="2" fill="#f2c14e" />
        <rect x="7" y="5" width="10" height="18" fill="#ffd85e" />
        <rect x="5" y="7" width="14" height="14" fill="#ffd85e" />
        <rect x="3" y="9" width="18" height="10" fill="#ffd85e" />
        <rect x="6" y="6" width="12" height="16" fill="#16382d" />
        <rect x="4" y="8" width="16" height="12" fill="#16382d" />
        <image href="${safeUrl}" x="5" y="7" width="14" height="14" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})" />
        <rect x="6" y="8" width="3" height="1" fill="#ffffff" opacity="0.65" />
        <rect x="6" y="9" width="1" height="2" fill="#ffffff" opacity="0.65" />
      </svg>
    `;
  }

  function buildPixelDecorBaubleSvg(color) {
    return `
      <svg viewBox="0 0 16 18" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="7" y="1" width="2" height="2" fill="#ffd85e" />
        <rect x="6" y="3" width="4" height="2" fill="#f2c14e" />
        <rect x="5" y="5" width="6" height="10" fill="${color}" />
        <rect x="3" y="7" width="10" height="6" fill="${color}" />
        <rect x="5" y="7" width="2" height="2" fill="#ffffff" opacity="0.7" />
      </svg>
    `;
  }

  function updateHeader(realCount) {
    const stageObj = cfg.getStageById(currentStage);
    const stageIdx = cfg.TREE_STAGES.findIndex((s) => s.id === stageObj.id) + 1;
    if (headerLeftEl) {
      headerLeftEl.textContent = `> TREE_OS // STAGE ${stageIdx}/4: ${stageObj.name.toUpperCase()}`;
    }
    if (headerRightEl) {
      const capped = Math.min(cfg.MAX_ORNAMENTS, realCount);
      headerRightEl.textContent =
        realCount >= cfg.MAX_ORNAMENTS
          ? `[ ★ TREE FILLED: 50/50 ]`
          : `[ ${String(capped).padStart(2, '0')} / 50 ORNAMENTS ]`;
    }
  }

  function renderOrnamentsOverlay(ornamentList) {
    if (!ornamentsLayer) return;
    ornamentsLayer.innerHTML = '';

    const slots = getSlotsForStage(currentStage);
    const list = ornamentList || [];

    const btnWidthPct =
      currentStage === 'tiny'
        ? 10.6
        : currentStage === 'small'
          ? 9.4
          : currentStage === 'medium'
            ? 8.0
            : 6.8;

    if (list.length === 0) {
      if (currentStage === 'tiny') {
        const slot = slots[0];
        const decor = document.createElement('div');
        decor.className = 'retro-decor-bauble';
        decor.style.left = `${slot.x}%`;
        decor.style.top = `${slot.y}%`;
        decor.style.width = '7.8%';
        decor.innerHTML = buildPixelDecorBaubleSvg('#d63031');
        ornamentsLayer.appendChild(decor);
        return;
      }

      const demoCount = currentStage === 'small' ? 8 : currentStage === 'medium' ? 16 : 24;
      for (let i = 0; i < demoCount; i++) {
        const slot = slots[i % slots.length];
        const decor = document.createElement('div');
        decor.className = 'retro-decor-bauble';
        decor.style.left = `${slot.x}%`;
        decor.style.top = `${slot.y}%`;
        decor.style.width = `${Math.max(5.2, btnWidthPct * 0.78)}%`;
        decor.innerHTML = buildPixelDecorBaubleSvg(BAUBLE_PALETTE[i % BAUBLE_PALETTE.length]);
        ornamentsLayer.appendChild(decor);
      }
      return;
    }

    list.forEach((orn, idx) => {
      const slot = slots[idx % slots.length];
      if (orn.isDecor) {
        const decor = document.createElement('div');
        decor.className = 'retro-decor-bauble';
        decor.style.left = `${slot.x}%`;
        decor.style.top = `${slot.y}%`;
        decor.style.width = `${Math.max(5.2, btnWidthPct * 0.78)}%`;
        decor.innerHTML = buildPixelDecorBaubleSvg(BAUBLE_PALETTE[idx % BAUBLE_PALETTE.length]);
        ornamentsLayer.appendChild(decor);
        return;
      }

      const shapeName = shapes.SHAPE_LABELS[orn.shape] || 'Bauble';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'retro-ornament-btn';
      btn.style.left = `${slot.x}%`;
      btn.style.top = `${slot.y}%`;
      btn.style.width = `${btnWidthPct}%`;
      btn.style.aspectRatio = '24 / 26';
      btn.setAttribute('aria-label', `Open pixel ${shapeName} ornament #${idx + 1}`);
      btn.innerHTML = buildPixelOrnamentSvg(
        orn.shape,
        orn.publicUrl,
        `Pixel ${shapeName} family photo ornament`
      );
      btn.addEventListener('click', () => {
        if (onOrnamentSelect) onOrnamentSelect(orn, btn);
      });
      ornamentsLayer.appendChild(btn);
    });
  }

  function setOrnaments(ornamentList, stageId, realCount) {
    currentStage = stageId || currentStage;
    currentOrnaments = ornamentList || [];
    currentRealCount = typeof realCount === 'number' ? realCount : currentOrnaments.length;
    updateHeader(currentRealCount);
    renderOrnamentsOverlay(currentOrnaments);
    if (initialized && !active) {
      renderFrame(performance.now());
    }
  }

  function applyLightsMode(mode) {
    currentLightsMode = ['warm', 'multi', 'off'].includes(mode) ? mode : 'warm';
    if (initialized) {
      renderFrame(performance.now());
    }
  }

  function setBulbGlow(pct) {
    bulbGlowPct = Math.max(0, Math.min(200, Number(pct) || 0));
    if (initialized && !active) {
      renderFrame(performance.now());
    }
  }

  function setActive(isActive) {
    active = Boolean(isActive);
    if (!initialized) return;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (active) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function init(containerEl, selectCallback) {
    if (initialized) return true;
    if (!containerEl) return false;

    container = containerEl;
    onOrnamentSelect = selectCallback;

    container.innerHTML = `
      <div class="retro-header-bar">
        <span id="retro-header-left">&gt; TREE_OS // STAGE 1/4</span>
        <span id="retro-header-right">[ 00 / 50 ORNAMENTS ]</span>
      </div>
      <div class="retro-stage-frame">
        <canvas class="retro-canvas" width="${GRID_W}" height="${GRID_H}" aria-label="Pixel and ASCII art Christmas tree"></canvas>
        <div class="retro-ornaments-layer" aria-live="polite"></div>
      </div>
    `;

    headerLeftEl = container.querySelector('#retro-header-left');
    headerRightEl = container.querySelector('#retro-header-right');
    canvas = container.querySelector('.retro-canvas');
    ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ornamentsLayer = container.querySelector('.retro-ornaments-layer');

    startTime = performance.now();
    initialized = true;
    updateHeader(currentRealCount);
    renderFrame(startTime);
    return true;
  }

  window.TREE_RETRO = {
    init,
    setOrnaments,
    applyLightsMode,
    setBulbGlow,
    setActive,
    getSlotsForStage,
    getBulbsForStage: (stageId) => STAGE_LIGHT_BULBS[stageId] || [],
  };
})();
