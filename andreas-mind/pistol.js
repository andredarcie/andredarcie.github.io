// ============================================================
//  PISTOLA 9mm USP MATCH — CONSTANTES EXATAS (weapon_pistol.cpp, Source SDK 2013)
// ============================================================

export const PISTOL = {
  CLIP_SIZE:             18,    // weapon_pistol.txt clip_size
  MAX_RESERVE:           150,   // sk_max_pistol
  DAMAGE:                5,     // sk_plr_dmg_pistol
  FASTEST_REFIRE:        0.10,  // PISTOL_FASTEST_REFIRE_TIME (semi-auto clicando rápido)
  AUTO_REFIRE:           0.50,  // cadência segurando o gatilho no HL2
  DRY_REFIRE:            0.20,  // PISTOL_FASTEST_DRY_REFIRE_TIME
  PENALTY_PER_SHOT:      0.20,  // PISTOL_ACCURACY_SHOT_PENALTY_TIME
  MAX_PENALTY:           1.50,  // PISTOL_ACCURACY_MAXIMUM_PENALTY_TIME
  CONE_MIN_DEG:          1.0,   // VECTOR_CONE_1DEGREES (diâmetro = 1°, raio = 0.5°)
  CONE_MAX_DEG:          6.0,   // VECTOR_CONE_6DEGREES (diâmetro = 6°, raio = 3.0°)
  RELOAD_TIME:           1.43,  // tempo da animação de recarga da USP Match
  BULLET_IMPULSE:        340.0, // força física aplicada em props (barris/caixas)
};

export function createPistolState() {
  return {
    clip: PISTOL.CLIP_SIZE,
    reserve: PISTOL.MAX_RESERVE,
    nextFire: 0,
    accuracyPenalty: 0,
    reloading: false,
    reloadTimer: 0,
    triggerDown: false,
    pendingTap: false,
    triggerConsumed: false,
    // Animação do viewmodel
    kickBack: 0,
    kickUp: 0,
    slideBack: 0,
    muzzleFlash: 0,
    reloadDip: 0,
    shotsFired: 0,
  };
}

export function getPistolSpreadDeg(w) {
  const ramp = Math.max(0, Math.min(1, w.accuracyPenalty / PISTOL.MAX_PENALTY));
  return PISTOL.CONE_MIN_DEG + (PISTOL.CONE_MAX_DEG - PISTOL.CONE_MIN_DEG) * ramp;
}

export function startReload(w, sfx) {
  if (w.reloading || w.clip >= PISTOL.CLIP_SIZE || w.reserve <= 0) return false;
  w.reloading = true;
  w.reloadTimer = PISTOL.RELOAD_TIME;
  w.accuracyPenalty = 0;
  sfx?.reload();
  return true;
}

export function updatePistol(w, dt, now, player, onFire, sfx) {
  // Decaimento da penalidade de precisão (exato do weapon_pistol.cpp)
  if (w.accuracyPenalty > 0) {
    w.accuracyPenalty = Math.max(0, w.accuracyPenalty - dt);
  }

  // Recarga
  if (w.reloading) {
    w.reloadTimer -= dt;
    const progress = 1 - Math.max(0, w.reloadTimer / PISTOL.RELOAD_TIME);
    w.reloadDip = Math.sin(progress * Math.PI);
    if (w.reloadTimer <= 0) {
      const need = PISTOL.CLIP_SIZE - w.clip;
      const take = Math.min(need, w.reserve);
      w.clip += take;
      w.reserve -= take;
      w.reloading = false;
      w.reloadDip = 0;
    }
  } else {
    w.reloadDip *= Math.exp(-dt * 18);
  }

  // Retorno da animação de recuo do viewmodel
  w.kickBack *= Math.exp(-dt * 22);
  w.kickUp *= Math.exp(-dt * 18);
  w.slideBack *= Math.exp(-dt * 26);
  if (w.muzzleFlash > 0) w.muzzleFlash = Math.max(0, w.muzzleFlash - dt);

  // Disparo: clique/toque rápido usa FASTEST_REFIRE (0.10s) com latch para nunca perder toques rápidos; segurar usa AUTO_REFIRE (0.50s)
  if ((w.triggerDown || w.pendingTap) && !w.reloading && now >= w.nextFire) {
    const wasPendingTap = w.pendingTap;
    w.pendingTap = false;
    if (w.clip <= 0) {
      if (!w.triggerConsumed || wasPendingTap) {
        w.triggerConsumed = true;
        w.nextFire = now + PISTOL.DRY_REFIRE;
        sfx?.dryFire();
        if (w.reserve > 0) startReload(w, sfx);
      }
      return;
    }
    const isFreshClick = !w.triggerConsumed || wasPendingTap;
    w.triggerConsumed = w.triggerDown;

    w.clip--;
    w.shotsFired++;
    const spreadDeg = getPistolSpreadDeg(w);
    w.accuracyPenalty = Math.min(PISTOL.MAX_PENALTY, w.accuracyPenalty + PISTOL.PENALTY_PER_SHOT);
    // Se clicou rápido, próximo clique liberado em 0.10s; se continuar segurando, próximo tiro só em 0.50s
    w.nextFire = now + (isFreshClick ? PISTOL.FASTEST_REFIRE : PISTOL.AUTO_REFIRE);
    w.holdNextFire = now + PISTOL.AUTO_REFIRE;

    // AddViewKick fiel à USP Match do HL2
    const ramp = w.accuracyPenalty / PISTOL.MAX_PENALTY;
    player.punchPitchVel += (10.5 + ramp * 8.5);
    player.punchYawVel   += (Math.random() * 2 - 1) * (4.0 + ramp * 6.0);

    // Animação do viewmodel
    w.kickBack = 1.0;
    w.kickUp = 1.0;
    w.slideBack = 1.0;
    w.muzzleFlash = 0.042;

    sfx?.pistolShot();
    onFire(spreadDeg);

    // Auto-reload se esvaziar o pente? No HL2 recarrega ao tentar atirar ou apertar R (mantemos fiel!)
  }
}

export function onTriggerRelease(w, now) {
  w.triggerDown = false;
  w.triggerConsumed = false;
  // Soltar o gatilho permite clicar de novo respeitando o piso de 0.10s (PISTOL_FASTEST_REFIRE_TIME)
  if (w.nextFire > now + PISTOL.FASTEST_REFIRE) {
    w.nextFire = now + PISTOL.FASTEST_REFIRE;
  }
}
