// ============================================================
//  CONTROLES MOBILE FPS — ANDREAS MIND
//  - Joystick esquerdo flutuante com auto-sprint acima de 88%
//  - Mira livre na metade direita com aceleração suave
//  - Botão de tiro com drag-to-aim simultâneo (estilo COD Mobile)
//  - Agachar em toggle, Pular, Pegar/Soltar/Arremessar, Recarregar
//  - Multi-touch completo por pointerId / touch identifier (iOS & Android)
// ============================================================

export function detectTouchDevice() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Samsung|Xiaomi|POCO|Redmi/i.test(navigator.userAgent || '');
  return !!(coarse || mobileUA || (hasTouch && window.innerWidth <= 1024));
}

export function createMobileControls({
  rootEl,
  onStartPlay,
  onLookDelta,
  onFireDown,
  onFireUp,
  onReload,
  onGrabDown,
  onGrabUp,
  onSwitchWeapon,
  onResetProps,
  onAdjustSens,
  onTogglePause,
  onFullscreen,
}) {
  const state = {
    enabled: detectTouchDevice(),
    active: false,
    forward: 0,
    right: 0,
    sprint: false,
    jump: false,
    duck: false,
    firing: false,
  };

  // IDs de toque independentes para multi-touch perfeito (iOS Safari + Android Chrome)
  let moveTouchId = null;
  let lookTouchId = null;
  let fireTouchId = null;

  let joyOriginX = 0, joyOriginY = 0;
  let lastLookX = 0, lastLookY = 0;
  let lastFireX = 0, lastFireY = 0;
  const JOY_MAX_R = 54;
  const JOY_DEADZONE = 0.12;

  const joyZone  = rootEl.querySelector('#mJoyZone');
  const joyBase  = rootEl.querySelector('#mJoyBase');
  const joyStick = rootEl.querySelector('#mJoyStick');
  const joyHint  = rootEl.querySelector('#mJoyHint');
  const sprintTag= rootEl.querySelector('#mSprintTag');

  const btnFire   = rootEl.querySelector('#mBtnFire');
  const btnJump   = rootEl.querySelector('#mBtnJump');
  const btnCrouch = rootEl.querySelector('#mBtnCrouch');
  const btnGrab   = rootEl.querySelector('#mBtnGrab');
  const btnReload = rootEl.querySelector('#mBtnReload');
  const btnWeapon = rootEl.querySelector('#mBtnWeapon');
  const btnReset  = rootEl.querySelector('#mBtnReset');
  const btnPause  = rootEl.querySelector('#mBtnPause');
  const btnFull   = rootEl.querySelector('#mBtnFull');
  const btnSensDn = rootEl.querySelector('#mBtnSensDn');
  const btnSensUp = rootEl.querySelector('#mBtnSensUp');

  function vibrate(ms) {
    try { navigator.vibrate && navigator.vibrate(ms); } catch {}
  }

  function show() {
    state.enabled = true;
    rootEl.classList.add('visible');
  }

  function setPlaying(playing) {
    state.active = playing;
    rootEl.classList.toggle('playing', playing && state.enabled);
    if (!playing) resetTouches();
  }

  function resetTouches() {
    moveTouchId = null;
    lookTouchId = null;
    fireTouchId = null;
    state.forward = 0;
    state.right = 0;
    state.sprint = false;
    state.jump = false;
    if (state.firing) {
      state.firing = false;
      onFireUp?.();
    }
    joyBase.classList.remove('active');
    joyStick.style.transform = 'translate(-50%, -50%)';
    if (sprintTag) sprintTag.classList.remove('on');
    if (joyHint) joyHint.style.opacity = '1';
    btnFire?.classList.remove('pressed');
    btnJump?.classList.remove('pressed');
  }

  function updateJoystick(clientX, clientY) {
    const dx = clientX - joyOriginX;
    const dy = clientY - joyOriginY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, JOY_MAX_R);
    const angle = Math.atan2(dy, dx);
    const nx = clamped * Math.cos(angle);
    const ny = clamped * Math.sin(angle);

    joyStick.style.transform = `translate(calc(-50% + ${nx.toFixed(1)}px), calc(-50% + ${ny.toFixed(1)}px))`;

    const mag = Math.min(1, dist / JOY_MAX_R);
    if (mag < JOY_DEADZONE) {
      state.forward = 0;
      state.right = 0;
      state.sprint = false;
    } else {
      const scaled = (mag - JOY_DEADZONE) / (1 - JOY_DEADZONE);
      const rawRight = (dx / (dist || 1)) * scaled;
      const rawForward = (-dy / (dist || 1)) * scaled;
      state.right = Math.max(-1, Math.min(1, rawRight));
      state.forward = Math.max(-1, Math.min(1, rawForward));
      // Auto-sprint ao empurrar o analógico para frente além de 86% (estilo COD Mobile)
      state.sprint = (rawForward > 0.86 && Math.abs(rawRight) < 0.55 && !state.duck);
    }
    if (sprintTag) sprintTag.classList.toggle('on', state.sprint);
  }

  function applyLookDelta(dx, dy) {
    // Aceleração sutil baseada na velocidade do arrasto: preciso em micro-ajustes, ágil em 180°
    const speed = Math.hypot(dx, dy);
    const accel = 1.0 + Math.min(1.15, speed * 0.022);
    onLookDelta?.(dx * accel, dy * accel);
  }

  // ---- ÁREA PRINCIPAL DE TOQUE (Joystick esquerdo + Mira livre direita) ----
  const touchSurface = document.getElementById('c');

  function isInteractiveButton(target) {
    return !!(target && target.closest && target.closest('.m-btn, .m-top-btn, #overlay'));
  }

  function onTouchStartSurface(e) {
    if (!state.active) return;
    if (isInteractiveButton(e.target)) return;
    e.preventDefault();

    const splitX = window.innerWidth * 0.44;
    for (const t of e.changedTouches) {
      if (t.clientX < splitX && moveTouchId === null) {
        moveTouchId = t.identifier;
        // Limita a origem dentro de uma margem segura da tela
        const pad = 64;
        joyOriginX = Math.max(pad, Math.min(splitX - 24, t.clientX));
        joyOriginY = Math.max(pad, Math.min(window.innerHeight - pad, t.clientY));
        joyBase.style.left = `${joyOriginX}px`;
        joyBase.style.top  = `${joyOriginY}px`;
        joyBase.classList.add('active');
        if (joyHint) joyHint.style.opacity = '0';
        updateJoystick(t.clientX, t.clientY);
      } else if (lookTouchId === null) {
        lookTouchId = t.identifier;
        lastLookX = t.clientX;
        lastLookY = t.clientY;
      }
    }
  }

  function onTouchMoveGlobal(e) {
    if (!state.active) return;
    let handled = false;
    for (const t of e.changedTouches) {
      if (t.identifier === moveTouchId) {
        updateJoystick(t.clientX, t.clientY);
        handled = true;
      } else if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastLookX;
        const dy = t.clientY - lastLookY;
        lastLookX = t.clientX;
        lastLookY = t.clientY;
        applyLookDelta(dx, dy);
        handled = true;
      } else if (t.identifier === fireTouchId) {
        // Drag-to-aim enquanto segura o botão de tiro!
        const dx = t.clientX - lastFireX;
        const dy = t.clientY - lastFireY;
        lastFireX = t.clientX;
        lastFireY = t.clientY;
        applyLookDelta(dx, dy);
        handled = true;
      }
    }
    if (handled) e.preventDefault();
  }

  function onTouchEndGlobal(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === moveTouchId) {
        moveTouchId = null;
        state.forward = 0;
        state.right = 0;
        state.sprint = false;
        joyBase.classList.remove('active');
        joyStick.style.transform = 'translate(-50%, -50%)';
        if (sprintTag) sprintTag.classList.remove('on');
        if (joyHint) joyHint.style.opacity = '1';
      }
      if (t.identifier === lookTouchId) {
        lookTouchId = null;
      }
      if (t.identifier === fireTouchId) {
        fireTouchId = null;
        if (state.firing) {
          state.firing = false;
          btnFire?.classList.remove('pressed');
          onFireUp?.();
        }
      }
    }
  }

  touchSurface.addEventListener('touchstart', onTouchStartSurface, { passive: false });
  if (joyZone) joyZone.addEventListener('touchstart', onTouchStartSurface, { passive: false });
  window.addEventListener('touchmove', onTouchMoveGlobal, { passive: false });
  window.addEventListener('touchend', onTouchEndGlobal, { passive: false });
  window.addEventListener('touchcancel', onTouchEndGlobal, { passive: false });

  // ---- BOTÃO DE TIRO (suporta toque rápido semi-auto + segurar + arrastar para mirar) ----
  btnFire.addEventListener('touchstart', e => {
    if (!state.active) return;
    e.preventDefault();
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (!t) return;
    fireTouchId = t.identifier;
    lastFireX = t.clientX;
    lastFireY = t.clientY;
    state.firing = true;
    btnFire.classList.add('pressed');
    vibrate(10);
    onFireDown?.();
  }, { passive: false });

  // ---- PULAR ----
  let jumpTouchId = null;
  btnJump.addEventListener('touchstart', e => {
    if (!state.active) return;
    e.preventDefault(); e.stopPropagation();
    const t = e.changedTouches[0];
    if (!t) return;
    jumpTouchId = t.identifier;
    state.jump = true;
    btnJump.classList.add('pressed');
    vibrate(8);
  }, { passive: false });
  const endJump = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === jumpTouchId) {
        jumpTouchId = null;
        state.jump = false;
        btnJump.classList.remove('pressed');
      }
    }
  };
  btnJump.addEventListener('touchend', endJump, { passive: false });
  btnJump.addEventListener('touchcancel', endJump, { passive: false });

  // ---- AGACHAR (Toggle no mobile — muito mais confortável para crouch-jump e túneis) ----
  btnCrouch.addEventListener('touchstart', e => {
    if (!state.active) return;
    e.preventDefault(); e.stopPropagation();
    state.duck = !state.duck;
    btnCrouch.classList.toggle('toggled', state.duck);
    vibrate(8);
  }, { passive: false });

  // ---- PEGAR / PUXAR / SOLTAR BARRIL (E ou Gravity Gun Mouse2) ----
  let grabTouchId = null;
  btnGrab.addEventListener('touchstart', e => {
    if (!state.active) return;
    e.preventDefault(); e.stopPropagation();
    const t = e.changedTouches[0];
    if (t) grabTouchId = t.identifier;
    btnGrab.classList.add('pressed');
    vibrate(12);
    onGrabDown?.();
  }, { passive: false });
  const endGrab = e => {
    for (const t of e.changedTouches) {
      if (t.identifier === grabTouchId) {
        grabTouchId = null;
        btnGrab.classList.remove('pressed');
        onGrabUp?.();
      }
    }
  };
  btnGrab.addEventListener('touchend', endGrab, { passive: false });
  btnGrab.addEventListener('touchcancel', endGrab, { passive: false });

  // ---- RECARREGAR (R) ----
  btnReload.addEventListener('touchstart', e => {
    if (!state.active) return;
    e.preventDefault(); e.stopPropagation();
    vibrate(8);
    onReload?.();
  }, { passive: false });

  // ---- TROCAR ARMA (1 / 2: Gravity Gun <-> 9mm USP Match) ----
  const bindTap = (el, fn) => {
    if (!el) return;
    el.addEventListener('touchstart', e => {
      e.preventDefault(); e.stopPropagation();
      vibrate(6);
      fn();
    }, { passive: false });
    el.addEventListener('click', e => {
      e.stopPropagation();
      fn();
    });
  };

  bindTap(btnWeapon, () => onSwitchWeapon?.());

  bindTap(btnReset, () => onResetProps?.());
  bindTap(btnPause, () => onTogglePause?.());
  bindTap(btnFull,  () => onFullscreen?.());
  bindTap(btnSensDn, () => onAdjustSens?.(-0.35));
  bindTap(btnSensUp, () => onAdjustSens?.(+0.35));

  // Se detectar toque em dispositivo híbrido, ativa automaticamente a UI mobile
  window.addEventListener('touchstart', () => {
    if (!state.enabled) {
      show();
      if (state.active) rootEl.classList.add('playing');
    }
  }, { passive: true, once: true });

  if (state.enabled) show();

  function updateContext({ holding, weapon, canGlue, canDetach, aimingRocket }) {
    if (!state.enabled) return;
    const isGrav = weapon === 'gravgun';
    const isUltra = weapon === 'ultrahand';
    if (btnFire) {
      btnFire.dataset.mode = isUltra ? 'glue' : (holding || isGrav) ? 'throw' : 'fire';
      const lbl = btnFire.querySelector('.m-lbl');
      if (lbl) {
        if (isUltra) lbl.textContent = canGlue ? 'COLAR' : holding ? 'LANÇAR' : 'LEVITAR';
        else lbl.textContent = holding ? 'LANÇAR' : isGrav ? 'PUNT' : 'ATIRAR';
      }
    }
    if (btnGrab) {
      btnGrab.classList.toggle('toggled', !!holding || !!aimingRocket);
      const lbl = btnGrab.querySelector('.m-lbl');
      if (lbl) {
        if (aimingRocket && !holding) lbl.textContent = 'LIGAR';
        else lbl.textContent = holding ? 'SOLTAR' : isGrav ? 'PUXAR' : isUltra ? 'LEVITAR' : 'PEGAR';
      }
    }
    if (btnWeapon) {
      btnWeapon.textContent = isGrav ? 'COLA' : isUltra ? '9MM' : 'GRAV';
    }
    if (btnReload) {
      btnReload.style.opacity = isGrav ? '0.35' : '1';
      const lbl = btnReload.querySelector('.m-lbl');
      if (lbl) {
        if (isUltra) lbl.textContent = canDetach ? 'DESCOL' : holding ? 'GIRAR' : 'DESCOL';
        else lbl.textContent = 'REC';
      }
    }
  }

  return {
    state,
    show,
    setPlaying,
    resetTouches,
    updateContext,
  };
}
