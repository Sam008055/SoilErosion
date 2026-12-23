import * as THREE from 'three';
import {
  COVER_PRESETS,
  type CoverPresetId,
  type RusleResult,
  type SoilProfile,
} from '../rusle/model';
import {
  createNameplateCanvas,
  createSoilTextureSet,
  createTankScaleTexture,
  drawNameplate,
  type SoilTextureSet,
} from './textures';
import { buildVegetationForPlot, type VegetationBuildResult } from './vegetation';

export const PLOT_WIDTH = 2.6;
export const PLOT_LENGTH = 3.8;
export const PLOT_DEPTH = 0.92;

interface SplashParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  intercepted: boolean;
}

export interface PlotVisualState {
  slotId: 'A' | 'B' | 'C';
  roleLabel: string;
  presetId: CoverPresetId;
  result: RusleResult;
  percentDelta: number | null;
  soilProfile: SoilProfile;
  darkMode: boolean;
}

/**
 * Self-contained 3D laboratory soil erosion flume monolith:
 * - Tilts dynamically with slope steepness (%)
 * - Procedural O/A/B/C cutaway stratigraphy + 3D root tendrils
 * - Dynamic rill-carving terrain heightfield
 * - Custom GLSL animated surface runoff & sediment turbidity shader
 * - Canopy-aware falling rain streaks + ballistic raindrop splash particles
 * - Calibrated transparent acrylic sediment catch tank that fills proportionally to A
 * - Crisp live CanvasTexture front nameplate
 */
export class SoilPlotDiorama {
  public readonly root = new THREE.Group();
  private readonly tiltPivot = new THREE.Group();
  private readonly seed: number;

  private soilTextures: SoilTextureSet;
  private currentProfileId: string;
  private currentC: number;
  private currentDarkMode: boolean;

  private terrainGeo: THREE.PlaneGeometry;
  private terrainMat: THREE.MeshStandardMaterial;
  private terrainMesh: THREE.Mesh;
  private baseHeights: Float32Array;
  private rillMask: Float32Array;

  private sideMat: THREE.MeshStandardMaterial;
  private backMat: THREE.MeshStandardMaterial;
  private bottomMat: THREE.MeshStandardMaterial;
  private frameMat: THREE.MeshStandardMaterial;

  private runoffMat: THREE.ShaderMaterial;
  private runoffMesh: THREE.Mesh;

  private vegResult: VegetationBuildResult | null = null;

  // Rain system
  private readonly rainCount = 190;
  private rainDrops: RainDrop[] = [];
  private rainMesh: THREE.InstancedMesh;
  private rainMat: THREE.MeshBasicMaterial;

  // Splash detachment particles
  private readonly splashCount = 85;
  private splashParticles: SplashParticle[] = [];
  private splashMesh: THREE.InstancedMesh;
  private splashMat: THREE.MeshStandardMaterial;

  // Acrylic sediment catch tank
  private readonly tankGroup = new THREE.Group();
  private readonly tankInnerH = 0.68;
  private readonly tankInnerW = PLOT_WIDTH - 0.18;
  private readonly tankInnerD = 0.56;
  private sedimentFillMesh: THREE.Mesh;
  private sedimentFillMat: THREE.MeshStandardMaterial;
  private waterFillMesh: THREE.Mesh;
  private waterFillMat: THREE.MeshPhysicalMaterial;
  private weirStreamMesh: THREE.Mesh;
  private weirStreamMat: THREE.ShaderMaterial;
  private tankScaleTex: THREE.CanvasTexture;

  private rearStrut: THREE.Mesh;
  private midStrut: THREE.Mesh;

  // Nameplate
  private plateCtx: CanvasRenderingContext2D;
  private plateTex: THREE.CanvasTexture;
  private plateMesh: THREE.Mesh;

  // Simulation state
  private erosionProgress = 0; // 0..1 cumulative visual carving & tank fill
  private lastResult: RusleResult | null = null;
  private lastState: PlotVisualState | null = null;
  private lastRebuildKey = '';

  // Scratch reusable objects (zero render-loop allocations!)
  private readonly dummy = new THREE.Object3D();

