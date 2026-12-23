// ─────────────────────────────────────────────────────────────────────────────
// RUSLE Mathematical Model — A = R × K × LS × C × P
// Sources: FAO RUSLE Overview [5], USDA NRCS RUSLE2 [6], Wischmeier & Smith (1978),
// McCool et al. (1987, 1989) for slope length & steepness (LS).
// ─────────────────────────────────────────────────────────────────────────────

export type SoilProfileId = 'alfisol' | 'vertisol' | 'loam' | 'sandy';

export interface SoilProfile {
  id: SoilProfileId;
  name: string;
  regionNote: string;
  /** Indicative K-factor range in SI units (t·ha·h / (ha·MJ·mm)) */
  kSuggested: number;
  kRange: string;
  topColor: string;
  subColorA: string;
  subColorB: string;
  bedrockColor: string;
  wetTint: string;
  sourceNote: string;
}

export const SOIL_PROFILES: Record<SoilProfileId, SoilProfile> = {
  alfisol: {
    id: 'alfisol',
    name: 'Red Alfisol (Lateritic Loam)',
    regionNote: 'Eastern Dry Zone of Karnataka context — Jakati et al. (2024) [3]',
    kSuggested: 0.032,
    kRange: '0.025–0.042',
    topColor: '#8d5336',
    subColorA: '#9e472c',
    subColorB: '#7a3b26',
    bedrockColor: '#5c5550',
    wetTint: '#4f2818',
    sourceNote: 'Illustrative SI K-factor range (not site-measured).',
  },
  vertisol: {
    id: 'vertisol',
    name: 'Black Vertisol (Clay-Rich)',
    regionNote: 'Central Indian Vertisols context — Singh et al. (2020) [1]',
    kSuggested: 0.028,
    kRange: '0.020–0.038',
    topColor: '#4c4640',
    subColorA: '#3d3732',
    subColorB: '#594f45',
    bedrockColor: '#4c4b49',
    wetTint: '#25211d',
    sourceNote: 'Illustrative SI K-factor range (not site-measured).',
  },
  loam: {
    id: 'loam',
    name: 'Alluvial Silt Loam',
    regionNote: 'Sub-Himalayan foothill context — Ghosh et al. (2012) [2]',
    kSuggested: 0.045,
    kRange: '0.035–0.055',
    topColor: '#7a634b',
    subColorA: '#8b6f4e',
    subColorB: '#6d5843',
    bedrockColor: '#66635c',
    wetTint: '#423326',
    sourceNote: 'Illustrative SI K-factor range (USDA NRCS handbook reference).',
  },
  sandy: {
    id: 'sandy',
    name: 'Coarse Sandy Loam',
    regionNote: 'General educational comparison profile',
    kSuggested: 0.022,
    kRange: '0.015–0.030',
    topColor: '#b59469',
    subColorA: '#a88456',
    subColorB: '#8e6f49',
    bedrockColor: '#736c62',
    wetTint: '#6e5638',
    sourceNote: 'Illustrative SI K-factor range (coarse texture drains faster).',
  },
};

export type CoverPresetId =
  | 'bare-fallow'
  | 'conventional-row-crop'
  | 'grass-strip'
  | 'mulch-conservation'
  | 'dense-forest'
  | 'custom';

export interface CoverPreset {
  id: CoverPresetId;
  shortName: string;
  label: string;
  /** Illustrative dimensionless C-factor (0.001 – 1.0). NOT vegetation cover %. */
  cValue: number;
  /** Indicative visual canopy height/density metadata for 3D scene only */
  visualType: 'bare' | 'crops' | 'grass-strips' | 'mulch' | 'forest' | 'custom';
  canopyDensity: number; // 0–1 (visual representation only)
  litterCover: number;   // 0–1 (visual surface residue only)
  rootDepth: number;     // 0–1 (visual cutaway root depth)
  description: string;
  cRange: string;
  sourceLabel: string;
  accentColor: string;
}

