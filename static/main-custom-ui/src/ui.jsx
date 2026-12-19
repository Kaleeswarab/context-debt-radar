import React from 'react';

export const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export const EXPLAINER =
  'Context debt is the missing documentation, owners and recorded decisions ' +
  'that slow a team down. Lower is better.';

// Turns a 0-100 score into a level with Atlassian-style colours.
export function levelFor(score) {
  if (score >= 60) return { label: 'High', bg: '#FFECEB', fg: '#AE2E24', accent: '#C9372C' };
  if (score >= 30) return { label: 'Medium', bg: '#FFF7D6', fg: '#7F5F01', accent: '#B38600' };
  return { label: 'Low', bg: '#DCFFF1', fg: '#216E4E', accent: '#1F845A' };
}

// A small coloured badge, like Jira's own status lozenges.
export function Lozenge({ score }) {
  const l = levelFor(score);
  return (
    <span style={{
      background: l.bg, color: l.fg, fontSize: 11, fontWeight: 700,
      padding: '2px 6px', borderRadius: 3, textTransform: 'uppercase',
      letterSpacing: 0.3,
    }}>
      {l.label}
    </span>
  );
}

// Shared button styles.
export const primaryButton = {
  background: '#0C66E4', color: '#fff', border: 'none', borderRadius: 3,
  padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
};
export const secondaryButton = {
  background: '#F1F2F4', color: '#172B4D', border: 'none', borderRadius: 3,
  padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
};

// A big number with a label, used for the headline stats.
export function StatCard({ label, value, accent }) {
  return (
    <div style={{ flex: '1 1 180px', border: '1px solid #DCDFE4',
                  borderRadius: 8, padding: 14, background: '#fff' }}>
      <div style={{ fontSize: 28, fontWeight: 700, color: accent || '#172B4D' }}>
        {value}
      </div>
      <div style={{ fontSize: 12, color: '#626F86' }}>{label}</div>
    </div>
  );
}

export function TrendChart({ points }) {
  if (!points || points.length < 2) {
    return (
      <p style={{ color: '#626F86', fontSize: 13 }}>
        Fix an issue and rescan to start your trend line. Each change is saved as a point.
      </p>
    );
  }
  const W = 600, H = 150, PAD = 30;
  const vals = points.map((p) => p.avg);

  // Zoom the vertical axis to the data (with some padding) so small
  // improvements are still visible.
  const lo = Math.max(0, Math.min(...vals) - 10);
  const hi = Math.min(100, Math.max(...vals) + 10);
  const span = Math.max(hi - lo, 1);

  const x = (i) => PAD + (i * (W - 2 * PAD)) / (points.length - 1);
  const y = (v) => H - PAD - ((v - lo) / span) * (H - 2 * PAD);
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.avg)}`)
    .join(' ');
  const last = points[points.length - 1];
  const gridValues = [lo, Math.round((lo + hi) / 2), hi];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxWidth: W }}
         role="img" aria-label="Context debt trend">
      {gridValues.map((v) => (
        <g key={v}>
          <line x1={PAD} x2={W - PAD} y1={y(v)} y2={y(v)} stroke="#DCDFE4" />
          <text x={4} y={y(v) + 4} fontSize="10" fill="#626F86">{v}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="#0C66E4" strokeWidth="2.5" />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.avg)} r="4" fill="#0C66E4" />
          <text x={x(i)} y={y(p.avg) - 10} fontSize="10" textAnchor="middle"
                fill="#172B4D">{p.avg}</text>
        </g>
      ))}
    </svg>
  );
}