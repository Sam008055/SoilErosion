# Soil Erosion Under Different Vegetation Cover — 3D RUSLE Simulation

An interactive **3D scientific web simulation** built with **Three.js, React, TypeScript, Tailwind CSS v4, and Recharts** that visualizes long-term average annual sheet and rill soil loss using the **Revised Universal Soil Loss Equation (RUSLE)**.

Developed as an Environmental Science Project (V Semester, 2026–27) at **BMS Institute of Technology & Management (BMSIT&M)**, Department of Computer Science & Engineering.

---

## Project Overview

Direct comparison of soil erosion across field studies is difficult because rainfall, soil type, slope geometry, and conservation management vary simultaneously from site to site. This simulation solves that communication problem by placing **three sloped 3D soil-flume monoliths side by side**:

- **CH-A (Baseline)** — e.g., Bare Fallow (`C = 1.00`)
- **CH-B (Scenario 1)** — e.g., Contour Grass Buffer Strips (`C = 0.25`)
- **CH-C (Scenario 2)** — e.g., Native Multi-Layer Forest (`C = 0.02`)

Baseline factors **`R` (Rainfall Erosivity)**, **`K` (Soil Erodibility)**, **`LS` (Slope Length & Steepness)**, and **`P` (Support Practice)** stay **strictly locked identically** across all three plots, isolating the effect of the **Cover-Management (`C`) factor**.

> **Important Scientific Note:** All predictions are **model estimates** produced by RUSLE, not physical field measurements. Visual rill carving, splash particles, runoff turbidity, and sediment tank fill heights are scaled proportionally for educational clarity.

---

## How It Is Useful

- **For Students & Learners:** Makes an abstract environmental equation (`A = R × K × LS × C × P`) immediately intuitive by connecting every factor to physical 3D cause-and-effect (raindrop interception, root binding, rill carving, and sediment accumulation).
- **For Presentations & Viva Demonstrations (Review II):** Includes a one-click **Clean / Viva Mode**, five instant camera angles (`01`–`05`), live arithmetic verification against a manual worked example (`2.25 t/ha/yr`), and built-in published Indian field context separated clearly from simulation output.
- **For Early-Stage Soil Conservation Awareness:** Lets users rapidly compare conservation strategies (bare tillage vs. row crops vs. contour grass strips vs. residue mulch vs. forest canopy) under consistent site parameters and instantly inspect percentage reductions relative to a baseline.
- **For Transparent Verification:** Every parameter displays its SI unit, documented reference range, and source attribution so calculations can be audited by hand.

---

## Mathematical Model (RUSLE)

$$A = R \times K \times LS \times C \times P$$

| Symbol | Factor | Unit (SI) | Notes |
| :---: | :--- | :--- | :--- |
| **`A`** | Predicted average annual sheet & rill soil loss | `t ha⁻¹ yr⁻¹` | Output value displayed on each 3D flume & chart |
| **`R`** | Rainfall-runoff erosivity | `MJ mm ha⁻¹ h⁻¹ yr⁻¹` | Drives simulated rain intensity & runoff speed |
| **`K`** | Soil erodibility | `t ha h ha⁻¹ MJ⁻¹ mm⁻¹` | Paired with 4 indicative soil profiles (Alfisol, Vertisol, Silt Loam, Sandy Loam) |
| **`LS`** | Slope length & steepness | Dimensionless | Computed via **McCool et al. (1987, 1989)** from `λ` (m) and `s` (%), or direct override |
| **`C`** | Cover-management ratio | Dimensionless (`0.001–1.0`) | **Not** equal to vegetation-cover percentage |
| **`P`** | Conservation support practice | Dimensionless (`0.1–1.0`) | Up-and-down, contour farming, strip cropping, terracing |

### McCool Topographic Equations (`LS`)

When **`λ/s%`** mode is active (default), the engine computes:

- Slope angle: $\theta = \arctan(s / 100)$
- Rill-to-interrill ratio: $\beta = \dfrac{\sin\theta / 0.0896}{3.0\,(\sin\theta)^{0.8} + 0.56}$, exponent $m = \dfrac{\beta}{1 + \beta}$
- Length factor (USDA unit plot $\lambda_0 = 22.13\text{ m}$): $L = (\lambda / 22.13)^m$
- Steepness factor:
  - $S = 10.8 \sin\theta + 0.03$ for $s < 9\%$
  - $S = 16.8 \sin\theta - 0.5$ for $s \ge 9\%$
- Combined factor: $LS = L \times S$

At the standard USDA unit plot (`λ = 22.13 m`, `s = 9%`), `L = 1.0000` and `S ≈ 1.0059`.

### Built-In Illustrative Cover-Management Presets (`C`)

