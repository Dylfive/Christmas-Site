/* Main Application Controller:
 * - View routing: home | upload | manage | game
 * - Twinkling lights preference saved in localStorage
 * - Pixel & ASCII growth stages (0-5 tiny, 6-12 small, 13-30 medium, 31-50 large, capped at 50)
 * - Ornament lightbox modal with real Download button
 */
(function () {
  const cfg = window.TREE_CONFIG;
  const shapes = window.TREE_SHAPES;
  const LIGHTS_KEY = 'christmas-tree-lights';

  let ornaments = [];
  let activeModalOrnament = null;
  let pendingDeleteOrnament = null;
  let pendingDeleteTrigger = null;
  let lastFocusedEl = null;

  const els = {};

  let useRetroTree = false;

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
    els.treeRetroShell = document.getElementById('tree-retro-shell');
    els.treeRetroContainer = document.getElementById('tree-retro-container');
    els.growthStageBadge = document.getElementById('growth-stage-badge');
    els.growthCountLabel = document.getElementById('growth-count-label');
    els.growthFill = document.getElementById('growth-fill');
    els.treeStatus = document.getElementById('tree-status');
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
      if (window.TREE_RETRO) {
        window.TREE_RETRO.setActive(true);
      }
    } else if (viewName === 'manage') {
      if (window.TREE_RETRO) window.TREE_RETRO.setActive(false);
      renderManageView();
      loadOrnaments().then(() => renderManageView());
    } else if (viewName === 'upload') {
      if (window.TREE_RETRO) window.TREE_RETRO.setActive(false);
      syncUploadFullNotice();
    } else {
      if (window.TREE_RETRO) window.TREE_RETRO.setActive(false);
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

    if (useRetroTree && window.TREE_RETRO) {
      window.TREE_RETRO.applyLightsMode(valid);
    }

    try {
      localStorage.setItem(LIGHTS_KEY, valid);
    } catch (_) {
      // Ignore storage errors in private browsing
    }
  }

  function syncUploadFullNotice() {
    const isFull = ornaments.length >= cfg.MAX_ORNAMENTS;
    const notice = document.getElementById('upload-full-notice');
    if (notice) notice.hidden = !isFull;
    if (window.TREE_UPLOAD && typeof window.TREE_UPLOAD.setTreeFull === 'function') {
      window.TREE_UPLOAD.setTreeFull(isFull);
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
    const maxOrns = cfg.MAX_ORNAMENTS || 50;
    const realCapped = Math.min(maxOrns, ornaments.length);
    const activeStageObj = cfg.getStageForCount(realCapped);
    const stageId = activeStageObj.id;

    // Update growth bar & cap progress
    if (els.growthStageBadge) {
      els.growthStageBadge.textContent = `${activeStageObj.icon} ${activeStageObj.name}`;
      els.growthStageBadge.classList.toggle('is-full', realCapped >= maxOrns);
    }
    if (els.growthCountLabel) {
      els.growthCountLabel.textContent =
        realCapped >= maxOrns ? '🎉 Tree Filled! (50 / 50)' : `${realCapped} / ${maxOrns} ornaments`;
    }
    if (els.growthFill) {
      els.growthFill.style.width = `${Math.round((realCapped / maxOrns) * 100)}%`;
    }

    const displayList = ornaments.slice(0, maxOrns);

    // Status message
    if (ornaments.length === 0) {
      setTreeStatus(
        'Our little Charlie Brown tree is ready! Tap "Add a Photo" above to hang the first ornament.'
      );
    } else if (ornaments.length >= maxOrns) {
      setTreeStatus('🎄 Tree Filled! All 50 ornament spots on the tree are full.');
    } else {
      setTreeStatus('');
    }

    if (useRetroTree && window.TREE_RETRO) {
      window.TREE_RETRO.setOrnaments(displayList, stageId, realCapped);
    }
  }

  async function loadOrnaments() {
    if (ornaments.length === 0) {
      setTreeStatus('Loading our family tree…');
    }

    try {
      const rows = await window.TREE_API.fetchApprovedOrnaments();
      ornaments = rows;
      renderTreePage();
      syncUploadFullNotice();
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

    if (window.TREE_RETRO && els.treeRetroContainer) {
      useRetroTree = window.TREE_RETRO.init(els.treeRetroContainer, (orn, btn) => openModal(orn, btn));
      window.TREE_RETRO.setBulbGlow(200);
      window.TREE_RETRO.setActive(true);
    }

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
