/* Photo Upload Flow:
 *   1. Pick photo
 *   2. Resize/compress in-browser to max 800px, under 300 KB (strips EXIF/location metadata)
 *   3. Pick shape with live SVG preview
 *   4. "Hang it on the tree" -> upload with random UUID filename
 *   5. Friendly confirmation that it is now hanging on the tree
 */
(function () {
  const cfg = window.TREE_CONFIG;
  const shapes = window.TREE_SHAPES;

  let selectedShape = 'sphere';
  let processedBlob = null;
  let previewObjectUrl = null;
  let isUploading = false;
  let isTreeFull = false;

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
    els.btnSubmit.disabled = busy;
    els.btnChangePhoto.disabled = busy;
    els.fileInput.disabled = busy;
    els.shapeBtns.forEach((b) => {
      b.disabled = busy;
    });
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

  function renderLivePreview() {
    if (!previewObjectUrl) return;
    const label = `Preview of your photo as a ${shapes.SHAPE_LABELS[selectedShape] || 'bauble'} ornament`;
    els.previewBox.innerHTML = shapes.buildOrnamentSvg(selectedShape, previewObjectUrl, label);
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

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('We could not read that image. Please choose a JPEG, PNG, or WebP photo.'));
      };
      img.src = url;
    });
  }

  /* Resize photo onto a clean <canvas> (automatically strips EXIF/GPS metadata)
   * and compress under 300 KB, max 800px on the longest side.
   */
  async function resizeAndCompress(file) {
    const img = await loadImageFromFile(file);
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (!width || !height) {
      throw new Error('This photo seems empty. Please pick a different one.');
    }

    const maxDim = cfg.MAX_IMAGE_DIMENSION;
    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    async function tryEncode(w, h, mimeType) {
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      const qualities = [0.85, 0.76, 0.66, 0.56, 0.46];
      for (const q of qualities) {
        const blob = await canvasToBlob(canvas, mimeType, q);
        if (blob && blob.type === mimeType && blob.size <= cfg.MAX_IMAGE_BYTES) {
          return { blob, width: w, height: h };
        }
      }
      return null;
    }

    // Prefer JPEG for maximum compatibility; if still too large, try WebP, then shrink dimensions
    const mimeOrder = ['image/jpeg', 'image/webp'];
    let curW = width;
    let curH = height;

    for (let attempt = 0; attempt < 4; attempt++) {
      for (const mime of mimeOrder) {
        const result = await tryEncode(curW, curH, mime);
        if (result) return result;
      }
      curW = Math.max(240, Math.round(curW * 0.8));
      curH = Math.max(240, Math.round(curH * 0.8));
    }

    throw new Error('We could not shrink this photo small enough (under 300 KB). Please try another photo.');
  }

  async function handleFileSelected(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    showError('');
    setBusy(true, 'Preparing your photo…');

    try {
      const { blob, width, height } = await resizeAndCompress(file);
      revokePreviewUrl();
      processedBlob = blob;
      previewObjectUrl = URL.createObjectURL(blob);

      const kb = Math.max(1, Math.round(blob.size / 1024));
      els.resizeInfo.textContent = `Ready to hang! Resized to ${width}×${height} px (${kb} KB). Location info removed.`;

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
    if (isUploading || !processedBlob) {
      showError('Please pick a photo first.');
      return;
    }

    showError('');
    setBusy(true, 'Hanging your ornament on the tree…');

    try {
      await window.TREE_API.uploadOrnament(processedBlob, selectedShape);
      setStep(3);
    } catch (err) {
      showError(err && err.message ? err.message : 'Could not send your photo. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function resetToPick() {
    revokePreviewUrl();
    processedBlob = null;
    els.fileInput.value = '';
    els.previewBox.innerHTML = '';
    els.resizeInfo.textContent = '';
    showError('');
    setStep(1);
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
