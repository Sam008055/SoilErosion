import {
  ChevronDown,
  ChevronUp,
  Lock,
  Pause,
  Play,
  RotateCcw,
  BarChart3,
  Calculator,
  FlaskConical,
  BookOpen,
} from 'lucide-react';
import {
  COVER_PRESETS,
  DEFAULT_BASE_PARAMS,
  PRESET_LIST,
  SOIL_PROFILES,
  percentChangeFromBaseline,
  type CoverPresetId,
  type PlotScenarioConfig,
  type RusleBaseParams,
  type RusleResult,
  type SoilProfileId,
} from '../rusle/model';
import { RotaryDial } from './RotaryDial';

export type SheetTabId = 'compare' | 'verify' | 'field' | 'refs';

interface ConsoleDeckProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  darkMode: boolean;
  base: RusleBaseParams;
  onChangeBase: (next: RusleBaseParams) => void;
  scenarios: [PlotScenarioConfig, PlotScenarioConfig, PlotScenarioConfig];
  onChangeScenario: (index: 0 | 1 | 2, next: PlotScenarioConfig) => void;
  results: [RusleResult, RusleResult, RusleResult];
  rainPlaying: boolean;
  onToggleRain: () => void;
  simSpeed: number;
  onChangeSpeed: (s: number) => void;
  onResetErosion: () => void;
  onResetAll: () => void;
  activeSheet: SheetTabId | null;
  onOpenSheet: (tab: SheetTabId) => void;
}

