import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SoilPlotDiorama, type PlotVisualState } from './SoilPlotDiorama';
import { createPlinthTexture } from './textures';

export type CameraPresetId = 'compare' | 'splash' | 'roots' | 'tanks' | 'top';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  compare: { pos: [0, 4.9, 11.4], target: [0, 0.42, 0.3] },
  splash: { pos: [-1.85, 2.25, 4.15], target: [-3.15, 1.0, 0.2] },
  roots: { pos: [2.15, 1.55, 4.45], target: [3.15, 0.58, 1.55] },
  tanks: { pos: [0.25, 1.55, 6.2], target: [0, 0.22, 2.25] },
  top: { pos: [0, 11.6, 2.1], target: [0, 0.45, 0.15] },
};

/**
 * Orchestrates the Three.js WebGL scene for all 3 RUSLE soil erosion flume plots.
 * Follows three-best-practices: clamped delta, single RAF loop, tight shadows,
 * pixelRatio <= 2, ResizeObserver, context-loss guard, full recursive disposal.
 */
export class ErosionSceneManager {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly plinthMesh: THREE.Mesh;
  private plinthTex: THREE.CanvasTexture;
  private readonly skyMat: THREE.ShaderMaterial;

  private readonly plots: [SoilPlotDiorama, SoilPlotDiorama, SoilPlotDiorama];
  private readonly resizeObserver: ResizeObserver;
  private readonly maxAnisotropy: number;

  private rainPlaying = true;
  private simSpeed = 1.0;
  private darkMode = false;
  private maxPlotA = 10;

  private rafTimeLast = 0;
  private elapsed = 0;
  private disposed = false;

  // Smooth camera transition
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;

  constructor(container: HTMLElement, initialStates: [PlotVisualState, PlotVisualState, PlotVisualState]) {
    this.container = container;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // Scene & fog
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xdbe6f2, 18, 42);