| Preset | Indicative `C` | Typical Range | Source Basis |
| :--- | :---: | :---: | :--- |
| Bare Fallow (Tilled, No Cover) | `1.00` | `1.00` (unit plot) | USDA / FAO RUSLE reference `[5, 6]` |
| Row Crops (Conventional Tillage) | `0.50` | `0.35–0.65` | FAO / USDA RUSLE reference `[5, 6]` |
| Contour Grass Buffer Strips | `0.25` | `0.15–0.35` | Ghosh et al. (2012) context `[2]`; FAO `[5]` |
| Residue Mulch & Conservation Cover | `0.12` | `0.08–0.18` | FAO / USDA conservation mulch `[5, 6]` |
| Native Forest (Multi-Layer Canopy) | `0.02` | `0.001–0.05` | FAO / USDA forest reference `[5, 6]` |
| Custom Cover-Management | `0.01–1.00` | User-defined | Editable slider/fader |

---

## Key 3D & Interface Features

### 3D Physics-Driven Visual Engine (`src/scene/`)
- **Sloped Soil Flume Monoliths:** Physically tilt based on slope steepness (`1%`–`35%`) with dynamic pedestal legs, procedural **O / A / B / C soil horizon stratigraphy**, and **3D branching root tendrils** visible on the front/side cutaway faces.
- **Dynamic Rill Carving:** Top terrain mesh heightfield gradually carves downslope rills proportional to `C` and cumulative simulation time.
- **Canopy-Aware Rainfall & Splash Detachment:** Falling `InstancedMesh` rain streaks intercept on vegetation canopies; ballistic mud splash droplets leap off exposed bare soil and are strongly suppressed by canopy and mulch.
- **Custom GLSL Runoff Shader:** Animated water film flows downslope along rills, transitioning from clear blue to turbid muddy brown in proportion to soil loss `A`.
- **Calibrated Sediment Catch Tanks:** Transparent acrylic collection tanks (`MeshPhysicalMaterial`) sit dynamically beneath each tilted weir chute and fill with settled sediment layers and cloudy water in proportion to `A`.
- **Live 3D Plinth Nameplates:** High-DPI `CanvasTexture` plates mounted at the front of each tank display the scenario role, `C` factor, `t/ha/yr`, and `%` change vs. baseline.
- **Dual Lighting Environments:** Instant switch between **Daylight Studio** and **Dark Lab** modes.

### Field-Instrument Console UI (`src/components/`)
Designed around a **minimal, unobstructed 3D viewport** with zero permanent sidebars:
- **Frameless Top-Left Editorial Stamp** + **Top-Right Live 3-Bar Sparkline Readout**
- **Single Horizontal Bottom Console Deck** (`FOLD` collapses it to a 40px rail):
  - **Rotary Analog Dials (`RotaryDial.tsx`)** for `R`, `K`, `λ`, `s%` (or `LS`), and `P` — drag vertically (`Shift` for fine precision), scroll wheel to nudge, double-click to reset, or use Arrow keys.
  - **3 Spatially Aligned Channel Strips (`CH-A`, `CH-B`, `CH-C`)** with preset picker, flat-notch horizontal `C` fader, tabular `t/ha/yr` readout, and `%Δ`.
  - **Rain Transport Controls** (`PLAY/PAUSE`, speed `0.5×`–`4×`, reset erosion).
- **Vertical Numbered Camera Keycaps (`01`–`05`)** along the right edge:
  - `01 CMP` — Compare all 3 plots
  - `02 SPL` — Rain splash close-up
  - `03 ROT` — Cutaway root matrix
  - `04 TNK` — Sediment catch tanks
  - `05 TOP` — Top-down rill view
- **On-Demand Drafted Blueprint Field Notebook (`BlueprintSheet.tsx`)** triggered by `DATA`, `VERIFY`, `FIELD`, and `REFS` buttons (dismiss with `Esc`).
- **Clean / Viva Mode** hides chrome for uncluttered presentation demos.

---

## How to Run Locally

### Prerequisites
- **Node.js** `18+` (tested on `v22.19.0`)
- **npm** `9+`

### Installation & Development Server

```bash
git clone https://github.com/Sam008055/SoilErosion.git
cd SoilErosion
npm install
npm run dev
```

Open the printed local URL (typically `http://localhost:5173/`).

### Production Build & Preview

```bash
npm run build
npm run preview
```

---

## How to Verify the Math

1. Click **`VERIFY`** on the bottom console deck.
2. Inspect the **Live Arithmetic Audit** verifying `R × K × LS × C × P` against the engine output (`delta ≈ 0`).
3. Click **`Load Worked Check (2.25 t/ha/yr)`** to set `R = 300`, `K = 0.03`, `LS = 1.0`, `C = 0.25`, `P = 1.0` on Plot B and verify an exact output of **`2.25 t ha⁻¹ yr⁻¹`**.

You can also run the automated check from the terminal:

