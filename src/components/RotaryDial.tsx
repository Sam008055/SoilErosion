import { useRef, useState } from 'react';

interface RotaryDialProps {
  code: string;
  label: string;
  unit?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  accentColor?: string;
  darkMode: boolean;
  formatValue: (v: number) => string;
  onChange: (v: number) => void;
  title?: string;
}

const START_ANGLE = -135;
const END_ANGLE = 135;
const SWEEP = END_ANGLE - START_ANGLE; // 270 deg

function polarToCartesian(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  if (endDeg - startDeg <= 0.1) return '';
  const s = polarToCartesian(cx, cy, r, startDeg);
  const e = polarToCartesian(cx, cy, r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}

/**
 * Tactile Braun / Teenage-Engineering inspired rotary dial knob.
 * - Drag vertically to adjust (Shift for fine precision)
 * - Scroll wheel over dial to step smoothly
 * - Double-click to reset to default
 * - Keyboard Arrow keys supported for accessibility
 */
export function RotaryDial({
  code,
  label,
  unit,
  value,
  min,
  max,
  step,
  defaultValue,
  accentColor = '#b45309',
  darkMode,
  formatValue,
  onChange,
  title,
}: RotaryDialProps) {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = (clamped - min) / Math.max(1e-9, max - min);
  const angle = START_ANGLE + norm * SWEEP;

  const snap = (raw: number) => {
    const stepped = Math.round(raw / step) * step;
    const digits = step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0;
    return Math.max(min, Math.min(max, Number(stepped.toFixed(digits))));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startVal: clamped };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dy = dragRef.current.startY - e.clientY;
    const sensitivity = e.shiftKey ? 420 : 140;
    const next = dragRef.current.startVal + (dy / sensitivity) * (max - min);
    onChange(snap(next));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragRef.current = null;
    setDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    const mult = e.shiftKey ? 1 : 2;
    onChange(snap(clamped + dir * step * mult));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(snap(clamped + step));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(snap(clamped - step));
    }
  };

  const size = 50;
  const c = size / 2;
  const trackR = 20;
  const knobR = 14;
  const pointerEnd = polarToCartesian(c, c, knobR - 3, angle);
  const pointerStart = polarToCartesian(c, c, 4.5, angle);

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const ink = darkMode ? '#e2e8f0' : '#1c1917';
  const muted = darkMode ? '#94a3b8' : '#78716c';
  const trackBg = darkMode ? 'rgba(148,163,184,0.22)' : 'rgba(28,25,23,0.16)';
  const capFill = darkMode ? '#1e293b' : '#ffffff';
  const capStroke = dragging
    ? accentColor
    : darkMode
      ? 'rgba(148,163,184,0.45)'
      : 'rgba(28,25,23,0.34)';

  return (
    <div
      className="flex flex-col items-center select-none group min-w-[60px]"
      title={title ?? `${label} — Drag vertically, scroll, or double-click to reset`}
    >
      <div className="flex items-center gap-1 mb-0.5 leading-none">
        <span
          className="font-mono text-[10px] font-bold tracking-wider px-1 py-0.5 rounded-[2px]"
          style={{
            backgroundColor: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(28,25,23,0.08)',
            color: ink,
          }}
        >
          {code}
        </span>
        <span className="text-[9.5px] font-medium truncate max-w-[44px]" style={{ color: muted }}>
          {label}
        </span>
      </div>

      {/* Rotary SVG Control */}
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
        onDoubleClick={() => onChange(defaultValue)}
        className="relative cursor-ns-resize outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 rounded-full"
        style={{ width: size, height: size, touchAction: 'none' }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Outer tick marks */}
          {ticks.map((t) => {
            const deg = START_ANGLE + t * SWEEP;
            const p1 = polarToCartesian(c, c, 23.5, deg);
            const p2 = polarToCartesian(c, c, 21.5, deg);
            return (
              <line
                key={t}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={darkMode ? 'rgba(148,163,184,0.35)' : 'rgba(28,25,23,0.28)'}
                strokeWidth={t === 0 || t === 0.5 || t === 1 ? 1.4 : 1}
              />
            );
          })}

          {/* Track arc */}
          <path
            d={arcPath(c, c, trackR, START_ANGLE, END_ANGLE)}
            fill="none"
            stroke={trackBg}
            strokeWidth={2.5}
            strokeLinecap="butt"
          />

          {/* Value arc */}
          {norm > 0.004 && (
            <path
              d={arcPath(c, c, trackR, START_ANGLE, angle)}
              fill="none"
              stroke={accentColor}
              strokeWidth={2.8}
              strokeLinecap="butt"
            />
          )}

          {/* Machined knob drop shadow */}
          <circle
            cx={c}
            cy={c + 1.5}
            r={knobR}
            fill={darkMode ? 'rgba(0,0,0,0.6)' : 'rgba(28,25,23,0.18)'}
          />

          {/* Knob cap */}
          <circle
            cx={c}
            cy={c}
            r={knobR}
            fill={capFill}
            stroke={capStroke}
            strokeWidth={dragging ? 1.6 : 1.2}
          />

          {/* Center subtle recess ring */}
          <circle
            cx={c}
            cy={c}
            r={knobR - 4.5}
            fill="none"
            stroke={darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(28,25,23,0.06)'}
            strokeWidth={0.8}
          />

          {/* Indicator notch */}
          <line
            x1={pointerStart.x}
            y1={pointerStart.y}
            x2={pointerEnd.x}
            y2={pointerEnd.y}
            stroke={accentColor}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Crisp Mono Value LCD */}
      <div className="font-mono text-[10.5px] font-semibold tabular leading-none mt-0.5" style={{ color: ink }}>
        {formatValue(clamped)}
        {unit && (
          <span className="text-[8.5px] font-normal ml-0.5" style={{ color: muted }}>
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}