/**
 * Documented illustrative C-factor scenarios based on FAO [5] and USDA NRCS [6]
 * RUSLE reference tables. Explicitly labeled as reference model values, NOT
 * site-specific measurements (per Review I PDF Slide 09, 11 & 12).
 */
export const COVER_PRESETS: Record<CoverPresetId, CoverPreset> = {
  'bare-fallow': {
    id: 'bare-fallow',
    shortName: 'Bare Soil',
    label: 'Bare Fallow (Tilled, No Cover)',
    cValue: 1.0,
    visualType: 'bare',
    canopyDensity: 0.0,
    litterCover: 0.0,
    rootDepth: 0.0,
    description:
      'Continuously tilled, bare soil with no canopy interception or surface residue. Standard RUSLE unit-plot reference (C = 1.0).',
    cRange: '1.00 (unit-plot reference)',
    sourceLabel: 'USDA / FAO RUSLE reference [5, 6]',
    accentColor: '#9f2d2f',
  },
  'conventional-row-crop': {
    id: 'conventional-row-crop',
    shortName: 'Row Crops',
    label: 'Row Crops (Conventional Tillage)',
    cValue: 0.50,
    visualType: 'crops',
    canopyDensity: 0.42,
    litterCover: 0.12,
    rootDepth: 0.36,
    description:
      'Moderately spaced seasonal row crops with exposed inter-row furrows exposed to raindrop detachment.',
    cRange: '0.35–0.65 (typical range)',
    sourceLabel: 'FAO / USDA RUSLE reference range [5, 6]',
    accentColor: '#c26d27',
  },
  'grass-strip': {
    id: 'grass-strip',
    shortName: 'Grass Strips',
    label: 'Contour Grass Buffer Strips',
    cValue: 0.25,
    visualType: 'grass-strips',
    canopyDensity: 0.65,
    litterCover: 0.55,
    rootDepth: 0.68,
    description:
      'Dense perennial grass barriers oriented across the slope to slow overland flow and trap detached soil particles.',
    cRange: '0.15–0.35 (literature range)',
    sourceLabel: 'Inspired by Ghosh et al. (2012) context [2]; FAO [5]',
    accentColor: '#4f7a44',
  },
  'mulch-conservation': {
    id: 'mulch-conservation',
    shortName: 'Mulch + Cover',
    label: 'Residue Mulch & Conservation Cover',
    cValue: 0.12,
    visualType: 'mulch',
    canopyDensity: 0.58,
    litterCover: 0.88,
    rootDepth: 0.55,
    description:
      'High surface residue blanket protecting topsoil directly from raindrop splash kinetic energy paired with low cover crop.',
    cRange: '0.08–0.18 (typical range)',
    sourceLabel: 'FAO / USDA conservation mulch reference [5, 6]',
    accentColor: '#8d7b35',
  },
  'dense-forest': {
    id: 'dense-forest',
    shortName: 'Dense Forest',
    label: 'Native Forest (Multi-Layer Canopy)',
    cValue: 0.02,
    visualType: 'forest',
    canopyDensity: 0.96,
    litterCover: 0.95,
    rootDepth: 0.98,
    description:
      'Multi-strata tree canopy, dense understory, leaf litter mat, and deep interlocking root matrix offering near-complete protection.',
    cRange: '0.001–0.05 (typical undisturbed forest)',
    sourceLabel: 'FAO / USDA forest reference range [5, 6]',
    accentColor: '#1f6246',
  },
  custom: {
    id: 'custom',
    shortName: 'Custom C',
    label: 'Custom Cover-Management (C)',
    cValue: 0.35,
    visualType: 'custom',
    canopyDensity: 0.55,
    litterCover: 0.45,
    rootDepth: 0.5,
    description:
      'User-defined dimensionless C-factor. Remember: C is a relative soil-loss ratio, NOT simply (1 − vegetation cover %).',
    cRange: '0.001–1.000 (user input)',
    sourceLabel: 'User-entered custom C value',
    accentColor: '#2563eb',
  },
};

