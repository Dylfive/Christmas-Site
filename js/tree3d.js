/* =====================================================================
 * 3D Spinnable Christmas Tree (Three.js)
 * - Layered evergreen boughs built from tapered pine-branch clusters
 * - Real dynamic WebGL lighting: glowing fairy bulbs + real PointLights
 *   with warm white, multicolor, and off modes + ACES Filmic tone mapping
 * - 360-degree spinnable via touch/mouse drag (with momentum) or buttons
 * - Photo ornaments cover every side of the tree in a golden-angle spiral
 * - Four real 3D ornament geometries: sphere, frame, tree, gingerbread
 * - Raycast tap/click to open enlarged photo lightbox + Download
 * - Respects prefers-reduced-motion
 * ===================================================================== */
(function () {
  const cfg = window.TREE_CONFIG;
  const shapes = window.TREE_SHAPES;

  const REDUCED_MOTION =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let container = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let treeGroup = null;
  let ornamentsGroup = null;
  let lightsGroup = null;
  let starGroup = null;
  let snowPoints = null;
  let floorMesh = null;

  let rafId = null;
  let clock = null;
  let initialized = false;
  let contextLost = false;

  // Lighting refs
  let currentLightsMode = 'warm';
  let bulbEntries = []; // { bulbMesh, glowSprite, phase, speed, multiColor, groupIdx }
  let treePointLights = []; // real WebGL PointLights distributed on the boughs
  let starPointLight = null;
  let starGlowSprite = null;
  let hemiLight = null;
  let moonLight = null;
  let rimLight = null;

  // Interactive rotation state
  let targetRotY = 0;
  let currentRotY = 0;
  let rotVelocity = 0;
  let autoSpin = !REDUCED_MOTION;
  let isDragging = false;
  let dragStartX = 0;
  let dragLastX = 0;
  let dragLastY = 0;
  let dragDistance = 0;
  let activePointers = 0;
  const pointerMap = new Map();
  let lastPinchDist = null;
  let baseCamZ = 10.6;
  let targetZoom = 1.0;
  let currentZoom = 1.0;
  let targetCamZ = 10.6;
  let currentCamZ = 10.6;
  let targetCamY = 0.55;
  let currentCamY = 0.55;
  let targetLookY = 0.25;
  let currentLookY = 0.25;
  const MIN_ZOOM = 0.42;
  const MAX_ZOOM = 1.28;

  // Ornaments & raycasting
  let ornamentHitTargets = []; // meshes with userData.ornament
  let onOrnamentSelect = null;
  let raycaster = null;
  let pointerNDC = null;
  let hoveredMesh = null;
  let textureLoader = null;
  let lastOrnamentKey = '';

  // Procedural soft glow sprite texture
  let glowTexture = null;
  let pineNeedleTexture = null;

  const MULTI_COLORS = [
    0xff4757, // ruby red
    0xffc312, // golden amber
    0x2ed573, // emerald green
    0x1e90ff, // sapphire blue
    0xff6b81, // rosy pink
    0x7bed9f, // mint
  ];

  const DECOR_BAUBLE_COLORS = [
    0xd63031, 0xf2c14e, 0x2e86de, 0xe67e22, 0x9b59b6, 0x16a085, 0xc0392b,
  ];

  function createGlowTexture() {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.18, 'rgba(255, 248, 220, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 220, 140, 0.28)');
    g.addColorStop(0.75, 'rgba(255, 200, 100, 0.06)');
    g.addColorStop(1.0, 'rgba(255, 200, 100, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /* Procedural sparkling snow texture for the ground mound */
  function createSnowTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
    g.addColorStop(0, '#eef7fa');
    g.addColorStop(0.6, '#d9ebf0');
    g.addColorStop(1, '#b6d1db');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 180; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.8 + Math.random() * 1.8;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.28 + Math.random() * 0.55})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  /* Procedural pine needle canvas texture for subtle surface richness */
  function createPineTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#185035';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 8 + Math.random() * 14;
      const ang = Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      const shade = Math.random();
      if (shade > 0.84) {
        ctx.strokeStyle = 'rgba(220, 242, 238, 0.22)'; // light frost tip
      } else if (shade > 0.45) {
        ctx.strokeStyle = 'rgba(42, 128, 76, 0.55)';
      } else {
        ctx.strokeStyle = 'rgba(13, 46, 30, 0.65)';
      }
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.needsUpdate = true;
    return tex;
  }

  // Exact tier definitions shared between buildTreeGeometry() and getTreeSurfaceRadius(y)
  const TREE_TIERS = [
    { y: -1.55, r: 2.35, h: 2.0, segs: 20, matIdx: 0, branches: 13 },
    { y: -0.55, r: 2.02, h: 1.9, segs: 20, matIdx: 1, branches: 12 },
    { y: 0.42, r: 1.66, h: 1.75, segs: 18, matIdx: 0, branches: 11 },
    { y: 1.32, r: 1.28, h: 1.58, segs: 16, matIdx: 1, branches: 9 },
    { y: 2.15, r: 0.92, h: 1.38, segs: 14, matIdx: 0, branches: 8 },
    { y: 2.86, r: 0.58, h: 1.12, segs: 12, matIdx: 1, branches: 6 },
  ];

  /* Build layered 3D evergreen tree with natural drooping boughs */
  function buildTreeGeometry() {
    // Trunk
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 1.5, 16);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c361d,
      roughness: 0.92,
      metalness: 0.02,
    });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = -2.85;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    treeGroup.add(trunk);

    // Rich pine material
    const pineMatDark = new THREE.MeshStandardMaterial({
      color: 0x1a5c3b,
      map: pineNeedleTexture,
      roughness: 0.82,
      metalness: 0.04,
    });
    const pineMatMid = new THREE.MeshStandardMaterial({
      color: 0x247348,
      map: pineNeedleTexture,
      roughness: 0.8,
      metalness: 0.04,
    });
    const pineMatFrost = new THREE.MeshStandardMaterial({
      color: 0xdff0ee,
      roughness: 0.72,
      metalness: 0.02,
      transparent: true,
      opacity: 0.52,
    });
    const pineMats = [pineMatDark, pineMatMid];

    TREE_TIERS.forEach((tier, tIdx) => {
      const coneGeo = new THREE.ConeGeometry(tier.r * 0.92, tier.h, tier.segs, 1, false);
      const cone = new THREE.Mesh(coneGeo, pineMats[tier.matIdx]);
      cone.position.y = tier.y;
      cone.rotation.y = tIdx * 0.37;
      cone.castShadow = true;
      cone.receiveShadow = true;
      treeGroup.add(cone);

      // Individual drooping pine bough clusters ringing every tier for organic silhouette
      for (let b = 0; b < tier.branches; b++) {
        const angle = (b / tier.branches) * Math.PI * 2 + tIdx * 0.45;
        const reach = tier.r * (0.76 + (b % 2) * 0.08);
        const boughGeo = new THREE.ConeGeometry(tier.r * 0.28, tier.h * 0.62, 7);
        const bough = new THREE.Mesh(boughGeo, b % 2 === 0 ? pineMatMid : pineMatDark);

        bough.position.set(
          Math.cos(angle) * reach * 0.72,
          tier.y - tier.h * 0.26,
          Math.sin(angle) * reach * 0.72
        );
        // Tilt outward & droop gently
        bough.lookAt(
          Math.cos(angle) * (reach + 1.8),
          tier.y - tier.h * 0.62,
          Math.sin(angle) * (reach + 1.8)
        );
        bough.rotateX(Math.PI / 2);
        bough.castShadow = true;
        bough.receiveShadow = true;
        treeGroup.add(bough);

        // Light snow dusting on outer branch tips
        if ((b + tIdx) % 2 === 0) {
          const capGeo = new THREE.ConeGeometry(tier.r * 0.14, tier.h * 0.16, 6);
          const cap = new THREE.Mesh(capGeo, pineMatFrost);
          cap.position.set(
            Math.cos(angle) * reach * 0.88,
            tier.y - tier.h * 0.33,
            Math.sin(angle) * reach * 0.88
          );
          cap.rotation.set(0, -angle, 0);
          treeGroup.add(cap);
        }

        // Subtle second staggered upper bough tuft for a fuller, layered silhouette
        const upAng = angle + Math.PI / tier.branches;
        const upReach = tier.r * 0.56;
        const tuftGeo = new THREE.ConeGeometry(tier.r * 0.19, tier.h * 0.44, 6);
        const tuft = new THREE.Mesh(tuftGeo, b % 2 === 0 ? pineMatDark : pineMatMid);
        tuft.position.set(
          Math.cos(upAng) * upReach * 0.78,
          tier.y - tier.h * 0.02,
          Math.sin(upAng) * upReach * 0.78
        );
        tuft.lookAt(
          Math.cos(upAng) * (upReach + 1.4),
          tier.y - tier.h * 0.36,
          Math.sin(upAng) * (upReach + 1.4)
        );
        tuft.rotateX(Math.PI / 2);
        treeGroup.add(tuft);

        // Occasional crimson holly berry accent nestled on the pine tips
        if ((b + tIdx) % 3 === 0) {
          const berryMat = new THREE.MeshStandardMaterial({
            color: 0xd63031,
            roughness: 0.25,
            metalness: 0.35,
          });
          const berry = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 7), berryMat);
          berry.position.set(
            Math.cos(angle + 0.08) * reach * 0.89,
            tier.y - tier.h * 0.36,
            Math.sin(angle + 0.08) * reach * 0.89
          );
          treeGroup.add(berry);
        }
      }
    });

    // Golden spiral tinsel garland hugging tightly onto the pine boughs
    const garlandPts = [];
    const turns = 4.6;
    const steps = 180;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = -2.28 + t * 5.25;
      const radius = getTreeSurfaceRadius(y) + 0.03;
      const ang = t * Math.PI * 2 * turns;
      // Gentle swag dip between boughs
      const swagDip = Math.abs(Math.sin(ang * 2.5)) * -0.045;
      garlandPts.push(new THREE.Vector3(Math.cos(ang) * radius, y + swagDip, Math.sin(ang) * radius));
    }
    const garlandCurve = new THREE.CatmullRomCurve3(garlandPts);
    const garlandGeo = new THREE.TubeGeometry(garlandCurve, 220, 0.036, 7, false);
    const garlandMat = new THREE.MeshStandardMaterial({
      color: 0xf4c855,
      emissive: 0x5c3e08,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.88,
    });
    const garland = new THREE.Mesh(garlandGeo, garlandMat);
    treeGroup.add(garland);

    // Snowy ground mound with soft frosted sparkle texture
    const snowGeo = new THREE.CylinderGeometry(3.2, 4.6, 0.55, 48);
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xe6f2f5,
      map: createSnowTexture(),
      roughness: 0.68,
      metalness: 0.08,
    });
    floorMesh = new THREE.Mesh(snowGeo, snowMat);
    floorMesh.position.y = -3.65;
    floorMesh.receiveShadow = true;
    treeGroup.add(floorMesh);

    // Rich crimson tree skirt with golden braided trim ring
    const skirtGeo = new THREE.RingGeometry(0.5, 2.15, 44);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x8f1d24,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.rotation.x = -Math.PI / 2;
    skirt.position.y = -3.36;
    skirt.receiveShadow = true;
    treeGroup.add(skirt);

    const skirtTrim = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.045, 8, 56),
      new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.3, metalness: 0.82 })
    );
    skirtTrim.rotation.x = Math.PI / 2;
    skirtTrim.position.y = -3.355;
    treeGroup.add(skirtTrim);

    // Wrapped gifts sitting around all sides of the tree base
    const giftSpecs = [
      { x: -1.45, z: 1.05, w: 0.72, h: 0.56, d: 0.68, col: 0xb8292f, rib: 0xffd85e, ry: 0.35 },
      { x: 1.38, z: 0.96, w: 0.78, h: 0.62, d: 0.72, col: 0x1e6f99, rib: 0xff7675, ry: -0.4 },
      { x: -0.25, z: 1.65, w: 0.56, h: 0.44, d: 0.52, col: 0xd99b1e, rib: 0xc0392b, ry: 0.2 },
      { x: 0.75, z: -1.45, w: 0.8, h: 0.58, d: 0.7, col: 0x7d3c98, rib: 0xf7dc6f, ry: 0.8 },
      { x: -1.25, z: -1.25, w: 0.68, h: 0.64, d: 0.62, col: 0x1d7850, rib: 0xf5b7b1, ry: -0.6 },
      { x: 1.85, z: -0.35, w: 0.54, h: 0.48, d: 0.54, col: 0xc0392b, rib: 0xfdfefe, ry: 0.15 },
    ];
    giftSpecs.forEach((g) => {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(g.w, g.h, g.d),
        new THREE.MeshStandardMaterial({ color: g.col, roughness: 0.48, metalness: 0.12 })
      );
      box.castShadow = true;
      box.receiveShadow = true;
      grp.add(box);

      const ribMat = new THREE.MeshStandardMaterial({
        color: g.rib,
        roughness: 0.28,
        metalness: 0.72,
      });
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.03, g.h + 0.03, 0.11), ribMat));
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, g.h + 0.03, g.d + 0.03), ribMat));

      // Simple bow on top
      const bowGeo = new THREE.TorusGeometry(0.1, 0.032, 8, 16);
      const bow1 = new THREE.Mesh(bowGeo, ribMat);
      bow1.position.set(-0.08, g.h / 2 + 0.06, 0);
      bow1.rotation.y = Math.PI / 4;
      const bow2 = bow1.clone();
      bow2.position.x = 0.08;
      bow2.rotation.y = -Math.PI / 4;
      grp.add(bow1, bow2);

      grp.position.set(g.x, -3.37 + g.h / 2, g.z);
      grp.rotation.y = g.ry;
      treeGroup.add(grp);
    });
  }

  /* Exact outer surface radius of the layered pine cones at height y */
  function getTreeSurfaceRadius(y) {
    let bestR = 0.14;
    for (let i = 0; i < TREE_TIERS.length; i++) {
      const tier = TREE_TIERS[i];
      const halfH = tier.h * 0.5;
      const bottom = tier.y - halfH;
      const top = tier.y + halfH;
      if (y >= bottom && y <= top) {
        const fracFromBottom = (y - bottom) / tier.h; // 0 at bottom, 1 at top
        const coneR = tier.r * 0.92 * (1 - fracFromBottom);
        if (coneR > bestR) bestR = coneR;
      }
    }
    return bestR;
  }

  /* Build glowing 3D star topper with real PointLight */
  function buildStarTopper() {
    starGroup = new THREE.Group();
    starGroup.position.set(0, 3.68, 0);

    const shape = new THREE.Shape();
    const spikes = 5;
    const outerR = 0.56;
    const innerR = 0.24;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (spikes * 2)) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const starGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    starGeo.center();

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffdf70,
      emissive: 0xffb830,
      emissiveIntensity: 1.45,
      roughness: 0.2,
      metalness: 0.78,
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    starGroup.add(starMesh);

    const spriteMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffdf78,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    starGlowSprite = new THREE.Sprite(spriteMat);
    starGlowSprite.scale.set(2.0, 2.0, 1);
    starGroup.add(starGlowSprite);

    // Subtle crisp crossed sparkle rays behind the star topper
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b0,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rayGeo = new THREE.PlaneGeometry(1.75, 0.07);
    const ray1 = new THREE.Mesh(rayGeo, rayMat);
    ray1.rotation.z = Math.PI / 4;
    ray1.position.z = -0.05;
    const ray2 = ray1.clone();
    ray2.rotation.z = -Math.PI / 4;
    starGroup.add(ray1, ray2);

    starPointLight = new THREE.PointLight(0xffd268, 2.2, 7.5, 1.8);
    starPointLight.position.set(0, 0, 0.2);
    starGroup.add(starPointLight);

    treeGroup.add(starGroup);
  }

  /* Build realistic string lights + distributed WebGL PointLights that illuminate branches */
  function buildFairyLights() {
    lightsGroup = new THREE.Group();
    bulbEntries = [];
    treePointLights = [];

    const bulbGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const totalBulbs = 128;
    const goldenAngle = 2.399963229728653;

    for (let i = 0; i < totalBulbs; i++) {
      // Spiral distribution from base to tip nestled right on the pine surface
      const t = i / (totalBulbs - 1);
      const y = -2.32 + Math.pow(t, 0.92) * 5.38;
      const r = getTreeSurfaceRadius(y) + 0.04;
      const ang = i * goldenAngle + Math.sin(i * 1.7) * 0.12;
      const multiColor = MULTI_COLORS[i % MULTI_COLORS.length];

      const mat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      lightsGroup.add(bulb);

      const spriteMat = new THREE.SpriteMaterial({
        map: glowTexture,
        color: 0xffd26b,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(spriteMat);
      halo.position.copy(bulb.position);
      halo.scale.set(0.38, 0.38, 1);
      lightsGroup.add(halo);

      bulbEntries.push({
        bulb,
        halo,
        phase: Math.random() * Math.PI * 2,
        speed: 1.5 + Math.random() * 1.8,
        multiColor,
        idx: i,
      });
    }

    // Actual dynamic WebGL PointLights placed around the tree so lights cast real glow on pine & baubles
    const lightAnchors = [
      { y: -1.4, ang: 0.2, rMul: 1.15 },
      { y: -1.4, ang: 2.3, rMul: 1.15 },
      { y: -1.4, ang: 4.4, rMul: 1.15 },
      { y: 0.1, ang: 1.2, rMul: 1.18 },
      { y: 0.1, ang: 3.3, rMul: 1.18 },
      { y: 0.1, ang: 5.4, rMul: 1.18 },
      { y: 1.65, ang: 0.7, rMul: 1.22 },
      { y: 1.65, ang: 3.85, rMul: 1.22 },
    ];
    lightAnchors.forEach((a, idx) => {
      const rr = getTreeSurfaceRadius(a.y) * a.rMul + 0.35;
      const pl = new THREE.PointLight(0xffcb66, 1.55, 5.4, 1.7);
      pl.position.set(Math.cos(a.ang) * rr, a.y, Math.sin(a.ang) * rr);
      pl.userData = {
        multiColor: MULTI_COLORS[idx % MULTI_COLORS.length],
        phase: idx * 0.9,
      };
      lightsGroup.add(pl);
      treePointLights.push(pl);
    });

    treeGroup.add(lightsGroup);
    applyLightsMode(currentLightsMode);
  }

  /* Falling snow particles around the 3D scene */
  function buildSnow() {
    const count = REDUCED_MOTION ? 70 : 220;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 16;
      positions[i * 3 + 1] = -3.6 + Math.random() * 11;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: glowTexture,
      size: 0.14,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    snowPoints = new THREE.Points(geo, mat);
    scene.add(snowPoints);
  }

  /* Load a photo texture with CORS enabled for Supabase Storage */
  function loadPhotoTexture(url) {
    return new Promise((resolve) => {
      if (!url) {
        resolve(null);
        return;
      }
      textureLoader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });
  }

  /* Build a crisp placeholder texture while photo loads */
  function createPlaceholderTexture(colorHex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(42, 42, 8, 64, 64, 64);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, colorHex);
    g.addColorStop(1, '#182c25');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createGoldCap(yPos) {
    const capGroup = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({
      color: 0xf2c14e,
      roughness: 0.25,
      metalness: 0.9,
    });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.09, 14), metal);
    cap.position.y = yPos;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 8, 16), metal);
    ring.position.y = yPos + 0.08;
    // Hanging wire stem tucked angled back into the pine branch above
    const hookWire = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), metal);
    hookWire.position.set(0, yPos + 0.21, -0.09);
    hookWire.rotation.x = -0.55;
    capGroup.add(cap, ring, hookWire);
    return capGroup;
  }

  /* Update UV coordinates on a PlaneGeometry so a texture center-crops without stretching */
  function applyCoverUVs(geo, imgWidth, imgHeight, planeWidth, planeHeight) {
    if (!imgWidth || !imgHeight) return;
    const imgAspect = imgWidth / imgHeight;
    const planeAspect = planeWidth / planeHeight;
    let uScale = 1;
    let vScale = 1;
    if (imgAspect > planeAspect) {
      // Image is wider than plane: crop sides
      uScale = planeAspect / imgAspect;
    } else {
      // Image is taller than plane: crop top/bottom
      vScale = imgAspect / planeAspect;
    }
    const uOffset = (1 - uScale) * 0.5;
    const vOffset = (1 - vScale) * 0.5;
    const uvs = geo.attributes.uv;
    // Standard PlaneGeometry UV order: (0,1), (1,1), (0,0), (1,0)
    uvs.setXY(0, uOffset, vOffset + vScale);
    uvs.setXY(1, uOffset + uScale, vOffset + vScale);
    uvs.setXY(2, uOffset, vOffset);
    uvs.setXY(3, uOffset + uScale, vOffset);
    uvs.needsUpdate = true;
  }

  /* Pick a stable festive bauble color from an ornament ID */
  function getBaubleColor(id) {
    const str = String(id || '0');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) | 0;
    }
    return DECOR_BAUBLE_COLORS[Math.abs(hash) % DECOR_BAUBLE_COLORS.length];
  }

  /* Build one real 3D ornament matching the user's chosen shape: sphere | frame | tree | gingerbread */
  function createOrnamentMesh(ornament) {
    const shapeType = cfg.ALLOWED_SHAPES.includes(ornament.shape) ? ornament.shape : 'sphere';
    const root = new THREE.Group();
    root.userData = { ornament };

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf0be49,
      roughness: 0.26,
      metalness: 0.88,
    });

    const photoMat = new THREE.MeshStandardMaterial({
      map: createPlaceholderTexture('#d64545'),
      roughness: 0.22,
      metalness: 0.08,
    });

    let onTextureLoaded = null;

    // Update texture asynchronously once downloaded from Supabase
    if (ornament.publicUrl) {
      loadPhotoTexture(ornament.publicUrl).then((tex) => {
        if (tex) {
          photoMat.map = tex;
          photoMat.needsUpdate = true;
          if (onTextureLoaded && tex.image) {
            onTextureLoaded(tex.image.width, tex.image.height);
          }
        }
      });
    }

    let hitMesh = null;

    if (shapeType === 'frame') {
      const frameBack = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.72, 0.08), goldMat);
      frameBack.castShadow = true;
      root.add(frameBack);

      const photoGeo = new THREE.PlaneGeometry(0.54, 0.6);
      const photoPlane = new THREE.Mesh(photoGeo, photoMat);
      photoPlane.position.z = 0.044;
      root.add(photoPlane);
      onTextureLoaded = (w, h) => applyCoverUVs(photoGeo, w, h, 0.54, 0.6);

      // Glossy glass sheen
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.54, 0.6),
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.14,
          roughness: 0.05,
          metalness: 0.1,
          clearcoat: 1.0,
        })
      );
      glass.position.z = 0.048;
      root.add(glass);

      root.add(createGoldCap(0.4));
      hitMesh = frameBack;
    } else if (shapeType === 'tree') {
      const treeShape = new THREE.Shape();
      treeShape.moveTo(0, 0.36);
      treeShape.lineTo(0.24, 0.06);
      treeShape.lineTo(0.14, 0.06);
      treeShape.lineTo(0.32, -0.18);
      treeShape.lineTo(0.19, -0.18);
      treeShape.lineTo(0.38, -0.4);
      treeShape.lineTo(-0.38, -0.4);
      treeShape.lineTo(-0.19, -0.18);
      treeShape.lineTo(-0.32, -0.18);
      treeShape.lineTo(-0.14, 0.06);
      treeShape.lineTo(-0.24, 0.06);
      treeShape.closePath();

      const bodyGeo = new THREE.ExtrudeGeometry(treeShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2,
      });
      bodyGeo.center();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1d7042,
        roughness: 0.45,
        metalness: 0.25,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      bodyMesh.castShadow = true;
      root.add(bodyMesh);

      const faceGeo = new THREE.ShapeGeometry(treeShape);
      // Normalize UVs so the photo maps cleanly across the pine shape
      const pos = faceGeo.attributes.position;
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = (pos.getX(i) + 0.38) / 0.76;
        uvs[i * 2 + 1] = (pos.getY(i) + 0.4) / 0.76;
      }
      faceGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      const faceMesh = new THREE.Mesh(faceGeo, photoMat);
      faceMesh.position.set(0, 0.02, 0.066);
      root.add(faceMesh);

      root.add(createGoldCap(0.41));
      hitMesh = bodyMesh;
    } else if (shapeType === 'gingerbread') {
      const gbShape = new THREE.Shape();
      gbShape.absarc(0, 0.21, 0.16, 0, Math.PI * 2, false);
      const bodyGeo = new THREE.ExtrudeGeometry(gbShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
      bodyGeo.center();
      const cookieMat = new THREE.MeshStandardMaterial({
        color: 0xb66c2e,
        roughness: 0.78,
        metalness: 0.04,
      });

      // Full cookie silhouette: head + torso + arms + legs
      const cookieGroup = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.08, 16), cookieMat);
      torso.rotation.x = Math.PI / 2;
      torso.position.y = -0.02;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.085, 16), cookieMat);
      head.rotation.x = Math.PI / 2;
      head.position.y = 0.21;
      const arms = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.075), cookieMat);
      arms.position.y = 0.05;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.26, 0.075), cookieMat);
      legL.position.set(-0.11, -0.24, 0);
      legL.rotation.z = -0.18;
      const legR = legL.clone();
      legR.position.x = 0.11;
      legR.rotation.z = 0.18;

      cookieGroup.add(torso, head, arms, legL, legR);
      root.add(cookieGroup);

      // Icing border circle + photo medallion in the center
      const photoDisk = new THREE.Mesh(new THREE.CircleGeometry(0.24, 28), photoMat);
      photoDisk.position.set(0, 0.02, 0.052);
      root.add(photoDisk);

      const icingRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.245, 0.022, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.5 })
      );
      icingRim.position.set(0, 0.02, 0.054);
      root.add(icingRim);

      root.add(createGoldCap(0.41));
      hitMesh = torso;
    } else {
      // Solid glossy glass bauble with a small rectangular photo window mounted on the front
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 24, 24),
        new THREE.MeshPhysicalMaterial({
          color: getBaubleColor(ornament.id),
          roughness: 0.18,
          metalness: 0.55,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      );
      ball.castShadow = true;
      root.add(ball);

      // Gold rectangular bezel seated into the front of the bauble (front face sits at z = 0.33)
      const winW = 0.34;
      const winH = 0.28;
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.055, winH + 0.055, 0.09), goldMat);
      bezel.position.z = 0.285;
      root.add(bezel);

      // Flat rectangular photo window sitting cleanly past the sphere radius (0.32) with zero warping
      const photoGeo = new THREE.PlaneGeometry(winW, winH);
      const photoPlane = new THREE.Mesh(photoGeo, photoMat);
      photoPlane.position.z = 0.332;
      root.add(photoPlane);
      onTextureLoaded = (w, h) => applyCoverUVs(photoGeo, w, h, winW, winH);

      // Subtle glossy glass sheen over the rectangular window
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(winW, winH),
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.1,
          roughness: 0.06,
          metalness: 0.1,
          clearcoat: 1.0,
        })
      );
      glass.position.z = 0.336;
      root.add(glass);

      root.add(createGoldCap(0.34));
      hitMesh = ball;
    }

    // Invisible generous tap sphere so ornaments are effortless to tap on phones
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.userData = { ornament, root };
    root.add(hitSphere);
    ornamentHitTargets.push(hitSphere);

    return root;
  }

  /* Decorative glass baubles when no family photos are approved yet */
  function createDecorBauble(colorHex, size) {
    const grp = new THREE.Group();
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(size, 20, 20),
      new THREE.MeshPhysicalMaterial({
        color: colorHex,
        roughness: 0.18,
        metalness: 0.65,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    ball.castShadow = true;
    grp.add(ball);
    grp.add(createGoldCap(size + 0.02));
    return grp;
  }

  /* Populate ornaments evenly around ALL 360 degrees of the tree */
  function setOrnaments(ornamentList) {
    if (!ornamentsGroup) return;
    const key = (ornamentList || []).map((o) => `${o.id}:${o.shape}:${o.image_path}`).join('|');
    if (key === lastOrnamentKey && ornamentsGroup.children.length > 0) return;
    lastOrnamentKey = key;

    while (ornamentsGroup.children.length > 0) {
      ornamentsGroup.remove(ornamentsGroup.children[0]);
    }
    ornamentHitTargets = [];

    const goldenAngle = 2.399963229728653;

    if (!ornamentList || ornamentList.length === 0) {
      // Beautiful showcase of 24 glossy glass baubles tucked snugly onto the branches
      const count = 24;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const y = -2.05 + Math.pow(t, 0.88) * 4.75;
        const size = 0.2 + (i % 3) * 0.025;
        const r = getTreeSurfaceRadius(y) + size * 0.55;
        const ang = i * goldenAngle;
        const bauble = createDecorBauble(
          DECOR_BAUBLE_COLORS[i % DECOR_BAUBLE_COLORS.length],
          size
        );
        bauble.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        bauble.lookAt(Math.cos(ang) * (r + 4), y, Math.sin(ang) * (r + 4));
        ornamentsGroup.add(bauble);
      }
      return;
    }

    const total = ornamentList.length;
    ornamentList.forEach((orn, i) => {
      // Spread nicely from bottom to top; single ornament sits prominently near front center
      const t = total === 1 ? 0.52 : i / (total - 1);
      const y = -2.05 + Math.pow(t, 0.86) * 4.6;
      const r = getTreeSurfaceRadius(y) + 0.16;
      const ang = total === 1 ? 0 : i * goldenAngle;

      const mesh = createOrnamentMesh(orn);
      mesh.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      mesh.lookAt(Math.cos(ang) * (r + 5), y, Math.sin(ang) * (r + 5));
      // Slight scale boost when there are fewer ornaments
      const s = total <= 6 ? 1.12 : total <= 18 ? 0.98 : 0.84;
      mesh.scale.setScalar(s);
      ornamentsGroup.add(mesh);
    });
  }

  /* Switch twinkling light mode: warm | multi | off */
  function applyLightsMode(mode) {
    currentLightsMode = ['warm', 'multi', 'off'].includes(mode) ? mode : 'warm';
    if (!initialized) return;

    const isOff = currentLightsMode === 'off';
    const isMulti = currentLightsMode === 'multi';

    bulbEntries.forEach((entry) => {
      if (isOff) {
        entry.bulb.material.color.setHex(0x3a4a44);
        entry.halo.visible = false;
      } else if (isMulti) {
        entry.bulb.material.color.setHex(entry.multiColor);
        entry.halo.material.color.setHex(entry.multiColor);
        entry.halo.visible = true;
      } else {
        entry.bulb.material.color.setHex(0xfff1c4);
        entry.halo.material.color.setHex(0xffc95e);
        entry.halo.visible = true;
      }
    });

    treePointLights.forEach((pl) => {
      if (isOff) {
        pl.intensity = 0;
      } else if (isMulti) {
        pl.color.setHex(pl.userData.multiColor);
        pl.intensity = 1.9;
      } else {
        pl.color.setHex(0xffcb66);
        pl.intensity = 1.75;
      }
    });

    if (starPointLight) {
      starPointLight.intensity = isOff ? 0.55 : 2.35;
    }
    if (starGlowSprite) {
      starGlowSprite.material.opacity = isOff ? 0.25 : 0.92;
    }
  }

  function setAutoSpin(enabled) {
    autoSpin = Boolean(enabled) && !REDUCED_MOTION;
  }

  function spinBy(radians) {
    targetRotY += radians;
  }

  function zoomBy(deltaFactor) {
    targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom + deltaFactor));
    targetCamZ = baseCamZ * targetZoom;
    if (targetZoom >= 0.96) {
      targetCamY = 0.55;
      targetLookY = 0.25;
    }
  }

  function setZoom(zoomVal) {
    targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomVal));
    targetCamZ = baseCamZ * targetZoom;
    if (targetZoom >= 0.96) {
      targetCamY = 0.55;
      targetLookY = 0.25;
    }
  }

  function resetView() {
    targetRotY = 0;
    rotVelocity = 0;
    targetZoom = 1.0;
    targetCamZ = baseCamZ;
    targetCamY = 0.55;
    targetLookY = 0.25;
  }

  function handleResize() {
    if (!container || !renderer || !camera) return;
    const w = Math.max(240, container.clientWidth);
    const h = Math.max(320, container.clientHeight);
    camera.aspect = w / h;
    // Pull camera back slightly on narrow portrait phones so the full tree fits cleanly
    if (w < 460) {
      baseCamZ = 12.2;
    } else if (w < 640) {
      baseCamZ = 11.2;
    } else {
      baseCamZ = 10.4;
    }
    targetCamZ = baseCamZ * targetZoom;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function getPinchDistance() {
    const pts = Array.from(pointerMap.values());
    if (pts.length < 2) return null;
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return Math.hypot(dx, dy);
  }

  function onWheel(e) {
    if (!renderer) return;
    e.preventDefault();
    const step = Math.sign(e.deltaY) * 0.1;
    zoomBy(step);
  }

  function onPointerDown(e) {
    if (!renderer) return;
    pointerMap.set(e.pointerId, { x: e.clientX, y: e.clientY });
    activePointers = pointerMap.size;
    if (activePointers === 2) {
      lastPinchDist = getPinchDistance();
      isDragging = false;
      rotVelocity = 0;
    } else if (activePointers === 1) {
      isDragging = true;
      dragStartX = e.clientX;
      dragLastX = e.clientX;
      dragLastY = e.clientY;
      dragDistance = 0;
      rotVelocity = 0;
    }
    container.setPointerCapture && container.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e) {
    if (!renderer || !camera) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (pointerMap.has(e.pointerId)) {
      pointerMap.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger pinch to zoom on phones/tablets
    if (pointerMap.size === 2) {
      const dist = getPinchDistance();
      if (lastPinchDist && dist) {
        const delta = (lastPinchDist - dist) * 0.0045;
        zoomBy(delta);
        dragDistance += Math.abs(lastPinchDist - dist);
      }
      lastPinchDist = dist;
      return;
    }

    if (isDragging) {
      const dx = e.clientX - dragLastX;
      const dy = e.clientY - dragLastY;
      dragLastX = e.clientX;
      dragLastY = e.clientY;
      dragDistance += Math.abs(dx) + Math.abs(dy);
      const deltaAngle = dx * 0.0085;
      targetRotY += deltaAngle;
      rotVelocity = deltaAngle * 0.9;

      // Allow gentle vertical panning when zoomed in to inspect ornaments, gifts, or star
      if (targetZoom < 0.92) {
        const panScale = 0.009 * targetZoom;
        targetCamY = Math.max(-2.1, Math.min(3.2, targetCamY + dy * panScale));
        targetLookY = Math.max(-2.3, Math.min(3.0, targetLookY + dy * panScale));
      }
      return;
    }

    // Subtle pointer hover cursor on clickable ornaments (desktop)
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(ornamentHitTargets, false);
    if (hits.length > 0) {
      hoveredMesh = hits[0].object;
      renderer.domElement.style.cursor = 'pointer';
    } else {
      hoveredMesh = null;
      renderer.domElement.style.cursor = 'grab';
    }
  }

  function onPointerUp(e) {
    pointerMap.delete(e.pointerId);
    activePointers = pointerMap.size;
    if (activePointers < 2) lastPinchDist = null;
    const wasClick = dragDistance < 10 && activePointers === 0;
    if (activePointers === 0) {
      isDragging = false;
    }
    container.releasePointerCapture && container.releasePointerCapture(e.pointerId);

    if (wasClick && renderer && camera && onOrnamentSelect) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(ornamentHitTargets, false);
      if (hits.length > 0 && hits[0].object.userData.ornament) {
        onOrnamentSelect(hits[0].object.userData.ornament);
      }
    }
  }

  function animate() {
    rafId = requestAnimationFrame(animate);
    if (contextLost || !renderer || !scene || !camera) return;

    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    // Smoothly spin the tree with inertia
    if (!isDragging && activePointers < 2) {
      if (Math.abs(rotVelocity) > 0.0002) {
        targetRotY += rotVelocity;
        rotVelocity *= 0.92;
      } else if (autoSpin) {
        targetRotY += dt * 0.19;
      }
    }
    currentRotY += (targetRotY - currentRotY) * 0.14;
    treeGroup.rotation.y = currentRotY;

    // Smoothly ease zoom & vertical pan
    currentZoom += (targetZoom - currentZoom) * 0.12;
    targetCamZ = baseCamZ * targetZoom;
    currentCamZ += (targetCamZ - currentCamZ) * 0.12;
    currentCamY += (targetCamY - currentCamY) * 0.12;
    currentLookY += (targetLookY - currentLookY) * 0.12;
    camera.position.z = currentCamZ;
    camera.position.y = currentCamY;
    camera.lookAt(0, currentLookY, 0);

    // Subtle idle ornament sway
    if (ornamentsGroup && !REDUCED_MOTION) {
      const children = ornamentsGroup.children;
      for (let i = 0; i < children.length; i++) {
        children[i].rotation.z = Math.sin(t * 1.1 + i * 0.9) * 0.025;
      }
    }

    // Twinkle fairy lights & gently pulse real WebGL PointLights
    if (currentLightsMode !== 'off' && !REDUCED_MOTION) {
      for (let i = 0; i < bulbEntries.length; i++) {
        const b = bulbEntries[i];
        const pulse = 0.62 + 0.38 * Math.sin(t * b.speed + b.phase);
        const s = 0.31 + pulse * 0.16;
        b.halo.scale.set(s, s, 1);
        b.halo.material.opacity = 0.42 + pulse * 0.38;
      }
      for (let i = 0; i < treePointLights.length; i++) {
        const pl = treePointLights[i];
        const base = currentLightsMode === 'multi' ? 1.85 : 1.7;
        pl.intensity = base * (0.84 + 0.18 * Math.sin(t * 1.9 + pl.userData.phase));
      }
      if (starGlowSprite) {
        const sp = 1.72 + 0.18 * Math.sin(t * 2.2);
        starGlowSprite.scale.set(sp, sp, 1);
      }
    }

    // Gentle snow fall
    if (snowPoints && !REDUCED_MOTION) {
      const arr = snowPoints.geometry.attributes.position.array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= dt * 0.55;
        if (arr[i] < -3.6) arr[i] = 7.4;
      }
      snowPoints.geometry.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);
  }

  function init(containerEl, selectCallback) {
    if (initialized) return true;
    if (!window.THREE) {
      console.warn('Three.js not available; falling back to 2D tree.');
      return false;
    }

    container = containerEl;
    onOrnamentSelect = selectCallback;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (err) {
      console.warn('WebGL unavailable; falling back to 2D tree.', err);
      return false;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'tree-3d-canvas';
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D Christmas tree. Drag left or right to spin.');
    renderer.domElement.style.cursor = 'grab';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      contextLost = true;
    });
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      contextLost = false;
    });

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    camera.position.set(0, 0.55, 10.6);
    camera.lookAt(0, 0.25, 0);

    clock = new THREE.Clock();
    raycaster = new THREE.Raycaster();
    pointerNDC = new THREE.Vector2();
    textureLoader = new THREE.TextureLoader();
    textureLoader.setCrossOrigin('anonymous');

    glowTexture = createGlowTexture();
    pineNeedleTexture = createPineTexture();

    // Cinematic winter night lighting rig (gentle warm floor bounce so lower boughs & gifts stay vivid)
    hemiLight = new THREE.HemisphereLight(0xa0c8e8, 0x264438, 1.05);
    scene.add(hemiLight);

    moonLight = new THREE.DirectionalLight(0xd9ecff, 1.15);
    moonLight.position.set(5, 8, 6);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    scene.add(moonLight);

    rimLight = new THREE.DirectionalLight(0x6699dd, 0.65);
    rimLight.position.set(-5, 4, -6);
    scene.add(rimLight);

    // Subtle soft front fill so ornaments & presents read warmly even with lights off
    const fillLight = new THREE.DirectionalLight(0xffe8c2, 0.38);
    fillLight.position.set(0, -1, 7);
    scene.add(fillLight);

    treeGroup = new THREE.Group();
    ornamentsGroup = new THREE.Group();
    scene.add(treeGroup);

    buildTreeGeometry();
    buildStarTopper();
    buildFairyLights();
    treeGroup.add(ornamentsGroup);
    buildSnow();

    // Events
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', handleResize);

    handleResize();
    initialized = true;
    animate();
    return true;
  }

  function isReady() {
    return initialized && !contextLost;
  }

  window.TREE_3D = {
    init,
    isReady,
    setOrnaments,
    applyLightsMode,
    setAutoSpin,
    spinBy,
    zoomBy,
    setZoom,
    resetView,
    handleResize,
  };
})();
