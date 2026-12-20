import * as THREE from 'three';
import { CITY_HALF, ROAD_CENTERS, ROAD_WIDTH, SIDEWALK_WIDTH } from './config.js';

import { highRiseMaterial, dressStreets } from './streets.js';
import { sunset } from './lighting.js';

export class City {
  constructor(scene, textures) {
    this.scene = scene;
    this.textures = textures;
    this.colliders = [];
    this.ramps = [];
    this.gasPumps = [];
    this.propSpawns = [];
    this.facadeMaterials = [];
    this.blinkers = [];

    this.group = new THREE.Group();
    scene.add(this.group);

    this._buildSkyDome();
    this._buildGround();
    this._buildPerimeterWalls();
    this._buildSkyline();
    this._buildBlocksAndLandmarks();
    dressStreets(this);
    this._buildTrafficLights();
    this._buildRamps();
    this._planStreetProps();

    // Congela matrizes de toda a arquitetura estática para FPS máximo
    this.group.updateMatrixWorld(true);
    this.group.traverse((obj) => {
      if (obj.isMesh && !obj.userData.dynamic) {
        obj.matrixAutoUpdate = false;
      }
    });
  }

  _buildSkyDome() {
    this.skyDome = sunset();
    this.scene.add(this.skyDome);
  }

  updateAtmosphere(tChaos, carX, carZ, nowSec) {
    this.skyDome.position.set(carX, 0, carZ);
    this.skyDome.material.uniforms.chaos.value = tChaos;
    this.skyDome.material.uniforms.time.value = nowSec;
    const emInt = .74 + tChaos * .66;
    for (let i = 0; i < this.facadeMaterials.length; i++) {
      this.facadeMaterials[i].emissiveIntensity = emInt;
    }

    // Luzes vermelhas de aviação nos arranha-céus piscando
    const blinkOn = Math.sin(nowSec * 3.8) > 0.2;
    for (let i = 0; i < this.blinkers.length; i++) {
      this.blinkers[i].visible = ((i % 2 === 0) ? blinkOn : !blinkOn);
    }
  }