export const PRESET_LIST: CoverPreset[] = Object.values(COVER_PRESETS);

export interface RusleBaseParams {
  /** Rainfall-runoff erosivity factor R [MJ·mm·ha⁻¹·h⁻¹·yr⁻¹] */
  R: number;
  /** Soil erodibility factor K [t·ha·h·ha⁻¹·MJ⁻¹·mm⁻¹] */
  K: number;
  /** Slope length λ [m] */
  slopeLengthM: number;
  /** Slope steepness s [%] */
  slopePercent: number;
  /** Whether to compute LS via McCool equations or use direct override */
  useComputedLS: boolean;
  /** Direct LS override when useComputedLS is false */
  manualLS: number;
  /** Conservation / support practice factor P [dimensionless, 0.1–1.0] */
  P: number;
  /** Visual & suggested K soil profile */
  soilProfile: SoilProfileId;
}

export interface PlotScenarioConfig {
  slotId: 'A' | 'B' | 'C';
  roleLabel: string;
  presetId: CoverPresetId;
  customC: number;
}

export interface RusleResult {
  R: number;
  K: number;
  L: number;
  S: number;
  LS: number;
  C: number;
  P: number;
  /** Annual average sheet & rill soil loss [t·ha⁻¹·yr⁻¹] */
  A: number;
  /** Slope angle θ in degrees */
  slopeDeg: number;
  /** Slope length exponent m used in L calculation */
  mExponent: number;
  /** Qualitative severity class (for educational labeling only) */
  severity: 'Very Low' | 'Low' | 'Moderate' | 'High' | 'Severe' | 'Extreme';
  severityColor: string;
}

/**
 * Compute RUSLE topographic factor L and S from slope length λ (m) and steepness (%)
 * using standard McCool et al. (1987, 1989) equations adopted in RUSLE.
 * Assumes moderate rill-to-interrill susceptibility ratio (β formula).
 */
export function computeMcCoolLS(
  slopeLengthM: number,
  slopePercent: number
): { L: number; S: number; LS: number; slopeDeg: number; mExponent: number } {
  const safeLambda = Math.max(1, Math.min(300, slopeLengthM));
  const safeSlopePct = Math.max(0.1, Math.min(60, slopePercent));

  const theta = Math.atan(safeSlopePct / 100);
  const sinTheta = Math.sin(theta);
  const cosTheta = Math.cos(theta);
  const slopeDeg = (theta * 180) / Math.PI;

  // Rill-to-interrill ratio β (McCool et al., 1989)
  const beta =
    (sinTheta / 0.0896) / (3.0 * Math.pow(sinTheta, 0.8) + 0.56);
  const mExponent = beta / (1 + beta);

  // Unit plot reference length = 22.13 m
  const L = Math.pow(safeLambda / 22.13, mExponent);

  // Steepness factor S (McCool et al., 1987)
  // Threshold is 9% slope (tan θ = 0.09)
  const S =
    safeSlopePct < 9
      ? 10.8 * sinTheta + 0.03
      : 16.8 * sinTheta - 0.5;

  // Guard cosTheta so no unused warning and physical sanity note
  const _valid = cosTheta > 0;
  const finalS = Math.max(0.03, _valid ? S : 0.03);
  const LS = L * finalS;

  return { L, S: finalS, LS, slopeDeg, mExponent };
}

export function classifyErosion(A: number): {
  severity: RusleResult['severity'];
  color: string;
} {
  if (A < 2) return { severity: 'Very Low', color: '#15803d' };
  if (A < 5) return { severity: 'Low', color: '#4d7c0f' };
  if (A < 11) return { severity: 'Moderate', color: '#ca8a04' };
  if (A < 20) return { severity: 'High', color: '#ea580c' };
  if (A < 40) return { severity: 'Severe', color: '#b91c1c' };
  return { severity: 'Extreme', color: '#7f1d1d' };
}

