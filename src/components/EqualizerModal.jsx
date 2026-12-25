import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, SlidersHorizontal, X, AudioWaveform } from 'lucide-react';
import { usePlayer } from '../contexts/PlayerContext';
import { EQ_BAND_LABELS, EQ_PRESET_NAMES } from '../utils/eqPresets';
import { isSaavnTrack } from '../utils/trackHelpers';

const SVG_W = 500;
const SVG_H = 112;
const PAD_X = 36;
const PAD_Y = 16;

function buildSmoothCurvePath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function VerticalEqFader({ value, label, enabled, onChange }) {
  const railRef = useRef(null);
  const draggingRef = useRef(false);
  const [dragging, setDragging] = useState(false);

  const calcDb = (clientY) => {
    const el = railRef.current;
    if (!el) return value;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return value;
    const ratio = 1 - (clientY - rect.top) / rect.height;
    const rawDb = (ratio - 0.5) * 24;
    return Math.round(Math.min(12, Math.max(-12, rawDb)) * 2) / 2;
  };

  const displayVal = enabled ? value : 0;
  const thumbBottomPct = ((displayVal + 12) / 24) * 100;
  const fillBottomPct = displayVal >= 0 ? 50 : thumbBottomPct;
  const fillHeightPct = Math.abs(thumbBottomPct - 50);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', flex: 1 }}>
      <span
        style={{
          fontSize: '0.74rem',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          color: !enabled ? 'var(--text-muted)' : value !== 0 ? 'var(--primary)' : 'var(--text-muted)',
          minWidth: '42px',
          textAlign: 'center',
        }}
      >
        {displayVal > 0 ? `+${displayVal.toFixed(1)}` : displayVal.toFixed(1)}
      </span>

      <div
        ref={railRef}
        role="slider"
        tabIndex={0}
        aria-label={`${label} equalizer band`}
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={displayVal}
        onPointerDown={(e) => {
          draggingRef.current = true;
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          onChange(calcDb(e.clientY));
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          onChange(calcDb(e.clientY));
        }}
        onPointerUp={() => {
          draggingRef.current = false;
          setDragging(false);
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
          setDragging(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(value + 0.5);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(value - 0.5);
          }
        }}
        style={{
          position: 'relative',
          width: '36px',
          height: '148px',
          display: 'flex',
          justifyContent: 'center',
          cursor: 'pointer',
          touchAction: 'none',
          userSelect: 'none',
        }}
      >
        {/* Rail Background */}
        <div
          style={{
            position: 'relative',
            width: '6px',
            height: '100%',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.12)',
          }}
        >
          {/* 0dB Notch */}
          <div
            style={{
              position: 'absolute',
              left: '-4px',
              right: '-4px',
              top: '50%',
              height: '1px',
              background: 'rgba(255,255,255,0.28)',
            }}
          />

          {/* Dynamic Bi-directional Accent Fill */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: `${fillBottomPct}%`,
              height: `${fillHeightPct}%`,
              borderRadius: '999px',
              background: enabled ? 'var(--primary)' : 'var(--text-muted)',
              boxShadow: enabled ? '0 0 12px rgba(var(--accent-rgb), 0.55)' : 'none',
              transition: dragging ? 'none' : 'bottom 0.18s ease, height 0.18s ease',
            }}
          />

          {/* Thumb Knob */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: `${thumbBottomPct}%`,
              transform: `translate(-50%, 50%) scale(${dragging ? 1.24 : 1})`,
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              background: enabled ? 'var(--primary)' : 'var(--text-muted)',
              border: '3px solid var(--surface)',
              boxShadow: enabled ? '0 2px 12px rgba(var(--accent-rgb), 0.6)' : '0 2px 8px rgba(0,0,0,0.6)',
              transition: dragging ? 'transform 0.12s ease' : 'bottom 0.18s ease, transform 0.16s ease',
            }}
          />
        </div>
      </div>

      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text)' }}>{label}</span>
    </div>
  );
}