  constructor(slotId: 'A' | 'B' | 'C', soilProfile: SoilProfile, maxAnisotropy: number) {
    this.root.name = `soil-plot-${slotId}`;
    this.seed = slotId === 'A' ? 101 : slotId === 'B' ? 202 : 303;
    this.currentProfileId = soilProfile.id;
    this.currentC = 1.0;
    this.currentDarkMode = false;

    this.tiltPivot.position.set(0, 0.92, -0.15);
    this.root.add(this.tiltPivot);

    // 1. Soil PBR textures
    this.soilTextures = createSoilTextureSet(soilProfile, maxAnisotropy);

    // 2. Top deforming soil terrain mesh (40 × 54 grid)
    this.terrainGeo = new THREE.PlaneGeometry(PLOT_WIDTH, PLOT_LENGTH, 38, 52);
    this.terrainGeo.rotateX(-Math.PI / 2);
    const pos = this.terrainGeo.attributes.position;
    this.baseHeights = new Float32Array(pos.count);
    this.rillMask = new Float32Array(pos.count);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Organic natural micro-topography + 3 subtle incipient rill paths downslope (+Z)
      const micro =
        Math.sin(x * 3.1 + this.seed) * 0.018 +
        Math.cos(z * 2.4 + x * 1.7 + this.seed * 0.5) * 0.014;
      const r1 = Math.exp(-Math.pow((x - (-0.65 + Math.sin(z * 1.15) * 0.14)) / 0.24, 2));
      const r2 = Math.exp(-Math.pow((x - (0.12 + Math.cos(z * 0.95) * 0.18)) / 0.28, 2));
      const r3 = Math.exp(-Math.pow((x - (0.76 + Math.sin(z * 1.35 + 1.2) * 0.12)) / 0.22, 2));
      const downslopeBoost = Math.max(0.15, (z + PLOT_LENGTH * 0.5) / PLOT_LENGTH);
      this.rillMask[i] = Math.min(1, (r1 + r2 * 1.1 + r3 * 0.9) * downslopeBoost);
      this.baseHeights[i] = micro;
      pos.setY(i, micro);
    }
    this.terrainGeo.computeVertexNormals();

    this.terrainMat = new THREE.MeshStandardMaterial({
      map: this.soilTextures.topMap,
      bumpMap: this.soilTextures.topBump,
      bumpScale: 0.045,
      roughnessMap: this.soilTextures.topRough,
      roughness: 0.92,
      metalness: 0.0,
    });
    this.terrainMesh = new THREE.Mesh(this.terrainGeo, this.terrainMat);
    this.terrainMesh.castShadow = true;
    this.terrainMesh.receiveShadow = true;
    this.tiltPivot.add(this.terrainMesh);

    // 3. Cutaway soil monolith walls (O/A/B/C stratigraphy)
    this.sideMat = new THREE.MeshStandardMaterial({
      map: this.soilTextures.sideMap,
      bumpMap: this.soilTextures.sideBump,
      bumpScale: 0.03,
      roughness: 0.94,
      metalness: 0.0,
    });
    this.backMat = this.sideMat;
    this.bottomMat = new THREE.MeshStandardMaterial({
      color: 0x3b3835,
      roughness: 0.98,
    });

    const coreGeo = new THREE.BoxGeometry(PLOT_WIDTH, PLOT_DEPTH, PLOT_LENGTH);
    const coreMaterials = [
      this.sideMat, // +X
      this.sideMat, // -X
      new THREE.MeshBasicMaterial({ visible: false }), // top hidden under terrain
      this.bottomMat, // -Y
      this.sideMat, // +Z (front cutaway face)
      this.backMat, // -Z (back)
    ];
    const coreMesh = new THREE.Mesh(coreGeo, coreMaterials);
    coreMesh.position.y = -PLOT_DEPTH * 0.5 - 0.04;
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    this.tiltPivot.add(coreMesh);