  _buildGround() {
    const geo = new THREE.PlaneGeometry(CITY_HALF * 2, CITY_HALF * 2);
    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.ground,
      roughness: 0.72,
      metalness: 0.08,
    });
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);
    this.ground = ground;

    // Chão distante ao redor das muralhas
    const outerGeo = new THREE.PlaneGeometry(900, 900);
    const outerMat = new THREE.MeshLambertMaterial({ color: 0x262c33 });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.18;
    this.group.add(outer);
    this.outer = outer;
  }

  _buildPerimeterWalls() {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x5c6370, roughness: 0.82, metalness: 0.12 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xffa800, roughness: 0.5, metalness: 0.2 });
    const len = CITY_HALF * 2 + 4;
    const h = 2.6;
    const t = 2.4;

    const specs = [
      { x: 0, z: -CITY_HALF - t / 2, w: len, d: t },
      { x: 0, z: CITY_HALF + t / 2, w: len, d: t },
      { x: -CITY_HALF - t / 2, z: 0, w: t, d: len },
      { x: CITY_HALF + t / 2, z: 0, w: t, d: len },
    ];

    for (const s of specs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.w, h, s.d), wallMat);
      m.position.set(s.x, h / 2, s.z);
      m.receiveShadow = true;
      this.group.add(m);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.36, s.d), stripeMat);
      cap.position.set(s.x, h + 0.18, s.z);
      this.group.add(cap);
    }
  }

  _buildSkyline() {
    // Anel de arranha-céus distantes criando profundidade cinematográfica
    const towerMat = highRiseMaterial();
    const blinkerGeo = new THREE.SphereGeometry(0.65, 6, 6);
    const blinkerMat = new THREE.MeshBasicMaterial({ color: 0xff1e2a });

    const count = 72;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const dist = 148 + (i % 4) * 16;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const w = 11 + (i * 7) % 17;
      const d = 14 + (i * 11) % 16;
      const h = tz < 0 && Math.abs(tx) < 39 ? 16 + i % 14 : 26 + (i * 19) % 63;

      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
      mesh.position.set(tx, h / 2 - 1, tz);
      this.group.add(mesh);

      if (h > 55) {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(w*.74,5,d*.74),towerMat);
        crown.position.set(tx,h+1,tz);
        this.group.add(crown);
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 11, 5), towerMat);
        spire.position.set(tx, h + 4.5, tz);
        this.group.add(spire);

        const blink = new THREE.Mesh(blinkerGeo, blinkerMat);
        blink.position.set(tx, h + 10.2, tz);
        blink.userData.dynamic = true;
        this.group.add(blink);
        this.blinkers.push(blink);
      }
    }
  }

  _addBuilding(x, z, w, d, h, facadeBundle, roofColor = 0x3a404c, signTex = null) {
    const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.88, metalness: 0.08 });
    const wallMat = new THREE.MeshStandardMaterial({
      map: facadeBundle.map,
      emissive: 0xffffff,
      emissiveMap: facadeBundle.emissiveMap,
      emissiveIntensity: 0.5,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.facadeMaterials.push(wallMat);

    const mats = [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Cornija / platibanda escalonada no topo
    const parapetMat = new THREE.MeshStandardMaterial({ color: 0x252a33, roughness: 0.8 });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.85, d + 0.7), parapetMat);
    trim.position.set(x, h + 0.4, z);
    trim.castShadow = true;
    this.group.add(trim);

    // Base/rodapé arquitetônico que "ancora" o prédio na calçada
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35), parapetMat);
    plinth.position.set(x, 0.275, z);
    this.group.add(plinth);

    // Detalhes 3D no telhado (ar-condicionado, caixa d'água, antena)
    const hvacMat = new THREE.MeshStandardMaterial({ color: 0x7d8590, roughness: 0.65, metalness: 0.3 });
    const ac = new THREE.Mesh(new THREE.BoxGeometry(Math.min(3.2, w * 0.28), 1.3, Math.min(2.6, d * 0.24)), hvacMat);
    ac.position.set(x - w * 0.22, h + 1.4, z - d * 0.18);
    ac.castShadow = true;
    this.group.add(ac);

    if (h >= 12) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.15, 2.2, 8), hvacMat);
      tank.position.set(x + w * 0.24, h + 1.85, z + d * 0.18);
      this.group.add(tank);
    }

    // Letreiro luminoso neon no topo (quando for ponto de referência)
    if (signTex) {
      const sw = Math.min(w * 0.92, 12.5);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(sw, 2.9, 0.65),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(x, h + 2.45, z);
      this.group.add(sign);

      // Suportes metálicos do letreiro
      const legGeo = new THREE.BoxGeometry(0.28, 1.6, 0.28);
      const l1 = new THREE.Mesh(legGeo, parapetMat);
      l1.position.set(x - sw * 0.35, h + 1.1, z);
      const l2 = new THREE.Mesh(legGeo, parapetMat);
      l2.position.set(x + sw * 0.35, h + 1.1, z);
      this.group.add(l1, l2);
    }

    this.colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      h,
      isWall: false,
    });
  }

  _buildBlocksAndLandmarks() {
    const blockCenters = [-66, -22, 22, 66];
    let fIdx = 0;

    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        if (bx === 66 && bz === -66) {
          this._buildGasStation(bx, bz);
          continue;
        }
        if (bx === -66 && bz === -66) {
          this._addBuilding(bx, bz, 20, 18, 17, this.textures.hospitalFacade, 0xd4dde6, this.textures.hospitalSign);
          continue;
        }
        if (bx === -66 && bz === 66) {
          this._buildMarketSquare(bx, bz);
          continue;
        }
        if (bx === 66 && bz === 66) {
          this._addBuilding(bx, bz, 20, 17, 14, this.textures.policeFacade, 0x1e2c44, this.textures.policeSign);
          continue;
        }

        const nearCenter = Math.abs(bx) === 22 && Math.abs(bz) === 22;
        if (nearCenter) {
          const sx = bx > 0 ? bx + 4.5 : bx - 4.5;
          const sz = bz > 0 ? bz + 4.5 : bz - 4.5;
          const h = 12 + ((fIdx * 5) % 11);
          this._addBuilding(sx, sz, 13, 13, h, this.textures.facades[fIdx % this.textures.facades.length]);
          fIdx++;
          continue;
        }

        const splitX = ((bx + bz) / 44) % 2 === 0;
        const texA = this.textures.facades[fIdx % this.textures.facades.length];
        const texB = this.textures.facades[(fIdx + 2) % this.textures.facades.length];
        const hA = 11 + ((fIdx * 7) % 16);
        const hB = 10 + ((fIdx * 5 + 3) % 13);
        if (splitX) {
          this._addBuilding(bx - 6.5, bz, 9.5, 20, hA, texA);
          this._addBuilding(bx + 6.5, bz, 9.5, 20, hB, texB);
        } else {
          this._addBuilding(bx, bz - 6.5, 20, 9.5, hA, texA);
          this._addBuilding(bx, bz + 6.5, 20, 9.5, hB, texB);
        }
        fIdx++;
      }
    }

    // Marcos perimetrais
    this._addBuilding(-109, -14, 14, 16, 11, this.textures.facades[5], 0x2c1633, this.textures.barSign);
    this._addBuilding(109, -14, 14, 18, 12, this.textures.facades[1], 0x451c16, this.textures.fogosSign);
    this._addBuilding(-16, -109, 18, 13, 21, this.textures.facades[4], 0x423e36);
    this._addBuilding(16, 109, 18, 13, 13, this.textures.facades[2], 0x2a3945);

    // Fonte monumental da Praça Central (baixa para saltar por cima!)
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc8c1b4, roughness: 0.75 });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.7, 1.05, 16), stoneMat);
    basin.position.set(0, 0.52, 0);
    basin.castShadow = true;
    basin.receiveShadow = true;
    this.group.add(basin);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.28, 8, 18), stoneMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 1.05, 0);
    this.group.add(rim);

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(3.85, 3.85, 0.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x1cc8ff, emissive: 0x0a5577, emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.35 })
    );
    water.position.set(0, 0.96, 0);
    this.group.add(water);

    const tier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 1.4, 10), stoneMat);
    tier.position.set(0, 1.35, 0);
    this.group.add(tier);
  }

  _buildGasStation(bx, bz) {
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xff5200, roughness: 0.45, metalness: 0.25 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(22.5, 1.35, 16.5), canopyMat);
    roof.position.set(bx, 6.2, bz);
    roof.castShadow = true;
    this.group.add(roof);

    // Faixa neon luminosa ao redor da cobertura do posto
    const glowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(22.7, 0.28, 16.7),
      new THREE.MeshBasicMaterial({ color: 0xffdd33 })
    );
    glowStrip.position.set(bx, 5.7, bz);
    this.group.add(glowStrip);

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(13, 2.7, 0.65),
      new THREE.MeshBasicMaterial({ map: this.textures.postoSign })
    );
    sign.position.set(bx, 8.1, bz + 8.0);
    this.group.add(sign);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xebedf0, roughness: 0.5, metalness: 0.2 });
    const corners = [[-9.5, -6.5], [9.5, -6.5], [-9.5, 6.5], [9.5, 6.5]];
    for (const [ox, oz] of corners) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.0, 0.95), pillarMat);
      p.position.set(bx + ox, 3.0, bz + oz);
      p.castShadow = true;
      this.group.add(p);
      this.colliders.push({
        minX: bx + ox - 0.55, maxX: bx + ox + 0.55,
        minZ: bz + oz - 0.55, maxZ: bz + oz + 0.55,
        h: 6.0, isWall: false,
      });
    }

    this.gasPumps.push(
      { x: bx - 4.5, z: bz - 2.5 },
      { x: bx + 4.5, z: bz - 2.5 },
      { x: bx - 4.5, z: bz + 2.5 },
      { x: bx + 4.5, z: bz + 2.5 }
    );
  }

  _buildMarketSquare(bx, bz) {
    this._addBuilding(bx - 6.5, bz - 6.5, 9, 9, 9, this.textures.facades[0], 0x7c3b20, this.textures.mercadoSign);
    const offsets = [[5, -5], [5, 2], [5, 8], [-4, 6], [0, 6], [-7, 2]];
    for (const [ox, oz] of offsets) {
      this.propSpawns.push({ type: 'stall', x: bx + ox, z: bz + oz });
    }
  }

  _buildTrafficLights() {
    // Semáforos elegantes nos cruzamentos principais (elevados, fora do caminho do carro!)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x353b45, roughness: 0.5, metalness: 0.6 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x191c22, roughness: 0.6 });
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff2233 });
    const yelMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
    const grnMat = new THREE.MeshBasicMaterial({ color: 0x22ff66 });

    const intersections = [[-44, -44], [44, -44], [-44, 44], [44, 44], [0, -44], [0, 44], [-44, 0], [44, 0]];
    const sw = ROAD_WIDTH / 2 + 1.5;

    for (let i = 0; i < intersections.length; i++) {
      const [ix, iz] = intersections[i];
      const px = ix + sw;
      const pz = iz + sw;

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 6), poleMat);
      pole.position.set(px, 3.1, pz);
      this.group.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 0.22), poleMat);
      arm.position.set(px - 2.5, 5.95, pz);
      this.group.add(arm);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.55), boxMat);
      head.position.set(px - 4.4, 5.45, pz);
      this.group.add(head);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.19, 6, 6),
        i % 3 === 0 ? grnMat : (i % 3 === 1 ? redMat : yelMat)
      );
      bulb.position.set(px - 4.4, i % 3 === 0 ? 5.05 : (i % 3 === 1 ? 5.85 : 5.45), pz - 0.26);
      this.group.add(bulb);
    }
  }

  _buildRamps() {
    const rampSpecs = [
      { x: 0, z: 15, dirX: 0, dirZ: -1, length: 9, width: 6.5, height: 2.8 },
      { x: 44, z: 18, dirX: 0, dirZ: -1, length: 9, width: 6.5, height: 2.7 },
      { x: -44, z: -18, dirX: 0, dirZ: 1, length: 9, width: 6.5, height: 2.7 },
      { x: -18, z: 44, dirX: 1, dirZ: 0, length: 9, width: 6.5, height: 2.6 },
    ];

    const rampMat = new THREE.MeshStandardMaterial({
      map: this.textures.ramp,
      emissive: 0xffaa00,
      emissiveIntensity: 0.035,
      roughness: 0.55,
      metalness: 0.15,
    });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x2c313a, roughness: 0.75, metalness: 0.25 });

    for (const r of rampSpecs) {
      this.ramps.push(r);

      const hw = r.width / 2;
      const hl = r.length / 2;
      const h = r.height;
      const shape = new THREE.Shape();
      shape.moveTo(-hl, 0);
      shape.lineTo(hl, 0);
      shape.lineTo(hl, h);
      shape.closePath();

      const extrude = new THREE.ExtrudeGeometry(shape, { depth: r.width, bevelEnabled: false });
      extrude.translate(0, 0, -hw);
      const angle = Math.atan2(-r.dirZ, r.dirX);

      const mesh = new THREE.Mesh(extrude, sideMat);
      mesh.position.set(r.x, 0, r.z);
      mesh.rotation.y = angle;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      const slopeLen = Math.hypot(r.length, h);
      const slopeAngle = Math.atan2(h, r.length);
      const deckGeo = new THREE.PlaneGeometry(r.width, slopeLen);
      deckGeo.rotateX(-Math.PI / 2);
      deckGeo.rotateY(Math.PI);
      const deck = new THREE.Mesh(deckGeo, rampMat);
      const deckGroup = new THREE.Group();
      deckGroup.position.set(r.x, h * 0.5 + 0.04, r.z);
      deckGroup.rotation.y = Math.atan2(r.dirX, r.dirZ);
      deck.rotation.x = -slopeAngle;
      deckGroup.add(deck);
      this.group.add(deckGroup);
    }
  }

  _planStreetProps() {
    const barrelClusters = [
      [104, -4], [104, 2], [104, 8], [98, 4],
      [54, -56], [78, -56], [78, -76],
      [-98, 4], [-98, -4],
      [36, 36], [-36, -36], [36, -36], [-36, 36],
      [0, 54], [0, -54], [54, 0], [-54, 0],
      [80, 44], [-80, -44], [44, 80], [-44, -80],
    ];
    for (const [cx, cz] of barrelClusters) {
      this.propSpawns.push({ type: 'barrel', x: cx, z: cz });
      this.propSpawns.push({ type: 'barrel', x: cx + 1.3, z: cz + 0.7 });
      if (Math.abs(cx) > 90 || Math.abs(cz) > 70) {
        this.propSpawns.push({ type: 'barrel', x: cx - 1.1, z: cz + 1.2 });
      }
    }

    const swOff = ROAD_WIDTH / 2 + 1.2;
    for (let ix = 0; ix < ROAD_CENTERS.length; ix++) {
      for (let iz = 0; iz < ROAD_CENTERS.length; iz++) {
        const rx = ROAD_CENTERS[ix];
        const rz = ROAD_CENTERS[iz];
        if ((ix + iz) % 2 === 0) {
          this.propSpawns.push({ type: 'hydrant', x: rx + swOff, z: rz + swOff });
          this.propSpawns.push({ type: 'lamp', x: rx - swOff, z: rz - swOff });
        } else {
          this.propSpawns.push({ type: 'lamp', x: rx + swOff, z: rz - swOff });
          this.propSpawns.push({ type: 'crate', x: rx - swOff, z: rz + swOff });
        }
      }
    }

    this.propSpawns.push(
      { type: 'stall', x: -99, z: -12 },
      { type: 'stall', x: -99, z: -18 },
      { type: 'crate', x: 8, z: 98 },
      { type: 'crate', x: 11, z: 98 },
      { type: 'crate', x: 9.5, z: 95 }
    );
  }

  sampleRamp(x, z) {
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const along = dx * r.dirX + dz * r.dirZ;
      const perp = -dx * r.dirZ + dz * r.dirX;
      const hl = r.length * 0.5;
      const hw = r.width * 0.5;
      if (along >= -hl && along <= hl && Math.abs(perp) <= hw) {
        const t = (along + hl) / r.length;
        return {
          y: t * r.height,
          slope: r.height / r.length,
          dirX: r.dirX,
          dirZ: r.dirZ,
          nearTop: t > 0.78,
        };
      }
    }
    return null;
  }

  resolveCircleCollision(x, z, radius) {
    let nx = 0;
    let nz = 0;
    let maxDepth = 0;
    let outX = x;
    let outZ = z;
    let hit = false;

    const limit = CITY_HALF - radius;
    if (outX < -limit) {
      const d = -limit - outX; outX = -limit; hit = true;
      if (d > maxDepth) { maxDepth = d; nx = 1; nz = 0; }
    } else if (outX > limit) {
      const d = outX - limit; outX = limit; hit = true;
      if (d > maxDepth) { maxDepth = d; nx = -1; nz = 0; }
    }
    if (outZ < -limit) {
      const d = -limit - outZ; outZ = -limit; hit = true;
      if (d > maxDepth) { maxDepth = d; nx = 0; nz = 1; }
    } else if (outZ > limit) {
      const d = outZ - limit; outZ = limit; hit = true;
      if (d > maxDepth) { maxDepth = d; nx = 0; nz = -1; }
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      const cx = outX < b.minX ? b.minX : (outX > b.maxX ? b.maxX : outX);
      const cz = outZ < b.minZ ? b.minZ : (outZ > b.maxZ ? b.maxZ : outZ);
      const dx = outX - cx;
      const dz = outZ - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        hit = true;
        if (d2 > 1e-6) {
          const dist = Math.sqrt(d2);
          const pen = radius - dist;
          const pnx = dx / dist;
          const pnz = dz / dist;
          outX += pnx * pen;
          outZ += pnz * pen;
          if (pen > maxDepth) { maxDepth = pen; nx = pnx; nz = pnz; }
        } else {
          const dLeft = Math.abs(outX - b.minX);
          const dRight = Math.abs(b.maxX - outX);
          const dTop = Math.abs(outZ - b.minZ);
          const dBot = Math.abs(b.maxZ - outZ);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) { outX = b.minX - radius; nx = -1; nz = 0; }
          else if (m === dRight) { outX = b.maxX + radius; nx = 1; nz = 0; }
          else if (m === dTop) { outZ = b.minZ - radius; nx = 0; nz = -1; }
          else { outZ = b.maxZ + radius; nx = 0; nz = 1; }
          maxDepth = m + radius;
        }
      }
    }

    return { hit, x: outX, z: outZ, nx, nz, depth: maxDepth };
  }

  isInsideBuilding(x, z, pad = 1.0) {
    if (Math.abs(x) > CITY_HALF - pad || Math.abs(z) > CITY_HALF - pad) return true;
    for (let i = 0; i < this.colliders.length; i++) {
      const b = this.colliders[i];
      if (x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  randomRoadPoint() {
    const horiz = Math.random() < 0.5;
    const rc = ROAD_CENTERS[Math.floor(Math.random() * ROAD_CENTERS.length)];
    const along = (Math.random() * 2 - 1) * (CITY_HALF - 10);
    const lane = (Math.random() < 0.5 ? -3.4 : 3.4);
    return horiz ? { x: along, z: rc + lane, dirX: lane > 0 ? 1 : -1, dirZ: 0 }
                 : { x: rc + lane, z: along, dirX: 0, dirZ: lane > 0 ? -1 : 1 };
  }

  randomSidewalkPoint() {
    for (let tries = 0; tries < 20; tries++) {
      const horiz = Math.random() < 0.5;
      const rc = ROAD_CENTERS[Math.floor(Math.random() * ROAD_CENTERS.length)];
      const along = (Math.random() * 2 - 1) * (CITY_HALF - 8);
      const side = (Math.random() < 0.5 ? -1 : 1) * (ROAD_WIDTH * 0.5 + 1.2 + Math.random() * 1.1);
      const x = horiz ? along : rc + side;
      const z = horiz ? rc + side : along;
      if (!this.isInsideBuilding(x, z, 1.4)) return { x, z };
    }
    return { x: 8, z: 8 };
  }
}