export function getEffectiveC(config: PlotScenarioConfig): number {
  if (config.presetId === 'custom') {
    return Math.max(0.001, Math.min(1.0, config.customC));
  }
  return COVER_PRESETS[config.presetId].cValue;
}

export function calculateRUSLE(
  base: RusleBaseParams,
  C: number
): RusleResult {
  const safeR = Math.max(0, base.R);
  const safeK = Math.max(0, base.K);
  const safeC = Math.max(0.001, Math.min(1.0, C));
  const safeP = Math.max(0.05, Math.min(1.0, base.P));

  const topo = computeMcCoolLS(base.slopeLengthM, base.slopePercent);
  const LS = base.useComputedLS ? topo.LS : Math.max(0.05, base.manualLS);

  const A = safeR * safeK * LS * safeC * safeP;
  const cls = classifyErosion(A);

  return {
    R: safeR,
    K: safeK,
    L: base.useComputedLS ? topo.L : 1,
    S: base.useComputedLS ? topo.S : LS,
    LS,
    C: safeC,
    P: safeP,
    A,
    slopeDeg: topo.slopeDeg,
    mExponent: topo.mExponent,
    severity: cls.severity,
    severityColor: cls.color,
  };
}

export function percentChangeFromBaseline(
  baselineA: number,
  scenarioA: number
): number {
  if (baselineA <= 0) return 0;
  return ((scenarioA - baselineA) / baselineA) * 100;
}

/**
 * Default baseline parameters (illustrative educational SI example)
 * Clearly labeled in the UI as an editable starting point, NOT measured field data.
 */
export const DEFAULT_BASE_PARAMS: RusleBaseParams = {
  R: 320, // MJ·mm·ha⁻¹·h⁻¹·yr⁻¹ (illustrative moderate-high monsoon rainfall)
  K: 0.032, // t·ha·h·ha⁻¹·MJ⁻¹·mm⁻¹ (indicative loam/alfisol)
  slopeLengthM: 22.13, // Standard USDA unit plot length so L = 1.000 initially
  slopePercent: 9, // Standard USDA unit plot steepness so S = 1.000 initially
  useComputedLS: true,
  manualLS: 1.0,
  P: 1.0, // No support practice (isolates C-factor effect clearly)
  soilProfile: 'alfisol',
};

export const DEFAULT_SCENARIOS: [
  PlotScenarioConfig,
  PlotScenarioConfig,
  PlotScenarioConfig,
] = [
  {
    slotId: 'A',
    roleLabel: 'Baseline',
    presetId: 'bare-fallow',
    customC: 1.0,
  },
  {
    slotId: 'B',
    roleLabel: 'Scenario 1',
    presetId: 'grass-strip',
    customC: 0.25,
  },
  {
    slotId: 'C',
    roleLabel: 'Scenario 2',
    presetId: 'dense-forest',
    customC: 0.02,
  },
];

/** Support practice P-factor quick options (USDA / FAO reference) */
export const P_PRACTICE_OPTIONS = [
  { label: 'No support practice (Up-and-down)', value: 1.0 },
  { label: 'Contour farming (moderate slope)', value: 0.6 },
  { label: 'Contour strip cropping', value: 0.35 },
  { label: 'Bench / graded terracing', value: 0.15 },
];

/**
 * Published Field Study Context — VERBATIM from Review I PDF Slide 04
 * (Ghosh et al., 2012 [2] — NOT output of this RUSLE calculator!)
 */
export const GHOSH_2012_FIELD_DATA = [
  { treatment: 'No grass strip', soilLoss: 7.1, color: '#9f2d2f' },
  { treatment: 'Panicum strip', soilLoss: 5.2, color: '#4f7a44' },
  { treatment: 'Palmarosa+', soilLoss: 3.4, color: '#2f6f4e' },
];

/**
 * Literature references — VERBATIM from Review I PDF Slide 13
 */
