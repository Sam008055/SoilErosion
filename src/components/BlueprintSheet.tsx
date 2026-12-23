import { useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
} from 'recharts';
import {
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  FlaskConical,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  COVER_PRESETS,
  GHOSH_2012_FIELD_DATA,
  PROJECT_INFO,
  REFERENCES,
  VERIFICATION_WORKED_EXAMPLE,
  percentChangeFromBaseline,
  type PlotScenarioConfig,
  type RusleBaseParams,
  type RusleResult,
} from '../rusle/model';
import type { SheetTabId } from './ConsoleDeck';

interface BlueprintSheetProps {
  tab: SheetTabId | null;
  onChangeTab: (t: SheetTabId) => void;
  onClose: () => void;
  darkMode: boolean;
  base: RusleBaseParams;
  scenarios: [PlotScenarioConfig, PlotScenarioConfig, PlotScenarioConfig];
  results: [RusleResult, RusleResult, RusleResult];
  onApplyWorkedExample: () => void;
}

/**
 * Drafted engineering field-notebook overlay sheet triggered from the console deck.
 * Replaces permanent right-sidebars so the 3D scene stays 100% unobstructed.
 */
export function BlueprintSheet({
  tab,
  onChangeTab,
  onClose,
  darkMode,
  base,
  scenarios,
  results,
  onApplyWorkedExample,
}: BlueprintSheetProps) {
  useEffect(() => {
    if (!tab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, onClose]);

  if (!tab) return null;

  const surface = darkMode
    ? 'bg-[#10151c] border-slate-600/80 text-slate-100'
    : 'bg-[#f7f4ee] border-stone-800/30 text-stone-900';
  const divider = darkMode ? 'border-slate-700/70' : 'border-stone-800/15';
  const sub = darkMode ? 'bg-slate-900/70 border-slate-700/70' : 'bg-white border-stone-800/15';
  const muted = darkMode ? 'text-slate-400' : 'text-stone-500';

  const baselineA = results[0].A;
  const chartData = scenarios.map((sc, i) => {
    const preset = COVER_PRESETS[sc.presetId];
    const r = results[i];
    const delta = i === 0 ? 0 : percentChangeFromBaseline(baselineA, r.A);
    return {
      short: preset.shortName,
      role: sc.roleLabel,
      A: Number(r.A.toFixed(2)),
      C: r.C,
      color: preset.accentColor,
      delta,
      severity: r.severity,
    };
  });

  const manualProd =
    results[1].R * results[1].K * results[1].LS * results[1].C * results[1].P;
  const arithDiff = Math.abs(manualProd - results[1].A);

  const tabs: { id: SheetTabId; label: string; index: string; icon: typeof BarChart3 }[] = [
    { id: 'compare', label: 'Comparison', index: '01', icon: BarChart3 },
    { id: 'verify', label: 'Verification', index: '02', icon: Calculator },
    { id: 'field', label: 'Field Data', index: '03', icon: FlaskConical },
    { id: 'refs', label: 'Sources & Limits', index: '04', icon: BookOpen },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`animate-sheet-rise w-full max-w-[780px] max-h-[82vh] rounded-[6px] border shadow-2xl flex flex-col overflow-hidden ${surface}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Blueprint Header Strip */}
        <div
          className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${divider} ${
            darkMode ? 'hatch-dark' : 'hatch-light'
          }`}
        >
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold tracking-widest uppercase">
            <span
              className={`px-1.5 py-0.5 rounded-[2px] ${
                darkMode ? 'bg-amber-500 text-slate-950' : 'bg-stone-900 text-[#f7f4ee]'
              }`}
            >
              DOC // RUSLE
            </span>
            <span className={muted}>Field Notebook &amp; Audit Sheet</span>
          </div>
          <button
            onClick={onClose}
            className={`flex items-center gap-1 px-2 py-1 rounded-[3px] border text-[10px] font-mono font-bold cursor-pointer ${
              darkMode
                ? 'hw-btn-dark bg-slate-800 border-slate-600 text-slate-200'
                : 'hw-btn bg-white border-stone-800/25 text-stone-800'
            }`}
          >
            <X className="w-3.5 h-3.5" />
            ESC
          </button>
        </div>

        {/* Numbered Index Tabs */}
        <div className={`grid grid-cols-2 sm:grid-cols-4 border-b ${divider}`}>
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onChangeTab(t.id)}
                className={`flex items-center gap-2 px-3 py-2.5 text-left border-r last:border-r-0 ${divider} cursor-pointer transition ${
                  active
                    ? darkMode
                      ? 'bg-slate-800 text-amber-400 border-b-2 border-b-amber-400'
                      : 'bg-white text-stone-950 border-b-2 border-b-stone-900'
                    : `${muted} ${darkMode ? 'hover:bg-slate-800/50' : 'hover:bg-stone-200/50'}`
                }`}
              >
                <span className="font-mono text-[10px] opacity-60">{t.index}</span>
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11.5px] font-semibold truncate">{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Sheet Content */}
        <div className={`flex-1 overflow-y-auto p-5 space-y-5 slim-scroll ${darkMode ? 'dark-scroll' : ''}`}>
          {tab === 'compare' && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div className={`md:col-span-3 rounded-[4px] border p-3.5 h-[280px] flex flex-col ${sub}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider">
                    Annual Soil Loss (t ha⁻¹ yr⁻¹)
                  </span>
                  <span className={`font-mono text-[10px] ${muted}`}>
                    R={base.R} · K={base.K.toFixed(3)} · LS={results[0].LS.toFixed(2)} · P={base.P.toFixed(2)}
                  </span>
                </div>
                <div className="flex-1 min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 22, right: 12, left: -16, bottom: 4 }}>
                      <XAxis
                        dataKey="short"
                        tick={{ fontSize: 11, fill: darkMode ? '#cbd5e1' : '#1c1917', fontWeight: 600 }}
                        axisLine={{ stroke: darkMode ? '#475569' : '#78716c' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: darkMode ? '#94a3b8' : '#78716c' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          background: darkMode ? '#0f172a' : '#fff',
                          border: darkMode ? '1px solid #334155' : '1px solid #d6d3d1',
                          borderRadius: 4,
                          fontSize: 12,
                        }}
                        formatter={(val: number) => [`${val.toFixed(2)} t ha⁻¹ yr⁻¹`, 'Predicted A']}
                      />
                      <Bar dataKey="A" radius={[2, 2, 0, 0]} maxBarSize={72}>
                        {chartData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                        <LabelList
                          dataKey="A"
                          position="top"
                          formatter={(v: number) => v.toFixed(2)}
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            fontFamily: 'JetBrains Mono, monospace',
                            fill: darkMode ? '#f1f5f9' : '#1c1917',
                          }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="md:col-span-2 flex flex-col gap-2.5 justify-between">
                {chartData.map((d, i) => (
                  <div
                    key={i}
                    className={`rounded-[4px] border p-3 flex items-center justify-between gap-2 ${sub}`}
                    style={{ borderLeftWidth: 4, borderLeftColor: d.color }}
                  >
                    <div>
                      <div className={`font-mono text-[9.5px] uppercase tracking-wider ${muted}`}>
                        CH-0{i + 1} · {d.role}
                      </div>
                      <div className="font-semibold text-sm">{d.short}</div>
                      <div className={`font-mono text-[10px] ${muted}`}>
                        C = {d.C.toFixed(2)} · {d.severity}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular">
                      <div className="text-lg font-bold leading-none" style={{ color: d.color }}>
                        {d.A.toFixed(2)}
                      </div>
                      <div className={`text-[10px] font-bold mt-1 ${
                        i === 0
                          ? muted
                          : d.delta < -0.05
                            ? darkMode ? 'text-emerald-400' : 'text-emerald-700'
                            : darkMode ? 'text-rose-400' : 'text-rose-700'
                      }`}>
                        {i === 0
                          ? 'BASELINE'
                          : d.delta < -0.05
                            ? `▼ ${Math.abs(d.delta).toFixed(1)}%`
                            : d.delta > 0.05
                              ? `▲ ${d.delta.toFixed(1)}%`
                              : '0.0%'}
                      </div>
                    </div>
                  </div>
                ))}

                <div className={`rounded-[4px] border p-2.5 text-[10.5px] leading-snug flex items-start gap-2 ${darkMode ? 'bg-amber-950/30 border-amber-800/40 text-amber-200' : 'bg-amber-50 border-amber-300 text-amber-950'}`}>
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>
                    <strong>C ≠ vegetation-cover %.</strong> C is a dimensionless ratio relative to bare tilled fallow.
                  </span>
                </div>
              </div>
            </div>
          )}

          {tab === 'verify' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={`rounded-[4px] border p-4 space-y-3 ${sub}`}>
                <div className={`flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase ${darkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  <CheckCircle2 className="w-4 h-4" />
                  Live Arithmetic Audit (Plot B)
                </div>
                <div className={`font-mono text-[11.5px] tabular rounded-[3px] p-3 border space-y-1 ${darkMode ? 'bg-slate-950 border-slate-700' : 'bg-[#f7f4ee] border-stone-300'}`}>
                  <div className="flex justify-between"><span>R (Erosivity)</span><span>{results[1].R.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>K (Erodibility)</span><span>{results[1].K.toFixed(4)}</span></div>
                  <div className="flex justify-between"><span>LS (Topography)</span><span>{results[1].LS.toFixed(4)}</span></div>
                  <div className="flex justify-between"><span>C (Cover-Mgmt)</span><span>{results[1].C.toFixed(4)}</span></div>
                  <div className="flex justify-between"><span>P (Practice)</span><span>{results[1].P.toFixed(4)}</span></div>
                  <div className={`pt-1.5 mt-1.5 border-t flex justify-between font-bold ${divider}`}>
                    <span>A = R×K×LS×C×P</span>
                    <span>{manualProd.toFixed(4)}</span>
                  </div>
                  <div className={`text-[10px] ${darkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    Engine delta: {arithDiff.toExponential(2)} (EXACT)
                  </div>
                </div>
                <button
                  onClick={onApplyWorkedExample}
                  className={`w-full py-2 rounded-[3px] border font-mono text-[11px] font-bold tracking-wider uppercase cursor-pointer ${
                    darkMode
                      ? 'hw-btn-dark bg-amber-500 border-amber-300 text-slate-950'
                      : 'hw-btn bg-stone-900 border-stone-900 text-[#f7f4ee]'
                  }`}
                >
                  Load Worked Check ({VERIFICATION_WORKED_EXAMPLE.expectedA} t/ha/yr)
                </button>
              </div>

              <div className={`rounded-[4px] border overflow-hidden ${sub}`}>
                <div className={`px-3 py-2 border-b font-mono text-[10.5px] font-bold uppercase ${divider} ${darkMode ? 'bg-slate-800/70' : 'bg-stone-100'}`}>
                  SI Unit Compatibility Table
                </div>
                <table className="w-full text-left text-[11.5px] border-collapse">
                  <tbody className={`divide-y ${darkMode ? 'divide-slate-700/60' : 'divide-stone-200'}`}>
                    <tr><td className="py-2 px-3 font-mono font-bold">A</td><td className="py-2 px-3 font-mono">t ha⁻¹ yr⁻¹</td></tr>
                    <tr><td className="py-2 px-3 font-mono font-bold">R</td><td className="py-2 px-3 font-mono">MJ mm ha⁻¹ h⁻¹ yr⁻¹</td></tr>
                    <tr><td className="py-2 px-3 font-mono font-bold">K</td><td className="py-2 px-3 font-mono">t ha h ha⁻¹ MJ⁻¹ mm⁻¹</td></tr>
                    <tr><td className="py-2 px-3 font-mono font-bold">LS</td><td className="py-2 px-3">Dimensionless (McCool 1987/89)</td></tr>
                    <tr><td className="py-2 px-3 font-mono font-bold">C</td><td className="py-2 px-3">Dimensionless (0.001–1.0)</td></tr>
                    <tr><td className="py-2 px-3 font-mono font-bold">P</td><td className="py-2 px-3">Dimensionless (0.1–1.0)</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'field' && (
            <div className="space-y-4">
              <div className={`rounded-[4px] border p-3 text-[11.5px] leading-snug ${darkMode ? 'bg-amber-950/35 border-amber-800/40 text-amber-200' : 'bg-amber-50 border-amber-300 text-amber-950'}`}>
                <strong>Published Field Context (PDF Slide 04) — NOT simulation output:</strong> Mean soil loss (t/ha) observed in grass-strip treatments in Uttarakhand (<strong>Ghosh et al., 2012 [2]</strong>).
              </div>
              <div className={`rounded-[4px] border p-3.5 h-[220px] ${sub}`}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={GHOSH_2012_FIELD_DATA} layout="vertical" margin={{ top: 8, right: 48, left: 10, bottom: 8 }}>
                    <XAxis type="number" domain={[0, 8.5]} tick={{ fontSize: 10, fill: darkMode ? '#94a3b8' : '#78716c' }} />
                    <YAxis
                      type="category"
                      dataKey="treatment"
                      width={110}
                      tick={{ fontSize: 11.5, fill: darkMode ? '#e2e8f0' : '#1c1917', fontWeight: 600 }}
                    />
                    <Tooltip
                      formatter={(v: number) => [`${v.toFixed(1)} t/ha`, 'Mean soil loss']}
                      contentStyle={{
                        background: darkMode ? '#0f172a' : '#fff',
                        border: darkMode ? '1px solid #334155' : '1px solid #d6d3d1',
                        borderRadius: 4,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="soilLoss" radius={[0, 3, 3, 0]} barSize={28}>
                      {GHOSH_2012_FIELD_DATA.map((d, i) => (
                        <Cell key={i} fill={d.color} />
                      ))}
                      <LabelList
                        dataKey="soilLoss"
                        position="right"
                        formatter={(v: number) => `${v.toFixed(1)} t/ha`}
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          fontFamily: 'JetBrains Mono, monospace',
                          fill: darkMode ? '#f1f5f9' : '#1c1917',
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className={`rounded-[4px] border p-3.5 text-[11.5px] leading-relaxed ${sub}`}>
                <strong>Important Caveat:</strong> “Palmarosa+” also included organic amendments, weed mulch, and minimum tillage — the observed difference (7.1 → 3.4 t/ha) cannot be credited to vegetation alone. Regional context also draws from <strong>Singh et al. (2020) [1]</strong> and <strong>Jakati et al. (2024) [3]</strong>.
              </div>
            </div>
          )}

          {tab === 'refs' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-2">
                <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider">
                  References (Review I Deck)
                </div>
                {REFERENCES.map((ref) => (
                  <div key={ref.id} className={`rounded-[4px] border p-2.5 text-[11px] leading-snug ${sub}`}>
                    <div className="font-semibold">
                      <span className={`font-mono mr-1.5 ${darkMode ? 'text-amber-400' : 'text-[#9f2d2f]'}`}>{ref.id}</span>
                      {ref.citation}
                    </div>
                    <div className={`break-all mt-0.5 text-[10px] ${muted}`}>
                      {ref.venue} {ref.doi && <span>{ref.doi}</span>}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <div className={`rounded-[4px] border p-3 space-y-1.5 text-[11px] ${sub}`}>
                  <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider">Model Limitations</div>
                  <ul className={`list-disc pl-4 space-y-1 leading-snug ${muted}`}>
                    <li>Long-term average annual <strong>sheet &amp; rill</strong> loss only.</li>
                    <li>Does not output storm runoff, gully erosion, or field sediment yield.</li>
                    <li>Educational tool — not a replacement for field measurement.</li>
                  </ul>
                </div>
                <div className={`rounded-[4px] border p-3 text-[11px] space-y-1 ${sub}`}>
                  <div className="font-bold">{PROJECT_INFO.institution}</div>
                  <div className={muted}>{PROJECT_INFO.department}</div>
                  <div className={`text-[10px] ${muted}`}>{PROJECT_INFO.course}</div>
                  <div className="pt-1.5 text-[10.5px]"><strong>Guide:</strong> {PROJECT_INFO.guide}</div>
                  <div className="pt-1 space-y-0.5 text-[10.5px]">
                    {PROJECT_INFO.team.map((m) => (
                      <div key={m.usn} className="flex justify-between font-mono">
                        <span className="font-sans">{m.name}</span>
                        <span className={muted}>{m.usn}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
