import { useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Presentation, Sun } from 'lucide-react';
import {
  COVER_PRESETS,
  DEFAULT_BASE_PARAMS,
  DEFAULT_SCENARIOS,
  SOIL_PROFILES,
  VERIFICATION_WORKED_EXAMPLE,
  calculateRUSLE,
  getEffectiveC,
  percentChangeFromBaseline,
  type PlotScenarioConfig,
  type RusleBaseParams,
  type RusleResult,
} from './rusle/model';
import { ErosionSceneManager, type CameraPresetId } from './scene/ErosionSceneManager';
import type { PlotVisualState } from './scene/SoilPlotDiorama';
import { ConsoleDeck, type SheetTabId } from './components/ConsoleDeck';
import { BlueprintSheet } from './components/BlueprintSheet';

const CAMERA_KEYCAPS: { id: CameraPresetId; num: string; code: string; label: string }[] = [
  { id: 'compare', num: '01', code: 'CMP', label: 'Compare All 3 Plots' },
  { id: 'splash', num: '02', code: 'SPL', label: 'Rain Splash Close-Up' },
  { id: 'roots', num: '03', code: 'ROT', label: 'Cutaway Root Matrix' },
  { id: 'tanks', num: '04', code: 'TNK', label: 'Sediment Catch Tanks' },
  { id: 'top', num: '05', code: 'TOP', label: 'Top-Down Rill View' },
];