    // 4. Laboratory steel/slate retaining rim around sides & back (open front weir!)
    this.frameMat = new THREE.MeshStandardMaterial({
      color: 0x2a3544,
      roughness: 0.42,
      metalness: 0.55,
    });
    const railH = 0.14;
    const sideRailGeo = new THREE.BoxGeometry(0.05, railH, PLOT_LENGTH + 0.06);
    const leftRail = new THREE.Mesh(sideRailGeo, this.frameMat);
    leftRail.position.set(-PLOT_WIDTH * 0.5 - 0.025, 0.01, 0);
    leftRail.castShadow = true;
    const rightRail = new THREE.Mesh(sideRailGeo, this.frameMat);
    rightRail.position.set(PLOT_WIDTH * 0.5 + 0.025, 0.01, 0);
    rightRail.castShadow = true;
    const backRailGeo = new THREE.BoxGeometry(PLOT_WIDTH + 0.1, railH + 0.05, 0.055);
    const backRail = new THREE.Mesh(backRailGeo, this.frameMat);
    backRail.position.set(0, 0.035, -PLOT_LENGTH * 0.5 - 0.025);
    backRail.castShadow = true;
    this.tiltPivot.add(leftRail, rightRail, backRail);

    // Support pedestal legs underneath the tilt pivot (fixed to world ground)
    const legMat = new THREE.MeshStandardMaterial({
      color: 0x263140,
      roughness: 0.5,
      metalness: 0.6,
    });
    const rearStrutGeo = new THREE.BoxGeometry(PLOT_WIDTH * 0.88, 1, 0.14);
    this.rearStrut = new THREE.Mesh(rearStrutGeo, legMat);
    this.rearStrut.position.set(0, 0.45, -1.35);
    this.rearStrut.castShadow = true;
    this.rearStrut.receiveShadow = true;
    this.midStrut = new THREE.Mesh(new THREE.BoxGeometry(PLOT_WIDTH * 0.88, 1, 0.14), legMat);
    this.midStrut.position.set(0, 0.275, 0.72);
    this.midStrut.castShadow = true;
    this.midStrut.receiveShadow = true;
    this.root.add(this.rearStrut, this.midStrut);

