/* Main Application Controller:
 * - View routing: home | upload | game
 * - Twinkling lights preference (warm | multi | off) saved in localStorage
 * - Tree rendering & pagination (1 to 100+ ornaments)
 * - Ornament lightbox modal with real Download button
 */
(function () {
  const cfg = window.TREE_CONFIG;
  const shapes = window.TREE_SHAPES;
  const LIGHTS_KEY = 'christmas-tree-lights';

  let ornaments = [];
  let currentPage = 0;
  let activeModalOrnament = null;
  let pendingDeleteOrnament = null;
  let pendingDeleteTrigger = null;
  let lastFocusedEl = null;

  const els = {};

  let use3DTree = false;
  let autoSpinEnabled = !(
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  function cacheElements() {
    els.views = {
      home: document.getElementById('view-home'),
      upload: document.getElementById('view-upload'),
      manage: document.getElementById('view-manage'),
      game: document.getElementById('view-game'),
    };
    els.manageSummary = document.getElementById('manage-summary');
    els.manageFeedback = document.getElementById('manage-feedback');
    els.manageList = document.getElementById('manage-list');
    els.manageEmpty = document.getElementById('manage-empty');
    els.modalManageBtn = document.getElementById('modal-manage-btn');
    els.deleteModal = document.getElementById('delete-confirm-modal');
    els.deleteModalPreview = document.getElementById('delete-modal-preview');
    els.deleteConfirmYes = document.getElementById('delete-confirm-yes');
    els.deleteConfirmCancel = document.getElementById('delete-confirm-cancel');
    els.tree3dContainer = document.getElementById('tree-3d-container');
    els.treeFallbackWrapper = document.getElementById('tree-fallback-wrapper');
    els.treeArt = document.getElementById('tree-art');
    els.ornamentsLayer = document.getElementById('ornaments-layer');
    els.btnSpinLeft = document.getElementById('btn-spin-left');
    els.btnSpinRight = document.getElementById('btn-spin-right');
    els.btnToggleSpin = document.getElementById('btn-toggle-spin');
    els.btnZoomIn = document.getElementById('btn-zoom-in');
    els.btnZoomOut = document.getElementById('btn-zoom-out');
    els.btnResetView = document.getElementById('btn-reset-view');
    els.treeStatus = document.getElementById('tree-status');
    els.pagerTop = document.getElementById('tree-pager-top');
    els.pagerBottom = document.getElementById('tree-pager-bottom');
    els.pagerInfoTop = document.getElementById('pager-info-top');
    els.pagerInfoBottom = document.getElementById('pager-info-bottom');
    els.lightsBtns = Array.from(document.querySelectorAll('[data-lights]'));

    els.modal = document.getElementById('ornament-modal');
    els.modalTitle = document.getElementById('modal-title');
    els.modalDisplay = document.getElementById('modal-ornament-display');
    els.modalMeta = document.getElementById('modal-meta');
    els.modalCloseBtn = document.getElementById('modal-close-btn');
    els.modalDownloadBtn = document.getElementById('modal-download-btn');
    els.modalDownloadStatus = document.getElementById('modal-download-status');
  }

  function showView(viewName) {
    Object.keys(els.views).forEach((name) => {
      const isActive = name === viewName;
      els.views[name].hidden = !isActive;
      els.views[name].classList.toggle('view-active', isActive);
    });

    if (viewName === 'game') {
      if (window.TREE_GAME) window.TREE_GAME.onEnter();
      if (window.TREE_MUSIC) window.TREE_MUSIC.setTrack('game');
    } else {
      if (window.TREE_GAME) window.TREE_GAME.onLeave();
      if (window.TREE_MUSIC) window.TREE_MUSIC.setTrack('tree');
    }

    if (viewName === 'home') {
      loadOrnaments();
      if (use3DTree && window.TREE_3D) {
        setTimeout(() => window.TREE_3D.handleResize(), 40);
      }
    } else if (viewName === 'manage') {
      renderManageView();
      loadOrnaments().then(() => renderManageView());
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function applyLightsMode(mode) {
    const valid = ['warm', 'multi', 'off'].includes(mode) ? mode : 'warm';
    document.body.classList.remove('lights-warm', 'lights-multi', 'lights-off');
    document.body.classList.add(`lights-${valid}`);

    els.lightsBtns.forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.lights === valid));
    });

    if (use3DTree && window.TREE_3D) {
      window.TREE_3D.applyLightsMode(valid);
    }

    try {
      localStorage.setItem(LIGHTS_KEY, valid);
    } catch (_) {
      // Ignore storage errors in private browsing
    }
  }

  function initLights() {
    let saved = 'warm';
    try {
      const v = localStorage.getItem(LIGHTS_KEY);
      if (v) saved = v;
    } catch (_) {
      // ignore
    }
    applyLightsMode(saved);
    els.lightsBtns.forEach((btn) => {
      btn.addEventListener('click', () => applyLightsMode(btn.dataset.lights));
    });
  }

  function setTreeStatus(text) {
    if (!text) {
      els.treeStatus.hidden = true;
      els.treeStatus.textContent = '';
      return;
    }
    els.treeStatus.textContent = text;
    els.treeStatus.hidden = false;
  }

  function renderTreePage() {
    const perPage = cfg.ORNAMENTS_PER_PAGE;
    const total = ornaments.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    currentPage = Math.max(0, Math.min(currentPage, totalPages - 1));

    els.ornamentsLayer.innerHTML = '';

    // Show/hide pagers only when more than 1 page
    const showPager = totalPages > 1;
    els.pagerTop.hidden = !showPager;
    els.pagerBottom.hidden = !showPager;

    if (showPager) {
      const label = `Tree ${currentPage + 1} of ${totalPages} (${total} ornaments)`;
      els.pagerInfoTop.textContent = label;
      els.pagerInfoBottom.textContent = label;

      document.querySelectorAll('[data-page-dir="-1"]').forEach((b) => {
        b.disabled = currentPage === 0;
      });
      document.querySelectorAll('[data-page-dir="1"]').forEach((b) => {
        b.disabled = currentPage >= totalPages - 1;
      });
    }

    if (total === 0) {
      setTreeStatus('Be the first to hang a photo on our tree! Tap "Add a Photo" above.');
      if (use3DTree && window.TREE_3D) {
        window.TREE_3D.setOrnaments([]);
        return;
      }
      const decorSlots = [0, 1, 2, 3, 4, 5, 8, 9, 10];
      decorSlots.forEach((slotIdx, i) => {
        const slot = shapes.TREE_SLOTS[slotIdx];
        const div = document.createElement('div');
        div.className = 'ornament-decor';
        div.style.left = `${slot.x}%`;
        div.style.top = `${slot.y}%`;
        div.innerHTML = shapes.buildDecorBaubleSvg(shapes.DECOR_COLORS[i % shapes.DECOR_COLORS.length]);
        els.ornamentsLayer.appendChild(div);
      });
      return;
    }

    setTreeStatus('');
    const start = currentPage * perPage;
    const slice = ornaments.slice(start, start + perPage);

    if (use3DTree && window.TREE_3D) {
      window.TREE_3D.setOrnaments(slice);
      return;
    }

    slice.forEach((orn, idx) => {
      const slot = shapes.TREE_SLOTS[idx % shapes.TREE_SLOTS.length];
      const shapeName = shapes.SHAPE_LABELS[orn.shape] || 'Bauble';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ornament-btn';
      btn.style.left = `${slot.x}%`;
      btn.style.top = `${slot.y}%`;
      btn.setAttribute('aria-label', `Open ${shapeName} photo ornament #${start + idx + 1}`);
      btn.innerHTML = shapes.buildOrnamentSvg(
        orn.shape,
        orn.publicUrl,
        `Family photo ornament (${shapeName})`
      );
      btn.addEventListener('click', () => openModal(orn, btn));
      els.ornamentsLayer.appendChild(btn);
    });
  }

  async function loadOrnaments() {
    if (ornaments.length === 0) {
      setTreeStatus('Loading our family tree…');
    }

    try {
      const rows = await window.TREE_API.fetchApprovedOrnaments();
      ornaments = rows;
      renderTreePage();
    } catch (err) {
      console.error(err);
      setTreeStatus(err && err.message ? err.message : 'Could not load ornaments right now.');
    }
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  function openModal(ornament, triggerEl) {
    activeModalOrnament = ornament;
    lastFocusedEl = triggerEl || document.activeElement;

    const shapeName = shapes.SHAPE_LABELS[ornament.shape] || 'Bauble';
    els.modalTitle.textContent = `${shapeName} Ornament`;
    els.modalDisplay.innerHTML = shapes.buildOrnamentSvg(
      ornament.shape,
      ornament.publicUrl,
      `Enlarged ${shapeName} family photo ornament`
    );

    const dateStr = formatDate(ornament.created_at);
    els.modalMeta.textContent = dateStr ? `Added ${dateStr}` : '';
    els.modalDownloadStatus.textContent = '';

    els.modal.hidden = false;
    els.modalCloseBtn.focus();
  }

  function closeModal() {
    if (els.modal.hidden) return;
    els.modal.hidden = true;
    activeModalOrnament = null;
    els.modalDisplay.innerHTML = '';
    els.modalDownloadStatus.textContent = '';
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  function setManageFeedback(message, isError = false) {
    if (!els.manageFeedback) return;
    if (!message) {
      els.manageFeedback.hidden = true;
      els.manageFeedback.textContent = '';
      els.manageFeedback.classList.remove('is-error');
      return;
    }
    els.manageFeedback.textContent = message;
    els.manageFeedback.classList.toggle('is-error', Boolean(isError));
    els.manageFeedback.hidden = false;
  }

  async function downloadOrnamentFile(ornament, statusCb) {
    if (!ornament || !ornament.publicUrl) return;
    if (statusCb) statusCb('Saving photo…');

    const pathParts = (ornament.image_path || 'ornament.jpg').split('.');
    const ext = pathParts.length > 1 ? pathParts.pop().toLowerCase() : 'jpg';
    const fileName = `christmas-ornament-${ornament.id || 'photo'}.${ext}`;

    try {
      const response = await fetch(ornament.publicUrl, { mode: 'cors' });
      if (!response.ok) throw new Error('Could not fetch the photo.');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      if (statusCb) statusCb('Photo saved!');
    } catch (err) {
      console.error('Download error:', err);
      window.open(ornament.publicUrl, '_blank', 'noopener,noreferrer');
      if (statusCb) {
        statusCb('Opened the photo in a new tab. Right-click or press and hold to save it.');
      }
    }
  }

  function openDeleteConfirm(ornament, triggerEl) {
    if (!els.deleteModal || !ornament) return;
    pendingDeleteOrnament = ornament;
    pendingDeleteTrigger = triggerEl || document.activeElement;
    els.deleteModalPreview.innerHTML = shapes.buildOrnamentSvg(
      ornament.shape,
      ornament.publicUrl,
      'Photo to be removed'
    );
    els.deleteConfirmYes.disabled = false;
    els.deleteConfirmCancel.disabled = false;
    els.deleteModal.hidden = false;
    els.deleteConfirmCancel.focus();
  }

  function closeDeleteConfirm() {
    if (!els.deleteModal || els.deleteModal.hidden) return;
    els.deleteModal.hidden = true;
    els.deleteModalPreview.innerHTML = '';
    pendingDeleteOrnament = null;
    if (pendingDeleteTrigger && typeof pendingDeleteTrigger.focus === 'function') {
      pendingDeleteTrigger.focus();
    }
    pendingDeleteTrigger = null;
  }

  async function confirmDeleteOrnament() {
    if (!pendingDeleteOrnament) return;
    const orn = pendingDeleteOrnament;
    els.deleteConfirmYes.disabled = true;
    els.deleteConfirmCancel.disabled = true;
    setManageFeedback('');

    try {
      await window.TREE_API.deleteOrnament(orn.id, orn.image_path);
      ornaments = ornaments.filter((o) => o.id !== orn.id);
      closeDeleteConfirm();
      setManageFeedback('Photo removed from the tree.', false);
      renderManageView();
      renderTreePage();
    } catch (err) {
      closeDeleteConfirm();
      setManageFeedback(err && err.message ? err.message : 'Could not remove this photo.', true);
    }
  }

  function renderManageView() {
    if (!els.manageList) return;
    els.manageList.innerHTML = '';

    const total = ornaments.length;
    els.manageSummary.textContent =
      total === 0
        ? 'No photos on the tree yet'
        : total === 1
          ? '1 photo ornament on the tree'
          : `${total} photo ornaments on the tree`;

    els.manageEmpty.hidden = total > 0;
    if (total === 0) return;

    ornaments.forEach((orn, idx) => {
      const card = document.createElement('article');
      card.className = 'manage-item';

      const shapeName = shapes.SHAPE_LABELS[orn.shape] || 'Bauble';
      const dateStr = formatDate(orn.created_at) || 'Recently added';

      const shapeOptionsHtml = cfg.ALLOWED_SHAPES.map(
        (s) =>
          `<option value="${s}"${s === orn.shape ? ' selected' : ''}>${shapes.SHAPE_LABELS[s] || s}</option>`
      ).join('');

      card.innerHTML = `
        <div class="manage-item-top">
          <div class="manage-thumb">${shapes.buildOrnamentSvg(orn.shape, orn.publicUrl, `Ornament ${idx + 1}`)}</div>
          <div class="manage-meta">
            <h3 class="manage-item-title">Ornament #${idx + 1} (${shapeName})</h3>
            <p class="manage-item-date">Added ${dateStr}</p>
            <div class="manage-shape-row">
              <label class="manage-shape-label" for="shape-sel-${orn.id}">Shape:</label>
              <select id="shape-sel-${orn.id}" class="manage-shape-select">
                ${shapeOptionsHtml}
              </select>
            </div>
          </div>
        </div>
        <div class="manage-item-actions">
          <button type="button" class="btn btn-secondary btn-save-shape">Save Shape</button>
          <button type="button" class="btn btn-outline btn-dl-item">⬇️ Download</button>
          <button type="button" class="btn btn-danger btn-remove-item">🗑️ Remove</button>
        </div>
        <div class="manage-confirm-row" hidden>
          <span>Remove this photo from the tree?</span>
          <div class="manage-confirm-btns">
            <button type="button" class="btn btn-danger btn-confirm-yes">Yes, Remove</button>
            <button type="button" class="btn btn-outline btn-confirm-no">Cancel</button>
          </div>
        </div>
      `;

      const selectEl = card.querySelector('.manage-shape-select');
      const thumbEl = card.querySelector('.manage-thumb');
      const saveBtn = card.querySelector('.btn-save-shape');
      const dlBtn = card.querySelector('.btn-dl-item');
      const removeBtn = card.querySelector('.btn-remove-item');
      const confirmRow = card.querySelector('.manage-confirm-row');
      const yesBtn = card.querySelector('.btn-confirm-yes');
      const noBtn = card.querySelector('.btn-confirm-no');

      // Live preview when changing shape dropdown
      selectEl.addEventListener('change', () => {
        thumbEl.innerHTML = shapes.buildOrnamentSvg(
          selectEl.value,
          orn.publicUrl,
          `Preview ornament ${idx + 1}`
        );
      });

      saveBtn.addEventListener('click', async () => {
        const nextShape = selectEl.value;
        saveBtn.disabled = true;
        setManageFeedback('');
        try {
          await window.TREE_API.updateOrnamentShape(orn.id, nextShape);
          orn.shape = nextShape;
          setManageFeedback(`Updated Ornament #${idx + 1} to ${shapes.SHAPE_LABELS[nextShape]}!`);
          renderManageView();
          renderTreePage();
        } catch (err) {
          setManageFeedback(err && err.message ? err.message : 'Could not update this photo.', true);
          selectEl.value = orn.shape;
          thumbEl.innerHTML = shapes.buildOrnamentSvg(orn.shape, orn.publicUrl, `Ornament ${idx + 1}`);
        } finally {
          saveBtn.disabled = false;
        }
      });

      dlBtn.addEventListener('click', async () => {
        dlBtn.disabled = true;
        await downloadOrnamentFile(orn, (msg) => setManageFeedback(msg, false));
        dlBtn.disabled = false;
      });

      removeBtn.addEventListener('click', () => {
        openDeleteConfirm(orn, removeBtn);
      });

      els.manageList.appendChild(card);
    });
  }

  /* Actually downloads the file (blob -> object URL -> <a download>).
   * Avoids cross-origin download attribute being ignored by browsers.
   */
  async function handleDownload() {
    if (!activeModalOrnament || !activeModalOrnament.publicUrl) return;
    els.modalDownloadBtn.disabled = true;
    await downloadOrnamentFile(activeModalOrnament, (msg) => {
      els.modalDownloadStatus.textContent = msg;
    });
    els.modalDownloadBtn.disabled = false;
  }

  function init() {
    cacheElements();

    // Try initializing the interactive 3D Three.js tree; fall back gracefully to 2D SVG if WebGL is unavailable
    if (window.TREE_3D && els.tree3dContainer) {
      use3DTree = window.TREE_3D.init(els.tree3dContainer, (orn) => openModal(orn));
    }
    if (use3DTree) {
      els.treeFallbackWrapper.hidden = true;
      els.tree3dContainer.hidden = false;
      window.TREE_3D.setAutoSpin(autoSpinEnabled);
      if (els.btnToggleSpin) {
        els.btnToggleSpin.setAttribute('aria-pressed', String(autoSpinEnabled));
        els.btnToggleSpin.textContent = autoSpinEnabled ? '⏸ Pause Spin' : '▶ Auto-Spin';
      }
      if (els.btnSpinLeft) {
        els.btnSpinLeft.addEventListener('click', () => window.TREE_3D.spinBy(-Math.PI / 3));
      }
      if (els.btnSpinRight) {
        els.btnSpinRight.addEventListener('click', () => window.TREE_3D.spinBy(Math.PI / 3));
      }
      if (els.btnZoomIn) {
        els.btnZoomIn.addEventListener('click', () => window.TREE_3D.zoomBy(-0.18));
      }
      if (els.btnZoomOut) {
        els.btnZoomOut.addEventListener('click', () => window.TREE_3D.zoomBy(0.18));
      }
      if (els.btnResetView) {
        els.btnResetView.addEventListener('click', () => window.TREE_3D.resetView());
      }
      if (els.btnToggleSpin) {
        els.btnToggleSpin.addEventListener('click', () => {
          autoSpinEnabled = !autoSpinEnabled;
          window.TREE_3D.setAutoSpin(autoSpinEnabled);
          els.btnToggleSpin.setAttribute('aria-pressed', String(autoSpinEnabled));
          els.btnToggleSpin.textContent = autoSpinEnabled ? '⏸ Pause Spin' : '▶ Auto-Spin';
        });
      }
    } else {
      els.tree3dContainer.hidden = true;
      els.treeFallbackWrapper.hidden = false;
      els.treeArt.innerHTML = shapes.buildTreeSvg();
      const ctrlBar = document.querySelector('.tree-controls-bar');
      const hint = document.querySelector('.spin-hint');
      if (ctrlBar) ctrlBar.hidden = true;
      if (hint) hint.hidden = true;
    }

    // Initialize twinkling lights
    initLights();

    // Music toggle button (We Wish You a Merry Christmas on tree, Jingle Bells on game)
    const musicBtn = document.getElementById('btn-music-toggle');
    if (musicBtn && window.TREE_MUSIC) {
      const syncMusicBtn = () => {
        const isMuted = window.TREE_MUSIC.isMuted();
        musicBtn.setAttribute('aria-pressed', String(!isMuted));
        musicBtn.textContent = isMuted ? '🔇 Music Off' : '🎵 Music On';
      };
      syncMusicBtn();
      musicBtn.addEventListener('click', () => {
        window.TREE_MUSIC.toggleMute();
        syncMusicBtn();
      });
      window.TREE_MUSIC.onChange(syncMusicBtn);
    }

    // Navigation buttons
    document.getElementById('btn-go-upload').addEventListener('click', () => {
      if (window.TREE_UPLOAD) window.TREE_UPLOAD.reset();
      showView('upload');
    });
    const goManageBtn = document.getElementById('btn-go-manage');
    if (goManageBtn) {
      goManageBtn.addEventListener('click', () => {
        setManageFeedback('');
        showView('manage');
      });
    }
    const manageUploadBtn = document.getElementById('btn-manage-upload');
    if (manageUploadBtn) {
      manageUploadBtn.addEventListener('click', () => {
        if (window.TREE_UPLOAD) window.TREE_UPLOAD.reset();
        showView('upload');
      });
    }
    document.getElementById('btn-go-game').addEventListener('click', () => {
      showView('game');
    });
    if (els.modalManageBtn) {
      els.modalManageBtn.addEventListener('click', () => {
        closeModal();
        setManageFeedback('');
        showView('manage');
      });
    }
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => showView(btn.dataset.nav));
    });

    // Pagination buttons
    document.querySelectorAll('[data-page-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = Number(btn.dataset.pageDir);
        currentPage += dir;
        renderTreePage();
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
    });

    // Modal handlers
    els.modalCloseBtn.addEventListener('click', closeModal);
    document.querySelectorAll('[data-close-modal="true"]').forEach((el) => {
      el.addEventListener('click', closeModal);
    });
    els.modalDownloadBtn.addEventListener('click', handleDownload);
    if (els.deleteConfirmYes) {
      els.deleteConfirmYes.addEventListener('click', confirmDeleteOrnament);
    }
    document.querySelectorAll('[data-close-delete-modal="true"]').forEach((el) => {
      el.addEventListener('click', closeDeleteConfirm);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (els.deleteModal && !els.deleteModal.hidden) {
          closeDeleteConfirm();
        } else if (!els.modal.hidden) {
          closeModal();
        }
      }
    });

    // Init upload & game modules
    if (window.TREE_UPLOAD) window.TREE_UPLOAD.init();
    if (window.TREE_GAME) window.TREE_GAME.init();

    // Load ornaments immediately
    loadOrnaments();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