export const REFERENCES = [
  {
    id: '[1]',
    citation:
      'Singh, R. K., et al. (2020). Soil and nutrients losses under different crop covers in vertisols of Central India.',
    venue: 'Journal of Soils and Sediments, 20, 609–620.',
    doi: 'doi:10.1007/s11368-019-02437-w',
    takeaway: '4-year field comparison showing land cover relates to differences in observed soil loss.',
  },
  {
    id: '[2]',
    citation:
      'Ghosh, B. N., et al. (2012). Effects of grass vegetation strips on soil conservation and crop yield under rainfed conditions in the Indian sub-Himalayas.',
    venue: 'Soil Use and Management, 28, 635–646.',
    doi: 'doi:10.1111/j.1475-2743.2012.00454.x',
    takeaway:
      'Grass-strip & conservation management treatments in Uttarakhand. Palmarosa+ combined amendments, mulch, and minimum tillage.',
  },
  {
    id: '[3]',
    citation:
      'Jakati, S. P., et al. (2024). Effects of crop canopy and rainfall intensities on runoff in Alfisols of Eastern Dry Zone of Karnataka.',
    venue: 'International Journal of Environment and Climate Change, 14, 722–734.',
    doi: 'doi:10.9734/ijecc/2024/v14i104520',
    takeaway: 'Regional Karnataka relevance for canopy & runoff (note: runoff is not a RUSLE output).',
  },
  {
    id: '[4]',
    citation:
      'Raj, R., Saharia, M., & Chakma, S. (2024). Geospatial modeling and mapping of soil erosion in India.',
    venue: 'Catena, 240, 107996.',
    doi: 'doi:10.1016/j.catena.2024.107996',
    takeaway: 'National-scale geospatial RUSLE context across Indian agro-climatic zones.',
  },
  {
    id: '[5]',
    citation:
      'Food and Agriculture Organization of the United Nations (FAO). Revised Universal Soil Loss Equation.',
    venue: 'fao.org/land-water/land/land-governance-and-planning/land-resources-planning-toolbox/detail/revised-universal-soil-loss-equation/en',
    doi: '',
    takeaway: 'Authoritative methodology documentation for A = R × K × LS × C × P and its limitations.',
  },
  {
    id: '[6]',
    citation:
      'USDA Natural Resources Conservation Service. Water Erosion (RUSLE2).',
    venue: 'nrcs.usda.gov/resources/tech-tools/water-erosion-rusle2',
    doi: '',
    takeaway: 'Authoritative RUSLE/RUSLE2 technical basis and unit-plot conventions.',
  },
];

/** Project attribution — VERBATIM from Review I PDF Slide 01 */
export const PROJECT_INFO = {
  institution: 'BMS Institute of Technology & Management',
  department: 'Department of Computer Science and Engineering',
  course: 'Environmental Science Project | V Semester | 2026–27',
  title: 'Soil Erosion Under Different Vegetation Cover',
  subtitle: 'Interactive 3D RUSLE-Based Web Simulation',
  guide: 'Dr. Ravi Hosur, Associate Professor, Dept. of CSE',
  team: [
    { name: 'Samarth Pasalkar', usn: '1TD24CS240' },
    { name: 'MD Anas Zeb', usn: '1TE24CS166' },
    { name: 'Faijal Choudhari', usn: '1TD24CS072' },
    { name: 'Aryan Rastogi', usn: '1TE24CS072' },
  ],
};

/**
 * Manual arithmetic verification example (standard USDA unit plot check)
 * When λ = 22.13 m and s = 9%, McCool L = 1.000 and S ≈ 1.004, so A ≈ R × K × 1 × C × P.
 */
export const VERIFICATION_WORKED_EXAMPLE = {
  title: 'Manual Check: Standard SI Reference Case',
  R: 300,
  K: 0.03,
  LS: 1.0,
  C: 0.25,
  P: 1.0,
  expectedA: 2.25,
  units: 't ha⁻¹ yr⁻¹',
  note: '300 × 0.03 × 1.0 × 0.25 × 1.0 = 2.25 t ha⁻¹ yr⁻¹ (exact check when LS override = 1.0).',
};
