/* SVG Art for the Christmas Tree, twinkling lights, and the 4 ornament shapes:
 * frame | sphere | tree | gingerbread
 * Uses unique userSpaceOnUse clip paths for reliable rendering across all browsers.
 */
(function () {
  let clipCounter = 0;

  function escapeAttr(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /* Stable ornament slots in percentages of the 600x760 tree container.
   * Ordered nicely across the pine boughs so 1 ornament looks centered
   * and 15 ornaments per page fill the tree with minimal overlap.
   */
  const TREE_SLOTS = [
    { x: 50, y: 27 }, // 0 — top center
    { x: 40, y: 40 }, // 1
    { x: 60, y: 40 }, // 2
    { x: 50, y: 50 }, // 3 — heart of tree
    { x: 32, y: 54 }, // 4
    { x: 68, y: 54 }, // 5
    { x: 41, y: 63 }, // 6
    { x: 59, y: 63 }, // 7
    { x: 24, y: 69 }, // 8
    { x: 76, y: 69 }, // 9
    { x: 50, y: 74 }, // 10
    { x: 33, y: 77 }, // 11
    { x: 67, y: 77 }, // 12
    { x: 19, y: 81 }, // 13
    { x: 81, y: 81 }, // 14
  ];

  const DECOR_COLORS = [
    '#d9383a', '#f2b705', '#3498db', '#e67e22', '#9b59b6',
    '#e84393', '#2ecc71', '#f39c12', '#c0392b',
  ];

  const SHAPE_LABELS = {
    sphere: 'Bauble',
    frame: 'Frame',
    tree: 'Tree',
    gingerbread: 'Gingerbread',
  };

  /* Build the SVG markup for the main Christmas tree with garland, star,
   * presents, and twinkling lights (controlled via CSS classes on <body>).
   */
  function buildTreeSvg() {
    const multiColors = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff', '#ff80ab'];
    const lightPoints = [
      // Tier 1 (upper)
      [268, 178], [302, 165], [335, 176],
      [246, 232], [284, 245], [322, 238], [356, 224],
      // Tier 2 (middle)
      [216, 308], [260, 326], [308, 330], [354, 318], [392, 296],
      [190, 384], [242, 405], [298, 412], [352, 402], [408, 380],
      // Tier 3 (lower)
      [154, 470], [212, 492], [276, 502], [338, 496], [398, 482], [446, 462],
      [126, 558], [186, 582], [250, 594], [316, 596], [382, 586], [440, 570], [478, 548],
      // Tier 4 (base)
      [112, 626], [174, 646], [238, 654], [304, 656], [372, 650], [438, 638], [492, 620],
    ];

    const lightsSvg = lightPoints
      .map(([cx, cy], idx) => {
        const group = (idx % 3) + 1;
        const multiColor = multiColors[idx % multiColors.length];
        return `
          <circle class="light-halo light-group-${group}" cx="${cx}" cy="${cy}" r="13" fill="${multiColor}" opacity="0.4" />
          <circle class="light-bulb light-group-${group}" cx="${cx}" cy="${cy}" r="5.5" fill="${multiColor}" />
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 600 760" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Decorated green Christmas tree with twinkling lights and presents">
        <!-- Soft snowy hill at base -->
        <ellipse cx="300" cy="722" rx="260" ry="34" fill="#e9f3f2" opacity="0.92" />
        <ellipse cx="300" cy="712" rx="210" ry="20" fill="#c7ddd9" opacity="0.45" />

        <!-- Tree trunk -->
        <rect x="266" y="636" width="68" height="82" rx="10" fill="#6f4324" />
        <rect x="282" y="640" width="14" height="72" rx="6" fill="#8b5933" opacity="0.6" />

        <!-- Layered pine boughs -->
        <path d="M300 410 L82 652 Q165 676 300 676 Q435 676 518 652 Z" fill="url(#pine-bot)" stroke="#0d3b22" stroke-width="5" stroke-linejoin="round" />
        <path d="M300 295 L108 548 Q200 572 300 572 Q400 572 492 548 Z" fill="url(#pine-mid)" stroke="#104929" stroke-width="5" stroke-linejoin="round" />
        <path d="M300 185 L154 418 Q228 438 300 438 Q372 438 446 418 Z" fill="url(#pine-mid)" stroke="#145531" stroke-width="5" stroke-linejoin="round" />
        <path d="M300 84 L204 282 Q252 298 300 298 Q348 298 396 282 Z" fill="url(#pine-top)" stroke="#166037" stroke-width="5" stroke-linejoin="round" />

        <!-- Subtle snow frosting tips -->
        <path d="M220 278 Q258 292 300 292 Q342 292 380 278" fill="none" stroke="#eef7f5" stroke-width="5" stroke-linecap="round" opacity="0.35" />
        <path d="M168 416 Q234 434 300 434 Q366 434 432 416" fill="none" stroke="#eef7f5" stroke-width="5" stroke-linecap="round" opacity="0.32" />
        <path d="M122 548 Q210 568 300 568 Q390 568 478 548" fill="none" stroke="#eef7f5" stroke-width="5" stroke-linecap="round" opacity="0.3" />
        <path d="M98 648 Q200 672 300 672 Q400 672 502 648" fill="none" stroke="#eef7f5" stroke-width="5" stroke-linecap="round" opacity="0.28" />

        <!-- Golden tinsel garland swags -->
        <path d="M242 212 Q300 250 364 206" fill="none" stroke="#f2c14e" stroke-width="6" stroke-linecap="round" opacity="0.72" />
        <path d="M196 340 Q300 400 404 328" fill="none" stroke="#f2c14e" stroke-width="7" stroke-linecap="round" opacity="0.7" />
        <path d="M150 478 Q300 554 452 464" fill="none" stroke="#f2c14e" stroke-width="7" stroke-linecap="round" opacity="0.68" />
        <path d="M116 604 Q300 666 488 598" fill="none" stroke="#f2c14e" stroke-width="7" stroke-linecap="round" opacity="0.62" />

        <!-- Twinkling lights -->
        <g class="lights-group">${lightsSvg}</g>

        <!-- Glowing star topper -->
        <circle cx="300" cy="68" r="56" fill="url(#star-glow)" />
        <polygon
          points="300,18 315,52 352,55 324,79 332,115 300,96 268,115 276,79 248,55 285,52"
          fill="#ffd85e"
          stroke="#c98e1b"
          stroke-width="4"
          stroke-linejoin="round"
        />
        <polygon
          points="300,32 309,56 334,58 315,74 321,98 300,85 279,98 285,74 266,58 291,56"
          fill="#fff5be"
          opacity="0.75"
        />

        <!-- Cozy wrapped presents under the tree -->
        <g>
          <!-- Left red gift -->
          <rect x="132" y="666" width="84" height="58" rx="7" fill="#b8292f" stroke="#75171b" stroke-width="3" />
          <rect x="166" y="666" width="16" height="58" fill="#ffd85e" />
          <rect x="132" y="688" width="84" height="14" fill="#ffd85e" />
          <path d="M174 666 Q158 646 146 658 Q156 668 174 666 Q192 668 202 658 Q190 646 174 666 Z" fill="#ffd85e" stroke="#b98723" stroke-width="2" />

          <!-- Right teal/blue gift -->
          <rect x="382" y="660" width="90" height="64" rx="7" fill="#2c7fa3" stroke="#184d64" stroke-width="3" />
          <rect x="418" y="660" width="18" height="64" fill="#ff7675" />
          <rect x="382" y="684" width="90" height="15" fill="#ff7675" />
          <path d="M427 660 Q410 638 398 650 Q408 662 427 660 Q446 662 456 650 Q444 638 427 660 Z" fill="#ff7675" stroke="#b83b3a" stroke-width="2" />

          <!-- Small gold front gift -->
          <rect x="242" y="686" width="60" height="44" rx="6" fill="#e6a825" stroke="#9e6d0e" stroke-width="3" />
          <rect x="266" y="686" width="12" height="44" fill="#c0392b" />
          <rect x="242" y="702" width="60" height="11" fill="#c0392b" />
        </g>
      </svg>
    `;
  }

  /* Return SVG path / shape geometry in 0..100 x 0..112 coordinates */
  function getShapeGeometry(shape) {
    switch (shape) {
      case 'frame':
        return {
          clipEl: '<rect x="13" y="21" width="74" height="75" rx="6" ry="6" />',
          imgBox: { x: 11, y: 19, width: 78, height: 79 },
          frameBack:
            '<rect x="7" y="15" width="86" height="87" rx="10" fill="url(#gold-frame)" stroke="#6e490d" stroke-width="2.5" />' +
            '<rect x="12" y="20" width="76" height="77" rx="6" fill="#183229" />',
          hanger:
            '<path d="M38 15 L50 3 L62 15" fill="none" stroke="#f2c14e" stroke-width="3" stroke-linecap="round" />' +
            '<circle cx="50" cy="4" r="3" fill="#ffd85e" stroke="#8a5f11" stroke-width="1.2" />',
          overlay:
            '<rect x="13" y="21" width="74" height="75" rx="6" fill="url(#glass-glint)" pointer-events="none" />' +
            '<rect x="13" y="21" width="74" height="75" rx="6" fill="none" stroke="#ffe399" stroke-width="2.2" />' +
            '<path d="M18 32 L32 24" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.5" />',
        };

      case 'tree':
        return {
          clipEl:
            '<path d="M50,18 L73,46 L62,46 L84,72 L70,72 L91,95 Q92,98 88,98 L12,98 Q8,98 9,95 L30,72 L16,72 L38,46 L27,46 Z" />',
          imgBox: { x: 6, y: 16, width: 88, height: 84 },
          frameBack:
            '<path d="M50,13 L79,48 L67,48 L90,74 L76,74 L96,97 Q97,102 91,102 L9,102 Q3,102 4,97 L24,74 L10,74 L33,48 L21,48 Z" fill="#1c7041" stroke="#f2c14e" stroke-width="3" stroke-linejoin="round" />',
          hanger:
            '<polygon points="50,2 53,9 60,9 54.5,13 56.5,20 50,16 43.5,20 45.5,13 40,9 47,9" fill="#ffd85e" stroke="#a67312" stroke-width="1.3" />',
          overlay:
            '<path d="M50,18 L73,46 L62,46 L84,72 L70,72 L91,95 Q92,98 88,98 L12,98 Q8,98 9,95 L30,72 L16,72 L38,46 L27,46 Z" fill="url(#glass-glint)" pointer-events="none" />' +
            '<path d="M50,18 L73,46 L62,46 L84,72 L70,72 L91,95 Q92,98 88,98 L12,98 Q8,98 9,95 L30,72 L16,72 L38,46 L27,46 Z" fill="none" stroke="#fff3be" stroke-width="2" stroke-linejoin="round" />' +
            '<path d="M36 42 L46 28" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" opacity="0.45" />',
        };

      case 'gingerbread':
        return {
          clipEl:
            '<path d="M50,17 C61,17 68,24 68,34 C68,41 64,46 58,49 C68,50 81,51 87,54 C93,57 94,65 89,69 C85,73 75,71 66,67 C68,76 72,86 76,94 C79,100 74,105 67,104 C61,103 55,97 50,88 C45,97 39,103 33,104 C26,105 21,100 24,94 C28,86 32,76 34,67 C25,71 15,73 11,69 C6,65 7,57 13,54 C19,51 32,50 42,49 C36,46 32,41 32,34 C32,24 39,17 50,17 Z" />',
          imgBox: { x: 6, y: 15, width: 88, height: 91 },
          frameBack:
            '<path d="M50,12 C64,12 73,21 73,34 C73,41 69,46 64,49 C74,50 85,51 91,55 C98,59 99,69 92,74 C87,78 78,76 71,73 C73,82 77,91 81,98 C84,105 78,111 69,110 C62,109 55,103 50,95 C45,103 38,109 31,110 C22,111 16,105 19,98 C23,91 27,82 29,73 C22,76 13,78 8,74 C1,69 2,59 9,55 C15,51 26,50 36,49 C31,46 27,41 27,34 C27,21 36,12 50,12 Z" fill="#b36c2e" stroke="#6f3f16" stroke-width="2.5" />',
          hanger:
            '<circle cx="50" cy="8" r="5" fill="none" stroke="#f2c14e" stroke-width="2.5" />' +
            '<circle cx="50" cy="14" r="2.2" fill="#e74c3c" />',
          overlay:
            '<path d="M50,17 C61,17 68,24 68,34 C68,41 64,46 58,49 C68,50 81,51 87,54 C93,57 94,65 89,69 C85,73 75,71 66,67 C68,76 72,86 76,94 C79,100 74,105 67,104 C61,103 55,97 50,88 C45,97 39,103 33,104 C26,105 21,100 24,94 C28,86 32,76 34,67 C25,71 15,73 11,69 C6,65 7,57 13,54 C19,51 32,50 42,49 C36,46 32,41 32,34 C32,24 39,17 50,17 Z" fill="url(#glass-glint)" pointer-events="none" />' +
            '<path d="M50,17 C61,17 68,24 68,34 C68,41 64,46 58,49 C68,50 81,51 87,54 C93,57 94,65 89,69 C85,73 75,71 66,67 C68,76 72,86 76,94 C79,100 74,105 67,104 C61,103 55,97 50,88 C45,97 39,103 33,104 C26,105 21,100 24,94 C28,86 32,76 34,67 C25,71 15,73 11,69 C6,65 7,57 13,54 C19,51 32,50 42,49 C36,46 32,41 32,34 C32,24 39,17 50,17 Z" fill="none" stroke="#fff7ea" stroke-width="2.6" stroke-dasharray="6 3" stroke-linecap="round" />',
        };

      case 'sphere':
      default:
        return {
          clipEl: '<circle cx="50" cy="62" r="41" />',
          imgBox: { x: 9, y: 21, width: 82, height: 82 },
          frameBack:
            '<circle cx="50" cy="62" r="43" fill="#17382e" stroke="#f2c14e" stroke-width="2.6" />',
          hanger:
            '<circle cx="50" cy="7" r="5" fill="none" stroke="#f2c14e" stroke-width="2.4" />' +
            '<rect x="40" y="12" width="20" height="10" rx="3" fill="url(#cap-metal)" stroke="#6e4d12" stroke-width="1.4" />',
          overlay:
            '<circle cx="50" cy="62" r="41" fill="url(#sphere-shine)" pointer-events="none" />' +
            '<path d="M27 42 A28 28 0 0 1 46 28" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" opacity="0.62" />' +
            '<circle cx="24" cy="51" r="2.6" fill="#ffffff" opacity="0.58" />' +
            '<circle cx="50" cy="62" r="41" fill="none" stroke="#ffe7a6" stroke-width="1.6" opacity="0.85" />',
        };
    }
  }

  /* Render a photo ornament as an inline SVG string */
  function buildOrnamentSvg(shape, imageUrl, altText) {
    const safeShape = window.TREE_CONFIG.ALLOWED_SHAPES.includes(shape) ? shape : 'sphere';
    const geo = getShapeGeometry(safeShape);
    const clipId = `orn-clip-${++clipCounter}`;
    const safeUrl = escapeAttr(imageUrl);
    const safeAlt = escapeAttr(altText || 'Family photo ornament');

    return `
      <svg viewBox="0 0 100 112" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${safeAlt}">
        <defs>
          <clipPath id="${clipId}" clipPathUnits="userSpaceOnUse">
            ${geo.clipEl}
          </clipPath>
        </defs>
        ${geo.frameBack}
        <image
          href="${safeUrl}"
          x="${geo.imgBox.x}"
          y="${geo.imgBox.y}"
          width="${geo.imgBox.width}"
          height="${geo.imgBox.height}"
          preserveAspectRatio="xMidYMid slice"
          clip-path="url(#${clipId})"
        />
        ${geo.overlay}
        ${geo.hanger}
      </svg>
    `;
  }

  /* Small decorative SVG bauble for empty tree state */
  function buildDecorBaubleSvg(color) {
    return `
      <svg viewBox="0 0 100 112" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="50" cy="7" r="5" fill="none" stroke="#f2c14e" stroke-width="2.4" />
        <rect x="40" y="12" width="20" height="10" rx="3" fill="url(#cap-metal)" />
        <circle cx="50" cy="62" r="40" fill="${escapeAttr(color)}" stroke="#ffe299" stroke-width="2" />
        <circle cx="50" cy="62" r="40" fill="url(#sphere-shine)" />
        <path d="M29 44 A25 25 0 0 1 46 31" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" opacity="0.55" />
      </svg>
    `;
  }

  /* Shape thumbnail SVG for the upload shape picker buttons */
  function buildShapeThumbSvg(shape) {
    const geo = getShapeGeometry(shape);
    const fillMap = {
      sphere: '#d94848',
      frame: '#2e8b57',
      tree: '#23784a',
      gingerbread: '#c77f3d',
    };
    const fill = fillMap[shape] || '#2e8b57';
    return `
      <svg viewBox="0 0 100 112" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        ${geo.frameBack}
        <g fill="${fill}" opacity="0.88">${geo.clipEl}</g>
        ${geo.overlay}
        ${geo.hanger}
      </svg>
    `;
  }

  window.TREE_SHAPES = {
    TREE_SLOTS,
    DECOR_COLORS,
    SHAPE_LABELS,
    buildTreeSvg,
    buildOrnamentSvg,
    buildDecorBaubleSvg,
    buildShapeThumbSvg,
  };
})();