    // 5. Downslope stainless weir chute lip
    const chuteGeo = new THREE.BoxGeometry(PLOT_WIDTH + 0.02, 0.05, 0.36);
    const chuteMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.35,
      metalness: 0.78,
    });
    const chute = new THREE.Mesh(chuteGeo, chuteMat);
    chute.position.set(0, -0.045, PLOT_LENGTH * 0.5 + 0.17);
    chute.rotation.x = 0.26;
    chute.castShadow = true;
    this.tiltPivot.add(chute);

    // 6. Custom GLSL animated surface runoff sheet shader
    const runoffGeo = new THREE.PlaneGeometry(PLOT_WIDTH - 0.06, PLOT_LENGTH - 0.06, 28, 36);
    runoffGeo.rotateX(-Math.PI / 2);
    this.runoffMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.5 },
        uTurbidity: { value: 0.7 },
        uMudColor: { value: new THREE.Color(soilProfile.wetTint) },
        uWaterColor: { value: new THREE.Color(0x5da9d6) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uTurbidity;
        uniform vec3 uMudColor;
        uniform vec3 uWaterColor;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          // 3 meandering rill channels flowing from top (vUv.y = 1) to bottom (vUv.y = 0)
          float down = 1.0 - vUv.y;
          float c1 = exp(-pow((vUv.x - (0.25 + sin(down * 5.0) * 0.04)) / 0.085, 2.0));
          float c2 = exp(-pow((vUv.x - (0.54 + cos(down * 4.2) * 0.05)) / 0.105, 2.0));
          float c3 = exp(-pow((vUv.x - (0.79 + sin(down * 5.8 + 1.2) * 0.04)) / 0.075, 2.0));
          float channel = clamp((c1 + c2 * 1.1 + c3 * 0.9) * smoothstep(0.02, 0.85, down), 0.0, 1.0);

          float flow = noise(vec2(vUv.x * 16.0, down * 14.0 - uTime * (1.8 + uIntensity * 2.4)));
          float ripple = noise(vec2(vUv.x * 28.0, down * 26.0 - uTime * (3.2 + uIntensity * 3.0)));
          float sheen = smoothstep(0.55, 0.95, ripple) * 0.25;

          float alpha = channel * (0.18 + 0.55 * flow) * uIntensity;
          alpha += smoothstep(0.15, 1.0, down) * 0.08 * uIntensity * (0.4 + 0.6 * flow);
          alpha *= smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);

          vec3 col = mix(uWaterColor, uMudColor, clamp(uTurbidity * 1.15, 0.0, 0.96));
          col += vec3(0.85, 0.93, 1.0) * sheen * (1.0 - uTurbidity * 0.55);

          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.86));
        }
      `,
    });
    this.runoffMesh = new THREE.Mesh(runoffGeo, this.runoffMat);
    this.runoffMesh.position.y = 0.032;
    this.tiltPivot.add(this.runoffMesh);

    // 7. Falling weir water stream into the acrylic sediment tank
    const streamGeo = new THREE.PlaneGeometry(PLOT_WIDTH * 0.72, 0.56, 12, 6);
    this.weirStreamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.5 },
        uTurbidity: { value: 0.7 },
        uMudColor: { value: new THREE.Color(soilProfile.wetTint) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          p.z += (1.0 - vUv.y) * 0.14;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uTurbidity;
        uniform vec3 uMudColor;
        varying vec2 vUv;
        void main() {
          float streak = 0.5 + 0.5 * sin(vUv.x * 48.0 + sin(vUv.y * 8.0 + uTime * 9.0) * 1.2);
          float fall = 0.5 + 0.5 * sin(vUv.y * 22.0 + uTime * 16.0);
          float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          vec3 clearCol = vec3(0.55, 0.80, 0.96);
          vec3 col = mix(clearCol, uMudColor * 1.1, clamp(uTurbidity * 1.1, 0.0, 0.95));
          float alpha = edgeFade * (0.2 + 0.65 * streak * fall) * uIntensity * 0.85;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.weirStreamMesh = new THREE.Mesh(streamGeo, this.weirStreamMat);
    this.weirStreamMesh.position.set(0, 0.36, PLOT_LENGTH * 0.5 + 0.22);
    this.root.add(this.weirStreamMesh);

    // 8. Transparent Acrylic Sediment Catch Tank (sits flush on plinth at front)
    this.tankGroup.position.set(0, 0.02, PLOT_LENGTH * 0.5 + 0.32);
    this.root.add(this.tankGroup);

    // Dark rubberized tank base tray
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(this.tankInnerW + 0.12, 0.06, this.tankInnerD + 0.12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.3 })
    );
    tray.position.y = 0.03;
    tray.receiveShadow = true;
    this.tankGroup.add(tray);

    // Settled muddy sediment layer (height driven by cumulative eroded soil!)
    this.sedimentFillMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(soilProfile.wetTint),
      roughness: 0.72,
      metalness: 0.0,
    });
    this.sedimentFillMesh = new THREE.Mesh(
      new THREE.BoxGeometry(this.tankInnerW, 1, this.tankInnerD),
      this.sedimentFillMat
    );
    this.sedimentFillMesh.position.y = 0.06;
    this.tankGroup.add(this.sedimentFillMesh);

    // Cloudy runoff water column above settled sediment
    this.waterFillMat = new THREE.MeshPhysicalMaterial({
      color: 0x7cb8d8,
      roughness: 0.12,
      metalness: 0.0,
      transparent: true,
      opacity: 0.42,
      reflectivity: 0.8,
      depthWrite: false,
    });
    this.waterFillMesh = new THREE.Mesh(
      new THREE.BoxGeometry(this.tankInnerW - 0.01, 1, this.tankInnerD - 0.01),
      this.waterFillMat
    );
    this.waterFillMesh.position.y = 0.25;
    this.tankGroup.add(this.waterFillMesh);

    // Acrylic outer shell
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6f2ff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.2,
      reflectivity: 0.9,
      depthWrite: false,
    });
    const tankBox = new THREE.Mesh(
      new THREE.BoxGeometry(this.tankInnerW + 0.04, this.tankInnerH, this.tankInnerD + 0.04),
      glassMat
    );
    tankBox.position.y = 0.06 + this.tankInnerH * 0.5;
    this.tankGroup.add(tankBox);

    // Crisp rim & vertical corner brackets
    const rimEdges = new THREE.EdgesGeometry(tankBox.geometry);
    const rimLine = new THREE.LineSegments(
      rimEdges,
      new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.72 })
    );
    rimLine.position.copy(tankBox.position);
    this.tankGroup.add(rimLine);

    // Graduated tick scale decal on front acrylic wall
    this.tankScaleTex = createTankScaleTexture();
    const scalePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(this.tankInnerW * 0.92, this.tankInnerH * 0.92),
      new THREE.MeshBasicMaterial({ map: this.tankScaleTex, transparent: true, depthWrite: false })
    );
    scalePlane.position.set(0, tankBox.position.y, this.tankInnerD * 0.5 + 0.026);
    this.tankGroup.add(scalePlane);

    // 9. Canopy-aware Instanced Rainfall Streaks
    const rainGeo = new THREE.CylinderGeometry(0.0045, 0.009, 0.28, 4);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xcfe8ff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, this.rainMat, this.rainCount);
    this.rainMesh.frustumCulled = false;
    this.tiltPivot.add(this.rainMesh);

    for (let i = 0; i < this.rainCount; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * (PLOT_WIDTH - 0.1),
        y: Math.random() * 4.2,
        z: (Math.random() - 0.5) * (PLOT_LENGTH - 0.1),
        speed: 4.5 + Math.random() * 2.8,
        intercepted: Math.random() < 0.0,
      });
    }

    // 10. Ballistic Raindrop Splash Particles (mud detachment visualization)
    const splashGeo = new THREE.SphereGeometry(0.026, 6, 5);
    this.splashMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(soilProfile.wetTint),
      roughness: 0.85,
    });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, this.splashMat, this.splashCount);
    this.splashMesh.frustumCulled = false;
    this.tiltPivot.add(this.splashMesh);

    for (let i = 0; i < this.splashCount; i++) {
      this.splashParticles.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 1,
        life: 0.45,
      });
    }

    // 11. Front Plinth Nameplate Readout Card
    const plate = createNameplateCanvas();
    this.plateCtx = plate.ctx;
    this.plateTex = plate.texture;
    const plateGeo = new THREE.PlaneGeometry(2.55, 0.64);
    this.plateMesh = new THREE.Mesh(
      plateGeo,
      new THREE.MeshBasicMaterial({ map: this.plateTex, transparent: true })
    );
    this.plateMesh.position.set(0, 0.34, PLOT_LENGTH * 0.5 + 0.72);
    this.plateMesh.rotation.x = -0.34;
    this.root.add(this.plateMesh);
  }

  private getHeightAt = (x: number, z: number): number => {
    const micro =
      Math.sin(x * 3.1 + this.seed) * 0.018 +
      Math.cos(z * 2.4 + x * 1.7 + this.seed * 0.5) * 0.014;
    const r1 = Math.exp(-Math.pow((x - (-0.65 + Math.sin(z * 1.15) * 0.14)) / 0.24, 2));
    const r2 = Math.exp(-Math.pow((x - (0.12 + Math.cos(z * 0.95) * 0.18)) / 0.28, 2));
    const r3 = Math.exp(-Math.pow((x - (0.76 + Math.sin(z * 1.35 + 1.2) * 0.12)) / 0.22, 2));
    const downslopeBoost = Math.max(0.15, (z + PLOT_LENGTH * 0.5) / PLOT_LENGTH);
    const mask = Math.min(1, (r1 + r2 * 1.1 + r3 * 0.9) * downslopeBoost);
    const cFactor = this.currentC;
    const depth = this.erosionProgress * (0.01 + Math.pow(cFactor, 0.7) * 0.17);
    return micro - mask * depth;
  };

  /** Apply updated RUSLE simulation state (only rebuilds vegetation when preset/profile/C tier changes) */
  public applyState(state: PlotVisualState, maxAnisotropy: number) {
    this.lastState = state;
    this.lastResult = state.result;
    this.currentC = state.result.C;
    this.currentDarkMode = state.darkMode;

    // 1. Update soil profile textures if changed
    if (this.currentProfileId !== state.soilProfile.id) {
      this.currentProfileId = state.soilProfile.id;
      this.soilTextures.dispose();
      this.soilTextures = createSoilTextureSet(state.soilProfile, maxAnisotropy);
      this.terrainMat.map = this.soilTextures.topMap;
      this.terrainMat.bumpMap = this.soilTextures.topBump;
      this.terrainMat.roughnessMap = this.soilTextures.topRough;
      this.terrainMat.needsUpdate = true;
      this.sideMat.map = this.soilTextures.sideMap;
      this.sideMat.bumpMap = this.soilTextures.sideBump;
      this.sideMat.needsUpdate = true;
      this.runoffMat.uniforms.uMudColor.value.set(state.soilProfile.wetTint);
      this.weirStreamMat.uniforms.uMudColor.value.set(state.soilProfile.wetTint);
      this.sedimentFillMat.color.set(state.soilProfile.wetTint);
      this.splashMat.color.set(state.soilProfile.wetTint);
    }

    // 2. Smooth visual tilt matching slope steepness (%) — mathematically grounded above plinth y=0
    const visualSlopeRad = THREE.MathUtils.clamp(
      ((state.result.slopeDeg * Math.PI) / 180) * 1.45,
      0.04,
      0.46
    );
    const sinA = Math.sin(visualSlopeRad);
    const cosA = Math.cos(visualSlopeRad);
    // Guarantee lowest front-bottom corner of soil monolith clears plinth y = 0.08
    const minPivotY = PLOT_DEPTH * cosA + (PLOT_LENGTH * 0.5 + 0.04) * sinA + 0.12;
    this.tiltPivot.rotation.x = visualSlopeRad;
    this.tiltPivot.position.y = minPivotY;

    // Fit support struts precisely beneath the tilted monolith bottom
    const rearBottom = new THREE.Vector3(0, -PLOT_DEPTH - 0.04, -1.2)
      .applyEuler(this.tiltPivot.rotation)
      .add(this.tiltPivot.position);
    const rearH = Math.max(0.12, rearBottom.y + 0.02);
    this.rearStrut.scale.y = rearH;
    this.rearStrut.position.set(0, rearH * 0.5, rearBottom.z);

    const midBottom = new THREE.Vector3(0, -PLOT_DEPTH - 0.04, 0.85)
      .applyEuler(this.tiltPivot.rotation)
      .add(this.tiltPivot.position);
    const midH = Math.max(0.08, midBottom.y + 0.02);
    this.midStrut.scale.y = midH;
    this.midStrut.position.set(0, midH * 0.5, midBottom.z);

    // Reposition weir falling stream, acrylic catch tank, and nameplate dynamically to match lip
    const lipWorld = new THREE.Vector3(0, -0.09, PLOT_LENGTH * 0.5 + 0.34)
      .applyEuler(this.tiltPivot.rotation)
      .add(this.tiltPivot.position);
    this.tankGroup.position.set(0, 0.02, lipWorld.z + 0.14);
    this.plateMesh.position.set(0, 0.34, this.tankGroup.position.z + 0.44);

    const waterTopY = 0.44;
    const dropH = Math.max(0.22, lipWorld.y - waterTopY * 0.6);
    this.weirStreamMesh.scale.y = dropH / 0.56;
    this.weirStreamMesh.position.set(0, lipWorld.y - dropH * 0.5, lipWorld.z - 0.02);

    // 3. Rebuild vegetation only when preset or custom C bucket changes
    const rebuildKey = `${state.presetId}:${Math.round(state.result.C * 20)}`;
    if (rebuildKey !== this.lastRebuildKey) {
      this.lastRebuildKey = rebuildKey;
      if (this.vegResult) {
        this.tiltPivot.remove(this.vegResult.group);
        this.vegResult.dispose();
        this.vegResult = null;
      }
      this.vegResult = buildVegetationForPlot({
        presetId: state.presetId,
        effectiveC: state.result.C,
        width: PLOT_WIDTH,
        length: PLOT_LENGTH,
        soilDepth: PLOT_DEPTH,
        getHeightAt: (x, z) => {
          const micro =
            Math.sin(x * 3.1 + this.seed) * 0.018 +
            Math.cos(z * 2.4 + x * 1.7 + this.seed * 0.5) * 0.014;
          return micro;
        },
        seed: this.seed,
      });
      this.tiltPivot.add(this.vegResult.group);
    }

    // 4. Update wet soil darkening slightly when raining / eroded
    const wetness = Math.min(1, state.result.R / 600);
    this.terrainMat.roughness = THREE.MathUtils.lerp(0.95, 0.72, wetness * (0.35 + state.result.C * 0.65));

    // 5. Update acrylic nameplate
    const preset = COVER_PRESETS[state.presetId];
    drawNameplate(this.plateCtx, this.plateTex, {
      roleLabel: state.roleLabel,
      presetName: preset.shortName,
      cValue: state.result.C,
      annualLoss: state.result.A,
      percentDelta: state.percentDelta,
      accentColor: preset.accentColor,
      darkMode: this.currentDarkMode,
    });
  }

  public resetErosion() {
    this.erosionProgress = 0;
    this.updateTerrainVertices();
  }

  private updateTerrainVertices() {
    const pos = this.terrainGeo.attributes.position;
    const cPower = Math.pow(this.currentC, 0.72);
    const carveScale = this.erosionProgress * (0.006 + cPower * 0.115);
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, this.baseHeights[i] - this.rillMask[i] * carveScale);
    }
    pos.needsUpdate = true;
    this.terrainGeo.computeVertexNormals();
  }

  /** Advance per-frame animation: rain, splash, runoff flow, rill carving & tank fill */
  public update(dt: number, elapsed: number, rainPlaying: boolean, simSpeed: number, maxPlotA: number) {
    if (!this.lastResult) return;

    const Rnorm = THREE.MathUtils.clamp(this.lastResult.R / 550, 0.15, 1.35);
    const Anorm = maxPlotA > 0 ? THREE.MathUtils.clamp(this.lastResult.A / maxPlotA, 0, 1) : 0;
    const absoluteASeverity = THREE.MathUtils.clamp(this.lastResult.A / 35, 0.02, 1.0);
    const interception = this.vegResult?.interceptionFraction ?? 0;
    const canopyH = this.vegResult?.canopyHeight ?? 0.2;

    // 1. Advance cumulative erosion & rill carving
    if (rainPlaying && this.erosionProgress < 1.0) {
      const rate = 0.042 * simSpeed * (0.35 + Rnorm * 0.65);
      this.erosionProgress = Math.min(1.0, this.erosionProgress + dt * rate);
      this.updateTerrainVertices();
    }

    // 2. Update runoff shader uniforms
    const runoffActive = rainPlaying ? (0.35 + Rnorm * 0.65) : 0.12;
    this.runoffMat.uniforms.uTime.value = elapsed * (rainPlaying ? simSpeed : 0.2);
    this.runoffMat.uniforms.uIntensity.value = runoffActive * (0.25 + 0.75 * Math.pow(this.currentC, 0.45));
    this.runoffMat.uniforms.uTurbidity.value = Math.min(1, Anorm * 0.75 + this.currentC * 0.35);

    // 3. Update weir falling stream into tank
    this.weirStreamMat.uniforms.uTime.value = elapsed * (rainPlaying ? simSpeed : 0.25);
    this.weirStreamMat.uniforms.uIntensity.value = rainPlaying
      ? 0.35 + Rnorm * 0.55 * (0.45 + this.currentC * 0.55)
      : 0.0;
    this.weirStreamMat.uniforms.uTurbidity.value = Math.min(1, Anorm * 0.8 + this.currentC * 0.3);
    this.weirStreamMesh.visible = rainPlaying;

    // 4. Update acrylic tank sediment layer & muddy water height (exact visual proportion to A!)
    const fillFactor = 0.12 + this.erosionProgress * 0.88;
    const sedimentTargetH = Math.max(
      0.012,
      this.tankInnerH * 0.66 * (0.04 + Anorm * 0.96) * fillFactor * (0.45 + absoluteASeverity * 0.55)
    );
    const sedH = Math.min(this.tankInnerH * 0.72, sedimentTargetH);
    this.sedimentFillMesh.scale.y = sedH;
    this.sedimentFillMesh.position.y = 0.06 + sedH * 0.5;

    const waterExtraH = Math.min(
      this.tankInnerH - sedH - 0.04,
      0.08 + fillFactor * 0.26 * (0.55 + Rnorm * 0.45)
    );
    this.waterFillMesh.scale.y = Math.max(0.03, waterExtraH);
    this.waterFillMesh.position.y = 0.06 + sedH + Math.max(0.03, waterExtraH) * 0.5;

    // Tint tank water by turbidity (crystal clear under forest, muddy brown under bare fallow!)
    const mudCol = new THREE.Color(this.lastState?.soilProfile.wetTint ?? '#5e3c24');
    const clearCol = new THREE.Color(0x6db9e0);
    this.waterFillMat.color.copy(clearCol).lerp(mudCol, Math.min(0.92, Anorm * 0.85 + 0.05));
    this.waterFillMat.opacity = THREE.MathUtils.lerp(0.32, 0.76, Anorm);

    // 5. Animate rain streaks (intercepted drops stop at canopy height!)
    this.rainMesh.visible = rainPlaying;
    if (rainPlaying) {
      this.rainMat.opacity = THREE.MathUtils.clamp(0.28 + Rnorm * 0.36, 0.25, 0.68);
      for (let i = 0; i < this.rainCount; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * dt * (0.7 + Rnorm * 0.65) * simSpeed;
        drop.x += 0.25 * dt * simSpeed;
        const stopY = drop.intercepted ? canopyH * 0.72 : 0.02;
        if (drop.y < stopY) {
          drop.y = 3.2 + Math.random() * 1.6;
          drop.x = (Math.random() - 0.5) * (PLOT_WIDTH - 0.14);
          drop.z = (Math.random() - 0.5) * (PLOT_LENGTH - 0.14);
          drop.intercepted = Math.random() < interception;
        }
        this.dummy.position.set(drop.x, drop.y, drop.z);
        this.dummy.rotation.set(0, 0, -0.06);
        this.dummy.scale.set(1, 0.8 + Rnorm * 0.45, 1);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Animate ballistic splash detachment droplets (suppressed by canopy & mulch!)
    const splashActivity = rainPlaying ? (1 - interception * 0.92) * Rnorm : 0;
    this.splashMesh.visible = splashActivity > 0.05;
    if (this.splashMesh.visible) {
      for (let i = 0; i < this.splashCount; i++) {
        const p = this.splashParticles[i];
        p.age += dt * simSpeed;
        if (p.age >= p.life) {
          const active = Math.random() < splashActivity * 0.9;
          p.age = 0;
          p.life = 0.26 + Math.random() * 0.28;
          if (active) {
            p.x = (Math.random() - 0.5) * (PLOT_WIDTH - 0.2);
            p.z = (Math.random() - 0.5) * (PLOT_LENGTH - 0.2);
            p.y = this.getHeightAt(p.x, p.z) + 0.02;
            const ang = Math.random() * Math.PI * 2;
            const spd = 0.45 + Math.random() * 0.75 * splashActivity;
            p.vx = Math.cos(ang) * spd;
            p.vz = Math.sin(ang) * spd + 0.25;
            p.vy = 1.05 + Math.random() * 1.1 * splashActivity;
          } else {
            p.y = -20;
            p.vx = p.vy = p.vz = 0;
          }
        } else if (p.y > -10) {
          p.vy -= 5.8 * dt * simSpeed;
          p.x += p.vx * dt * simSpeed;
          p.y += p.vy * dt * simSpeed;
          p.z += p.vz * dt * simSpeed;
        }
        const scale = p.y > -10 ? Math.max(0.15, 1 - p.age / p.life) : 0.0001;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(scale);
        this.dummy.updateMatrix();
        this.splashMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.splashMesh.instanceMatrix.needsUpdate = true;
    }

    // 7. Gentle breeze sway on plants/canopies
    if (this.vegResult) {
      for (const s of this.vegResult.swayMeshes) {
        s.mesh.rotation.z = s.baseRotZ + Math.sin(elapsed * 1.6 + s.phase) * s.amp;
      }
    }
  }

  public dispose() {
    this.soilTextures.dispose();
    this.terrainGeo.dispose();
    this.terrainMat.dispose();
    this.sideMat.dispose();
    this.bottomMat.dispose();
    this.frameMat.dispose();
    this.runoffMesh.geometry.dispose();
    this.runoffMat.dispose();
    this.weirStreamMesh.geometry.dispose();
    this.weirStreamMat.dispose();
    this.sedimentFillMesh.geometry.dispose();
    this.sedimentFillMat.dispose();
    this.waterFillMesh.geometry.dispose();
    this.waterFillMat.dispose();
    this.tankScaleTex.dispose();
    this.rainMesh.geometry.dispose();
    this.rainMat.dispose();
    this.splashMesh.geometry.dispose();
    this.splashMat.dispose();
    this.plateTex.dispose();
    this.plateMesh.geometry.dispose();
    (this.plateMesh.material as THREE.Material).dispose();
    if (this.vegResult) {
      this.vegResult.dispose();
    }
    this.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose?.();
      }
    });
  }
}