```bash
node -e "
const esbuild = require('./node_modules/esbuild');
const out = esbuild.buildSync({ entryPoints: ['./src/rusle/model.ts'], bundle: true, platform: 'node', format: 'cjs', write: false });
const mod = { exports: {} };
new Function('exports', 'module', 'require', out.outputFiles[0].text)(mod.exports, mod, require);
const ex = mod.exports.calculateRUSLE({ ...mod.exports.DEFAULT_BASE_PARAMS, R: 300, K: 0.03, useComputedLS: false, manualLS: 1.0, P: 1.0 }, 0.25);
console.log('Worked example A =', ex.A.toFixed(6), 't/ha/yr');
"
```

---

## Deploying to Vercel

This repo includes a ready-to-use [`vercel.json`](./vercel.json) configured for Vite static builds.

### Option A — Via Vercel CLI
```bash
npm i -g vercel
vercel
vercel --prod
```

### Option B — Via GitHub Integration
1. Go to [vercel.com/new](https://vercel.com/new) and import `Sam008055/SoilErosion`.
2. Vercel auto-detects **Framework Preset: Vite**, **Build Command: `npm run build`**, and **Output Directory: `dist`**.
3. Click **Deploy**.

---

## Published Field Context & Caveats

The **`FIELD`** tab displays empirical soil-loss data from **Ghosh et al. (2012) [2]** (Uttarakhand grass-strip treatments) strictly as **literature context — NOT model output**:

| Treatment | Mean Soil Loss (t/ha) |
| :--- | :---: |
| No grass strip | `7.1` |
| Panicum strip | `5.2` |
| Palmarosa+ | `3.4` |

> **Caveat:** *Palmarosa+* also included organic amendments, weed mulch, and minimum tillage; the observed difference cannot be attributed to vegetation alone.

### Model Limitations
- Estimates **long-term average annual sheet and rill erosion** only.
- Does **not** predict single-storm runoff, gully erosion, landslides, or catchment sediment yield.
- `C` is a dimensionless soil-loss ratio, **not** vegetation-cover percentage.
- Intended as an educational and comparative software tool — not a replacement for site-specific field assessment.

---

## References

1. **Singh, R. K., et al. (2020).** Soil and nutrients losses under different crop covers in vertisols of Central India. *Journal of Soils and Sediments*, 20, 609–620. `doi:10.1007/s11368-019-02437-w`
2. **Ghosh, B. N., et al. (2012).** Effects of grass vegetation strips on soil conservation and crop yield under rainfed conditions in the Indian sub-Himalayas. *Soil Use and Management*, 28, 635–646. `doi:10.1111/j.1475-2743.2012.00454.x`
3. **Jakati, S. P., et al. (2024).** Effects of crop canopy and rainfall intensities on runoff in Alfisols of Eastern Dry Zone of Karnataka. *International Journal of Environment and Climate Change*, 14, 722–734. `doi:10.9734/ijecc/2024/v14i104520`
4. **Raj, R., Saharia, M., & Chakma, S. (2024).** Geospatial modeling and mapping of soil erosion in India. *Catena*, 240, 107996. `doi:10.1016/j.catena.2024.107996`
5. **FAO.** Revised Universal Soil Loss Equation. [fao.org](https://www.fao.org/land-water/land/land-governance-and-planning/land-resources-planning-toolbox/detail/revised-universal-soil-loss-equation/en)
6. **USDA NRCS.** Water Erosion (RUSLE2). [nrcs.usda.gov](https://www.nrcs.usda.gov/resources/tech-tools/water-erosion-rusle2)

---

## Project Team — BMSIT&M

**Institution:** BMS Institute of Technology & Management — Department of Computer Science & Engineering  
**Course:** Environmental Science Project | V Semester | 2026–27  
**Project Guide:** Dr. Ravi Hosur, Associate Professor, Dept. of CSE

| Name | USN |
| :--- | :--- |
| Samarth Pasalkar | `1TD24CS240` |
| MD Anas Zeb | `1TE24CS166` |
| Faijal Choudhari | `1TD24CS072` |
| Aryan Rastogi | `1TE24CS072` |

---

## Project Structure

```text
├── index.html
├── package.json
├── vercel.json
├── vite.config.ts
└── src/
    ├── App.tsx                       # Unobstructed 3D canvas, stamps, camera keycaps, Viva mode
    ├── index.css                     # Drafting-instrument theme tokens, keycap & fader CSS
    ├── main.tsx                      # React 19 entry point
    ├── rusle/
    │   └── model.ts                  # RUSLE & McCool LS engine, presets, field data, references
    ├── scene/
    │   ├── ErosionSceneManager.ts    # Three.js renderer, lights, sky, OrbitControls, disposal
    │   ├── SoilPlotDiorama.ts        # Sloped flume, rills, runoff shader, rain, splash, tanks
    │   ├── textures.ts               # Procedural PBR soil/horizon/plinth/nameplate textures
    │   └── vegetation.ts             # Instanced vegetation & cutaway 3D root generators
    └── components/
        ├── ConsoleDeck.tsx           # Bottom horizontal hardware mixing console
        ├── RotaryDial.tsx            # Tactile SVG rotary knob component
        └── BlueprintSheet.tsx        # Drafted DATA / VERIFY / FIELD / REFS overlay sheet
```