    // Gradient sky dome
    const skyGeo = new THREE.SphereGeometry(38, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x6ea8d6) },
        uMid: { value: new THREE.Color(0xcde2f2) },
        uBottom: { value: new THREE.Color(0xeef2f6) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBottom;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(uBottom, uMid, smoothstep(-0.15, 0.18, h));
          col = mix(col, uTop, smoothstep(0.15, 0.82, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(skyDome);

    // Camera & OrbitControls
    const aspect = (container.clientWidth || 1280) / Math.max(1, container.clientHeight || 720);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 100);
    this.camera.position.set(...CAMERA_PRESETS.compare.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 22;
    this.controls.target.set(...CAMERA_PRESETS.compare.target);
    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
    });

    // Three-point outdoor scientific studio lighting
    this.hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x8d7258, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5e4, 2.05);
    this.keyLight.position.set(7.5, 11.5, 7.5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -8.5;
    this.keyLight.shadow.camera.right = 8.5;
    this.keyLight.shadow.camera.top = 6.5;
    this.keyLight.shadow.camera.bottom = -6.5;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 28;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9bc4ea, 0.55);
    this.rimLight.position.set(-7, 5, -8);
    this.scene.add(this.rimLight);

    // Laboratory plinth / table beneath the 3 flume plots
    this.plinthTex = createPlinthTexture(false);
    const plinthGeo = new THREE.BoxGeometry(10.8, 0.36, 7.6);
    const plinthMat = new THREE.MeshStandardMaterial({
      map: this.plinthTex,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    this.plinthMesh.position.set(0, -0.18, 0.45);
    this.plinthMesh.receiveShadow = true;
    this.scene.add(this.plinthMesh);

    // Subtle soft ground floor extending to horizon fog
    const floorGeo = new THREE.CircleGeometry(36, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.96,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.37;
    floor.receiveShadow = true;
    floor.name = 'horizon-floor';
    this.scene.add(floor);

    // 3 side-by-side Soil Plot Dioramas (Baseline / Scenario 1 / Scenario 2)
    const spacing = 3.15;
    const plotA = new SoilPlotDiorama('A', initialStates[0].soilProfile, this.maxAnisotropy);
    plotA.root.position.set(-spacing, 0, 0);
    const plotB = new SoilPlotDiorama('B', initialStates[1].soilProfile, this.maxAnisotropy);
    plotB.root.position.set(0, 0, 0);
    const plotC = new SoilPlotDiorama('C', initialStates[2].soilProfile, this.maxAnisotropy);
    plotC.root.position.set(spacing, 0, 0);

    this.plots = [plotA, plotB, plotC];
    this.scene.add(plotA.root, plotB.root, plotC.root);

    this.syncStates(initialStates);

    // WebGL context loss guard
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    // ResizeObserver for crisp dynamic layout
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Start single render loop via setAnimationLoop
    this.rafTimeLast = performance.now();
    this.renderer.setAnimationLoop((now) => this.tick(now));
  }

  public syncStates(states: [PlotVisualState, PlotVisualState, PlotVisualState]) {
    this.maxPlotA = Math.max(0.01, ...states.map((s) => s.result.A));
    const dark = states[0].darkMode;
    if (dark !== this.darkMode) {
      this.applyTheme(dark);
    }
    this.plots.forEach((plot, idx) => {
      plot.applyState(states[idx], this.maxAnisotropy);
    });
  }

  private applyTheme(dark: boolean) {
    this.darkMode = dark;
    this.plinthTex.dispose();
    this.plinthTex = createPlinthTexture(dark);
    const pm = this.plinthMesh.material as THREE.MeshStandardMaterial;
    pm.map = this.plinthTex;
    pm.needsUpdate = true;

    const floor = this.scene.getObjectByName('horizon-floor') as THREE.Mesh | undefined;
    if (floor) {
      (floor.material as THREE.MeshStandardMaterial).color.setHex(dark ? 0x0b1118 : 0xcbd5e1);
    }

    if (dark) {
      this.skyMat.uniforms.uTop.value.setHex(0x0b1320);
      this.skyMat.uniforms.uMid.value.setHex(0x132236);
      this.skyMat.uniforms.uBottom.value.setHex(0x0d1724);
      (this.scene.fog as THREE.Fog).color.setHex(0x0d1724);
      this.hemiLight.color.setHex(0x7ca7d9);
      this.hemiLight.groundColor.setHex(0x1d1a18);
      this.hemiLight.intensity = 0.65;
      this.keyLight.intensity = 1.65;
      this.rimLight.intensity = 0.85;
      this.renderer.toneMappingExposure = 1.05;
    } else {
      this.skyMat.uniforms.uTop.value.setHex(0x6ea8d6);
      this.skyMat.uniforms.uMid.value.setHex(0xcde2f2);
      this.skyMat.uniforms.uBottom.value.setHex(0xeef2f6);
      (this.scene.fog as THREE.Fog).color.setHex(0xdbe6f2);
      this.hemiLight.color.setHex(0xd9ecff);
      this.hemiLight.groundColor.setHex(0x8d7258);
      this.hemiLight.intensity = 0.95;
      this.keyLight.intensity = 2.05;
      this.rimLight.intensity = 0.55;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  public setSimulationPlayback(playing: boolean, speed: number) {
    this.rainPlaying = playing;
    this.simSpeed = speed;
  }

  public resetErosion() {
    this.plots.forEach((p) => p.resetErosion());
  }

  public flyToPreset(preset: CameraPresetId) {
    const cfg = CAMERA_PRESETS[preset];
    this.camGoalPos = new THREE.Vector3(...cfg.pos);
    this.camGoalTarget = new THREE.Vector3(...cfg.target);
  }

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private tick(now: number) {
    if (this.disposed) return;
    const rawDt = (now - this.rafTimeLast) / 1000;
    this.rafTimeLast = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    // Smooth camera preset easing
    if (this.camGoalPos && this.camGoalTarget) {
      const alpha = 1 - Math.exp(-dt * 4.5);
      this.camera.position.lerp(this.camGoalPos, alpha);
      this.controls.target.lerp(this.camGoalTarget, alpha);
      if (this.camera.position.distanceTo(this.camGoalPos) < 0.03) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }

    this.controls.update();

    for (const plot of this.plots) {
      plot.update(dt, this.elapsed, this.rainPlaying, this.simSpeed, this.maxPlotA);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.plots.forEach((p) => p.dispose());
    this.plinthTex.dispose();
    this.plinthMesh.geometry.dispose();
    (this.plinthMesh.material as THREE.Material).dispose();
    this.skyMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
