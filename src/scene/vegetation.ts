import * as THREE from 'three';
import type { CoverPresetId } from '../rusle/model';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface VegetationBuildResult {
  group: THREE.Group;
  rootGroup: THREE.Group;
  swayMeshes: { mesh: THREE.Object3D; baseRotZ: number; phase: number; amp: number }[];
  canopyHeight: number;
  interceptionFraction: number;
  dispose: () => void;
}

/** Shared disposable tracker */
function createDisposer() {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  return {
    geo<T extends THREE.BufferGeometry>(g: T): T {
      geos.push(g);
      return g;
    },
    mat<T extends THREE.Material>(m: T): T {
      mats.push(m);
      return m;
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

/** Tapered grass/crop blade curved slightly outward */
function createGrassBladeGeo(height = 0.34, width = 0.042): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 1, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + height * 0.5;
    const t = Math.max(0, y / height);
    const x = pos.getX(i) * (1 - t * 0.88);
    const z = t * t * height * 0.28;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build branching 3D root tendrils hugging the front/side cutaway walls */
function buildCutawayRoots(
  width: number,
  length: number,
  soilDepth: number,
  rootIntensity: number,
  seed: number,
  track: ReturnType<typeof createDisposer>
): THREE.Group {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'cutaway-roots';
  if (rootIntensity <= 0.02) return rootGroup;

  const rand = mulberry32(seed + 777);
  const rootMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: 0xcab087,
      roughness: 0.92,
      metalness: 0.0,
    })
  );
  const fineMat = track.mat(
    new THREE.MeshStandardMaterial({
      color: 0xe0cda6,
      roughness: 0.95,
      metalness: 0.0,
    })
  );

  const addSideRoots = (side: 'front' | 'left' | 'right') => {
    const span = side === 'front' ? width * 0.9 : length * 0.9;
    const count = Math.round(span * (5 + rootIntensity * 12));
    for (let i = 0; i < count; i++) {
      const u = (rand() - 0.5) * span;
      const maxDepth = Math.min(
        soilDepth * 0.78,
        soilDepth * (0.2 + rootIntensity * 0.55) * (0.55 + rand() * 0.6)
      );
      const pts: THREE.Vector3[] = [];
      const steps = 4;
      let curU = u;
      let curY = -0.02;
      for (let s = 0; s <= steps; s++) {
        pts.push(
          side === 'front'
            ? new THREE.Vector3(curU, curY, length * 0.5 + 0.012)
            : side === 'right'
              ? new THREE.Vector3(width * 0.5 + 0.012, curY, curU)
              : new THREE.Vector3(-width * 0.5 - 0.012, curY, curU)
        );
        curU += (rand() - 0.5) * 0.14;
        curY -= maxDepth / steps;
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const radius = 0.008 + rootIntensity * 0.01 * rand();
      const tube = track.geo(new THREE.TubeGeometry(curve, 6, radius, 4, false));
      const mesh = new THREE.Mesh(tube, rand() > 0.45 ? fineMat : rootMat);
      rootGroup.add(mesh);

      // Small lateral branch off deeper roots
      if (rootIntensity > 0.4 && rand() > 0.45) {
        const mid = pts[1 + Math.floor(rand() * 2)];
        const dir = rand() > 0.5 ? 1 : -1;
        const bPts = [
          mid.clone(),
          mid.clone().add(
            side === 'front'
              ? new THREE.Vector3(dir * (0.08 + rand() * 0.1), -0.08 - rand() * 0.08, 0)
              : new THREE.Vector3(0, -0.08 - rand() * 0.08, dir * (0.08 + rand() * 0.1))
          ),
        ];
        const bCurve = new THREE.CatmullRomCurve3(bPts);
        const bTube = track.geo(new THREE.TubeGeometry(bCurve, 4, radius * 0.58, 4, false));
        rootGroup.add(new THREE.Mesh(bTube, fineMat));
      }
    }
  };

  addSideRoots('front');
  addSideRoots('left');
  addSideRoots('right');
  return rootGroup;
}

/**
 * Builds rich instanced vegetation + cutaway root networks for a given plot preset.
 */
export function buildVegetationForPlot(params: {
  presetId: CoverPresetId;
  effectiveC: number;
  width: number;
  length: number;
  soilDepth: number;
  getHeightAt: (x: number, z: number) => number;
  seed: number;
}): VegetationBuildResult {
  const { presetId, effectiveC, width, length, soilDepth, getHeightAt, seed } = params;
  const group = new THREE.Group();
  group.name = `vegetation-${presetId}`;
  const track = createDisposer();
  const rand = mulberry32(seed);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const swayMeshes: VegetationBuildResult['swayMeshes'] = [];

  // Map effective visual density (note: strictly visual representation; C ≠ cover %)
  let visualMode: 'bare' | 'crops' | 'grass-strips' | 'mulch' | 'forest';
  if (presetId === 'custom') {
    if (effectiveC >= 0.78) visualMode = 'bare';
    else if (effectiveC >= 0.42) visualMode = 'crops';
    else if (effectiveC >= 0.20) visualMode = 'grass-strips';
    else if (effectiveC >= 0.08) visualMode = 'mulch';
    else visualMode = 'forest';
  } else if (presetId === 'bare-fallow') visualMode = 'bare';
  else if (presetId === 'conventional-row-crop') visualMode = 'crops';
  else if (presetId === 'grass-strip') visualMode = 'grass-strips';
  else if (presetId === 'mulch-conservation') visualMode = 'mulch';
  else visualMode = 'forest';

  // For custom C, blend intensity smoothly
  const protectFactor = Math.max(0, Math.min(1, 1 - effectiveC));
  const rootIntensity =
    visualMode === 'bare'
      ? presetId === 'custom'
        ? protectFactor * 0.6
        : 0
      : visualMode === 'crops'
        ? 0.36
        : visualMode === 'grass-strips'
          ? 0.72
          : visualMode === 'mulch'
            ? 0.56
            : 1.0;

  // Always add realistic scattered surface pebbles/clods on bare/low cover plots
  const clodCount = visualMode === 'bare' ? 140 : visualMode === 'crops' ? 75 : 30;
  const clodGeo = track.geo(new THREE.DodecahedronGeometry(0.055, 0));
  const clodMat = track.mat(
    new THREE.MeshStandardMaterial({ color: 0x6f5a47, roughness: 0.96, flatShading: true })
  );
  const clods = new THREE.InstancedMesh(clodGeo, clodMat, clodCount);
  clods.castShadow = true;
  clods.receiveShadow = true;
  for (let i = 0; i < clodCount; i++) {
    const x = (rand() - 0.5) * (width - 0.22);
    const z = (rand() - 0.5) * (length - 0.22);
    const y = getHeightAt(x, z) + 0.015;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const sx = 0.5 + rand() * 1.1;
    const sy = 0.35 + rand() * 0.55;
    dummy.scale.set(sx, sy, sx * (0.7 + rand() * 0.5));
    dummy.updateMatrix();
    clods.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.07 + rand() * 0.03, 0.2 + rand() * 0.12, 0.32 + rand() * 0.22);
    clods.setColorAt(i, color);
  }
  clods.instanceMatrix.needsUpdate = true;
  if (clods.instanceColor) clods.instanceColor.needsUpdate = true;
  group.add(clods);

  let canopyHeight = 0.15;
  let interceptionFraction = 0.0;

  // ── Mode 1: Bare Soil ──────────────────────────────────────────────────────
  if (visualMode === 'bare') {
    canopyHeight = 0.08;
    interceptionFraction = presetId === 'custom' ? protectFactor * 0.15 : 0.0;
    // Tiny cracked ridges along bare slope already shown by soil texture + pebbles
  }

  // ── Mode 2: Row Crops (Conventional Tillage) ───────────────────────────────
  if (visualMode === 'crops') {
    canopyHeight = 0.72;
    interceptionFraction = 0.42;
    const rows = 5;
    const plantsPerRow = 8;
    const totalPlants = rows * plantsPerRow;

    const stemGeo = track.geo(new THREE.CylinderGeometry(0.016, 0.025, 0.52, 6));
    stemGeo.translate(0, 0.26, 0);
    const stemMat = track.mat(new THREE.MeshStandardMaterial({ color: 0x4f7c33, roughness: 0.78 }));
    const stems = new THREE.InstancedMesh(stemGeo, stemMat, totalPlants);
    stems.castShadow = true;

    const leafGeo = track.geo(createGrassBladeGeo(0.38, 0.1));
    const leafMat = track.mat(
      new THREE.MeshStandardMaterial({
        color: 0x5c9b38,
        roughness: 0.65,
        side: THREE.DoubleSide,
      })
    );
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, totalPlants * 5);
    leaves.castShadow = true;

    let sIdx = 0;
    let lIdx = 0;
    for (let r = 0; r < rows; r++) {
      const rx = ((r + 0.5) / rows - 0.5) * (width - 0.46);
      for (let p = 0; p < plantsPerRow; p++) {
        const pz = ((p + 0.5) / plantsPerRow - 0.5) * (length - 0.46) + (rand() - 0.5) * 0.08;
        const py = getHeightAt(rx, pz) - 0.02;
        const hScale = 0.8 + rand() * 0.42;
        dummy.position.set(rx, py, pz);
        dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
        dummy.scale.set(1, hScale, 1);
        dummy.updateMatrix();
        stems.setMatrixAt(sIdx++, dummy.matrix);

        // 5 radiating crop leaves per stalk
        for (let l = 0; l < 5; l++) {
          const ly = py + (0.14 + l * 0.075) * hScale;
          dummy.position.set(rx, ly, pz);
          dummy.rotation.set(
            0.55 + rand() * 0.35,
            (l / 5) * Math.PI * 2 + rand() * 0.4,
            0
          );
          dummy.scale.setScalar(0.85 + rand() * 0.4);
          dummy.updateMatrix();
          leaves.setMatrixAt(lIdx, dummy.matrix);
          color.setHSL(0.24 + (rand() - 0.5) * 0.04, 0.52, 0.34 + rand() * 0.12);
          leaves.setColorAt(lIdx, color);
          lIdx++;
        }
      }
    }
    stems.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    group.add(stems, leaves);
    swayMeshes.push({ mesh: leaves, baseRotZ: 0, phase: rand() * 6, amp: 0.01 });
  }

  // ── Mode 3: Contour Grass Buffer Strips ────────────────────────────────────
  if (visualMode === 'grass-strips') {
    canopyHeight = 0.56;
    interceptionFraction = 0.68;
    const stripZPositions = [-length * 0.31, -length * 0.02, length * 0.27];
    const stripHalfDepth = 0.38;

    const bladeGeo = track.geo(createGrassBladeGeo(0.46, 0.048));
    const bladeMat = track.mat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );

    const bladesPerStrip = 420;
    const fillerBlades = 240; // sparse cover crop/grass between strips
    const totalBlades = stripZPositions.length * bladesPerStrip + fillerBlades;
    const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, totalBlades);
    blades.castShadow = true;
    blades.receiveShadow = true;

    let idx = 0;
    for (const sz of stripZPositions) {
      // Slight raised sediment-trapping berm base beneath each contour strip
      const bermGeo = track.geo(new THREE.BoxGeometry(width - 0.06, 0.055, stripHalfDepth * 1.9));
      const bermMat = track.mat(
        new THREE.MeshStandardMaterial({ color: 0x3f5e2c, roughness: 0.95 })
      );
      const berm = new THREE.Mesh(bermGeo, bermMat);
      berm.position.set(0, getHeightAt(0, sz) + 0.008, sz);
      berm.receiveShadow = true;
      group.add(berm);

      for (let i = 0; i < bladesPerStrip; i++) {
        const x = (rand() - 0.5) * (width - 0.14);
        const z = sz + (rand() - 0.5) * stripHalfDepth * 2;
        const y = getHeightAt(x, z);
        dummy.position.set(x, y, z);
        dummy.rotation.set(
          (rand() - 0.5) * 0.35,
          rand() * Math.PI * 2,
          (rand() - 0.5) * 0.25
        );
        dummy.scale.set(0.8 + rand() * 0.7, 0.65 + rand() * 0.85, 1);
        dummy.updateMatrix();
        blades.setMatrixAt(idx, dummy.matrix);
        // Lush Panicum / Palmarosa green-olive variations
        color.setHSL(0.25 + (rand() - 0.5) * 0.06, 0.45 + rand() * 0.2, 0.28 + rand() * 0.18);
        blades.setColorAt(idx, color);
        idx++;
      }
    }

    // Scattered short tufts in the inter-strip zones
    for (let i = 0; i < fillerBlades; i++) {
      const x = (rand() - 0.5) * (width - 0.16);
      const z = (rand() - 0.5) * (length - 0.2);
      const y = getHeightAt(x, z);
      dummy.position.set(x, y, z);
      dummy.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, 0);
      dummy.scale.set(0.7, 0.32 + rand() * 0.28, 1);
      dummy.updateMatrix();
      blades.setMatrixAt(idx, dummy.matrix);
      color.setHSL(0.21 + (rand() - 0.5) * 0.05, 0.38, 0.30 + rand() * 0.15);
      blades.setColorAt(idx, color);
      idx++;
    }

    blades.instanceMatrix.needsUpdate = true;
    if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
    group.add(blades);
    swayMeshes.push({ mesh: blades, baseRotZ: 0, phase: rand() * 6, amp: 0.012 });
  }

  // ── Mode 4: Residue Mulch + Conservation Cover ─────────────────────────────
  if (visualMode === 'mulch') {
    canopyHeight = 0.34;
    interceptionFraction = 0.82;

    // Dense golden straw mulch blanket
    const strawCount = 1200;
    const strawGeo = track.geo(new THREE.BoxGeometry(0.028, 0.012, 0.28));
    const strawMat = track.mat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 })
    );
    const straws = new THREE.InstancedMesh(strawGeo, strawMat, strawCount);
    straws.receiveShadow = true;
    for (let i = 0; i < strawCount; i++) {
      const x = (rand() - 0.5) * (width - 0.12);
      const z = (rand() - 0.5) * (length - 0.12);
      const y = getHeightAt(x, z) + 0.014 + rand() * 0.02;
      dummy.position.set(x, y, z);
      dummy.rotation.set(
        (rand() - 0.5) * 0.16,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.16
      );
      dummy.scale.set(0.7 + rand() * 0.9, 1, 0.55 + rand() * 1.1);
      dummy.updateMatrix();
      straws.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.11 + (rand() - 0.5) * 0.03, 0.48 + rand() * 0.18, 0.46 + rand() * 0.2);
      straws.setColorAt(i, color);
    }
    straws.instanceMatrix.needsUpdate = true;
    if (straws.instanceColor) straws.instanceColor.needsUpdate = true;
    group.add(straws);

    // Low leafy cover crop rosettes poking through mulch
    const coverGeo = track.geo(createGrassBladeGeo(0.24, 0.075));
    const coverMat = track.mat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const rosetteCount = 65;
    const cover = new THREE.InstancedMesh(coverGeo, coverMat, rosetteCount * 4);
    cover.castShadow = true;
    let cIdx = 0;
    for (let i = 0; i < rosetteCount; i++) {
      const x = (rand() - 0.5) * (width - 0.25);
      const z = (rand() - 0.5) * (length - 0.25);
      const y = getHeightAt(x, z) + 0.01;
      for (let b = 0; b < 4; b++) {
        dummy.position.set(x, y, z);
        dummy.rotation.set(0.5 + rand() * 0.3, (b / 4) * Math.PI * 2 + rand() * 0.5, 0);
        dummy.scale.setScalar(0.85 + rand() * 0.45);
        dummy.updateMatrix();
        cover.setMatrixAt(cIdx, dummy.matrix);
        color.setHSL(0.27 + (rand() - 0.5) * 0.05, 0.48, 0.30 + rand() * 0.14);
        cover.setColorAt(cIdx, color);
        cIdx++;
      }
    }
    cover.instanceMatrix.needsUpdate = true;
    if (cover.instanceColor) cover.instanceColor.needsUpdate = true;
    group.add(cover);
  }

  // ── Mode 5: Dense Native Forest (Multi-Layer Canopy + Understory + Litter) ─
  if (visualMode === 'forest') {
    canopyHeight = 2.05;
    interceptionFraction = 0.94;

    // Rich dark organic leaf-litter carpet
    const litterCount = 900;
    const litterGeo = track.geo(new THREE.CircleGeometry(0.068, 5));
    litterGeo.rotateX(-Math.PI / 2);
    const litterMat = track.mat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, side: THREE.DoubleSide })
    );
    const litter = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
    litter.receiveShadow = true;
    for (let i = 0; i < litterCount; i++) {
      const x = (rand() - 0.5) * (width - 0.12);
      const z = (rand() - 0.5) * (length - 0.12);
      dummy.position.set(x, getHeightAt(x, z) + 0.014, z);
      dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI * 2, (rand() - 0.5) * 0.2);
      dummy.scale.setScalar(0.6 + rand() * 1.1);
      dummy.updateMatrix();
      litter.setMatrixAt(i, dummy.matrix);
      const hue = rand() > 0.35 ? 0.07 + rand() * 0.05 : 0.27 + rand() * 0.05;
      color.setHSL(hue, 0.42, 0.22 + rand() * 0.16);
      litter.setColorAt(i, color);
    }
    litter.instanceMatrix.needsUpdate = true;
    if (litter.instanceColor) litter.instanceColor.needsUpdate = true;
    group.add(litter);

    // Dense understory grass & fern carpet
    const fernGeo = track.geo(createGrassBladeGeo(0.32, 0.062));
    const fernMat = track.mat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    const fernCount = 520;
    const ferns = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
    ferns.castShadow = true;
    ferns.receiveShadow = true;
    for (let i = 0; i < fernCount; i++) {
      const x = (rand() - 0.5) * (width - 0.16);
      const z = (rand() - 0.5) * (length - 0.16);
      dummy.position.set(x, getHeightAt(x, z), z);
      dummy.rotation.set(0.25 + rand() * 0.35, rand() * Math.PI * 2, 0);
      dummy.scale.set(0.8 + rand() * 0.5, 0.65 + rand() * 0.8, 1);
      dummy.updateMatrix();
      ferns.setMatrixAt(i, dummy.matrix);
      color.setHSL(0.30 + (rand() - 0.5) * 0.05, 0.48, 0.22 + rand() * 0.15);
      ferns.setColorAt(i, color);
    }
    ferns.instanceMatrix.needsUpdate = true;
    if (ferns.instanceColor) ferns.instanceColor.needsUpdate = true;
    group.add(ferns);

    // Layered natural-looking trees (tapered trunks + clusters of canopy foliage)
    const barkMat = track.mat(
      new THREE.MeshStandardMaterial({ color: 0x563d2d, roughness: 0.94 })
    );
    const foliageGeo = track.geo(new THREE.IcosahedronGeometry(0.42, 1));
    const foliageMat = track.mat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.76,
        flatShading: true,
      })
    );

    const treePositions = [
      { x: -0.78, z: -1.18, s: 1.08 },
      { x: 0.62, z: -1.05, s: 0.96 },
      { x: -0.15, z: -0.35, s: 1.18 },
      { x: -0.82, z: 0.42, s: 0.88 },
      { x: 0.74, z: 0.28, s: 1.04 },
      { x: -0.18, z: 1.08, s: 0.82 },
      { x: 0.65, z: 1.15, s: 0.72 },
    ];

    const puffCount = treePositions.length * 7;
    const puffs = new THREE.InstancedMesh(foliageGeo, foliageMat, puffCount);
    puffs.castShadow = true;
    puffs.receiveShadow = true;

    let pIdx = 0;
    treePositions.forEach((tp, ti) => {
      const baseY = getHeightAt(tp.x, tp.z) - 0.04;
      const trunkH = 1.05 * tp.s + (rand() - 0.5) * 0.2;
      const trunkGeo = track.geo(
        new THREE.CylinderGeometry(0.055 * tp.s, 0.105 * tp.s, trunkH, 7)
      );
      trunkGeo.translate(0, trunkH * 0.5, 0);
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.position.set(tp.x, baseY, tp.z);
      trunk.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI, (rand() - 0.5) * 0.08);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      group.add(trunk);

      // 2 secondary branches for organic silhouette
      for (let b = 0; b < 2; b++) {
        const bH = trunkH * 0.48;
        const bGeo = track.geo(new THREE.CylinderGeometry(0.024 * tp.s, 0.042 * tp.s, bH, 5));
        bGeo.translate(0, bH * 0.5, 0);
        const branch = new THREE.Mesh(bGeo, barkMat);
        branch.position.set(tp.x, baseY + trunkH * 0.55, tp.z);
        branch.rotation.set(
          (b === 0 ? 0.55 : -0.42),
          ti * 1.1 + b * 2.4,
          0.35
        );
        branch.castShadow = true;
        group.add(branch);
      }

      // 7 clustered canopy puffs per tree
      const crownCenterY = baseY + trunkH + 0.18 * tp.s;
      for (let k = 0; k < 7; k++) {
        const ang = (k / 6) * Math.PI * 2 + rand() * 0.5;
        const dist = k === 0 ? 0 : (0.24 + rand() * 0.22) * tp.s;
        const py = crownCenterY + (k === 0 ? 0.24 * tp.s : (rand() - 0.3) * 0.28 * tp.s);
        dummy.position.set(tp.x + Math.cos(ang) * dist, py, tp.z + Math.sin(ang) * dist);
        dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
        const puffScale = (k === 0 ? 1.05 : 0.65 + rand() * 0.38) * tp.s;
        dummy.scale.set(puffScale * 1.12, puffScale * 0.85, puffScale * 1.08);
        dummy.updateMatrix();
        puffs.setMatrixAt(pIdx, dummy.matrix);
        // Sunlit top vs deep forest shade
        const lightBoost = k === 0 ? 0.34 : 0.22 + rand() * 0.14;
        color.setHSL(0.30 + (rand() - 0.5) * 0.05, 0.44 + rand() * 0.18, lightBoost);
        puffs.setColorAt(pIdx, color);
        pIdx++;
      }
    });

    puffs.instanceMatrix.needsUpdate = true;
    if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
    group.add(puffs);
    swayMeshes.push({ mesh: puffs, baseRotZ: 0, phase: rand() * 6, amp: 0.008 });
  }

  // Cutaway root cross-section
  const rootGroup = buildCutawayRoots(width, length, soilDepth, rootIntensity, seed, track);
  group.add(rootGroup);

  return {
    group,
    rootGroup,
    swayMeshes,
    canopyHeight,
    interceptionFraction,
    dispose: () => track.dispose(),
  };
}