export default function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const managerRef = useRef<ErosionSceneManager | null>(null);

  const [base, setBase] = useState<RusleBaseParams>(DEFAULT_BASE_PARAMS);
  const [scenarios, setScenarios] = useState<
    [PlotScenarioConfig, PlotScenarioConfig, PlotScenarioConfig]
  >(DEFAULT_SCENARIOS);

  const [rainPlaying, setRainPlaying] = useState(true);
  const [simSpeed, setSimSpeed] = useState(1.0);
  const [darkMode, setDarkMode] = useState(false);
  const [consoleCollapsed, setConsoleCollapsed] = useState(false);
  const [activeSheet, setActiveSheet] = useState<SheetTabId | null>(null);
  const [vivaMode, setVivaMode] = useState(false);
  const [activeCam, setActiveCam] = useState<CameraPresetId>('compare');

  const results = useMemo<[RusleResult, RusleResult, RusleResult]>(() => {
    return [
      calculateRUSLE(base, getEffectiveC(scenarios[0])),
      calculateRUSLE(base, getEffectiveC(scenarios[1])),
      calculateRUSLE(base, getEffectiveC(scenarios[2])),
    ];
  }, [base, scenarios]);

  const visualStates = useMemo<[PlotVisualState, PlotVisualState, PlotVisualState]>(() => {
    const soilProfile = SOIL_PROFILES[base.soilProfile];
    const baselineA = results[0].A;
    return [0, 1, 2].map((i) => ({
      slotId: scenarios[i].slotId,
      roleLabel: scenarios[i].roleLabel,
      presetId: scenarios[i].presetId,
      result: results[i],
      percentDelta: i === 0 ? null : percentChangeFromBaseline(baselineA, results[i].A),
      soilProfile,
      darkMode,
    })) as [PlotVisualState, PlotVisualState, PlotVisualState];
  }, [base.soilProfile, scenarios, results, darkMode]);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;
    const manager = new ErosionSceneManager(container, visualStates);
    managerRef.current = manager;
    return () => {
      manager.dispose();
      managerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    managerRef.current?.syncStates(visualStates);
  }, [visualStates]);

  useEffect(() => {
    managerRef.current?.setSimulationPlayback(rainPlaying, simSpeed);
  }, [rainPlaying, simSpeed]);

  const handleCameraPreset = (id: CameraPresetId) => {
    setActiveCam(id);
    managerRef.current?.flyToPreset(id);
  };

  const handleScenarioChange = (index: 0 | 1 | 2, next: PlotScenarioConfig) => {
    setScenarios((prev) => {
      const copy: [PlotScenarioConfig, PlotScenarioConfig, PlotScenarioConfig] = [
        prev[0],
        prev[1],
        prev[2],
      ];
      copy[index] = next;
      return copy;
    });
  };

  const handleResetAll = () => {
    setBase(DEFAULT_BASE_PARAMS);
    setScenarios(DEFAULT_SCENARIOS);
    managerRef.current?.resetErosion();
  };

  const handleApplyWorkedExample = () => {
    setBase((prev) => ({
      ...prev,
      R: VERIFICATION_WORKED_EXAMPLE.R,
      K: VERIFICATION_WORKED_EXAMPLE.K,
      useComputedLS: false,
      manualLS: VERIFICATION_WORKED_EXAMPLE.LS,
      P: VERIFICATION_WORKED_EXAMPLE.P,
    }));
    handleScenarioChange(1, {
      ...scenarios[1],
      presetId: 'custom',
      customC: VERIFICATION_WORKED_EXAMPLE.C,
    });
  };

  const maxA = Math.max(0.01, ...results.map((r) => r.A));
  const ink = darkMode ? 'text-slate-100' : 'text-stone-900';
  const muted = darkMode ? 'text-slate-400' : 'text-stone-600';
  const keycapBase = darkMode
    ? 'hw-btn-dark bg-[#10151c]/92 border-slate-700/80 text-slate-200 hover:bg-slate-800'
    : 'hw-btn bg-[#f4f1ea]/92 border-stone-800/25 text-stone-800 hover:bg-white';

  return (
    <div className={`relative w-screen h-screen overflow-hidden ${darkMode ? 'bg-[#0b1320]' : 'bg-[#dbe6f2]'}`}>
      {/* 100% Unobstructed Edge-to-Edge 3D WebGL Canvas */}
      <div ref={viewportRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* ── TOP-LEFT: Frameless Architectural Stamp (no box/card!) ── */}
      <div className="fixed top-4 left-5 z-20 pointer-events-none select-none">
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.18em] uppercase">
          <span
            className={`px-1.5 py-0.5 rounded-[2px] ${
              darkMode ? 'bg-amber-500 text-slate-950' : 'bg-stone-900 text-[#f4f1ea]'
            }`}
          >
            RUSLE / 05
          </span>
          <span className={muted}>BMSIT&amp;M · CSE</span>
        </div>
        <h1
          className={`text-[22px] sm:text-[26px] font-bold tracking-tight leading-[1.02] mt-1 ${ink}`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Soil Erosion
          <span className={`block text-[14px] sm:text-[15px] font-medium tracking-normal mt-0.5 ${muted}`}>
            Under Vegetation Cover · 3D Lab
          </span>
        </h1>
        <div className={`w-16 h-[2px] mt-2 ${darkMode ? 'bg-amber-500/80' : 'bg-stone-900/70'}`} />
      </div>

      {/* ── TOP-RIGHT: Minimal Telemetry Micro-Bar + Tactile Switches ── */}
      <div className="fixed top-4 right-4 z-20 flex items-start gap-2">
        {/* Live 3-bar sparkline telemetry readout (clicks open Compare sheet) */}
        {!vivaMode && (
          <button
            onClick={() => setActiveSheet('compare')}
            title="Open full comparison blueprint sheet"
            className={`hidden sm:flex items-center gap-3 px-3 h-10 rounded-[4px] border cursor-pointer ${keycapBase}`}
          >
            <div className="flex items-end gap-[3px] h-5">
              {results.map((r, i) => (
                <div
                  key={i}
                  className="w-[6px] rounded-[1px] transition-all duration-300"
                  style={{
                    height: `${Math.max(16, (r.A / maxA) * 100)}%`,
                    backgroundColor: COVER_PRESETS[scenarios[i].presetId].accentColor,
                  }}
                />
              ))}
            </div>
            <div className="text-left leading-none">
              <div className={`font-mono text-[8.5px] tracking-widest uppercase ${muted}`}>
                A = R×K×LS×C×P
              </div>
              <div className="font-mono text-[11px] font-bold tabular mt-0.5">
                {results[0].A.toFixed(1)} / {results[1].A.toFixed(1)} / {results[2].A.toFixed(1)}
                <span className={`text-[9px] font-normal ml-1 ${muted}`}>t/ha/yr</span>
              </div>
            </div>
          </button>
        )}

        {/* Viva Toggle */}
        <button
          onClick={() => setVivaMode((v) => !v)}
          title={vivaMode ? 'Exit Viva Clean View' : 'Enter Viva Clean View'}
          className={`h-10 w-10 flex items-center justify-center rounded-[4px] border cursor-pointer ${
            vivaMode
              ? 'hw-btn bg-[#9f2d2f] border-[#7f1d1d] text-white'
              : keycapBase
          }`}
        >
          <Presentation className="w-4 h-4" />
        </button>

        {/* Daylight / Dark Lab Switch */}
        <button
          onClick={() => setDarkMode((d) => !d)}
          title="Switch Daylight / Dark Lab lighting"
          className={`h-10 w-10 flex items-center justify-center rounded-[4px] border cursor-pointer ${keycapBase}`}
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* ── FAR-RIGHT EDGE: Vertical Numbered Camera Keycaps ── */}
      <div className="fixed right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1.5">
        {CAMERA_KEYCAPS.map((cam) => {
          const active = activeCam === cam.id;
          return (
            <button
              key={cam.id}
              onClick={() => handleCameraPreset(cam.id)}
              title={cam.label}
              className={`w-10 h-10 rounded-[4px] border flex flex-col items-center justify-center leading-none cursor-pointer transition ${
                active
                  ? darkMode
                    ? 'hw-btn-dark bg-amber-500 border-amber-300 text-slate-950'
                    : 'hw-btn bg-stone-900 border-stone-900 text-[#f4f1ea]'
                  : keycapBase
              }`}
            >
              <span className="font-mono text-[8px] opacity-65">{cam.num}</span>
              <span className="font-mono text-[9.5px] font-bold tracking-wider mt-0.5">
                {cam.code}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── BOTTOM: Single Horizontal Hardware Mixing Console ── */}
      {!vivaMode && (
        <ConsoleDeck
          collapsed={consoleCollapsed}
          onToggleCollapse={() => setConsoleCollapsed((c) => !c)}
          darkMode={darkMode}
          base={base}
          onChangeBase={setBase}
          scenarios={scenarios}
          onChangeScenario={handleScenarioChange}
          results={results}
          rainPlaying={rainPlaying}
          onToggleRain={() => setRainPlaying((p) => !p)}
          simSpeed={simSpeed}
          onChangeSpeed={setSimSpeed}
          onResetErosion={() => managerRef.current?.resetErosion()}
          onResetAll={handleResetAll}
          activeSheet={activeSheet}
          onOpenSheet={(tab) => setActiveSheet((cur) => (cur === tab ? null : tab))}
        />
      )}

      {/* Subtle Viva cue when clean mode is active */}
      {vivaMode && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-[3px] border font-mono text-[10px] tracking-widest uppercase select-none ${
            darkMode
              ? 'bg-[#10151c]/90 border-slate-700 text-slate-300'
              : 'bg-[#f4f1ea]/92 border-stone-800/25 text-stone-700'
          }`}
        >
          CLEAN VIEW — Drag to orbit · Scroll to zoom · Keys 01–05 on right
        </div>
      )}

      {/* ── ON-DEMAND DRAFTED BLUEPRINT AUDIT SHEET ── */}
      <BlueprintSheet
        tab={activeSheet}
        onChangeTab={setActiveSheet}
        onClose={() => setActiveSheet(null)}
        darkMode={darkMode}
        base={base}
        scenarios={scenarios}
        results={results}
        onApplyWorkedExample={handleApplyWorkedExample}
      />
    </div>
  );
}