export function ConsoleDeck({
  collapsed,
  onToggleCollapse,
  darkMode,
  base,
  onChangeBase,
  scenarios,
  onChangeScenario,
  results,
  rainPlaying,
  onToggleRain,
  simSpeed,
  onChangeSpeed,
  onResetErosion,
  onResetAll,
  activeSheet,
  onOpenSheet,
}: ConsoleDeckProps) {
  const chassis = darkMode
    ? 'bg-[#10151c]/95 border-slate-700/80 text-slate-100'
    : 'bg-[#f4f1ea]/95 border-stone-800/25 text-stone-900';
  const divider = darkMode ? 'border-slate-700/70' : 'border-stone-800/15';
  const subBg = darkMode ? 'bg-slate-900/80 border-slate-700/70' : 'bg-[#ece8df] border-stone-800/15';
  const muted = darkMode ? 'text-slate-400' : 'text-stone-500';
  const btnCls = darkMode
    ? 'hw-btn-dark bg-slate-800 border-slate-600/80 text-slate-100 hover:bg-slate-700'
    : 'hw-btn bg-white border-stone-800/25 text-stone-900 hover:bg-stone-50';

  const baselineA = results[0].A;
  const topo = results[0];

  const sheetButtons: { id: SheetTabId; label: string; icon: typeof BarChart3 }[] = [
    { id: 'compare', label: 'DATA', icon: BarChart3 },
    { id: 'verify', label: 'VERIFY', icon: Calculator },
    { id: 'field', label: 'FIELD', icon: FlaskConical },
    { id: 'refs', label: 'REFS', icon: BookOpen },
  ];

  // ── Collapsed razor-thin status strip ──────────────────────────────────────
  if (collapsed) {
    return (
      <div className="fixed bottom-3 left-3 right-3 z-30 flex items-center justify-center pointer-events-none">
        <div
          className={`pointer-events-auto flex items-center gap-3 px-3 h-10 rounded-[4px] border shadow-lg ${chassis}`}
        >
          <span className="font-mono text-[10.5px] font-bold tracking-wider uppercase flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-amber-600" />
            R={base.R} · K={base.K.toFixed(3)} · LS={topo.LS.toFixed(2)} · P={base.P.toFixed(2)}
          </span>
          <span className={`h-4 border-l ${divider}`} />
          <div className="hidden sm:flex items-center gap-3 font-mono text-[11px] tabular">
            {results.map((r, i) => (
              <span key={i} className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-[1px]"
                  style={{ backgroundColor: COVER_PRESETS[scenarios[i].presetId].accentColor }}
                />
                <span className="font-bold">{r.A.toFixed(2)}</span>
              </span>
            ))}
          </div>
          <button
            onClick={onToggleCollapse}
            className={`flex items-center gap-1 px-2 py-1 rounded-[3px] border text-[10px] font-mono font-bold tracking-wider cursor-pointer ${btnCls}`}
          >
            <ChevronUp className="w-3.5 h-3.5" />
            CONSOLE
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-2.5 left-2.5 right-2.5 z-30 pointer-events-none flex justify-center">
      <div
        className={`pointer-events-auto w-full max-w-[1440px] rounded-[6px] border shadow-2xl overflow-hidden ${chassis}`}
      >
        {/* Top micro label strip of the console */}
        <div
          className={`h-6 px-3 border-b flex items-center justify-between text-[9.5px] font-mono tracking-widest uppercase ${divider} ${
            darkMode ? 'hatch-dark' : 'hatch-light'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-bold flex items-center gap-1">
              <Lock className="w-2.5 h-2.5 text-amber-600" />
              LOCKED BASELINE BAY (R · K · LS · P)
            </span>
            <span className={`hidden md:inline ${muted}`}>
              — Drag dials up/down · Scroll to nudge · Double-click to reset
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onResetAll}
              className={`hover:underline cursor-pointer ${muted}`}
              title="Reset all factors & plots to default"
            >
              RESET ALL
            </button>
            <span className={`h-3 border-l ${divider}`} />
            <button
              onClick={onToggleCollapse}
              className="flex items-center gap-0.5 font-bold cursor-pointer hover:opacity-75"
              title="Fold console into slim rail"
            >
              FOLD <ChevronDown className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Main Horizontal Hardware Deck */}
        <div className="flex flex-col lg:flex-row items-stretch overflow-x-auto slim-scroll">
          {/* ── ZONE 1: Rotary Analog Factor Bay ── */}
          <div className={`flex items-center gap-2 px-3 py-2 border-b lg:border-b-0 lg:border-r ${divider} shrink-0`}>
            {/* Soil selector + LS mode toggle stacked neatly */}
            <div className="flex flex-col justify-between gap-1.5 mr-1 w-[112px] shrink-0">
              <div>
                <div className={`font-mono text-[8.5px] tracking-widest uppercase mb-0.5 ${muted}`}>
                  SOIL MATRIX
                </div>
                <select
                  value={base.soilProfile}
                  onChange={(e) => {
                    const id = e.target.value as SoilProfileId;
                    onChangeBase({
                      ...base,
                      soilProfile: id,
                      K: SOIL_PROFILES[id].kSuggested,
                    });
                  }}
                  className={`w-full rounded-[3px] border px-1.5 py-1 text-[10.5px] font-semibold outline-none cursor-pointer ${subBg}`}
                >
                  {Object.values(SOIL_PROFILES).map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.id.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div className={`flex rounded-[3px] border p-0.5 text-[9px] font-mono font-bold ${subBg}`}>
                <button
                  onClick={() => onChangeBase({ ...base, useComputedLS: true })}
                  className={`flex-1 py-0.5 rounded-[2px] cursor-pointer transition ${
                    base.useComputedLS
                      ? darkMode
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-stone-900 text-[#f4f1ea]'
                      : muted
                  }`}
                >
                  λ/s%
                </button>
                <button
                  onClick={() =>
                    onChangeBase({
                      ...base,
                      useComputedLS: false,
                      manualLS: Number(topo.LS.toFixed(2)),
                    })
                  }
                  className={`flex-1 py-0.5 rounded-[2px] cursor-pointer transition ${
                    !base.useComputedLS
                      ? darkMode
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-stone-900 text-[#f4f1ea]'
                      : muted
                  }`}
                >
                  LS
                </button>
              </div>
              <div className="font-mono text-[9.5px] tabular text-center leading-none">
                <span className={muted}>LS=</span>
                <span className="font-bold">{topo.LS.toFixed(2)}</span>
              </div>
            </div>

            {/* 5 Precision Rotary Dials */}
            <div className="flex items-center gap-1">
              <RotaryDial
                code="R"
                label="Rain"
                value={base.R}
                min={40}
                max={900}
                step={10}
                defaultValue={DEFAULT_BASE_PARAMS.R}
                accentColor={darkMode ? '#38bdf8' : '#1e3a5f'}
                darkMode={darkMode}
                formatValue={(v) => v.toFixed(0)}
                onChange={(R) => onChangeBase({ ...base, R })}
                title="R — Rainfall erosivity [MJ·mm/(ha·h·yr)]"
              />
              <RotaryDial
                code="K"
                label="Erod."
                value={base.K}
                min={0.005}
                max={0.08}
                step={0.001}
                defaultValue={DEFAULT_BASE_PARAMS.K}
                accentColor={darkMode ? '#f59e0b' : '#b45309'}
                darkMode={darkMode}
                formatValue={(v) => v.toFixed(3)}
                onChange={(K) => onChangeBase({ ...base, K })}
                title="K — Soil erodibility [t·ha·h/(ha·MJ·mm)]"
              />
              {base.useComputedLS ? (
                <>
                  <RotaryDial
                    code="λ"
                    label="Len."
                    unit="m"
                    value={base.slopeLengthM}
                    min={5}
                    max={100}
                    step={0.5}
                    defaultValue={DEFAULT_BASE_PARAMS.slopeLengthM}
                    accentColor={darkMode ? '#a78bfa' : '#5b21b6'}
                    darkMode={darkMode}
                    formatValue={(v) => v.toFixed(1)}
                    onChange={(slopeLengthM) => onChangeBase({ ...base, slopeLengthM })}
                    title="Slope length λ (meters) — McCool L factor"
                  />
                  <RotaryDial
                    code="s"
                    label="Slope"
                    unit="%"
                    value={base.slopePercent}
                    min={1}
                    max={35}
                    step={0.5}
                    defaultValue={DEFAULT_BASE_PARAMS.slopePercent}
                    accentColor={darkMode ? '#fb7185' : '#9f2d2f'}
                    darkMode={darkMode}
                    formatValue={(v) => v.toFixed(1)}
                    onChange={(slopePercent) => onChangeBase({ ...base, slopePercent })}
                    title="Slope steepness s (%) — McCool S factor & 3D plot tilt"
                  />
                </>
              ) : (
                <RotaryDial
                  code="LS"
                  label="Direct"
                  value={base.manualLS}
                  min={0.1}
                  max={6.0}
                  step={0.05}
                  defaultValue={1.0}
                  accentColor={darkMode ? '#fb7185' : '#9f2d2f'}
                  darkMode={darkMode}
                  formatValue={(v) => v.toFixed(2)}
                  onChange={(manualLS) => onChangeBase({ ...base, manualLS })}
                  title="Direct manual LS override (dimensionless)"
                />
              )}
              <RotaryDial
                code="P"
                label="Pract."
                value={base.P}
                min={0.1}
                max={1.0}
                step={0.05}
                defaultValue={DEFAULT_BASE_PARAMS.P}
                accentColor={darkMode ? '#34d399' : '#1f6246'}
                darkMode={darkMode}
                formatValue={(v) => v.toFixed(2)}
                onChange={(P) => onChangeBase({ ...base, P })}
                title="P — Conservation support practice factor"
              />
            </div>
          </div>

          {/* ── ZONE 2: Spatially Aligned 3-Channel Plot C-Factor Patch Bay ── */}
          <div className={`flex-1 grid grid-cols-3 divide-x ${darkMode ? 'divide-slate-700/70' : 'divide-stone-800/15'} min-w-[420px]`}>
            {scenarios.map((sc, idx) => {
              const preset = COVER_PRESETS[sc.presetId];
              const res = results[idx];
              const delta = idx === 0 ? null : percentChangeFromBaseline(baselineA, res.A);

              return (
                <div key={sc.slotId} className="px-3 py-2 flex flex-col justify-between gap-1.5 min-w-0">
                  {/* Channel Header + Live Soil Loss LED Readout */}
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-6 rounded-[1px] shrink-0"
                        style={{ backgroundColor: preset.accentColor }}
                      />
                      <div className="min-w-0 leading-tight">
                        <div className={`font-mono text-[9px] font-bold tracking-widest uppercase truncate ${muted}`}>
                          CH-{sc.slotId} · {sc.roleLabel}
                        </div>
                        <div className="font-mono text-[10.5px] font-bold tabular">
                          C = {res.C.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 leading-none">
                      <div
                        className="font-mono text-[15px] font-bold tabular"
                        style={{ color: preset.accentColor }}
                      >
                        {res.A >= 100 ? res.A.toFixed(0) : res.A.toFixed(2)}
                      </div>
                      <div className={`font-mono text-[8.5px] uppercase mt-0.5 ${muted}`}>
                        {delta === null
                          ? 't/ha/yr'
                          : delta < -0.05
                            ? `▼ ${Math.abs(delta).toFixed(0)}%`
                            : delta > 0.05
                              ? `▲ ${delta.toFixed(0)}%`
                              : '0% Δ'}
                      </div>
                    </div>
                  </div>

                  {/* Preset selector + quick horizontal tactile C fader */}
                  <select
                    value={sc.presetId}
                    onChange={(e) => {
                      const nextId = e.target.value as CoverPresetId;
                      onChangeScenario(idx as 0 | 1 | 2, {
                        ...sc,
                        presetId: nextId,
                        customC: nextId === 'custom' ? res.C : COVER_PRESETS[nextId].cValue,
                      });
                    }}
                    className={`w-full rounded-[3px] border px-1.5 py-1 text-[10.5px] font-semibold outline-none cursor-pointer truncate ${subBg}`}
                  >
                    {PRESET_LIST.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.shortName} (C={p.cValue.toFixed(2)})
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1.5" title="Slide to dial custom C-factor (C ≠ cover %)">
                    <span className={`font-mono text-[8.5px] ${muted}`}>.01</span>
                    <input
                      type="range"
                      min={0.01}
                      max={1.0}
                      step={0.01}
                      value={res.C}
                      onChange={(e) =>
                        onChangeScenario(idx as 0 | 1 | 2, {
                          ...sc,
                          presetId: 'custom',
                          customC: Number(e.target.value),
                        })
                      }
                      className={`hw-fader ${darkMode ? 'dark' : ''}`}
                    />
                    <span className={`font-mono text-[8.5px] ${muted}`}>1.0</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── ZONE 3: Transport Switches & Drafted Sheet Tabs ── */}
          <div className={`flex flex-row lg:flex-col justify-between gap-2 px-3 py-2 border-t lg:border-t-0 lg:border-l ${divider} shrink-0 lg:w-[196px]`}>
            {/* Rain transport controls */}
            <div className="flex items-center gap-1">
              <button
                onClick={onToggleRain}
                className={`flex-1 flex items-center justify-center gap-1 h-8 px-2 rounded-[3px] border text-[10px] font-mono font-bold tracking-wider cursor-pointer ${
                  rainPlaying
                    ? darkMode
                      ? 'hw-btn-dark bg-sky-600 border-sky-400 text-white'
                      : 'hw-btn bg-[#1e3a5f] border-[#1e3a5f] text-white'
                    : btnCls
                }`}
              >
                {rainPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {rainPlaying ? 'PAUSE' : 'RAIN'}
              </button>

              <button
                onClick={() => {
                  const speeds = [0.5, 1, 2, 4];
                  const next = speeds[(speeds.indexOf(simSpeed) + 1) % speeds.length];
                  onChangeSpeed(next);
                }}
                title="Cycle rain simulation speed"
                className={`h-8 px-2 rounded-[3px] border font-mono text-[10px] font-bold cursor-pointer ${btnCls}`}
              >
                {simSpeed}×
              </button>

              <button
                onClick={onResetErosion}
                title="Reset rill carving & sediment tanks"
                className={`h-8 w-8 flex items-center justify-center rounded-[3px] border cursor-pointer ${btnCls}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 2x2 Hardware Index Sheet Triggers */}
            <div className="grid grid-cols-4 lg:grid-cols-2 gap-1">
              {sheetButtons.map((sb) => {
                const Icon = sb.icon;
                const active = activeSheet === sb.id;
                return (
                  <button
                    key={sb.id}
                    onClick={() => onOpenSheet(sb.id)}
                    className={`flex items-center justify-center gap-1 h-7 px-2 rounded-[3px] border text-[9.5px] font-mono font-bold tracking-wider cursor-pointer ${
                      active
                        ? darkMode
                          ? 'hw-btn-dark bg-amber-500 border-amber-300 text-slate-950'
                          : 'hw-btn bg-stone-900 border-stone-900 text-[#f4f1ea]'
                        : btnCls
                    }`}
                  >
                    <Icon className="w-3 h-3 shrink-0" />
                    <span>{sb.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