export default function EqualizerModal() {
  const {
    isEqOpen,
    closeEq,
    eqEnabled,
    setEqEnabled,
    eqPreset,
    applyEqPreset,
    eqBands,
    setEqBand,
    resetEq,
    currentTrack,
  } = usePlayer();

  if (!isEqOpen) return null;

  const usableW = SVG_W - PAD_X * 2;
  const usableH = SVG_H - PAD_Y * 2;

  const points = eqBands.map((db, idx) => {
    const val = eqEnabled ? db : 0;
    const x = PAD_X + (idx / (eqBands.length - 1)) * usableW;
    const y = PAD_Y + ((12 - val) / 24) * usableH;
    return { x, y };
  });

  const linePath = buildSmoothCurvePath(points);
  const bottomY = SVG_H - 2;
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${bottomY} L ${points[0].x.toFixed(2)} ${bottomY} Z`;

  const hasTrack = Boolean(currentTrack);
  const saavnActive = isSaavnTrack(currentTrack);

  return createPortal(
    <div
      onClick={closeEq}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 13500,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '580px',
          background: 'var(--surface)',
          border: '1px solid var(--glass-border)',
          borderRadius: '28px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
          boxShadow: '0 28px 80px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(var(--accent-rgb), 0.14)',
          animation: 'audioraScaleIn 0.28s var(--spring-ease) both',
        }}
      >
        {/* Modal Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '14px',
                background: 'rgba(var(--accent-rgb), 0.16)',
                border: '1px solid rgba(var(--accent-rgb), 0.36)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <SlidersHorizontal size={19} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.18rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Equalizer</h2>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                5-band Spotify curve • Real-time Web Audio DSP
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={resetEq}
              className="glass-circle-btn"
              style={{ width: '36px', height: '36px' }}
              title="Reset to Flat"
              aria-label="Reset Equalizer"
            >
              <RotateCcw size={15} />
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={eqEnabled}
              onClick={() => setEqEnabled(!eqEnabled)}
              style={{
                padding: '6px 14px',
                borderRadius: '999px',
                border: `1px solid ${eqEnabled ? 'var(--primary)' : 'var(--glass-border)'}`,
                background: eqEnabled ? 'var(--primary)' : 'rgba(255,255,255,0.06)',
                color: eqEnabled ? 'var(--on-primary)' : 'var(--text-muted)',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              {eqEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={closeEq}
              className="glass-circle-btn"
              style={{ width: '36px', height: '36px' }}
              aria-label="Close Equalizer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Presets Row */}
        <div className="hide-scrollbar" style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '2px' }}>
          {EQ_PRESET_NAMES.map((name) => {
            if (name === 'Custom' && eqPreset !== 'Custom') return null;
            const active = eqPreset === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => name !== 'Custom' && applyEqPreset(name)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '999px',
                  border: `1px solid ${active ? 'var(--primary)' : 'var(--glass-border)'}`,
                  background: active ? 'rgba(var(--accent-rgb), 0.18)' : 'rgba(255, 255, 255, 0.04)',
                  color: active ? 'var(--primary)' : 'var(--text-muted)',
                  fontSize: '0.8rem',
                  fontWeight: active ? 800 : 600,
                  whiteSpace: 'nowrap',
                  cursor: name === 'Custom' ? 'default' : 'pointer',
                  transition: 'all 0.18s ease',
                }}
              >
                {name}
              </button>
            );
          })}
        </div>

        {/* Live Frequency Response Curve Canvas */}
        <div
          style={{
            borderRadius: '20px',
            background: 'rgba(0, 0, 0, 0.34)',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            padding: '10px 8px 6px 8px',
            position: 'relative',
          }}
        >
          <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}>
            <defs>
              <linearGradient id="eqCurveFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={eqEnabled ? '0.38' : '0.12'} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* +12dB / 0dB / -12dB guide lines */}
            <line x1={PAD_X} y1={PAD_Y} x2={SVG_W - PAD_X} y2={PAD_Y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
            <line
              x1={PAD_X}
              y1={SVG_H / 2}
              x2={SVG_W - PAD_X}
              y2={SVG_H / 2}
              stroke="rgba(255,255,255,0.16)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
            <line x1={PAD_X} y1={SVG_H - PAD_Y} x2={SVG_W - PAD_X} y2={SVG_H - PAD_Y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

            <text x="6" y={PAD_Y + 4} fill="rgba(255,255,255,0.35)" fontSize="10" fontWeight="700">+12</text>
            <text x="8" y={SVG_H / 2 + 4} fill="rgba(255,255,255,0.45)" fontSize="10" fontWeight="700">0dB</text>
            <text x="7" y={SVG_H - PAD_Y + 3} fill="rgba(255,255,255,0.35)" fontSize="10" fontWeight="700">-12</text>

            <path d={areaPath} fill="url(#eqCurveFill)" style={{ transition: 'd 0.16s ease' }} />
            <path
              d={linePath}
              fill="none"
              stroke={eqEnabled ? 'var(--primary)' : 'var(--text-muted)'}
              strokeWidth="3"
              strokeLinecap="round"
              style={{
                filter: eqEnabled ? 'drop-shadow(0 0 8px rgba(var(--accent-rgb), 0.65))' : 'none',
                transition: 'all 0.16s ease',
              }}
            />

            {points.map((pt, idx) => (
              <circle
                key={EQ_BAND_LABELS[idx]}
                cx={pt.x}
                cy={pt.y}
                r="5"
                fill={eqEnabled ? 'var(--primary)' : 'var(--text-muted)'}
                stroke="var(--surface)"
                strokeWidth="2.5"
              />
            ))}
          </svg>
        </div>

        {/* 5 Vertical Sliders */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '22px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.07)',
          }}
        >
          {EQ_BAND_LABELS.map((label, idx) => (
            <VerticalEqFader
              key={label}
              label={label}
              value={eqBands[idx] || 0}
              enabled={eqEnabled}
              onChange={(val) => setEqBand(idx, val)}
            />
          ))}
        </div>

        {/* Honest Engine Compatibility Notice */}
        {hasTrack && !saavnActive && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              borderRadius: '14px',
              background: 'rgba(255, 176, 32, 0.10)',
              border: '1px solid rgba(255, 176, 32, 0.32)',
              fontSize: '0.78rem',
              color: '#ffd27a',
              lineHeight: 1.4,
            }}
          >
            <AudioWaveform size={16} style={{ flexShrink: 0 }} />
            <span>
              This fallback YouTube iframe track bypasses browser DSP. Play any <strong>JioSaavn Hi-Fi</strong> track to hear your EQ live.
            </span>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
