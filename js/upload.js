/* Photo Upload Flow:
 *   1. Pick photo
 *   2. Zoom & drag to align photo inside the chosen ornament shape (live SVG preview)
 *   3. Bake cropped/aligned photo in-browser to max 800x800, under 300 KB (strips EXIF/location metadata)
 *   4. "Hang it on the tree" -> upload with random UUID filename
 *   5. Friendly confirmation that it is now hanging on the tree
 */
(function () {
  const cfg = window.TREE_CONFIG;
  const shapes = window.TREE_SHAPES;

  const MIN_ZOOM = 1;
  const MAX_ZOOM = 3;
  const ZOOM_STEP = 0.15;

  let selectedShape = 'sphere';
  let sourceImage = null; // Loaded HTMLImageElement
  let sourceWidth = 0;
  let sourceHeight = 0;
  let previewObjectUrl = null;
  let isUploading = false;
  let isTreeFull = false;

  // Crop state (resolution-independent)
  let zoom = 1;
  let normX = 0; // Offset as fraction of square crop side
  let normY = 0;

  // Drag state
  let dragging = false;
  let dragPointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartNormX = 0;
  let dragStartNormY = 0;

  const els = {};

  function cacheElements() {
    els.fileInput = document.getElementById('photo-file-input');
    els.stepPick = document.getElementById('upload-step-pick');
    els.stepPreview = document.getElementById('upload-step-preview');
    els.stepDone = document.getElementById('upload-step-done');
    els.stepDots = [
      document.getElementById('step-dot-1'),
      document.getElementById('step-dot-2'),
      document.getElementById('step-dot-3'),
    ];
    els.previewBox = document.getElementById('live-ornament-preview');
    els.zoomSlider = document.getElementById('photo-zoom-slider');
    els.zoomOutBtn = document.getElementById('btn-zoom-out-photo');
    els.zoomInBtn = document.getElementById('btn-zoom-in-photo');
    els.zoomLabel = document.getElementById('photo-zoom-label');
    els.resetAdjustBtn = document.getElementById('btn-reset-photo-adjust');
    els.shapeBtns = Array.from(document.querySelectorAll('.shape-btn'));
    els.resizeInfo = document.getElementById('resize-info');
    els.btnChangePhoto = document.getElementById('btn-change-photo');
    els.btnSubmit = document.getElementById('btn-submit-ornament');
    els.btnUploadAnother = document.getElementById('btn-upload-another');
    els.errorBox = document.getElementById('upload-error');
    els.busyBox = document.getElementById('upload-busy');
    els.busyText = document.getElementById('upload-busy-text');
  }

  function showError(message) {
    if (!message) {
      els.errorBox.hidden = true;
      els.errorBox.textContent = '';
      return;
    }
    els.errorBox.textContent = message;
    els.errorBox.hidden = false;
  }

  function setBusy(busy, message) {
    isUploading = busy;
    els.busyBox.hidden = !busy;
    if (message) els.busyText.textContent = message;
    els.btnSubmit.disabled = busy || isTreeFull;
    els.btnChangePhoto.disabled = busy;
    els.fileInput.disabled = busy || isTreeFull;
    els.shapeBtns.forEach((b) => {
      b.disabled = busy;
    });
    if (els.zoomSlider) els.zoomSlider.disabled = busy;
    if (els.zoomOutBtn) els.zoomOutBtn.disabled = busy;
    if (els.zoomInBtn) els.zoomInBtn.disabled = busy;
    if (els.resetAdjustBtn) els.resetAdjustBtn.disabled = busy;
  }

  function setStep(stepNumber) {
    els.stepPick.hidden = stepNumber !== 1;
    els.stepPreview.hidden = stepNumber !== 2;
    els.stepDone.hidden = stepNumber !== 3;

    els.stepDots.forEach((dot, idx) => {
      const n = idx + 1;
      dot.classList.toggle('step-current', n === stepNumber);
      dot.classList.toggle('step-done', n < stepNumber);
    });
  }

  function revokePreviewUrl() {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
  }

  /* Compute normalized image placement inside a unit 1x1 square crop box */
  function getUnitPlacement() {
    if (!sourceWidth || !sourceHeight) {
      return { w: 1, h: 1, maxFracX: 0, maxFracY: 0, dx: 0, dy: 0 };
    }
    const baseScale = Math.max(1 / sourceWidth, 1 / sourceHeight);
    const scale = baseScale * zoom;
    const w = sourceWidth * scale;
    const h = sourceHeight * scale;
    const maxFracX = Math.max(0, (w - 1) / 2);
    const maxFracY = Math.max(0, (h - 1) / 2);
    const cx = Math.max(-maxFracX, Math.min(maxFracX, normX));
    const cy = Math.max(-maxFracY, Math.min(maxFracY, normY));
    return {
      w,
      h,
      maxFracX,
      maxFracY,
      clampedX: cx,
      clampedY: cy,
      dx: (1 - w) / 2 + cx,
      dy: (1 - h) / 2 + cy,
    };
  }

  function clampOffsets() {
    const p = getUnitPlacement();
    normX = p.clampedX;
    normY = p.clampedY;
  }

  function syncZoomControls() {
    if (els.zoomSlider) els.zoomSlider.value = String(zoom);
    if (els.zoomLabel) els.zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  }

  function applyTransformToPreviewSvg() {
    const imgEl = els.previewBox ? els.previewBox.querySelector('svg image') : null;
    if (!imgEl || !sourceWidth || !sourceHeight) return;

    const geo = shapes.getShapeGeometry
      ? shapes.getShapeGeometry(selectedShape)
      : { imgBox: { x: 9, y: 21, width: 82, height: 82 } };
    const box = geo.imgBox;
    const sqSide = Math.max(box.width, box.height);
    const sqX = box.x + (box.width - sqSide) / 2;
    const sqY = box.y + (box.height - sqSide) / 2;

    const p = getUnitPlacement();
    imgEl.setAttribute('preserveAspectRatio', 'none');
    imgEl.setAttribute('x', (sqX + p.dx * sqSide).toFixed(2));
    imgEl.setAttribute('y', (sqY + p.dy * sqSide).toFixed(2));
    imgEl.setAttribute('width', (p.w * sqSide).toFixed(2));
    imgEl.setAttribute('height', (p.h * sqSide).toFixed(2));
  }

  function renderLivePreview() {
    if (!previewObjectUrl) return;
    const label = `Preview of your photo as a ${shapes.SHAPE_LABELS[selectedShape] || 'bauble'} ornament`;
    els.previewBox.innerHTML = shapes.buildOrnamentSvg(selectedShape, previewObjectUrl, label);
    applyTransformToPreviewSvg();
    syncZoomControls();
  }

  function setZoom(nextZoom) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom) || 1));
    zoom = Math.round(clamped * 100) / 100;
    clampOffsets();
    applyTransformToPreviewSvg();
    syncZoomControls();
  }

  function resetAdjustments() {
    zoom = 1;
    normX = 0;
    normY = 0;
    applyTransformToPreviewSvg();
    syncZoomControls();
  }

  function selectShape(shape) {
    if (!cfg.ALLOWED_SHAPES.includes(shape)) return;
    selectedShape = shape;
    els.shapeBtns.forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.shape === shape));
    });
    renderLivePreview();
  }

  function canvasToBlob(canvas, mimeType, quality) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    });
  }

  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => {
        reject(new Error('We could not read that image. Please choose a JPEG, PNG, or WebP photo.'));
      };
      img.src = url;
    });
  }

  /* Render the user's zoomed & aligned square crop onto a clean <canvas>
   * (automatically strips EXIF/GPS metadata) and compress under 300 KB.
   */
  async function exportCroppedBlob() {
    if (!sourceImage || !sourceWidth || !sourceHeight) {
      throw new Error('Please pick a photo first.');
    }

    const p = getUnitPlacement();
    const maxDim = cfg.MAX_IMAGE_DIMENSION;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    async function tryEncode(size, mimeType) {
      canvas.width = size;
      canvas.height = size;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(sourceImage, p.dx * size, p.dy * size, p.w * size, p.h * size);

      const qualities = [0.85, 0.76, 0.66, 0.56, 0.46];
      for (const q of qualities) {
        const blob = await canvasToBlob(canvas, mimeType, q);
        if (blob && blob.type === mimeType && blob.size <= cfg.MAX_IMAGE_BYTES) {
          return { blob, width: size, height: size };
        }
      }
      return null;
    }

    // Prefer JPEG for maximum compatibility; if still too large, try WebP, then shrink dimensions
    const mimeOrder = ['image/jpeg', 'image/webp'];
    let curSize = maxDim;

    for (let attempt = 0; attempt < 4; attempt++) {
      for (const mime of mimeOrder) {
        const result = await tryEncode(curSize, mime);
        if (result) return result;
      }
      curSize = Math.max(240, Math.round(curSize * 0.8));
    }

    throw new Error('We could not shrink this photo small enough (under 300 KB). Please try another photo.');
  }

  async function handleFileSelected(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    showError('');
    setBusy(true, 'Preparing your photo…');

    try {
      const objectUrl = URL.createObjectURL(file);
      let img;
      try {
        img = await loadImageFromUrl(objectUrl);
      } catch (loadErr) {
        URL.revokeObjectURL(objectUrl);
        throw loadErr;
      }

      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        URL.revokeObjectURL(objectUrl);
        throw new Error('This photo seems empty. Please pick a different one.');
      }

      revokePreviewUrl();
      previewObjectUrl = objectUrl;
      sourceImage = img;
      sourceWidth = w;
      sourceHeight = h;
      zoom = 1;
      normX = 0;
      normY = 0;

      els.resizeInfo.textContent = 'Will be resized to 800×800 px (under 300 KB) with location info removed.';
      setStep(2);
      renderLivePreview();
    } catch (err) {
      showError(err && err.message ? err.message : 'Something went wrong reading your photo.');
      resetToPick();
    } finally {
      setBusy(false);
    }
  }

  function setTreeFull(full) {
    isTreeFull = Boolean(full);
    if (!els.fileInput) return;
    els.fileInput.disabled = isTreeFull || isUploading;
    if (els.btnSubmit) els.btnSubmit.disabled = isTreeFull || isUploading;
    const pickLabel = document.querySelector('.pick-photo-label');
    if (pickLabel) {
      pickLabel.style.opacity = isTreeFull ? '0.45' : '';
      pickLabel.style.pointerEvents = isTreeFull ? 'none' : '';
    }
  }

  async function handleSubmit() {
    if (isTreeFull) {
      showError('The tree is filled with 50 ornaments! Remove one in Manage Photos to add another.');
      return;
    }
    if (isUploading || !sourceImage) {
      showError('Please pick a photo first.');
      return;
    }

    showError('');
    setBusy(true, 'Hanging your ornament on the tree…');

    try {
      const { blob } = await exportCroppedBlob();
      await window.TREE_API.uploadOrnament(blob, selectedShape);
      setStep(3);
    } catch (err) {
      showError(err && err.message ? err.message : 'Could not send your photo. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function resetToPick() {
    revokePreviewUrl();
    sourceImage = null;
    sourceWidth = 0;
    sourceHeight = 0;
    zoom = 1;
    normX = 0;
    normY = 0;
    els.fileInput.value = '';
    els.previewBox.innerHTML = '';
    els.resizeInfo.textContent = '';
    syncZoomControls();
    showError('');
    setStep(1);
  }

  function bindPreviewDrag() {
    const box = els.previewBox;
    if (!box) return;

    box.addEventListener('pointerdown', (e) => {
      if (!sourceImage || isUploading) return;
      dragging = true;
      dragPointerId = e.pointerId;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragStartNormX = normX;
      dragStartNormY = normY;
      box.classList.add('is-dragging');
      if (box.setPointerCapture) {
        try {
          box.setPointerCapture(e.pointerId);
        } catch (_) {
          // ignore
        }
      }
      e.preventDefault();
    });

    box.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== dragPointerId) return;
      const rect = box.getBoundingClientRect();
      const approxSide = Math.max(80, Math.min(rect.width, rect.height) * 0.82);
      const dx = (e.clientX - dragStartX) / approxSide;
      const dy = (e.clientY - dragStartY) / approxSide;
      normX = dragStartNormX + dx;
      normY = dragStartNormY + dy;
      clampOffsets();
      applyTransformToPreviewSvg();
    });

    function endDrag(e) {
      if (!dragging || (e && e.pointerId !== undefined && e.pointerId !== dragPointerId)) return;
      dragging = false;
      dragPointerId = null;
      box.classList.remove('is-dragging');
    }

    box.addEventListener('pointerup', endDrag);
    box.addEventListener('pointercancel', endDrag);

    box.addEventListener(
      'wheel',
      (e) => {
        if (!sourceImage || isUploading) return;
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.1 : -0.1;
        setZoom(zoom + delta);
      },
      { passive: false }
    );
  }

  function init() {
    cacheElements();

    // Populate shape button thumbnails
    document.querySelectorAll('[data-shape-thumb]').forEach((el) => {
      el.innerHTML = shapes.buildShapeThumbSvg(el.dataset.shapeThumb);
    });

    els.fileInput.addEventListener('change', handleFileSelected);
    els.shapeBtns.forEach((btn) => {
      btn.addEventListener('click', () => selectShape(btn.dataset.shape));
    });
    if (els.zoomSlider) {
      els.zoomSlider.addEventListener('input', () => setZoom(els.zoomSlider.value));
    }
    if (els.zoomOutBtn) {
      els.zoomOutBtn.addEventListener('click', () => setZoom(zoom - ZOOM_STEP));
    }
    if (els.zoomInBtn) {
      els.zoomInBtn.addEventListener('click', () => setZoom(zoom + ZOOM_STEP));
    }
    if (els.resetAdjustBtn) {
      els.resetAdjustBtn.addEventListener('click', resetAdjustments);
    }
    bindPreviewDrag();

    els.btnChangePhoto.addEventListener('click', () => {
      resetToPick();
      els.fileInput.click();
    });
    els.btnSubmit.addEventListener('click', handleSubmit);
    els.btnUploadAnother.addEventListener('click', resetToPick);
  }

  window.TREE_UPLOAD = {
    init,
    reset: resetToPick,
    setTreeFull,
  };
})();
