/**
 * js/main.js
 * Input handling, HUD synchronization, screen/overlay lifecycle, persistence,
 * and requestAnimationFrame loop for Orrery: Bimetallic.
 */
(function (root) {
  'use strict';

  const Orrery = (root.Orrery = root.Orrery || {});
  const STORAGE_KEY = 'orrery_bimetallic_progress_v1';

  const engine = new Orrery.GameEngine(Orrery.LEVELS, Orrery.CONSTANTS);
  const sound = new Orrery.SoundEngine();

  const canvas = document.getElementById('game-canvas');
  const renderer = new Orrery.ArenaRenderer(canvas, Orrery.CONSTANTS);

  // DOM References
  const els = {
    levelNum: document.getElementById('hud-level-num'),
    levelName: document.getElementById('hud-level-name'),
    latchPips: document.getElementById('hud-latch-pips'),
    latchCount: document.getElementById('hud-latch-count'),

    switchPanel: document.getElementById('hud-switch-panel'),
    switchLabel: document.getElementById('hud-switch-label'),
    switchDelta: document.getElementById('hud-switch-delta'),
    switchCurrent: document.getElementById('hud-switch-current'),
    switchTarget: document.getElementById('hud-switch-target'),
    thermalFill: document.getElementById('hud-thermal-fill'),
    thermalTarget: document.getElementById('hud-thermal-target'),

    crumblePanel: document.getElementById('hud-crumble-panel'),
    crumbleText: document.getElementById('hud-crumble-text'),
    crumbleFill: document.getElementById('hud-crumble-fill'),

    toast: document.getElementById('arena-toast'),

    btnPause: document.getElementById('btn-pause'),
    iconPause: document.getElementById('icon-pause'),
    btnRestart: document.getElementById('btn-restart'),
    btnLevels: document.getElementById('btn-levels'),
    btnMute: document.getElementById('btn-mute'),
    iconMute: document.getElementById('icon-mute'),
    btnMotion: document.getElementById('btn-motion'),

    overlayStart: document.getElementById('overlay-start'),
    overlayLevels: document.getElementById('overlay-levels'),
    overlayPause: document.getElementById('overlay-pause'),
    overlayComplete: document.getElementById('overlay-complete'),
    overlayGameOver: document.getElementById('overlay-gameover'),

    levelSelectGrid: document.getElementById('level-select-grid'),
    pauseLevelDesc: document.getElementById('pause-level-desc'),
    completeCrest: document.getElementById('complete-crest'),
    completeHeading: document.getElementById('complete-heading'),
    completeStats: document.getElementById('complete-stats'),
    btnNextLevel: document.getElementById('btn-next-level'),
    gameoverReason: document.getElementById('gameover-reason'),
  };

  // Input State
  const keysDown = new Set();
  const pointerDirs = { up: false, down: false, left: false, right: false };
  let heatHoldDir = 0;
  let heatHoldTimer = 0;
  let levelSelectReturnTarget = 'start';
  let toastTimeout = null;

  // Reduced Motion initialization (respects OS/browser preference)
  const motionQuery = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let reducedMotion = motionQuery ? motionQuery.matches : false;
  applyReducedMotion(reducedMotion);

  if (motionQuery && motionQuery.addEventListener) {
    motionQuery.addEventListener('change', (e) => {
      applyReducedMotion(e.matches);
    });
  }

  function applyReducedMotion(enabled) {
    reducedMotion = Boolean(enabled);
    renderer.setReducedMotion(reducedMotion);
    els.btnMotion.setAttribute('aria-pressed', String(reducedMotion));
  }

  // Persistence Helpers
  function loadSavedProgress() {
    try {
      const raw = root.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        engine.loadProgress(JSON.parse(raw));
      }
    } catch (_err) {
      // Ignore storage errors under restricted file:// contexts
    }
  }

  function saveProgress() {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(engine.getProgressSnapshot()));
    } catch (_err) {
      // Ignore storage errors
    }
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      els.toast.classList.remove('visible');
    }, 2200);
  }

  // Overlay Management
  function syncOverlays() {
    const status = engine.state.status;
    els.overlayStart.dataset.visible = String(status === 'start');
    els.overlayPause.dataset.visible = String(status === 'paused');
    els.overlayComplete.dataset.visible = String(
      status === 'level_complete' || status === 'victory'
    );
    els.overlayGameOver.dataset.visible = String(status === 'game_over');

    if (status === 'paused') {
      els.pauseLevelDesc.textContent = `Chamber 0${engine.state.currentLevelId}: ${engine.state.levelName} — ${engine.state.levelHint}`;
      els.iconPause.textContent = '▶';
    } else {
      els.iconPause.textContent = '❚❚';
    }

    if (status === 'level_complete' || status === 'victory') {
      const isFinal = status === 'victory';
      els.completeCrest.textContent = isFinal ? 'ALL CHAMBERS CALIBRATED' : 'CIRCUIT CALIBRATED';
      els.completeHeading.textContent = isFinal ? 'Orrery Restored!' : `${engine.state.levelName} Cleared`;
      els.completeStats.textContent = isFinal
        ? `Final chamber completed in ${engine.state.elapsedTime.toFixed(1)}s with ${engine.state.collisions.armHits} arm impacts. Every celestial lock is now open.`
        : `Completed in ${engine.state.elapsedTime.toFixed(1)}s · Arm impacts: ${engine.state.collisions.armHits}`;
      els.btnNextLevel.style.display = isFinal ? 'none' : 'inline-flex';
    }

    if (status === 'game_over') {
      els.gameoverReason.textContent = engine.state.gameOverReason || 'Craft lost in the void.';
    }
  }

  function openLevelSelect(returnTarget) {
    levelSelectReturnTarget = returnTarget;
    if (engine.state.status === 'playing') {
      engine.pause();
    }
    renderLevelSelectGrid();
    els.overlayLevels.dataset.visible = 'true';
  }

  function closeLevelSelect() {
    els.overlayLevels.dataset.visible = 'false';
    if (levelSelectReturnTarget === 'playing' && engine.state.status === 'paused') {
      engine.resume();
    }
    syncOverlays();
  }

  function renderLevelSelectGrid() {
    const cs = engine.state.completionStatus;
    els.levelSelectGrid.innerHTML = '';

    Orrery.LEVELS.forEach((lvl, idx) => {
      const unlocked = idx <= cs.unlockedLevelIndex;
      const completed = cs.completedLevels.includes(lvl.id);
      const best = cs.bestTimes[lvl.id];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-tile-btn${completed ? ' completed' : ''}`;
      btn.disabled = !unlocked;

      const statusText = !unlocked
        ? 'Locked'
        : completed
          ? `Cleared${best !== undefined ? ` · ${best.toFixed(1)}s` : ''}`
          : 'Ready';

      btn.innerHTML = `
        <span class="level-tile-num">CHAMBER 0${lvl.id}</span>
        <span class="level-tile-name">${lvl.name}</span>
        <span class="level-tile-status">${statusText}</span>
      `;

      btn.addEventListener('click', () => {
        sound.ensureContext();
        els.overlayLevels.dataset.visible = 'false';
        startLevel(idx);
      });

      els.levelSelectGrid.appendChild(btn);
    });
  }

  function startLevel(index) {
    engine.loadLevel(index, 'playing');
    renderer.particles.length = 0;
    syncOverlays();
    syncHUD();
    showToast(`0${engine.state.currentLevelId}: ${engine.state.levelName}`);
  }

  // HUD Synchronization
  function syncHUD() {
    const st = engine.state;
    const cs = st.completionStatus;

    els.levelNum.textContent = `0${st.currentLevelId} / 0${Orrery.LEVELS.length}`;
    els.levelName.textContent = st.levelName;
    els.latchCount.textContent = `${cs.latchesActive} / ${cs.latchesTotal}`;

    // Rebuild latch pips only when switch count changes
    if (els.latchPips.childElementCount !== st.switches.length) {
      els.latchPips.innerHTML = '';
      for (let i = 0; i < st.switches.length; i++) {
        const pip = document.createElement('span');
        pip.className = 'latch-pip';
        els.latchPips.appendChild(pip);
      }
    }
    st.switches.forEach((sw, i) => {
      const pip = els.latchPips.children[i];
      if (pip) pip.classList.toggle('active', sw.latched);
    });

    // Selected switch readout (nearest in range, or first unlatched switch preview)
    const activeSw = engine.getNearestSwitch();
    const previewSw = activeSw || st.switches.find((s) => !s.latched) || st.switches[0] || null;

    if (previewSw) {
      const diff = previewSw.targetTemp - previewSw.temp;
      els.switchPanel.classList.toggle('in-range', Boolean(activeSw));
      els.switchPanel.classList.toggle('matched', previewSw.latched);

      els.switchLabel.textContent = activeSw
        ? `${previewSw.label.toUpperCase()} (IN RANGE)`
        : `${previewSw.label.toUpperCase()} (MOVE NEAR)`;
      els.switchCurrent.textContent = `${previewSw.temp}°`;
      els.switchTarget.textContent = `TGT ${previewSw.targetTemp}°`;

      if (previewSw.latched) {
        els.switchDelta.textContent = 'LOCKED';
        els.switchDelta.style.color = 'var(--exact-emerald)';
      } else if (diff > 0) {
        els.switchDelta.textContent = `Need +${diff}°`;
        els.switchDelta.style.color = 'var(--cool-cyan)';
      } else {
        els.switchDelta.textContent = `Need ${diff}°`;
        els.switchDelta.style.color = 'var(--hot-coral)';
      }

      const pct = (previewSw.temp / previewSw.maxTemp) * 100;
      const tgtPct = (previewSw.targetTemp / previewSw.maxTemp) * 100;
      els.thermalFill.style.width = `${pct}%`;
      els.thermalFill.style.background = previewSw.latched
        ? 'var(--exact-emerald)'
        : diff > 0
          ? 'var(--cool-cyan)'
          : 'var(--hot-coral)';
      els.thermalTarget.style.left = `${tgtPct}%`;
      els.thermalTarget.style.opacity = '1';
    }

    // Tile-crumble warning
    const warn = st.activeTileWarning;
    if (warn) {
      const pct = Math.max(0, (warn.remaining / warn.maxTimer) * 100);
      els.crumblePanel.dataset.active = 'true';
      els.crumblePanel.dataset.critical = String(warn.remaining <= 0.8);
      els.crumbleText.textContent = `${warn.remaining.toFixed(1)}s`;
      els.crumbleFill.style.width = `${pct}%`;
      els.crumbleFill.style.background = warn.remaining <= 0.8 ? 'var(--danger-red)' : 'var(--warn-amber)';
    } else {
      els.crumblePanel.dataset.active = 'false';
      els.crumblePanel.dataset.critical = 'false';
      els.crumbleText.textContent = 'SOLID';
      els.crumbleFill.style.width = '100%';
      els.crumbleFill.style.background = 'var(--exact-emerald)';
    }
  }

  // Heat adjustment helper (supports tap & hold)
  function triggerHeatStep(dir) {
    sound.ensureContext();
    const changed = engine.adjustNearestSwitch(dir);
    if (!changed && engine.state.status === 'playing' && !engine.getNearestSwitch()) {
      showToast('Move closer to a bimetallic dial to adjust heat');
    }
    processEngineEvents(engine.state.events);
    engine.state.events = [];
    syncHUD();
  }

  function startHeatHold(dir) {
    if (heatHoldDir === dir) return;
    heatHoldDir = dir;
    heatHoldTimer = 0.25;
    triggerHeatStep(dir);
  }

  function stopHeatHold(dir) {
    if (dir === undefined || heatHoldDir === dir) {
      heatHoldDir = 0;
      heatHoldTimer = 0;
    }
  }

  function processEngineEvents(events) {
    if (!events || events.length === 0) return;
    renderer.handleEvents(events);

    for (const ev of events) {
      if (ev.type === 'dial_tick') {
        sound.playDialTick(ev.temp, ev.matched);
        if (ev.matched) {
          showToast(`Dial ${ev.switchId} locked at ${ev.temp}°!`);
        }
      } else if (ev.type === 'tile_step') {
        sound.playTileStep();
      } else if (ev.type === 'tile_collapse') {
        sound.playTileCollapse();
      } else if (ev.type === 'arm_hit') {
        sound.playArmHit();
        showToast('Planetary arm impact! Craft briefly stunned.');
      } else if (ev.type === 'exit_unlocked') {
        sound.playExitUnlocked();
        showToast('All latches locked — Exit iris open!');
      } else if (ev.type === 'level_complete') {
        sound.playLevelComplete();
        saveProgress();
        syncOverlays();
      } else if (ev.type === 'game_over') {
        sound.playGameOver();
        syncOverlays();
      }
    }
  }

  // Keyboard Listeners
  root.addEventListener('keydown', (e) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (e.repeat) return;
    keysDown.add(code);
    sound.ensureContext();

    if (code === 'KeyP' || code === 'Escape') {
      if (els.overlayLevels.dataset.visible === 'true') {
        closeLevelSelect();
      } else if (engine.state.status === 'playing' || engine.state.status === 'paused') {
        engine.togglePause();
        syncOverlays();
      }
      return;
    }

    if (code === 'KeyR') {
      if (engine.state.status !== 'start') {
        els.overlayLevels.dataset.visible = 'false';
        startLevel(engine.state.currentLevelIndex);
      }
      return;
    }

    if (code === 'KeyM') {
      toggleMute();
      return;
    }

    if (code === 'KeyL') {
      if (els.overlayLevels.dataset.visible === 'true') {
        closeLevelSelect();
      } else {
        openLevelSelect(engine.state.status === 'playing' ? 'playing' : 'other');
      }
      return;
    }

    if (code === 'Enter' || code === 'Space') {
      if (engine.state.status === 'start') {
        startLevel(engine.state.completionStatus.unlockedLevelIndex);
        return;
      }
      if (engine.state.status === 'game_over') {
        startLevel(engine.state.currentLevelIndex);
        return;
      }
      if (engine.state.status === 'level_complete') {
        startLevel(engine.state.currentLevelIndex + 1);
        return;
      }
    }

    if (code === 'KeyE' || code === 'Equal' || code === 'NumpadAdd' || code === 'BracketRight') {
      startHeatHold(1);
    } else if (code === 'KeyQ' || code === 'Minus' || code === 'NumpadSubtract' || code === 'BracketLeft') {
      startHeatHold(-1);
    }
  });

  root.addEventListener('keyup', (e) => {
    const code = e.code;
    keysDown.delete(code);
    if (code === 'KeyE' || code === 'Equal' || code === 'NumpadAdd' || code === 'BracketRight') {
      stopHeatHold(1);
    } else if (code === 'KeyQ' || code === 'Minus' || code === 'NumpadSubtract' || code === 'BracketLeft') {
      stopHeatHold(-1);
    }
  });

  root.addEventListener('blur', () => {
    keysDown.clear();
    Object.keys(pointerDirs).forEach((k) => {
      pointerDirs[k] = false;
    });
    stopHeatHold();
  });

  // On-Screen Directional Buttons
  document.querySelectorAll('.ctrl-btn[data-dir]').forEach((btn) => {
    const dir = btn.dataset.dir;
    const press = (ev) => {
      ev.preventDefault();
      sound.ensureContext();
      pointerDirs[dir] = true;
      btn.classList.add('pressed');
    };
    const release = () => {
      pointerDirs[dir] = false;
      btn.classList.remove('pressed');
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  });

  // On-Screen Thermal Buttons
  document.querySelectorAll('.ctrl-btn[data-heat]').forEach((btn) => {
    const heatDir = Number(btn.dataset.heat);
    const press = (ev) => {
      ev.preventDefault();
      btn.classList.add('pressed');
      startHeatHold(heatDir);
    };
    const release = () => {
      btn.classList.remove('pressed');
      stopHeatHold(heatDir);
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
  });

  // HUD & Overlay Buttons
  function toggleMute() {
    const muted = sound.setMuted(!sound.muted);
    els.btnMute.setAttribute('aria-pressed', String(muted));
    els.iconMute.textContent = muted ? '🔇' : '🔊';
  }

  els.btnPause.addEventListener('click', () => {
    sound.ensureContext();
    engine.togglePause();
    syncOverlays();
  });

  els.btnRestart.addEventListener('click', () => {
    sound.ensureContext();
    if (engine.state.status !== 'start') {
      startLevel(engine.state.currentLevelIndex);
    }
  });

  els.btnLevels.addEventListener('click', () => {
    sound.ensureContext();
    openLevelSelect(engine.state.status === 'playing' ? 'playing' : 'other');
  });

  els.btnMute.addEventListener('click', toggleMute);

  els.btnMotion.addEventListener('click', () => {
    applyReducedMotion(!reducedMotion);
    showToast(reducedMotion ? 'Reduced motion enabled' : 'Full motion enabled');
  });

  document.getElementById('btn-start-play').addEventListener('click', () => {
    sound.ensureContext();
    startLevel(engine.state.completionStatus.unlockedLevelIndex);
  });

  document.getElementById('btn-start-levels').addEventListener('click', () => {
    sound.ensureContext();
    openLevelSelect('start');
  });

  document.getElementById('btn-levels-back').addEventListener('click', closeLevelSelect);

  document.getElementById('btn-resume').addEventListener('click', () => {
    engine.resume();
    syncOverlays();
  });

  document.getElementById('btn-pause-restart').addEventListener('click', () => {
    startLevel(engine.state.currentLevelIndex);
  });

  document.getElementById('btn-pause-levels').addEventListener('click', () => {
    openLevelSelect('paused');
  });

  els.btnNextLevel.addEventListener('click', () => {
    startLevel(engine.state.currentLevelIndex + 1);
  });

  document.getElementById('btn-replay-level').addEventListener('click', () => {
    startLevel(engine.state.currentLevelIndex);
  });

  document.getElementById('btn-complete-levels').addEventListener('click', () => {
    openLevelSelect('complete');
  });

  document.getElementById('btn-retry').addEventListener('click', () => {
    startLevel(engine.state.currentLevelIndex);
  });

  document.getElementById('btn-gameover-levels').addEventListener('click', () => {
    openLevelSelect('gameover');
  });

  function readMovementInput() {
    let moveX = 0;
    let moveY = 0;
    if (keysDown.has('ArrowLeft') || keysDown.has('KeyA') || pointerDirs.left) moveX -= 1;
    if (keysDown.has('ArrowRight') || keysDown.has('KeyD') || pointerDirs.right) moveX += 1;
    if (keysDown.has('ArrowUp') || keysDown.has('KeyW') || pointerDirs.up) moveY -= 1;
    if (keysDown.has('ArrowDown') || keysDown.has('KeyS') || pointerDirs.down) moveY += 1;
    return { moveX, moveY };
  }

  // Main Animation Loop
  let lastTimestamp = 0;
  function frame(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
    lastTimestamp = timestamp;

    if (engine.state.status === 'playing') {
      if (heatHoldDir !== 0) {
        heatHoldTimer -= dt;
        if (heatHoldTimer <= 0) {
          heatHoldTimer += 0.11;
          triggerHeatStep(heatHoldDir);
        }
      }

      const input = readMovementInput();
      const events = engine.step(dt, input);
      processEngineEvents(events);
      syncHUD();
    }

    renderer.updateEffects(dt);
    renderer.render(engine.state);
    root.requestAnimationFrame(frame);
  }

  // Boot
  loadSavedProgress();
  syncOverlays();
  syncHUD();
  root.requestAnimationFrame(frame);

  // Expose live instance for debugging/inspection
  Orrery.gameInstance = { engine, renderer, sound };
})(window);
