/* SVG Ornament Shape Renderers for Upload Preview, Manage Photos, and Lightbox Modal:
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
    DECOR_COLORS,
    SHAPE_LABELS,
    getShapeGeometry,
    buildOrnamentSvg,
    buildShapeThumbSvg,
  };
})();
